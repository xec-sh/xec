---
title: "Modèles courants et bonnes pratiques"
description: "Modèles de conception et bonnes pratiques pour l'automatisation avec Xec"
slug: "/fr/docs/patterns"
locale: "fr"
canonicalId: "patterns/index"
canonicalSha256: "137b490295cc5fa4"
---

# Modèles courants et bonnes pratiques {#common-patterns--best-practices}

## Vue d'ensemble {#overview}

Cette section présente les modèles courants, les bonnes pratiques et les
approches de conception pour bâtir une automatisation robuste avec Xec.

## Catégories de modèles {#pattern-categories}

### Modèles d'exécution {#execution-patterns}
- [Gestion des erreurs](../guides/advanced/error-handling.md) - Gestion robuste des erreurs
- [Exécution parallèle](../core/execution-engine/performance/parallel-execution.md) - Exécution concurrente de commandes
- [Modèles asynchrones](../scripting/patterns/async-patterns.md) - Utilisation d'async/await

### Modèles de cibles {#target-patterns}
- [Exécution multi-cibles](../guides/infrastructure/multi-environment.md#running-one-step-against-many-targets) - Exécuter une même étape sur plusieurs hôtes
- [Gestion des échecs de cibles](../guides/infrastructure/multi-environment.md#naming-which-target-failed) - Interpréter les échecs avec rigueur et arrêter un déploiement au plus tôt
- [Pipelines multi-étapes](../guides/infrastructure/multi-environment.md#stages-that-depend-on-each-other) - Étapes dépendantes les unes des autres

### Modèles de données {#data-patterns}
- [Traitement des flux](../scripting/patterns/streaming.md) - Traitement des données en temps réel
- [Opérations sur les fichiers](../core/execution-engine/features/file-operations.md) - Gestion de fichiers multi-environnements
- [Gestion des secrets](../commands/built-in/secrets.md) - Manipulation sécurisée des identifiants

### Modèles de workflow {#workflow-patterns}
- [Chaînage de commandes](../scripting/patterns/chaining.md) - Modèles de chaînage de méthodes
- [Gestion des erreurs](../scripting/patterns/error-handling.md) - Modèles try/catch
- [Automatisation des tâches](../guides/automation/first-automation.md) - Construction de workflows d'automatisation

### Modèles d'intégration {#integration-patterns}
- [Intégration CI/CD](../guides/automation/ci-cd-pipelines.md) - Automatisation de pipelines
- [Opérations sur bases de données](../recipes/development/database-setup.md) - Automatisation de bases de données
- [Orchestration de conteneurs](../guides/infrastructure/container-orchestration.md) - Modèles Docker/K8s
- [Automatisation des déploiements](../guides/automation/deployment.md) - Modèles de déploiement

## Exemples rapides {#quick-examples}

### Modèle de gestion des erreurs {#error-handling-pattern}

```typescript
import { retry } from '@xec-sh/ops';

// Retry a read-only probe. A deployment retry needs its own idempotency contract.
async function probeWithRetry(host: string) {
  return retry(() => $.ssh({ host, username: 'deploy' })
    `curl --fail --silent http://localhost:3000/health`.timeout(5000), {
      maxAttempts: 3,
      initialDelay: 1000
    });
}
```

### Modèle d'exécution parallèle {#parallel-execution-pattern}

```typescript
// Execute commands across multiple targets in parallel
async function healthCheckAll(targets: string[]) {
  const results = await Promise.allSettled(
    targets.map(async target => {
      const result = await $.ssh(target)`
        echo "=== System Health ===" &&
        uptime &&
        df -h / &&
        free -m &&
        systemctl status app
      `.nothrow();

      return {
        target,
        healthy: result.exitCode === 0,
        output: result.stdout,
        error: result.stderr
      };
    })
  );

  // Process results
  const summary = results.map((result, i) => {
    if (result.status === 'fulfilled') {
      return result.value;
    } else {
      return {
        target: targets[i],
        healthy: false,
        error: result.reason
      };
    }
  });

  return summary;
}
```

### Modèle de pipeline {#pipeline-pattern}

```typescript
// Build a data processing pipeline
async function processLogs(logFile: string) {
  const lines = await $`
    cat ${logFile} |
    grep ERROR |
    awk '{print $1, $2, $NF}' |
    sort |
    uniq -c |
    sort -rn |
    head -20
  `.lines();

  return lines.map(line => {
    const [count, date, time, error] = line.trim().split(/\s+/);
    return { count: parseInt(count), date, time, error };
  });
}
```

### Modèle de gestion d'état {#state-management-pattern}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('validate')
  .step('types', { run: 'npm run typecheck' })
  .step('tests', { run: 'npm test', dependsOn: ['types'] })
  .step('build', { run: 'npm run build', dependsOn: ['tests'] })
  .run();
console.log(result.steps.map(({ name, success, duration }) => ({ name, success, duration })));
if (!result.success) throw new Error('Validation failed');
// This result is an in-memory report, not durable deployment or rollback state.
```

### Modèle de traitement de flux {#stream-processing-pattern}

```typescript
import { createInterface } from 'node:readline';
import { createReadStream } from 'node:fs';

async function inspectLogs(file: string) {
  const input = createReadStream(file, { encoding: 'utf8' });
  const lines = createInterface({ input, crlfDelay: Infinity });
  try {
    for await (const line of lines) {
      if (!line.trim()) continue;
      const entry: unknown = JSON.parse(line);
      if (typeof entry !== 'object' || entry === null || !('level' in entry)) {
        throw new Error('Invalid log entry');
      }
      if (entry.level === 'error') console.error(entry);
    }
  } finally {
    lines.close();
    input.destroy();
  }
}
```

## Bonnes pratiques {#best-practices}

### 1. Gestion des erreurs {#1-error-handling}

Traitez les échecs attendus et préservez les erreurs inattendues :

```typescript
// Ordinary execution throws on a nonzero exit; preserve that failure.
try {
  await $`npm run deploy`;
} catch (error) {
  console.error('Deployment failed:', error instanceof Error ? error.message : String(error));
  // Invoke recovery only when its application-specific preconditions are known.
  throw error;
}

// Use nothrow only when the exit code is an expected decision input.
const test = await $`npm test`.nothrow();
if (!test.ok) throw new Error(`Tests exited ${test.exitCode}`);
```

### 2. Gestion des ressources {#2-resource-management}

Nettoyez toujours les ressources :

```typescript
import { ExecutionEngine } from '@xec-sh/core';

// Dispose an engine that this function owns, not a derivative of shared global $.
const engine = new ExecutionEngine();
try {
  await engine.execute({ command: 'node --version' });
} finally {
  await engine.dispose();
}
```

### 3. Configuration des délais d'attente {#3-timeout-configuration}

Définissez des délais d'attente appropriés :

```typescript
import { config } from '@xec-sh/ops';

await config.load();
const timeout = config.get<number>('vars.backupTimeoutMs') ?? 600_000;
if (!Number.isSafeInteger(timeout) || timeout < 1) throw new Error('Invalid backupTimeoutMs');
await $`npm run backup`.timeout(timeout);
```

### 4. Journalisation et surveillance {#4-logging-and-monitoring}

Ajoutez une journalisation complète :

```typescript
const environment = args[0];
if (environment !== 'staging' && environment !== 'production') throw new Error('Select an environment');
const startTime = Date.now();
try {
  await $`npm run ${`deploy:${environment}`}`;
  log.success(`Deployment completed in ${Date.now() - startTime} ms`);
} catch (error) {
  log.error(`Deployment failed after ${Date.now() - startTime} ms`);
  throw error;
}
```

### 5. Gestion de la configuration {#5-configuration-management}

Externalisez la configuration :

```typescript
import { targets } from '@xec-sh/ops';

// Resolve the exact configured target. An absent target is an error.
await targets.exec('hosts.production', 'cd /srv/app && npm run deploy');
```

## Anti-modèles à éviter {#anti-patterns-to-avoid}

### 1. Ignorer les codes de sortie {#1-ignoring-exit-codes}

```typescript
// Ordinary execution already stops on failure.
await $`npm test`;
await $`npm run deploy`;

// If nothrow is necessary, test the returned result explicitly.
const result = await $`npm test`.nothrow();
if (!result.ok) throw new Error(`Tests failed: exit ${result.exitCode}`);
```

### 2. Absence de délai d'attente sur les opérations longues {#2-no-timeout-on-long-operations}

```typescript
// ❌ Bad - No timeout
await $`long-running-task`;

// ✅ Good - Set timeout
await $`long-running-task`.timeout(300000);
```

### 3. Mélanger les responsabilités {#3-mixing-concerns}

```typescript
async function build() { await $`npm run build`; }
async function test() { await $`npm test`; }
async function deploy() { await $`npm run deploy`; }
await test();
await build();
await deploy();
```

## Modèles de performance {#performance-patterns}

### Réutilisation des connexions {#connection-reuse}

```typescript
// Derive both commands from the same SSH engine; the root manages the pool.
const server = $.ssh({ host: 'server.example.com', username: 'deploy' });
await server`node --version`;
await server`df -h`;
// The Xec CLI owns final disposal of its global engine.
```

### Opérations par lots {#batch-operations}

```typescript
async function inspectHosts(servers: string[]) {
  return $.parallel.map(servers,
    host => $.ssh({ host, username: 'deploy' })`node --version`.timeout(5000),
    { maxConcurrency: 4 }
  );
}
```

## Modèles de sécurité {#security-patterns}

### Gestion des secrets {#secret-management}

```typescript
const apiKey = process.env.API_KEY;
if (!apiKey) throw new Error('API_KEY is required');
// An environment variable keeps the value out of command arguments.
await $`npm run deploy`.env({ API_KEY: apiKey });
```

### Validation des entrées {#input-validation}

```typescript
async function inspectHost(host: string) {
  if (!/^[a-zA-Z0-9.-]+$/.test(host)) throw new Error('Invalid hostname');
  // A fixed command is safer than accepting arbitrary shell text from a request.
  await $.ssh({ host, username: 'deploy' })`node --version`.timeout(5000);
}
```

## Modèles de test {#testing-patterns}

### Tests unitaires des commandes {#unit-testing-commands}

```typescript
import { it, expect } from 'vitest';
import { $ } from '@xec-sh/core';

it('preserves arguments containing shell metacharacters', async () => {
  const value = 'a b; literal';
  const result = await $`${process.execPath} -e ${'console.log(process.argv[1])'} ${value}`;
  expect(result.stdout.trim()).toBe(value);
});
```

### Tests d'intégration {#integration-testing}

```typescript
import { it, expect } from 'vitest';
import { $ } from '@xec-sh/core';
import { isDockerAvailable } from '@xec-sh/testing';

// Requires Docker and the alpine:3.22 image; this test owns its disposable container.
it.skipIf(!isDockerAvailable())('executes inside the test image', async () => {
  const result = await $.docker({ image: 'alpine:3.22', autoRemove: true })`echo test`;
  expect(result.stdout.trim()).toBe('test');
});
```

## Documentation associée {#related-documentation}

- [Gestion des erreurs](../guides/advanced/error-handling.md) - Modèles détaillés de gestion des erreurs
- [Exécution parallèle](../core/execution-engine/performance/parallel-execution.md) - Stratégies d'exécution concurrente
- [Traitement des flux](../scripting/patterns/streaming.md) - Traitement de données en temps réel
- [Référence API](../api/index.md) - Documentation de l'API Core
- [Exemples](../recipes/index.md) - Exemples pratiques
