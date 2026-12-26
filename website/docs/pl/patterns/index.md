---
title: "Typowe wzorce i najlepsze praktyki"
description: "Wzorce projektowe i najlepsze praktyki automatyzacji w Xec"
slug: "/pl/docs/patterns"
locale: "pl"
canonicalId: "patterns/index"
canonicalSha256: "137b490295cc5fa4"
---

# Typowe wzorce i najlepsze praktyki {#common-patterns--best-practices}

## Przegląd {#overview}

Ta sekcja omawia typowe wzorce, najlepsze praktyki oraz podejścia projektowe do budowania niezawodnej automatyzacji za pomocą Xec.

## Kategorie wzorców {#pattern-categories}

### Wzorce wykonania {#execution-patterns}
- [Obsługa błędów](../guides/advanced/error-handling.md) - Niezawodne zarządzanie błędami
- [Wykonanie równoległe](../core/execution-engine/performance/parallel-execution.md) - Współbieżne wykonywanie poleceń
- [Wzorce asynchroniczne](../scripting/patterns/async-patterns.md) - Użycie async/await

### Wzorce celów {#target-patterns}
- [Wykonanie na wielu celach](../guides/infrastructure/multi-environment.md#running-one-step-against-many-targets) - Uruchamianie jednego kroku na wielu hostach
- [Obsługa błędów celu](../guides/infrastructure/multi-environment.md#naming-which-target-failed) - Rzetelne odczytywanie błędów i wczesne zatrzymywanie wdrożenia
- [Wielostopniowe potoki](../guides/infrastructure/multi-environment.md#stages-that-depend-on-each-other) - Etapy zależne od siebie nawzajem

### Wzorce danych {#data-patterns}
- [Przetwarzanie strumieniowe](../scripting/patterns/streaming.md) - Obsługa danych w czasie rzeczywistym
- [Operacje na plikach](../core/execution-engine/features/file-operations.md) - Zarządzanie plikami między środowiskami
- [Zarządzanie sekretami](../commands/built-in/secrets.md) - Bezpieczna obsługa poświadczeń

### Wzorce przepływu pracy {#workflow-patterns}
- [Łączenie poleceń w łańcuchy](../scripting/patterns/chaining.md) - Wzorce wywołań łańcuchowych
- [Obsługa błędów](../scripting/patterns/error-handling.md) - Wzorce try/catch
- [Automatyzacja zadań](../guides/automation/first-automation.md) - Budowanie przepływów automatyzacji

### Wzorce integracji {#integration-patterns}
- [Integracja CI/CD](../guides/automation/ci-cd-pipelines.md) - Automatyzacja potoków
- [Operacje bazodanowe](../recipes/development/database-setup.md) - Automatyzacja baz danych
- [Orkiestracja kontenerów](../guides/infrastructure/container-orchestration.md) - Wzorce Docker/K8s
- [Automatyzacja wdrożeń](../guides/automation/deployment.md) - Wzorce wdrożeniowe

## Szybkie przykłady {#quick-examples}

### Wzorzec obsługi błędów {#error-handling-pattern}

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

### Wzorzec wykonania równoległego {#parallel-execution-pattern}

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

### Wzorzec potoku (Pipeline) {#pipeline-pattern}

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

### Wzorzec zarządzania stanem {#state-management-pattern}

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

### Wzorzec przetwarzania strumieniowego {#stream-processing-pattern}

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

## Najlepsze praktyki {#best-practices}

### 1. Obsługa błędów {#1-error-handling}

Obsługuj oczekiwane awarie i zachowuj te nieoczekiwane:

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

### 2. Zarządzanie zasobami {#2-resource-management}

Zawsze zwalniaj i porządkuj zasoby:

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

### 3. Konfiguracja limitów czasu {#3-timeout-configuration}

Ustawiaj odpowiednie limity czasu:

```typescript
import { config } from '@xec-sh/ops';

await config.load();
const timeout = config.get<number>('vars.backupTimeoutMs') ?? 600_000;
if (!Number.isSafeInteger(timeout) || timeout < 1) throw new Error('Invalid backupTimeoutMs');
await $`npm run backup`.timeout(timeout);
```

### 4. Logowanie i monitorowanie {#4-logging-and-monitoring}

Dodaj wyczerpujące logowanie:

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

### 5. Zarządzanie konfiguracją {#5-configuration-management}

Wynoś konfigurację na zewnątrz kodu:

```typescript
import { targets } from '@xec-sh/ops';

// Resolve the exact configured target. An absent target is an error.
await targets.exec('hosts.production', 'cd /srv/app && npm run deploy');
```

## Antywzorce, których należy unikać {#anti-patterns-to-avoid}

### 1. Ignorowanie kodów zakończenia {#1-ignoring-exit-codes}

```typescript
// Ordinary execution already stops on failure.
await $`npm test`;
await $`npm run deploy`;

// If nothrow is necessary, test the returned result explicitly.
const result = await $`npm test`.nothrow();
if (!result.ok) throw new Error(`Tests failed: exit ${result.exitCode}`);
```

### 2. Brak limitu czasu dla długich operacji {#2-no-timeout-on-long-operations}

```typescript
// ❌ Bad - No timeout
await $`long-running-task`;

// ✅ Good - Set timeout
await $`long-running-task`.timeout(300000);
```

### 3. Mieszanie odpowiedzialności {#3-mixing-concerns}

```typescript
async function build() { await $`npm run build`; }
async function test() { await $`npm test`; }
async function deploy() { await $`npm run deploy`; }
await test();
await build();
await deploy();
```

## Wzorce wydajnościowe {#performance-patterns}

### Ponowne wykorzystanie połączeń {#connection-reuse}

```typescript
// Derive both commands from the same SSH engine; the root manages the pool.
const server = $.ssh({ host: 'server.example.com', username: 'deploy' });
await server`node --version`;
await server`df -h`;
// The Xec CLI owns final disposal of its global engine.
```

### Operacje wsadowe {#batch-operations}

```typescript
async function inspectHosts(servers: string[]) {
  return $.parallel.map(servers,
    host => $.ssh({ host, username: 'deploy' })`node --version`.timeout(5000),
    { maxConcurrency: 4 }
  );
}
```

## Wzorce bezpieczeństwa {#security-patterns}

### Zarządzanie sekretami {#secret-management}

```typescript
const apiKey = process.env.API_KEY;
if (!apiKey) throw new Error('API_KEY is required');
// An environment variable keeps the value out of command arguments.
await $`npm run deploy`.env({ API_KEY: apiKey });
```

### Walidacja danych wejściowych {#input-validation}

```typescript
async function inspectHost(host: string) {
  if (!/^[a-zA-Z0-9.-]+$/.test(host)) throw new Error('Invalid hostname');
  // A fixed command is safer than accepting arbitrary shell text from a request.
  await $.ssh({ host, username: 'deploy' })`node --version`.timeout(5000);
}
```

## Wzorce testowania {#testing-patterns}

### Testy jednostkowe poleceń {#unit-testing-commands}

```typescript
import { it, expect } from 'vitest';
import { $ } from '@xec-sh/core';

it('preserves arguments containing shell metacharacters', async () => {
  const value = 'a b; literal';
  const result = await $`${process.execPath} -e ${'console.log(process.argv[1])'} ${value}`;
  expect(result.stdout.trim()).toBe(value);
});
```

### Testy integracyjne {#integration-testing}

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

## Powiązana dokumentacja {#related-documentation}

- [Obsługa błędów](../guides/advanced/error-handling.md) - Szczegółowe wzorce obsługi błędów
- [Wykonanie równoległe](../core/execution-engine/performance/parallel-execution.md) - Strategie wykonania współbieżnego
- [Przetwarzanie strumieniowe](../scripting/patterns/streaming.md) - Przetwarzanie danych w czasie rzeczywistym
- [Dokumentacja referencyjna API](../api/index.md) - Dokumentacja rdzenia API
- [Przykłady](../recipes/index.md) - Praktyczne przykłady
