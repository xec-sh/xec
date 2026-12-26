---
title: "Gängige Muster & Best Practices"
description: "Entwurfsmuster und Best Practices für die Automatisierung mit Xec"
slug: "/de/docs/patterns"
locale: "de"
canonicalId: "patterns/index"
canonicalSha256: "137b490295cc5fa4"
---

# Gängige Muster & Best Practices {#common-patterns--best-practices}

## Übersicht {#overview}

Dieser Abschnitt behandelt gängige Muster, Best Practices und Entwurfsansätze für den Aufbau robuster Automatisierung mit Xec.

## Musterkategorien {#pattern-categories}

### Ausführungsmuster {#execution-patterns}
- [Fehlerbehandlung](../guides/advanced/error-handling.md) - Robustes Fehlermanagement
- [Parallele Ausführung](../core/execution-engine/performance/parallel-execution.md) - Nebenläufige Befehlsausführung
- [Asynchrone Muster](../scripting/patterns/async-patterns.md) - Verwendung von Async/Await

### Zielmuster {#target-patterns}
- [Ausführung auf mehreren Zielen](../guides/infrastructure/multi-environment.md#running-one-step-against-many-targets) - Einen Schritt über mehrere Hosts hinweg ausführen
- [Behandlung von Zielfehlern](../guides/infrastructure/multi-environment.md#naming-which-target-failed) - Fehler korrekt auswerten und einen Rollout frühzeitig stoppen
- [Mehrstufige Pipelines](../guides/infrastructure/multi-environment.md#stages-that-depend-on-each-other) - Stufen, die voneinander abhängen

### Datenmuster {#data-patterns}
- [Stream-Verarbeitung](../scripting/patterns/streaming.md) - Echtzeit-Datenverarbeitung
- [Dateioperationen](../core/execution-engine/features/file-operations.md) - Umgebungsübergreifende Dateiverwaltung
- [Secret-Verwaltung](../commands/built-in/secrets.md) - Sichere Verwaltung von Zugangsdaten

### Workflow-Muster {#workflow-patterns}
- [Befehle verketten](../scripting/patterns/chaining.md) - Method-Chaining-Muster
- [Fehlerbehandlung](../scripting/patterns/error-handling.md) - Try/Catch-Muster
- [Task-Automatisierung](../guides/automation/first-automation.md) - Automatisierungs-Workflows erstellen

### Integrationsmuster {#integration-patterns}
- [CI/CD-Integration](../guides/automation/ci-cd-pipelines.md) - Pipeline-Automatisierung
- [Datenbankoperationen](../recipes/development/database-setup.md) - Datenbankautomatisierung
- [Container-Orchestrierung](../guides/infrastructure/container-orchestration.md) - Docker/K8s-Muster
- [Deployment-Automatisierung](../guides/automation/deployment.md) - Deployment-Muster

## Schnelle Beispiele {#quick-examples}

### Fehlerbehandlungsmuster {#error-handling-pattern}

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

### Muster für parallele Ausführung {#parallel-execution-pattern}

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

### Pipeline-Muster {#pipeline-pattern}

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

### Zustandsverwaltungsmuster {#state-management-pattern}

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

### Stream-Verarbeitungsmuster {#stream-processing-pattern}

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

## Best Practices {#best-practices}

### 1. Fehlerbehandlung {#1-error-handling}

Erwartete Fehler behandeln und unerwartete bewahren:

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

### 2. Ressourcenverwaltung {#2-resource-management}

Ressourcen immer bereinigen:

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

### 3. Timeout-Konfiguration {#3-timeout-configuration}

Angemessene Timeouts festlegen:

```typescript
import { config } from '@xec-sh/ops';

await config.load();
const timeout = config.get<number>('vars.backupTimeoutMs') ?? 600_000;
if (!Number.isSafeInteger(timeout) || timeout < 1) throw new Error('Invalid backupTimeoutMs');
await $`npm run backup`.timeout(timeout);
```

### 4. Logging und Monitoring {#4-logging-and-monitoring}

Umfassendes Logging hinzufügen:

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

### 5. Konfigurationsverwaltung {#5-configuration-management}

Konfiguration auslagern:

```typescript
import { targets } from '@xec-sh/ops';

// Resolve the exact configured target. An absent target is an error.
await targets.exec('hosts.production', 'cd /srv/app && npm run deploy');
```

## Anti-Patterns, die vermieden werden sollten {#anti-patterns-to-avoid}

### 1. Exit-Codes ignorieren {#1-ignoring-exit-codes}

```typescript
// Ordinary execution already stops on failure.
await $`npm test`;
await $`npm run deploy`;

// If nothrow is necessary, test the returned result explicitly.
const result = await $`npm test`.nothrow();
if (!result.ok) throw new Error(`Tests failed: exit ${result.exitCode}`);
```

### 2. Kein Timeout bei langlaufenden Operationen {#2-no-timeout-on-long-operations}

```typescript
// ❌ Bad - No timeout
await $`long-running-task`;

// ✅ Good - Set timeout
await $`long-running-task`.timeout(300000);
```

### 3. Vermischen von Zuständigkeiten {#3-mixing-concerns}

```typescript
async function build() { await $`npm run build`; }
async function test() { await $`npm test`; }
async function deploy() { await $`npm run deploy`; }
await test();
await build();
await deploy();
```

## Performance-Muster {#performance-patterns}

### Wiederverwendung von Verbindungen {#connection-reuse}

```typescript
// Derive both commands from the same SSH engine; the root manages the pool.
const server = $.ssh({ host: 'server.example.com', username: 'deploy' });
await server`node --version`;
await server`df -h`;
// The Xec CLI owns final disposal of its global engine.
```

### Batch-Operationen {#batch-operations}

```typescript
async function inspectHosts(servers: string[]) {
  return $.parallel.map(servers,
    host => $.ssh({ host, username: 'deploy' })`node --version`.timeout(5000),
    { maxConcurrency: 4 }
  );
}
```

## Sicherheitsmuster {#security-patterns}

### Secret-Verwaltung {#secret-management}

```typescript
const apiKey = process.env.API_KEY;
if (!apiKey) throw new Error('API_KEY is required');
// An environment variable keeps the value out of command arguments.
await $`npm run deploy`.env({ API_KEY: apiKey });
```

### Eingabevalidierung {#input-validation}

```typescript
async function inspectHost(host: string) {
  if (!/^[a-zA-Z0-9.-]+$/.test(host)) throw new Error('Invalid hostname');
  // A fixed command is safer than accepting arbitrary shell text from a request.
  await $.ssh({ host, username: 'deploy' })`node --version`.timeout(5000);
}
```

## Testmuster {#testing-patterns}

### Unit-Tests für Befehle {#unit-testing-commands}

```typescript
import { it, expect } from 'vitest';
import { $ } from '@xec-sh/core';

it('preserves arguments containing shell metacharacters', async () => {
  const value = 'a b; literal';
  const result = await $`${process.execPath} -e ${'console.log(process.argv[1])'} ${value}`;
  expect(result.stdout.trim()).toBe(value);
});
```

### Integrationstests {#integration-testing}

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

## Weiterführende Dokumentation {#related-documentation}

- [Fehlerbehandlung](../guides/advanced/error-handling.md) - Detaillierte Muster zur Fehlerbehandlung
- [Parallele Ausführung](../core/execution-engine/performance/parallel-execution.md) - Strategien für nebenläufige Ausführung
- [Stream-Verarbeitung](../scripting/patterns/streaming.md) - Echtzeit-Datenverarbeitung
- [API-Referenz](../api/index.md) - Dokumentation der Core-API
- [Beispiele](../recipes/index.md) - Praxisnahe Beispiele
