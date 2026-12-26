---
sidebar_position: 3
title: "Bonnes pratiques de sécurité"
description: "Utiliser les identifiants Xec, les limites de commande et les cibles distantes vérifiées"
slug: "/fr/docs/guides/advanced/security"
locale: "fr"
canonicalId: "guides/advanced/security"
canonicalSha256: "956bb70462a56e66"
---

# Bonnes pratiques de sécurité {#security-best-practices}

## Problème {#problem}

L'automatisation dispose des privilèges du compte qui l'exécute. Liez chaque commande à une cible prévue, validez les entrées de l'application et limitez les identifiants à l'opération qui en a besoin.

## Prérequis {#prerequisites}

- La CLI Xec et ses paquets publics
- Un compte disposant des permissions requises par l'opération
- Des identités d'hôtes SSH vérifiées de manière indépendante pour les cibles distantes
- Un fournisseur d'identifiants configuré pour l'environnement

## Solution {#solution}

### Diagnostics des commandes {#command-diagnostics}

Xec masque les formes d'identifiants reconnues dans les erreurs de commande, les sorties capturées et les événements. Enregistrez les secrets d'exécution avant qu'ils ne puissent apparaître dans une commande ou sa sortie. Utilisez le gestionnaire de secrets existant pour récupérer la valeur.

```typescript
import { registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
const password = await secrets.getRequired('service-password');
if (!registerSecret(password)) throw new Error('Secret is too short to register');
```

Le fournisseur d'environnement par défaut lit `SECRET_SERVICE_PASSWORD` pour cette clé. La rédaction des diagnostics couvre la valeur enregistrée. Restreignez séparément l'accès à la mémoire du processus, aux variables d'environnement et aux programmes externes.

### Étape 1 : Gestion sécurisée des identifiants {#step-1-secure-credential-management}

`SecretManager` fournit le contrat de fournisseur partagé. Les types de fournisseurs implémentés sont `env`, `local` et `git`. Configurez-en un explicitement et laissez un identifiant manquant échouer avant le démarrage d'une opération. Le fournisseur d'environnement stocke les valeurs pour le processus courant. Sa source peut être un coffre de secrets CI ou l'environnement d'identifiants approuvé par l'opérateur.

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
const token = await secrets.getRequired('registry-token');
if (!registerSecret(token)) throw new Error('Registry token is too short to register');

await $.exec('docker', {
  args: ['login', 'registry.example.com', '--username', 'automation', '--password-stdin'],
  shell: false,
  stdin: token,
  timeout: '30s',
});
```

Ici, le jeton parvient à Docker via l'entrée standard. Limitez le compte du registre aux dépôts et aux opérations dont il a besoin. Le stockage des fournisseurs `local` et `git` possède ses propres exigences en matière de clés et d'accès. [Configuration des fournisseurs de secrets](../../ops/secrets.md)

### Étape 2 : Validation et assainissement des entrées {#step-2-input-validation-and-sanitization}

Sélectionnez les commandes parmi des opérations appartenant à l'application. Passez les entrées comme arguments et utilisez le terminateur d'options de l'exécutable lorsqu'il est pris en charge. `shell: false` préserve le vecteur d'arguments local.

```typescript
import { $ } from '@xec-sh/core';

const branch = process.argv[2];
if (!branch || !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(branch)) {
  throw new Error('Provide a branch name');
}
await $.exec('git', { args: ['check-ref-format', '--branch', branch], shell: false });
await $.exec('git', { args: ['show', '--stat', '--end-of-options', branch], shell: false });
```

Pour les commandes shell, l'interpolation par gabarit échappe les valeurs pour le shell cible. Le script reste propriétaire de la syntaxe shell et du nom de l'exécutable.

```typescript
import { $ } from '@xec-sh/core';

const fileName = process.argv[2];
if (!fileName) throw new Error('Provide a file name');
await $`ls -ld -- ${fileName}`;
```

Pour un accès aux fichiers limité à un répertoire, résolvez le chemin réel et vérifiez son confinement. La lecture suivante exige que le répertoire et ses parents appartiennent à un compte de confiance afin qu'un autre acteur ne puisse pas remplacer des chemins après la vérification.

```typescript
import { realpath, readFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';

const root = await realpath('./reports');
const requested = process.argv[2];
if (!requested) throw new Error('Provide a report path');
const file = await realpath(resolve(root, requested));
const inside = relative(root, file);
if (!inside || isAbsolute(inside) || inside === '..' || inside.startsWith(`..${sep}`)) {
  throw new Error('Report must be inside the configured directory');
}
const content = await readFile(file, 'utf8');
console.log(content);
```

Les délais d'expiration des commandes et les limites de sortie bornent l'utilisation des ressources. Ils opèrent dans les limites des permissions du processus. Utilisez un bac à sable du système d'exploitation, une politique de conteneur ou un compte dédié lors de l'exécution de programmes non fiables.

### Étape 3 : Connexions SSH et distantes sécurisées {#step-3-secure-ssh-and-remote-connections}

Utilisez un fichier `known_hosts` rempli à partir d'une identité vérifiée de manière indépendante. Le mode strict de Xec rejette les clés inconnues ou modifiées.

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $, dispose } from '@xec-sh/core';

const server = $.ssh({
  host: 'deploy.example.com',
  username: 'deploy',
  privateKeyPath: join(homedir(), '.ssh', 'deploy_ed25519'),
  knownHostsPath: join(homedir(), '.ssh', 'known_hosts'),
  hostKeyChecking: 'strict',
});

try {
  console.log(await server`id -un`.timeout('10s').text());
} finally {
  await dispose();
}
```

Un changement de clé d'hôte nécessite une vérification via le canal d'administration de confiance du serveur. `ssh-keyscan` peut collecter une clé candidate, mais accepter sa sortie sans vérification indépendante reviendrait à faire confiance au chemin réseau testé. Utilisez une clé de déploiement dédiée et restreignez les privilèges du compte distant.

### Étape 4 : Opérations sécurisées sur les fichiers {#step-4-secure-file-operations}

Créez les identifiants temporaires à l'intérieur d'un répertoire privé, utilisez une création exclusive et attendez (`await`) le nettoyage. Cet exemple écrit un identifiant synthétique uniquement dans son propre nouveau répertoire.

```typescript
import { chmod, mkdtemp, open, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = await mkdtemp(join(tmpdir(), 'xec-private-'));
try {
  await chmod(directory, 0o700);
  const file = await open(join(directory, 'credential.txt'), 'wx', 0o600);
  try {
    await file.writeFile('synthetic-example-credential', 'utf8');
    await file.sync();
  } finally {
    await file.close();
  }
} finally {
  await rm(directory, { recursive: true });
}
```

Les permissions affichées s'appliquent aux systèmes de fichiers POSIX. Configurez des ACL équivalentes sous Windows. La suppression d'un fichier libère son entrée de répertoire. Le chiffrement au repos et les politiques de cycle de vie des clés assurent la protection des copies conservées par les instantanés, les sauvegardes et les périphériques de stockage.

### Étape 5 : Journalisation d'audit et surveillance {#step-5-audit-logging-and-monitoring}

Abonnez-vous aux événements du moteur et enregistrez un petit schéma explicite. Core masque les événements de commande. Le contexte ajouté par l'application doit contenir des identifiants et des résultats plutôt que des secrets ou des environnements entiers.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ defaultTimeout: '10s' });
engine.on('command:start', event => {
  console.log(JSON.stringify({
    event: 'command:start',
    at: event.timestamp,
    adapter: event.adapter,
    command: event.command,
  }));
});
engine.on('command:complete', event => {
  console.log(JSON.stringify({
    event: 'command:complete',
    at: event.timestamp,
    duration: event.duration,
    exitCode: event.exitCode,
  }));
});
engine.on('command:error', event => {
  console.error(JSON.stringify({ event: 'command:error', at: event.timestamp, error: event.error }));
});

try {
  await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
} finally {
  await engine.dispose();
}
```

Transférez ces enregistrements vers le service de journalisation de l'environnement et configurez sa rétention, ses contrôles d'accès et la surveillance de l'acheminement.

## Bonnes pratiques {#best-practices}

- Épinglez la cible distante, l'identité de l'hôte et l'artefact de déploiement.
- Conservez les valeurs secrètes dans le fournisseur partagé et le flux de rédaction.
- Attribuez à l'automatisation des identifiants dédiés avec la portée requise.
- Utilisez l'entrée standard pour les identifiants lorsque le programme cible le prend en charge.
- Validez les chemins et les noms d'opérations avant qu'une commande ne puisse modifier l'état.
- Attendez la fin du processus et vérifiez l'état résultant de l'application.

## Pièges courants {#common-pitfalls}

Une liste de blocage de commandes laisse d'autres syntaxes et exécutables disponibles. Définissez l'opération autorisée et validez ses arguments. Pour du code arbitraire, appliquez l'isolation au niveau du système d'exploitation ou de la frontière du conteneur.

Un délai d'expiration de transport peut laisser inconnu le résultat d'une mutation distante. Inspectez l'état durable de l'application avant de décider d'un réessai. [Gestion des erreurs](./error-handling.md)

## Dépannage {#troubleshooting}

### Problème : Erreurs de permission refusée {#issue-permission-denied-errors}

Inspectez le compte prévu et les permissions des fichiers avant de les modifier.

```bash
id
ls -ld ~/.ssh
ls -l ~/.ssh/deploy_ed25519
```

Pour une clé de déploiement POSIX dédiée, les permissions habituelles sont `0700` sur `.ssh` et `0600` sur la clé privée. Ajustez uniquement les fichiers concernés.

### Problème : Échec de l'authentification par clé SSH {#issue-ssh-key-authentication-failing}

Vérifiez le chemin de la clé, le nom d'utilisateur distant et l'entrée d'hôte vérifiée. Utilisez le même compte et la même clé dans la politique d'accès du serveur.

```bash
ssh-keygen -F deploy.example.com -f ~/.ssh/known_hosts
ssh -o StrictHostKeyChecking=yes -i ~/.ssh/deploy_ed25519 deploy@deploy.example.com id -un
```

### Problème : Secret introuvable {#issue-secret-not-found}

Testez la présence sans afficher la valeur.

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
console.log(await secrets.has('registry-token') ? 'Credential configured' : 'Credential missing');
```

Ce fournisseur utilise `SECRET_REGISTRY_TOKEN`. Inspectez la configuration du fournisseur lorsque l'identifiant a été stocké sous un autre préfixe ou fournisseur.

### Problème : Journal d'audit trop volumineux {#issue-audit-log-growing-too-large}

Configurez la rotation et la rétention dans le collecteur de journaux. Vérifiez l'acheminement avant de retirer les enregistrements locaux et conservez ceux qui sont nécessaires à la récupération des déploiements.

## Guides connexes {#related-guides}

- [Fournisseurs de secrets](../../ops/secrets.md)
- [Gestion des erreurs](./error-handling.md)
- [Gestion des serveurs](../infrastructure/server-management.md)
