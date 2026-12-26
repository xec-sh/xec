---
sidebar_position: 1
sidebar_label: "Vue d'ensemble"
title: "@xec-sh/ops — Bibliothèque d'opérations DevOps"
description: "Déploiements, pipelines, workflows, contrôles de santé, découverte — le tout en tant que bibliothèque"
slug: "/fr/docs/ops"
locale: "fr"
canonicalId: "ops/index"
canonicalSha256: "2e91a933f5aad7e8"
---

# @xec-sh/ops {#xec-shops}

Utilisez Ops directement dans un programme Node.js ou importez les mêmes fonctions dans une [commande de projet Xec](../guides/automation/workflow-design.md). Placez les entrées du projet chez l'appelant et partagez l'implémentation entre les dépôts.

## Installation {#installation}

Configurez le [registre du projet](../introduction/installation.md#project-installation) pour pnpm 12.

```bash
pnpm add --save-exact @xec-sh/ops@0.13.10
```

## Modules {#modules}

| Module | Rôle | Point d'entrée |
|--------|---------|-----------|
| [Déploiement](./deploy) | Déploiement avec stratégies et retour arrière | `Deployer` |
| [Pipeline](./pipeline) | Pipeline CI/CD avec builds matriciels | `Pipeline` |
| [Workflow](./workflow) | Orchestration de tâches basée sur un graphe orienté acyclique (DAG) | `Workflow` |
| [Santé](./health) | Contrôles de santé HTTP/TCP/commande | `HealthChecker` |
| [Découverte](./discovery) | Découverte d'infrastructure Docker/K8s/SSH | `Discovery` |
| [Publication](./release) | Préparer des paquets immuables et réconcilier la publication | `@xec-sh/ops/release` |
| [Site](../guides/automation/workflow-design.md) | Vérifier un site compilé par rapport à un contrat de routes | `@xec-sh/ops/site` |
| [Audit de dépendances](#design-principles) | Vérifier chaque document de fichier de verrouillage pnpm dans OSV | `@xec-sh/ops/audit` |
| [Nouvelles tentatives](./retry) | Politiques de nouvelles tentatives avec temporisation exponentielle | `RetryPolicy` |
| [Configuration](./config) | Gestion de la configuration | `ConfigurationManager` |
| [Secrets](./secrets) | Stockage chiffré des secrets | `SecretManager` |

## Exemple rapide {#quick-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

// Read-only checks on the current machine; each step owns its executable.
const result = await Pipeline.create('toolchain')
  .step('node', { run: 'node --version' })
  .step('git', { run: 'git --version' })
  .run();

if (!result.success) throw new Error('Toolchain check failed');
console.log(result.summary);
```

Pour les opérations distantes, liez explicitement un exécuteur SSH, Docker ou Kubernetes. Les noms des cibles de déploiement sont des étiquettes ; ils ne transforment pas un exécuteur local en une connexion distante. Consultez la [liaison des cibles de déploiement](./deploy.md).

## Réutiliser les opérations du projet {#design-principles}

Utilisez une [tâche](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline) pour une séquence fixe. Lorsque plusieurs dépôts ont besoin de la même validation, appelez son API publique depuis une commande de projet. Par exemple, cette vérification en ligne lit le fichier de verrouillage pnpm commité depuis le répertoire de travail.

```typescript
import { readFile } from 'node:fs/promises';
import { auditPnpmLock } from '@xec-sh/ops/audit';

const lock = await readFile('pnpm-lock.yaml', 'utf8');
const count = await auditPnpmLock(lock);
console.log('Checked ' + count + ' locked package versions');
```

L'audit inclut le gestionnaire de paquets et les paquets de plateforme, même lorsque la machine courante ne les a pas installés. Il envoie les noms et versions de paquets à OSV. Vérifiez que cela est autorisé pour les noms de paquets privés. Des vulnérabilités détectées, une réponse incomplète ou une erreur réseau font échouer l'opération. Dans le dépôt Xec, `pnpm exec xec verify --audit` exécute cette vérification.

L'[exemple de site](../guides/automation/workflow-design.md) vérifie le HTML généré hors ligne. Pour une publication d'espace de travail pnpm, déclarez le workflow et la politique d'archivage une seule fois avec [`workspaceRelease`](./release.md#use-the-library-in-another-workspace) depuis `@xec-sh/cli/release`. Son implémentation utilise les mêmes API de publication Ops.

## Caches de build locaux partagés {#shared-local-build-caches}

`withKernelFileLock` sérialise les processus utilisant le même fichier de verrouillage local. Il prend en charge macOS avec `lockf` et Linux avec `flock`. Les autres plateformes reçoivent une erreur explicite.

```typescript
import { mkdir } from 'node:fs/promises';
import { $ } from '@xec-sh/core';
import { withKernelFileLock } from '@xec-sh/ops/utils/file-lock';

await mkdir('.build-cache', { recursive: true, mode: 0o700 });
await withKernelFileLock('.build-cache/runtime.lock', async () => {
  await $`pnpm run build`;
}, 30);
```

Le répertoire parent doit appartenir à l'utilisateur courant et disposer de permissions privées. Les liens symboliques, les fichiers de verrouillage liés en dur et les fichiers accessibles en écriture par d'autres utilisateurs sont rejetés. Le délai maximal d'acquisition est fourni en secondes. Zéro demande une tentative immédiate.

Le descripteur de fichier ouvert maintient le verrou jusqu'au règlement de la fonction de rappel. La terminaison du processus le libère dans le noyau. Conservez le fichier de verrouillage en place entre les opérations afin que chaque participant acquière le même inode. Le résultat et l'échec de la fonction de rappel se propagent à l'appelant.


## Utilitaires de script {#script-utilities}

Les scripts Xec reçoivent les mêmes utilitaires exposés par `@xec-sh/ops`.

```typescript
import { which, ps, parseArgs } from '@xec-sh/ops';

const executable = await which('node');
const processes = await ps();
const args = parseArgs(['--format=json', '--verbose', '--', '-literal']);
console.log({ executable, count: processes.length, args });
```

À partir de la version 0.12.0, `which` est asynchrone. Il utilise le moteur d'exécution partagé et ne renvoie `null` qu'en cas d'absence confirmée. Les échecs d'exécution et de transport sont propagés. `ps` signale également les erreurs de commande et d'analyse à son appelant.

`parseArgs` préserve les arguments positionnels dans `_`, les valeurs contenant `=`, les valeurs numériques négatives et les arguments après `--`. Son dictionnaire n'a pas de prototype d'objet. Le nom d'option `_` est réservé aux arguments positionnels. Pour un schéma d'options déclaré et des groupes d'options courtes, utilisez `util.parseArgs` de Node.
