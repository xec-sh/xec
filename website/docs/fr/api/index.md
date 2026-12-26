---
title: "Référence API"
description: "Référence complète des API des paquets cœur et CLI de Xec"
slug: "/fr/docs/api"
locale: "fr"
canonicalId: "api/index"
canonicalSha256: "1abd7afa1e787d4b"
---

# Référence API {#api-reference}

## Vue d'ensemble {#overview}

Référence API complète de l'écosystème Xec, incluant le moteur d'exécution principal (`@xec-sh/core`) et les paquets CLI (`@xec-sh/cli`).

## Structure des paquets {#package-structure}

### @xec-sh/core {#xec-shcore}
Le moteur d'exécution principal offrant une exécution universelle de commandes dans tous les environnements.

- [API du moteur d'exécution](./execution-engine.md) - Interface d'exécution principale
- [API Process Promise](./process-promise.md) - Résultats d'exécution de commandes
- [Référence des types](./types.md) - Définitions de types TypeScript

### @xec-sh/ssh {#xec-shssh}
Protocole SSH, confiance des clés d'hôte, connexions, canaux, SFTP et tunnels. Le cœur utilise ce paquet pour son adaptateur SSH ; importez-le directement lorsque vous avez besoin d'une connexion ou d'un canal plutôt que d'une orchestration de commandes.

- [Présentation SSH](../ssh/overview.md) - possession des connexions et exemples
- [Sécurité](../ssh/security.md) - confiance, cryptographie et limites
- [Comparaison avec ssh2](../ssh/comparison.md) - portée et différences d'API

### @xec-sh/ops {#xec-shops}
La bibliothèque d'opérations dont la CLI est une fine surcouche — déploiements, pipelines, workflows, contrôles d'intégrité, découverte de cibles et secrets.

- [Opérations](../ops/index.md) - vue d'ensemble et points d'entrée
- [Déploiement](../ops/deploy.md), [Pipeline](../ops/pipeline.md), [Workflow](../ops/workflow.md)
- [Santé](../ops/health.md), [Découverte](../ops/discovery.md), [Secrets](../ops/secrets.md)

### @xec-sh/cli {#xec-shcli}
L'interface en ligne de commande pour Xec.

- [Système de commandes](../commands/overview.md) - Vue d'ensemble du système de commandes
- [Référence CLI](../commands/cli-reference.md) - Référence complète de la CLI
- [Configuration](../configuration/overview.md) - Gestion de la configuration

### @xec-sh/loader {#xec-shloader}
Chargement de scripts : la transformation TypeScript, le résolveur de modules, la boucle REPL et le mode surveillance. Utilisé via `xec run` ; également importable directement.

- [Premier script](../scripting/basics/first-script.md) - exécution de scripts
- [Configuration TypeScript](../scripting/basics/typescript-setup.md) - types pour les variables globales

### @xec-sh/kit {#xec-shkit}
Interface terminal : invites interactives, indicateurs de chargement, tableaux, barres de progression et couleurs. Disponible dans les scripts via la variable globale `kit`.

- [Kit](../kit/index.md) - composants et utilisation

### @xec-sh/testing {#xec-shtesting}
Utilitaires de test — gestion de fixtures Docker, clusters kind, assistants SSH. Aucune dépendance à l'exécution ; utilisé uniquement par les suites de tests.

Consultez [Architecture](../introduction/architecture.md) pour voir comment ces paquets dépendent les uns des autres.

## Exportations principales {#core-exports}

### Fonction principale (`$`) {#main-function-}

```typescript
import { $ } from '@xec-sh/core';

// Template literal syntax
const result = await $`ls -la`;

// With target — string shorthands
const sshResult = await $.ssh('deploy@host:2222')`uptime`;
const k8sResult = await $.k8s('prod/api-pod:sidecar')`ls /app`;
const dockerResult = await $.docker('my-app')`ps aux`;

// With target — full options
const dockerResult2 = await $.docker({ container: 'my-app' })`ps aux`;
```

`$.ssh()` accepte soit une chaîne `[user@]host[:port]`, soit un objet d'options (`Omit<SSHAdapterOptions, 'type'>`). `$.k8s()` accepte soit une chaîne `[namespace/]pod[:container]`, soit un objet d'options (`Omit<KubernetesAdapterOptions, 'type'>`). `$.docker()` accepte une chaîne de nom de conteneur, un objet d'options ou aucun argument, ce qui renvoie l'API Docker fluide plutôt qu'un moteur lié à une cible.

### Exécution programmatique {#programmatic-execution}

`$.run` et `$.raw` sont des littéraux de gabarit étiquetés. Les appeler comme des fonctions ordinaires (`$.run('echo hello')`) est rejeté avant l'exécution. Utilisez `$.exec()` pour du texte de commande de confiance et un objet `Command` pour des arguments exécutables explicites.

```typescript
import { $ } from '@xec-sh/core';

// Full control via a Command object
const result = await $.execute({
  command: 'npm install',
  cwd: '/project',
  timeout: 60000,
});

// Command already assembled in a variable
const cmd = 'echo hello';
await $.exec(cmd);

// Interpolated values represent arguments
const message = 'hello; this remains one argument';
await $`printf '%s\n' ${message}`;
```

### Définitions de types {#type-definitions}

```typescript
import type {
  ProcessPromise,
  ExecutionResult,
  Command,
  AdapterType,
  SSHAdapterOptions,
  DockerAdapterOptions,
  KubernetesAdapterOptions,
  CallableExecutionEngine,
  SSHExecutionContext,
  K8sExecutionContext,
  K8sPod,
  DockerOptions,
  RetryOptions,
  PipeTarget,
} from '@xec-sh/core';
```

## Référence rapide {#quick-reference}

### Méthodes d'exécution {#execution-methods}

| Méthode | Description | Retour |
|--------|-------------|---------|
| `` $`command` `` | Exécution par littéral de gabarit | `ProcessPromise` |
| `$.execute(command)` | Exécuter un objet `Command` | `Promise<ExecutionResult>` |
| `$.ssh(target)` | Contexte d'exécution SSH (raccourci chaîne ou options) | `SSHExecutionContext` |
| `$.docker(container)` | Contexte d'exécution Docker (nom de conteneur ou objet d'options) | `ExecutionEngine` |
| `$.docker()` | API Docker fluide | `DockerFluentAPI` |
| `$.k8s(target?)` | Contexte d'exécution Kubernetes (raccourci chaîne, options ou vide) | `K8sExecutionContext` |
| `$.local()` | Contexte d'exécution local | `ExecutionEngine` |
| `$.with(config)` | Moteur dérivé avec configuration fusionnée | `ExecutionEngine` |

### Méthodes de ProcessPromise {#processpromise-methods}

| Méthode | Description | Retour |
|--------|-------------|---------|
| `.pipe(target)` | Rediriger la sortie vers une commande, un flux ou une fonction | `ProcessPromise` |
| `.nothrow()` | Ne pas lever d'exception en cas de code de sortie non nul | `ProcessPromise` |
| `.quiet()` | Supprimer la sortie | `ProcessPromise` |
| `.timeout(ms, signal?)` | Définir un délai d'expiration | `ProcessPromise` |
| `.signal(abortSignal)` | Attacher un `AbortSignal` | `ProcessPromise` |
| `.cwd(path)` | Définir le répertoire de travail | `ProcessPromise` |
| `.env(vars)` | Définir l'environnement | `ProcessPromise` |
| `.shell(shell)` | Sélectionner le shell (chaîne ou booléen) | `ProcessPromise` |
| `.interactive()` | Hériter des flux stdio pour les commandes interactives | `ProcessPromise` |
| `.stdout(stream)` / `.stderr(stream)` | Rediriger les flux de sortie | `ProcessPromise` |
| `.cache(options?)` | Mettre le résultat en cache | `ProcessPromise` |
| `.kill(signal?)` | Terminer le processus | `void` |
| `.text()` | Obtenir la sortie texte rognée | `Promise<string>` |
| `.json()` | Analyser la sortie JSON | `Promise<T>` |
| `.lines()` | Obtenir les lignes de sortie | `Promise<string[]>` |
| `.buffer()` | Obtenir la sortie sous forme de `Buffer`, réencodée depuis le texte | `Promise<Buffer>` |

`stdin` est une propriété (`NodeJS.WritableStream`), pas une méthode. Un `ProcessPromise` est également itérable de manière asynchrone, diffusant les lignes au fur et à mesure de leur arrivée plutôt que d'attendre la fin de la commande : `for await (const line of $`cmd`)`. `ProcessPromise.buffer()` réencode la chaîne `stdout` déjà décodée, il n'est donc pas sûr pour les sorties binaires ; appelez plutôt `.buffer()` sur le `ExecutionResult` attendu (`(await $`cmd`).buffer()`) pour obtenir les octets exacts écrits par la commande.

### Types d'options d'adaptateur {#adapter-option-types}

```typescript
// SSH (programmatic API uses `username`; YAML target config uses `user`)
interface SSHAdapterOptions {
  type: 'ssh';
  host: string;
  username: string;
  port?: number;
  privateKey?: string | Buffer;
  passphrase?: string;
  password?: string;
  sudo?: {
    enabled: boolean;
    password?: string;
    user?: string;
    passwordMethod?: 'stdin' | 'askpass' | 'echo' | 'secure';
  };
}

// Docker
interface DockerAdapterOptions {
  type: 'docker';
  container: string;
  user?: string;
  workdir?: string;
  tty?: boolean;
  runMode?: 'exec' | 'run';
  image?: string;
  volumes?: string[];
  autoRemove?: boolean;
}

// Kubernetes
interface KubernetesAdapterOptions {
  type: 'kubernetes';
  pod: string;
  container?: string;
  namespace?: string;
  execFlags?: string[];
  tty?: boolean;
  stdin?: boolean;
}
```

### Objet Command {#command-object}

`$.execute()` prend un objet `Command` :

```typescript
import { $, type Command } from '@xec-sh/core';

const command = {
  command: process.execPath,
  args: ['--version'],
  shell: false,
  cwd: process.cwd(),
  timeout: '10s',
  maxBuffer: 1024 * 1024,
} satisfies Command;
console.log((await $.execute(command)).stdout);
```

## Gestion des erreurs {#error-handling}

### Types d'erreurs {#error-types}

Les classes d'erreur exportées par `@xec-sh/core` :

```typescript
import { $ } from '@xec-sh/core';

import {
  ExecutionError,
  CommandError,
  ConnectionError,
  TimeoutError,
  AdapterError,
  DockerError,
  KubernetesError,
  RetryError,
} from '@xec-sh/core';

try {
  await $`command`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Exit code:', error.exitCode);
    console.log('Stderr:', error.stderr);
  }
}
```

### Cause d'un échec {#why-a-failure-failed}

Chaque `ExecutionError` porte un champ `kind` — une classification stable et lisible par machine — ainsi qu'un indicateur `recoverable`. Basez vos branchements sur ces champs plutôt que sur le texte du message, qui varie selon les versions et les outils.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

import { classifyFailure, isRecoverable, type FailureKind } from '@xec-sh/core';

try {
  await $.docker({ container: 'api' })`./migrate.sh`;
} catch (error) {
  if (error instanceof ExecutionError && error.recoverable) {
    // The daemon went away mid-flight; a fresh connection may succeed.
    console.error('Transport recovery is available:', error.kind);
    // Reconcile the migration outcome before deciding whether to run it again.
  }
}
```

`kind` prend l'une des valeurs suivantes : `command-failed`, `outcome-unknown`, `timeout`, `connection-lost`, `connection-refused`, `authentication`, `not-found`, `permission-denied`, `invalid-usage`, `host-key-mismatch` ou `unknown`. Seuls `connection-lost` et `connection-refused` sont signalés comme `recoverable` — réessayer des identifiants rejetés ou un conteneur manquant ne fait que multiplier l'erreur, et une clé d'hôte qui ne correspond plus à celle enregistrée ne doit jamais être réessayée automatiquement, car le pair peut être un usurpateur.

`classifyFailure(error)` applique les mêmes règles à toute valeur levée, y compris une chaîne stderr brute provenant d'un outil que vous avez exécuté vous-même.

### Modèle Result {#result-pattern}

```typescript
import { $ } from '@xec-sh/core';

// Using nothrow for Result pattern
const result = await $`command`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed:', result.stderr);
}
```

## Utilisation avancée {#advanced-usage}

### Réutilisation des connexions SSH {#ssh-connection-reuse}

L'adaptateur SSH regroupe automatiquement les connexions — des commandes répétées vers le même hôte réutilisent une seule connexion. Il n'y a pas d'objet de pool distinct à gérer :

```typescript
import { $ } from '@xec-sh/core';

const server = $.ssh('deploy@server.example.com');

// All of these share a pooled connection
await server`uptime`;
await server`df -h`;
await server`systemctl status app`;
```

### Traitement de flux {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';

// Stream output line by line
for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Log:', line);
}
```

### Exécution parallèle {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const targets = ['host1', 'host2', 'host3'];

const results = await Promise.all(
  targets.map(host =>
    $.ssh(host)`uptime`.nothrow()
  )
);

results.forEach((result, i) => {
  console.log(`${targets[i]}: ${result.stdout}`);
});
```

`Promise.all` exécute toutes les commandes en même temps. `parallel()` ajoute un plafond de concurrence et classe les commandes en `succeeded` et `failed` selon leur code de sortie, de sorte qu'un échec avec `.nothrow()` atterrit dans `failed` sous forme d'`ExecutionResult` plutôt que de rejeter tout le lot :

```typescript
import { $, parallel } from '@xec-sh/core';

const targets = ['host1', 'host2', 'host3'];
const { succeeded, failed } = await parallel(
  targets.map(host => $.ssh(host)`uptime`.nothrow()),
  { maxConcurrent: 5 }
);
```

## Documentation connexe {#related-documentation}

- [Moteur d'exécution](./execution-engine.md) - API détaillée du moteur
- [Process Promise](./process-promise.md) - API de chaînage de promesses
- [Types](./types.md) - Définitions TypeScript
- [Configuration](../configuration/overview.md) - Système de configuration
- [Commandes](../commands/overview.md) - Référence des commandes
- [Exemples](../scripting/basics/first-script.md) - Exemples d'utilisation
