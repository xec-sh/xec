---
title: "Komposition"
description: "Workflows durch das Kombinieren von Ausführungsprimitiven aufbauen"
slug: "/de/docs/core/execution-engine/api/composition"
locale: "de"
canonicalId: "core/execution-engine/api/composition"
canonicalSha256: "938ff5fc2ee2c370"
---

# Komposition {#composition}

Komposition ermöglicht den Aufbau komplexer Ausführungs-Workflows, indem einfache, wiederverwendbare Komponenten zu anspruchsvollen Automatisierungsmustern kombiniert werden.

## Überblick {#overview}

Kombinieren Sie typisierte Zielkontexte, verzögerte (lazy) Befehle, Pipes und begrenzte parallele Batches. Nutzen Sie Xec-Tasks für Workflows mit Abhängigkeiten wieder. Jedes der folgenden Beispiele definiert die jeweils erforderlichen Eingaben selbst.

## Funktionskomposition {#function-composition}

### Grundlegende Komposition {#basic-composition}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function production(engine: CallableExecutionEngine) {
  return engine.env({ NODE_ENV: 'production' }).timeout('2m');
}
await production($)`pnpm build`;
```

### Befehls-Factories {#command-factories}

```typescript
// Create reusable command factories
function createBuildCommand(env: string) {
  return $`npm run build`
    .env({ NODE_ENV: env })
    .timeout(60000)
    .cwd('/app');
}

// Use factories
await createBuildCommand('production');
await createBuildCommand('staging');

// Parameterized factories
function createDeployCommand(options: {
  environment: string;
  region: string;
  version: string;
}) {
  return $`deploy.sh`
    .env({
      ENVIRONMENT: options.environment,
      AWS_REGION: options.region,
      VERSION: options.version
    })
    .timeout(300000);
}
```

## Pipeline-Komposition {#pipeline-composition}

### Lineare Pipelines {#linear-pipelines}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

async function runPipeline(input: string) {
  let pipeline: ProcessPromise = $.with({ stdin: input })`jq '.items[] | select(.active)'`;
  pipeline = pipeline.pipe($`jq -s length`);
  return pipeline.json<number>();
}

console.log(await runPipeline(JSON.stringify({ items: [{ active: true }] })));
```

### Verzweigte Pipelines {#branching-pipelines}

```typescript
import { $ } from '@xec-sh/core';

const input = JSON.stringify({ items: [1, 2, 3] });
const [formatted, count] = await Promise.all([
  $.with({ stdin: input })`jq .`.text(),
  $.with({ stdin: input })`jq '.items | length'`.json<number>(),
]);
console.log(formatted, count);
```

## Parallele Komposition {#parallel-composition}

### Gleichzeitige Ausführung {#concurrent-execution}

```typescript
import { $, parallel } from '@xec-sh/core';

const servers = ['web-1.example.com', 'web-2.example.com'];
const probes = servers.map(host => $.ssh({ host, username: 'deploy' })`systemctl is-active api`.nothrow());
const outcomes = await parallel(probes, { maxConcurrent: 3 });
outcomes.results.forEach((result, index) => console.log(servers[index], result));
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Service checks failed');
```

### Fan-out/Fan-in {#fan-outfan-in}

```typescript
import { $, parallel, type ProcessPromise } from '@xec-sh/core';

async function sumBatches(values: number[]) {
  const batches: ProcessPromise[] = [];
  for (let offset = 0; offset < values.length; offset += 10) {
    batches.push($.with({ stdin: JSON.stringify(values.slice(offset, offset + 10)) })`jq add`);
  }
  const outcomes = await parallel(batches, { maxConcurrent: 4 });
  if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Batch failed');
  return outcomes.succeeded.reduce((total, result) => total + result.json<number>(), 0);
}

console.log(await sumBatches([1, 2, 3]));
```

## Sequenzielle Komposition {#sequential-composition}

### Geordnete Operationen {#ordered-operations}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
await $`pnpm test`;
```

### Abhängige Operationen {#dependent-operations}

```typescript
import { $ } from '@xec-sh/core';

const revision = (await $`git rev-parse HEAD`.text()).trim();
await $`pnpm build`.env({ SOURCE_REVISION: revision });
await $`pnpm test`;
```

## Bedingte Komposition {#conditional-composition}

### Verzweigung zur Laufzeit {#runtime-branching}

```typescript
import { $ } from '@xec-sh/core';

async function check(options: { build: boolean; integration: boolean }) {
  if (options.build) await $`pnpm build`;
  await $`pnpm test:unit`;
  if (options.integration) await $`pnpm test:integration`;
}
await check({ build: true, integration: process.env.CI === 'true' });
```

### Strategy-Pattern {#strategy-pattern}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type Target = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;
const inspect = (target: Target) => target`node --version`.text();

console.log(await inspect($.local()));
console.log(await inspect($.ssh({ host: 'worker.example.com', username: 'deploy' })));
console.log(await inspect($.docker('worker')));
```

## Kompositionen höherer Ordnung {#higher-order-compositions}

### Befehls-Decorators {#command-decorators}

```typescript
import { $ } from '@xec-sh/core';

async function measure<T>(name: string, command: PromiseLike<T>): Promise<T> {
  const started = performance.now();
  try {
    return await command;
  } finally {
    console.log(name, performance.now() - started);
  }
}
await measure('build', $`pnpm build`);
```

### Monadische Komposition {#monadic-composition}

```typescript
import { $ } from '@xec-sh/core';

const config = await $`cat config.json`.json<{ database: { host: string } }>();
console.log(config.database.host);
```

Die Ausgabemethode gibt ein Promise zurück, das sich mit `then`, `catch` und `finally` kombinieren lässt. Ein generischer JSON-Typ beschreibt die erwartete Struktur. Validieren Sie Daten aus nicht vertrauenswürdigen Quellen, bevor Sie sie verwenden.

## Workflow-Komposition {#workflow-composition}

### Komplexe Workflows {#complex-workflows}

```yaml
tasks:
  install:
    command: pnpm install --frozen-lockfile
  build:
    dependsOn: [install]
    command: pnpm build
  test:
    dependsOn: [build]
    command: pnpm test
  check:
    dependsOn: [test]
    command: pnpm lint
```

## Best Practices {#best-practices}

### Empfehlungen ✅ {#dos-}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function configureBuild(engine: CallableExecutionEngine, cwd: string) {
  return engine.cd(cwd).env({ NODE_ENV: 'production' }).timeout('2m');
}

await configureBuild($, '/srv/app')`pnpm build`;
```

### Vermeiden ❌ {#donts-}

Behalten Sie die Abhängigkeitsreihenfolge in Xec-Tasks und Datentransformationen in kleinen, typisierten Funktionen. Bewahren Sie Befehlsfehler auf und identifizieren Sie die fehlgeschlagene Operation. Das Wiederholen eines Deployments nach einem unbekannten Transport-Ergebnis erfordert die Überprüfung seines tatsächlichen Zustands.

## Implementierungsdetails {#implementation-details}

Befehlskonfiguration, Pipeline-Ausführung und Ergebnisverarbeitung werden von der Core-Engine implementiert. Die Abhängigkeitsplanung gehört zu den Xec-Tasks. Führen Sie den obigen Task-Graphen mit `xec run check` aus.

## Siehe auch {#see-also}

- [Ausführungs-API](/de/docs/core/execution-engine/api/execution-api)
- [Verkettung (Chaining)](/de/docs/core/execution-engine/api/chaining)
- [Parallele Ausführung](/de/docs/core/execution-engine/performance/parallel-execution)
- [Fehlerbehandlung](/de/docs/core/execution-engine/features/error-handling)
