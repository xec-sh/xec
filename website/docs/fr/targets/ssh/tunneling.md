---
sidebar_position: 4
title: "Tunnels SSH"
description: "Redirection de ports SSH locale et inverse"
slug: "/fr/docs/targets/ssh/tunneling"
locale: "fr"
canonicalId: "targets/ssh/tunneling"
canonicalSha256: "5f30f99e6cf32c35"
---

# Tunnels SSH {#ssh-tunneling}

## Présentation {#overview}

Le contexte SSH expose deux types de tunnels : une redirection locale (`ssh -L`)
et une redirection inverse (`ssh -R`), tous deux gérés par `@xec-sh/ssh` et
exposés via l'adaptateur Core dans la prochaine version 0.13. Il n'y a ni
redirection dynamique/SOCKS ni chaînage intégré d'hôtes de rebond — aucun des
deux n'existe dans l'adaptateur.

Les exemples nécessitent un agent SSH actif avec la bonne clé et une entrée
vérifiée dans `known_hosts` ; l'absence d'agent ne constitue pas une
authentification implicite. Les deux méthodes établissent leur connexion lorsque
cela est nécessaire. Les deux types de redirection se lient directement à la
cible du contexte SSH, y compris lorsque des cibles différentes ouvrent des
tunnels simultanément ; aucune commande préparatoire n'est requise.

## Redirection locale {#local-forwarding}

Redirige un port local vers une destination accessible depuis l'hôte distant :

```typescript
const tunnel = await $.ssh({ host: 'bastion', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({
  localPort: 5432,           // 0 picks a free port — read back tunnel.localPort
  localHost: '127.0.0.1',    // default; the bind address for the local listener
  remoteHost: 'db.internal', // reachable from bastion, not necessarily from you
  remotePort: 5432,
});

console.log(`listening on localhost:${tunnel.localPort}`);
// connect to localhost:5432 locally — it reaches db.internal:5432 via bastion

await tunnel.close();
```

`tunnel.isOpen` reflète l'état actuel. Le tunnel est déjà à l'écoute lorsque
`tunnel()` est résolu. L'ancienne méthode sans effet `open()` est supprimée dans
la version 0.13 ; ouvrez un nouveau tunnel pour créer un autre point d'écoute.

Plusieurs tunnels peuvent être ouverts simultanément, y compris plusieurs à
travers le même hôte :

```typescript
const [http, db] = await Promise.all([
  $.ssh({ host: 'host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({ localPort: 8080, remoteHost: 'localhost', remotePort: 80 }),
  $.ssh({ host: 'host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({ localPort: 5432, remoteHost: 'localhost', remotePort: 5432 }),
]);
```

## Durée de vie et reprise {#lifetime-and-recovery}

Chaque tunnel local ou inverse détient un bail sur sa connexion SSH en pool
jusqu'à sa fermeture. Le nettoyage d'inactivité et d'âge maximal ne peut pas
évincer cette connexion tant que le tunnel est ouvert.
`connectionPool.maxLifetime` est d'une heure par défaut ; définissez-le à `0` pour
désactiver la rotation par âge. La rotation s'applique lorsqu'une connexion
n'est plus utilisée.

`await tunnel.close()` est idempotent. Il cesse d'accepter de nouveaux clients,
annule les requêtes de redirection en attente et détruit les sockets redirigés
existants ; il n'attend pas qu'un client semi-ouvert envoie son propre FIN.
Fermez explicitement lorsque vous abandonnez un tunnel. La promesse `closed` se
résout également si le transport SSH sous-jacent échoue, et `isOpen` passe à
`false` :

```typescript
const tunnel = await $.ssh({ host: 'bastion', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({
  localPort: 0, remoteHost: 'db.internal', remotePort: 5432,
});
await tunnel.closed;
// Stop using the old endpoint. Open and authenticate a new connection if needed.
```

L'ouverture de chaque canal redirigé dispose d'un délai limite de 15 secondes.
L'API bas niveau `SSHClient.forwardOut` accepte un argument optionnel
`{ timeoutMs, signal }` ; l'annulation, le dépassement de délai ou la fermeture
du transport rejette la requête et libère tout canal retourné après annulation.
Un tunnel fermé n'est pas recréé silencieusement : son appelant gère sa propre
politique de reconnexion/temporisation et décide quelles opérations peuvent être
relancées sans danger.

## Redirection inverse {#reverse-forwarding}

Rend un service local accessible depuis l'hôte distant :

```typescript
const tunnel = await $.ssh({ host: 'public-host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).reverseTunnel({
  remotePort: 8080,        // 0 asks the server to pick a free port — read tunnel.remotePort
  remoteHost: '127.0.0.1', // default; binds loopback-only on the remote side
  localHost: 'localhost',  // default; where the remote's connections are forwarded to
  localPort: 3000,
});

console.log(`remote :${tunnel.remotePort} now reaches local :3000`);

await tunnel.close();
```

`remoteHost` vaut `127.0.0.1` par défaut, et non `0.0.0.0` — le point d'écoute
distant est limité à la boucle locale sauf si vous l'élargissez explicitement.
Exposer un service local à tout un réseau distant est un choix explicite, pas le
comportement par défaut.

Les tunnels inverses sont liés à la cible de leur contexte SSH. Des ports
distants identiques sur des serveurs différents restent des ressources
distinctes, même lorsqu'ils sont ouverts simultanément. Aucune commande n'a
besoin d'être exécutée au préalable. Un tunnel inverse possède un bail de
connexion exclusif, afin qu'une allocation globale incertaine ne puisse pas
invalider le transport d'une autre commande. Il expose `closed`, tout comme une
redirection locale.

Pour la redirection inverse, `close()` se résout une fois que le serveur a
confirmé la suppression du point d'écoute. Il détruit également les sockets de
pontage locaux. Un accusé de réception échoué laisse `isOpen` à `true` et
conserve le bail de connexion ; réessayez sur le même handle. Une fermeture sans
réponse rejette après 15 secondes avec `ETIMEDOUT`, car le résultat n'est pas
confirmé. Un accusé de réception tardif mais réussi complète tout de même
`closed`. La perte du transport SSH libère les ressources locales et résout
`closed` ; cela prouve que le tunnel local est inutilisable, pas à quel moment
un serveur déconnecté a constaté la perte. Xec ne reconnecte jamais
silencieusement un point d'écoute inverse.

Les redirections distantes TCP et Unix bas niveau (`SSHClient.forwardIn` et
`forwardInStreamLocal`) utilisent le même contrat `dispose()`/`closed`. La
fermeture d'une redirection locale est confirmée par la fermeture de son point
d'écoute local ; un échec de fermeture conserve de la même manière le bail
jusqu'à une nouvelle tentative réussie ou la fermeture du transport.

## Documentation connexe {#related-documentation}

- [Présentation SSH](./overview.md) - principes fondamentaux et exécution de commandes
- [Configuration des connexions](./connection-config.md) - la connexion en pool sur laquelle reposent les tunnels
- [Authentification](./authentication.md) - se connecter à l'hôte que traverse un tunnel
