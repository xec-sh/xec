---
sidebar_position: 2
title: "Authentification SSH"
description: "Configurer les clés, agents, mots de passe et la vérification stricte d'hôte via le contrat de connexion SSH partagé de Xec."
slug: "/fr/docs/targets/ssh/authentication"
locale: "fr"
canonicalId: "targets/ssh/authentication"
canonicalSha256: "58ff14a24982d742"
---

# Authentification SSH {#ssh-authentication}

## Vue d'ensemble {#overview}

L'API publiée 0.13.0 de Xec utilise un seul `SSHConnectionConfig` issu de `@xec-sh/ssh`. Le cœur accepte cette politique de connexion dans `$.ssh(...)`. L'authentification peut utiliser le contenu ou le chemin d'une clé privée, un mot de passe, un agent ou un gestionnaire interactif au clavier. L'authentification de l'hôte est une exigence distincte et utilise par défaut la vérification stricte des hôtes connus (`known_hosts`).

## Authentification par clé privée {#private-key-authentication}

`privateKey` contient la clé, tandis que `privateKeyPath` désigne un fichier. Fournissez l'un de ces deux champs, pas les deux. Les API de système de fichiers ne développent pas `~` ; construisez un chemin absolu relatif au répertoire personnel :

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $ } from '@xec-sh/core';

try {
  await $.ssh({
    host: 'build.example.net',
    username: 'builder',
    privateKeyPath: join(homedir(), '.ssh', 'id_ed25519'),
    passphrase: process.env.SSH_KEY_PASSPHRASE,
    hostKeyChecking: 'strict',
  })`uname -s`;
} finally {
  await $.dispose();
}
```

Les conteneurs OpenSSH et les clés PEM non chiffrées utilisent le même décodeur pour la validation et l'authentification. Le format PEM/PKCS8 chiffré est rejeté avant l'analyse native ; utilisez plutôt une clé OpenSSH chiffrée bornée ou un agent SSH. Les algorithmes pris en charge ainsi que les limites de taille et de charge sont documentés dans [confiance et cryptographie](../../ssh/security.md#keys-and-signing). Les clés PuTTY PPK et les anciennes clés DSA sont rejetées.

### Valider une clé avant utilisation {#validating-a-key-before-use}

Utilisez le paquet SSH lorsqu'un formulaire de paramètres ou un outil de provisionnement nécessite une vérification avant la connexion. La validation n'authentifie pas un hôte et n'autorise pas l'utilisation d'une clé.

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { SSHKeyValidator } from '@xec-sh/ssh';

const keyPath = join(homedir(), '.ssh', 'id_ed25519');
const result = await SSHKeyValidator.validateKeyFile(keyPath);
if (!result.isValid) throw new Error(result.issues.join('; '));

const access = await SSHKeyValidator.checkKeyFilePermissions(keyPath);
if (!access.isSecure) throw new Error(access.issues.join('; '));
```

`validatePrivateKey` et `validatePublicKey` sont asynchrones et décodent de véritables données de clé. `validateSSHOptions` vérifie les paramètres de connexion et la présence d'une méthode d'authentification explicite. L'authentification analyse une clé une seule fois ; le pool ne la réanalyse pas séparément avant de la transmettre au transport.

La vérification des permissions est indépendante de la validation cryptographique. Les vérifications POSIX rejettent les accès de groupe ou d'autres utilisateurs et exigent un fichier régulier lisible par son propriétaire. La protection par ACL sous Windows nécessite une vérification adaptée à la plateforme et est signalée comme non prise en charge par l'assistant POSIX.

## Authentification par mot de passe {#password-authentication}

Exigez l'identifiant avant de construire la cible, et gardez-le hors des arguments de commande et des diagnostics :

```typescript
import { $ } from '@xec-sh/core';

const password = process.env.SSH_PASSWORD;
if (!password) throw new Error('Provide SSH_PASSWORD through the credential provider');
try {
  await $.ssh({
    host: 'build.example.net',
    username: 'builder',
    password,
    hostKeyChecking: 'strict',
  })`uname -s`;
} finally {
  await $.dispose();
}
```

Pour un agent, fournissez son chemin de socket ou une implémentation typée de `SSHAgent`. Le transfert d'agent accorde à l'hôte distant l'accès à sa capacité de signature ; n'activez `agentForward` que pour une cible prévue à cet effet. `authHandler` contrôle une séquence d'authentification explicite ; `tryKeyboard` et `onKeyboardInteractive` gèrent les défis interactifs.

## Vérification des clés d'hôte {#host-key-verification}

| Configuration | Effet |
| --- | --- |
| `hostKeyChecking: 'strict'` | Par défaut : refuser une clé inconnue, modifiée ou révoquée |
| `hostKeyChecking: 'accept-new'` | Enregistrer explicitement une clé inconnue ; refuser les modifications et la révocation |
| `hostKeyChecking: 'off'` | Désactiver explicitement l'authentification de l'hôte |
| `expectedHostFingerprint` | Exiger une empreinte SHA256 vérifiée indépendamment |
| `hostVerifier` | Appliquer un vérificateur booléen/Promise sur clé brute fourni par l'application |

Définissez `knownHostsPath` pour un fichier de confiance explicite ; sinon le client utilise `~/.ssh/known_hosts`. Ne combinez pas une empreinte épinglée et un vérificateur personnalisé. L'option obsolète `hostHash` est rejetée. Les contraintes d'algorithme sont prises en charge mais ne peuvent pas activer d'algorithmes non pris en charge par le runtime ou la politique du paquet.

Un rejet d'authentification ou de clé d'hôte n'est pas réessayé automatiquement. Une clé nouvelle observée via `probeHostKey` reste non fiable tant qu'elle n'a pas été vérifiée indépendamment. Pour la récupération d'écriture à la première utilisation et le comportement de révocation, consultez [confiance d'hôte](../../ssh/security.md#host-trust).

## Bonnes pratiques de sécurité {#security-best-practices}

Provisionnez la confiance d'hôte avant les connexions de production. Conservez les clés privées et mots de passe dans un fournisseur d'identifiants approprié. Préférez un agent ou une clé dotée du minimum de privilèges requis. Évitez de transférer un agent lorsque l'opération distante peut utiliser un identifiant dédié.

La rotation des clés modifie l'identité d'authentification du pool. La confiance d'hôte est revérifiée avant qu'une connexion en cache ne soit à nouveau prêtée, mais les sessions actives ne sont pas révoquées à distance par une modification de fichier. Mettez fin à ces sessions conformément à la politique d'autorisation de l'application.

La connexion SSH et sudo sont des frontières distinctes : la transmission des identifiants sudo est décrite dans [sécurité sudo](./sudo-security.md).

## Documentation connexe {#related-documentation}

- [Bibliothèque SSH](../../ssh/overview.md)
- [Configuration de connexion](./connection-config.md)
- [Shells interactifs et épinglage d'hôte](./interactive-shell.md)
- [Confiance et cryptographie](../../ssh/security.md)
