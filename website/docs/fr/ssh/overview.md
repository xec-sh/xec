---
title: "Bibliothèque SSH"
description: "Utiliser @xec-sh/ssh pour les connexions typées, canaux, SFTP et redirections, indépendamment de l'exécution de commandes Xec."
slug: "/fr/docs/ssh/overview"
locale: "fr"
canonicalId: "ssh/overview"
canonicalSha256: "0acf72fb7148b98e"
---

# Bibliothèque SSH {#ssh-library}

`@xec-sh/ssh` est la couche de connexion et de protocole utilisée par Xec Core.
Utilisez-la lorsque vous construisez un terminal, un gestionnaire de fichiers,
un service de transfert ou toute autre application devant gérer directement des
canaux SSH. Utilisez les [cibles SSH](../targets/ssh/overview.md) pour
l'automatisation de commandes : Core ajoute l'échappement des arguments, les
répertoires de travail, les variables d'environnement, la politique sudo et des
résultats d'exécution unifiés.

**Disponibilité :** `@xec-sh/ssh` est publié à partir de Xec 0.13.0. Épinglez
cette version ou une version ultérieure lorsque vous suivez ce guide. Xec
0.12.0 ne contient pas le paquet SSH.

## Commencer avec une connexion {#start-with-one-connection}

L'exemple suivant utilise un agent dont le socket est déjà configuré.
Provisionnez d'abord une clé de serveur vérifiée indépendamment dans
`~/.ssh/known_hosts`.

```typescript
import { SSHClient } from '@xec-sh/ssh';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const ssh = await new SSHClient().connect({
  host: 'build.example.net',
  username: 'builder',
  agent,
  hostKeyChecking: 'strict',
  readyTimeout: 10_000,
});

try {
  const result = await ssh.exec('uname -s', {
    signal: AbortSignal.timeout(10_000),
    maxBuffer: 64 * 1024,
  });
  if (result.code !== 0) throw new Error('The remote command did not exit successfully');
  process.stdout.write(result.stdout);
} finally {
  ssh.dispose();
}
```

`exec` accepte une chaîne de commande complète interprétée par le serveur
distant. Il n'échappe pas le texte arbitraire inséré dans cette chaîne.
Préférez les gabarits étiquetés de Core pour les arguments dynamiques. La sortie
retournée préserve les espaces. Un code de sortie distant non nul est un
résultat ; la perte de l'accusé d'achèvement rejette avec une erreur explicite
d'issue inconnue.

## Choisir l'API propriétaire {#choose-the-owning-api}

| Besoin | Point d'entrée public |
| --- | --- |
| Exécuter des commandes avec des arguments protégés et des résultats unifiés | `$` de `@xec-sh/core` |
| Gérer une connexion et ses canaux | `SSHClient` de `@xec-sh/ssh` |
| Partager des connexions authentifiées à capacité bornée | `SSHConnectionPool` |
| Vérifier des clés sans se connecter | `SSHKeyValidator` |
| Inspecter ou maintenir la confiance explicite des hôtes | `KnownHostsVerifier` et `sshHostFingerprint` |
| Implémenter une signature contrôlée par l'application | `SSHAgent` |
| Orchestrer le déploiement et les workflows récupérables | `@xec-sh/ops` |

Le paquet gère l'authentification, la confiance d'hôte, le multiplexage, les
limites de canaux, SFTP, la redirection et le nettoyage du transport. Core
consomme cette implémentation plutôt que de maintenir un second pool ou
enveloppeur de protocole. Les composants internes du protocole n'ont aucun
export public de paquet.

## Contrat d'exécution {#runtime-contract}

La version minimale de Node.js est la 20.19.0. L'implémentation utilise ESM et
les API standard `node:crypto`, `node:net`, `node:fs` et `node:stream`. Elle ne
contient aucun module complémentaire C++, aucune dépendance NAN, aucun
chiffrement WASM ni compilation à l'installation.

Bun et Deno utilisent leurs API de compatibilité Node et nécessitent une
qualification d'interopérabilité pour la version consommée. La disponibilité des
algorithmes est détectée à partir des capacités réelles de l'environnement
d'exécution, et non déduite d'un numéro de version. Une capacité manquante
retire cet algorithme de la négociation ; elle ne sélectionne pas un substitut
plus faible.

Il s'agit d'une bibliothèque cliente. Elle n'expose pas de serveur SSH, ne
reproduit pas l'interpréteur de fichiers de configuration d'OpenSSH et
n'implémente pas de transport SSH pour navigateur. Les tests privés
d'implémentation ne constituent pas une certification de chaque système
d'exploitation ou serveur.

## Voir aussi {#see-also}

- [Connexions et défaillances](./connections.md)
- [Canaux et fichiers](./channels-and-files.md)
- [Confiance et cryptographie](./security.md)
- [Comparaison et migration depuis ssh2](./comparison.md)
