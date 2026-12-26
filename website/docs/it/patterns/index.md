---
title: "Pattern comuni e best practice"
description: "Pattern architetturali e best practice per l'automazione con Xec"
slug: "/it/docs/patterns"
locale: "it"
canonicalId: "patterns/index"
canonicalSha256: "137b490295cc5fa4"
---

# Pattern comuni e best practice {#common-patterns--best-practices}

## Panoramica {#overview}

Questa sezione illustra pattern comuni, best practice e approcci progettuali per costruire un'automazione robusta con Xec.

## Categorie di pattern {#pattern-categories}

### Pattern di esecuzione {#execution-patterns}
- [Gestione degli errori](../guides/advanced/error-handling.md) - Gestione robusta degli errori
- [Esecuzione parallela](../core/execution-engine/performance/parallel-execution.md) - Esecuzione concorrente di comandi
- [Pattern asincroni](../scripting/patterns/async-patterns.md) - Utilizzo di async/await

### Pattern per i target {#target-patterns}
- [Esecuzione multi-target](../guides/infrastructure/multi-environment.md#running-one-step-against-many-targets) - Esecuzione di un singolo passaggio su più host
- [Gestione dei fallimenti dei target](../guides/infrastructure/multi-environment.md#naming-which-target-failed) - Lettura accurata dei fallimenti e arresto anticipato di un rollout
- [Pipeline multi-stadio](../guides/infrastructure/multi-environment.md#stages-that-depend-on-each-other) - Stadi che dipendono l'uno dall'altro

### Pattern per i dati {#data-patterns}
- [Elaborazione dei flussi](../scripting/patterns/streaming.md) - Gestione dei dati in tempo reale
- [Operazioni sui file](../core/execution-engine/features/file-operations.md) - Gestione dei file tra ambienti diversi
- [Gestione dei segreti](../commands/built-in/secrets.md) - Gestione sicura delle credenziali

### Pattern di workflow {#workflow-patterns}
- [Concatenamento dei comandi](../scripting/patterns/chaining.md) - Pattern di concatenamento dei metodi
- [Gestione degli errori](../scripting/patterns/error-handling.md) - Pattern try/catch
- [Automazione dei task](../guides/automation/first-automation.md) - Creazione di workflow di automazione

### Pattern di integrazione {#integration-patterns}
- [Integrazione CI/CD](../guides/automation/ci-cd-pipelines.md) - Automazione delle pipeline
- [Operazioni sui database](../recipes/development/database-setup.md) - Automazione dei database
- [Orchestrazione dei container](../guides/infrastructure/container-orchestration.md) - Pattern Docker/K8s
- [Automazione del deployment](../guides/automation/deployment.md) - Pattern di deployment

## Esempi rapidi {#quick-examples}

### Pattern di gestione degli errori {#error-handling-pattern}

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

### Pattern di esecuzione parallela {#parallel-execution-pattern}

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

### Pattern a pipeline {#pipeline-pattern}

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

### Pattern di gestione dello stato {#state-management-pattern}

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

### Pattern di elaborazione dei flussi {#stream-processing-pattern}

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

## Best practice {#best-practices}

### 1. Gestione degli errori {#1-error-handling}

Gestisci i fallimenti attesi e preserva quelli imprevisti:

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

### 2. Gestione delle risorse {#2-resource-management}

Pulisci sempre le risorse utilizzate:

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

### 3. Configurazione dei timeout {#3-timeout-configuration}

Imposta timeout appropriati:

```typescript
import { config } from '@xec-sh/ops';

await config.load();
const timeout = config.get<number>('vars.backupTimeoutMs') ?? 600_000;
if (!Number.isSafeInteger(timeout) || timeout < 1) throw new Error('Invalid backupTimeoutMs');
await $`npm run backup`.timeout(timeout);
```

### 4. Logging e monitoraggio {#4-logging-and-monitoring}

Aggiungi un logging completo:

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

### 5. Gestione della configurazione {#5-configuration-management}

Esternalizza la configurazione:

```typescript
import { targets } from '@xec-sh/ops';

// Resolve the exact configured target. An absent target is an error.
await targets.exec('hosts.production', 'cd /srv/app && npm run deploy');
```

## Anti-pattern da evitare {#anti-patterns-to-avoid}

### 1. Ignorare i codici di uscita {#1-ignoring-exit-codes}

```typescript
// Ordinary execution already stops on failure.
await $`npm test`;
await $`npm run deploy`;

// If nothrow is necessary, test the returned result explicitly.
const result = await $`npm test`.nothrow();
if (!result.ok) throw new Error(`Tests failed: exit ${result.exitCode}`);
```

### 2. Nessun timeout sulle operazioni lunghe {#2-no-timeout-on-long-operations}

```typescript
// ❌ Bad - No timeout
await $`long-running-task`;

// ✅ Good - Set timeout
await $`long-running-task`.timeout(300000);
```

### 3. Mescolare responsabilità diverse {#3-mixing-concerns}

```typescript
async function build() { await $`npm run build`; }
async function test() { await $`npm test`; }
async function deploy() { await $`npm run deploy`; }
await test();
await build();
await deploy();
```

## Pattern per le prestazioni {#performance-patterns}

### Riutilizzo delle connessioni {#connection-reuse}

```typescript
// Derive both commands from the same SSH engine; the root manages the pool.
const server = $.ssh({ host: 'server.example.com', username: 'deploy' });
await server`node --version`;
await server`df -h`;
// The Xec CLI owns final disposal of its global engine.
```

### Operazioni in batch {#batch-operations}

```typescript
async function inspectHosts(servers: string[]) {
  return $.parallel.map(servers,
    host => $.ssh({ host, username: 'deploy' })`node --version`.timeout(5000),
    { maxConcurrency: 4 }
  );
}
```

## Pattern di sicurezza {#security-patterns}

### Gestione dei segreti {#secret-management}

```typescript
const apiKey = process.env.API_KEY;
if (!apiKey) throw new Error('API_KEY is required');
// An environment variable keeps the value out of command arguments.
await $`npm run deploy`.env({ API_KEY: apiKey });
```

### Validazione dell'input {#input-validation}

```typescript
async function inspectHost(host: string) {
  if (!/^[a-zA-Z0-9.-]+$/.test(host)) throw new Error('Invalid hostname');
  // A fixed command is safer than accepting arbitrary shell text from a request.
  await $.ssh({ host, username: 'deploy' })`node --version`.timeout(5000);
}
```

## Pattern di test {#testing-patterns}

### Unit test dei comandi {#unit-testing-commands}

```typescript
import { it, expect } from 'vitest';
import { $ } from '@xec-sh/core';

it('preserves arguments containing shell metacharacters', async () => {
  const value = 'a b; literal';
  const result = await $`${process.execPath} -e ${'console.log(process.argv[1])'} ${value}`;
  expect(result.stdout.trim()).toBe(value);
});
```

### Test di integrazione {#integration-testing}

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

## Documentazione correlata {#related-documentation}

- [Gestione degli errori](../guides/advanced/error-handling.md) - Pattern dettagliati per la gestione degli errori
- [Esecuzione parallela](../core/execution-engine/performance/parallel-execution.md) - Strategie di esecuzione concorrente
- [Elaborazione dei flussi](../scripting/patterns/streaming.md) - Elaborazione dei dati in tempo reale
- [Riferimento API](../api/index.md) - Documentazione dell'API Core
- [Esempi](../recipes/index.md) - Esempi pratici
