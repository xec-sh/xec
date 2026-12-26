---
sidebar_position: 6
title: "Gestion sécurisée du mot de passe sudo"
description: "Comment l'adaptateur SSH transmet les mots de passe sudo et les propriétés de sécurité réelles de chaque méthode"
slug: "/fr/docs/targets/ssh/sudo-security"
locale: "fr"
canonicalId: "targets/ssh/sudo-security"
canonicalSha256: "d11210b407d06d3a"
---

# Gestion sécurisée du mot de passe sudo {#secure-sudo-password-handling}

## Vue d'ensemble {#overview}

Définir `sudo` sur une commande SSH encapsule *toute* la commande dans `sudo`
(ou `sudo -u <user>`) — n'écrivez pas `sudo` vous-même dans la chaîne de
commande et ne passez pas la commande comme un argument séparé à `$.ssh()` : la
cible est le seul argument accepté par `$.ssh()`, et la commande provient du
gabarit étiqueté.

```typescript
await $.ssh({
  host: 'server.example.com',
  username: 'user',
  sudo: {
    enabled: true,
    password: process.env['SUDO_PASSWORD'],
    passwordMethod: 'secure',
  },
})`apt-get update`;
```

`sudo` ne peut être défini que lors de l'appel initial à `$.ssh({...})` (la
forme objet) — il n'existe pas de méthode chaînée `.sudo(...)` pour l'ajouter
après coup comme fonctionnent `.env()` ou `.timeout()`, et la forme abrégée en
chaîne (`$.ssh('user@host')`) n'a nulle part où le placer.

## Méthodes de transmission du mot de passe {#password-methods}

`sudo.passwordMethod` sélectionne la manière dont le mot de passe parvient à
`sudo` sur l'hôte distant. Comportement réel, vérifié dans
`packages/core/src/adapters/ssh/index.ts` :

### `'secure'` (recommandé) {#secure-recommended}

Écrit un script askpass à usage unique dans `/tmp/.xec-askpass-<random>` sur
l'hôte **distant** via un heredoc, lui applique `chmod 700`, exécute la
commande via `SUDO_ASKPASS=<path> sudo -A`, puis supprime le script et préserve
le véritable code de sortie de la commande — le tout en un seul aller-retour.
Le mot de passe n'apparaît jamais dans la liste des processus (`ps`) sur l'hôte
distant.

```typescript
await $.ssh({ host: 'server.example.com', username: 'deploy', sudo: { enabled: true, password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' } })`systemctl restart nginx`;
```

### `'stdin'` (par défaut lorsqu'un mot de passe est défini) {#stdin-default-when-a-password-is-set}

Envoie le mot de passe vers `sudo -S` avec `printf` :
`printf '%s\n' <password> | sudo -S sh -c '<command>'`. L'adaptateur journalise
un `console.warn` recommandant `'secure'` à la place. Le mot de passe est intégré
dans la commande shell distante. Préférez `secure` pour la transmission du mot
de passe.

### `'echo'` {#echo}

Dans l'implémentation actuelle, cette option exécute exactement le même chemin
`printf ... | sudo -S` que `'stdin'` — il n'existe aucune différence de
comportement entre les deux. Elle n'est conservée comme valeur acceptée que pour
des raisons de rétrocompatibilité ; préférez `'stdin'` ou, mieux encore,
`'secure'`.

### `'askpass'` {#askpass}

Utilise le même script askpass privé et aléatoire ainsi que le même chemin de
nettoyage que `'secure'`.

### Aucun `password` défini {#no-password-set}

Si `sudo.enabled` vaut `true` mais qu'aucun `password` n'est fourni, la commande
s'exécute simplement en `sudo sh -c '<command>'` sans aucune transmission de mot
de passe. Cela ne réussit que si le compte dispose de droits sudo `NOPASSWD`
sur la cible, car il n'y a pas de terminal interactif sur un canal SSH exec pour
que `sudo` puisse demander le mot de passe.

## Exécuter en tant qu'utilisateur spécifique {#running-as-a-specific-user}

```typescript
await $.ssh({
  host: 'db.example.com', username: 'deploy',
  sudo: { enabled: true, user: 'postgres', password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' },
})`psql --version`;
```

produit `sudo -u postgres sh -c '<command>'`. Le nom d'utilisateur est validé
contre `[A-Za-z0-9._][A-Za-z0-9._-]*` (32 caractères maximum) avant d'atteindre
la ligne de commande distante — une valeur comme `root; rm -rf /` est rejetée
d'emblée plutôt que d'être mise entre guillemets et d'échouer silencieusement.

## Définir une valeur par défaut pour chaque commande {#setting-a-default-for-every-command}

Pour éviter de répéter `sudo` à chaque appel, configurez-le une fois pour toutes
sur l'adaptateur plutôt que par commande :

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    ssh: {
      sudo: { enabled: false, method: 'secure-askpass' }, // per-command sudo.enabled still overrides this
    },
  },
});
```

À ce niveau de configuration de l'adaptateur, le champ s'appelle `method` (et
non `passwordMethod`), et accepte en plus `'secure-askpass'` comme alias de
`'secure'` — les deux empruntent le même chemin de code décrit ci-dessus. Le type
`sudo.passwordMethod` par commande n'expose que `'secure'`.

## `SecurePasswordHandler` {#securepasswordhandler}

`SecurePasswordHandler` (`packages/core/src/adapters/ssh/secure-password.ts`)
est un conteneur d'identifiants générique en mémoire : il chiffre en
AES-256-GCM les valeurs que vous lui confiez, peut écrire un script askpass
*local*, et met à zéro ses tampons lors de `dispose()`. Ce n'est **pas** lui
qui construit le script askpass distant pour la méthode sudo SSH `'secure'`
décrite ci-dessus — cette méthode construit son script directement sur l'hôte
distant via un heredoc shell. `sudo.secureHandler` accepte une instance de
`SecurePasswordHandler` pour compatibilité ascendante future, mais en fournir
une n'a actuellement aucun effet sur le comportement sudo SSH.

Son API réelle et fonctionnelle :

```typescript
import { SecurePasswordHandler } from '@xec-sh/core';

const handler = new SecurePasswordHandler();
handler.storePassword('id', 'secret');
const value = handler.retrievePassword('id'); // 'secret'
await handler.cleanup(); // wipes memory and any local temp files it created
```

Également disponibles : les méthodes statiques
`SecurePasswordHandler.maskPassword(command, password)` pour expurger un mot
de passe d'une chaîne avant sa journalisation, ainsi que les assistants
statiques `generatePassword(length?)` / `validatePassword(password)`. Il n'y a
ni `getPassword(service)`, ni `promptPassword()`, ni intégration de trousseau de
clés — il ne lit pas depuis une session interactive et n'affiche pas d'invite.

## Considérations de sécurité {#security-considerations}

1. Exposition dans la liste des processus : `'stdin'`/`'echo'` exposent brièvement le mot de passe à quiconque peut lire la table des processus distante pendant le tube ; `'secure'` ne le fait pas.
2. Historique du shell : aucune de ces méthodes n'écrit le mot de passe dans le fichier d'historique du shell distant, car il est transmis par tube ou lu depuis un script plutôt que passé en argument de commande.
3. Nettoyage : `'secure'` supprime son script temporaire de manière inconditionnelle, y compris lorsque la commande encapsulée échoue.
4. Préférez des clés SSH associées à des entrées sudoers `NOPASSWD` pour les scénarios entièrement automatisés plutôt que de transmettre un mot de passe sudo.

## Dépannage {#troubleshooting}

- **« sudo: no askpass program specified »** — vérifiez que le compte distant peut créer et exécuter son script askpass temporaire privé.
- **La commande semble réussir mais n'a rien fait** — vérifiez que la commande ne commence pas elle-même par `sudo` ; encapsuler une commande déjà préfixée par `sudo` exécute `sudo sh -c 'sudo …'`, ce qui fonctionne généralement encore mais ne correspond pas à l'effet voulu et double le chemin d'invite du mot de passe.
- **Fonctionne en interactif via `ssh` mais échoue via Xec** — les commandes sudo s'exécutent ici sur un canal exec non interactif ; tout ce qui dépend d'un TTY (invite de mot de passe interactive, politiques `sudo` en exigeant un) requiert `passwordMethod: 'secure'` ou une entrée `NOPASSWD`, et non un simple mot de passe.

## Voir aussi {#see-also}

- [Vue d'ensemble SSH](./overview.md) - le champ `sudo` dans son contexte
- [Authentification](./authentication.md) - identifiants au niveau de la connexion (une préoccupation distincte du mot de passe sudo)
- [Configuration de connexion](./connection-config.md) - configuration globale de l'adaptateur via `configure()`
