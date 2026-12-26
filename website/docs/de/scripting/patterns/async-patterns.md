---
title: "Asynchrone Muster"
description: "Nebenläufigkeit, Abbruch und Abhängigkeitsplanung über Xec"
slug: "/de/docs/scripting/patterns/async-patterns"
locale: "de"
canonicalId: "scripting/patterns/async-patterns"
canonicalSha256: "2510fa2d4ac9b151"
---

# Asynchrone Muster für die Befehlsausführung {#async-patterns-for-command-execution}

Xec-Befehle sind awaitable. Verwenden Sie die Execution-Engine für die Prozessverantwortung und die Standard-Promise-APIs zur Koordination ihrer Ergebnisse.

## Sequenzielle vs. parallele Ausführung {#sequential-vs-parallel-execution}

### Sequenzielle Ausführung {#sequential-execution}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
```

### Parallele Ausführung {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(['pnpm lint', 'pnpm typecheck'], {
  maxConcurrent: 2,
  timeout: 120_000,
});
if (result.failed.length) throw new AggregateError(result.failed, 'Checks failed');
```

### Gemischt sequenziell und parallel {#mixed-sequential-and-parallel}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('ci')
  .step('install', { run: 'pnpm install --frozen-lockfile' })
  .step('test', { run: 'pnpm test', dependsOn: ['install'] })
  .step('lint', { run: 'pnpm lint', dependsOn: ['install'] })
  .step('build', { run: 'pnpm build', dependsOn: ['test', 'lint'] })
  .run({}, { concurrency: 2 });
if (!result.success) process.exitCode = 1;
```

## Promise-Steuerungsmuster {#promise-control-patterns}

### Promise.allSettled für fehlertolerante Ausführung {#promiseallsettled-for-resilient-execution}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const outcomes = await Promise.allSettled(hosts.map(host => $.ssh(`deploy@${host}`)`uptime`));
for (const [index, outcome] of outcomes.entries()) {
  if (outcome.status === 'fulfilled') console.log(hosts[index], outcome.value.stdout);
  else console.error(hosts[index], outcome.reason);
}
if (outcomes.some(outcome => outcome.status === 'rejected')) process.exitCode = 1;
```

Dies wartet auf jede übermittelte Operation. Bei `.nothrow()` sollten Sie zusätzlich `result.ok` prüfen, da ein erfülltes Promise einen fehlgeschlagenen Exit-Status enthalten kann.

### Promise.race für Timeouts {#promiserace-for-timeouts}

Geben Sie dem Befehl seine Frist über `.timeout()`. Ein Timer, der gegen einen Befehl ins Rennen geschickt wird (`Promise.race`), beendet lediglich das äußere Promise und lässt den Befehl weiterlaufen.

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm test`.timeout('2m');
```

### Promise.any für Fallback-Server {#promiseany-for-fallback-servers}

Ein Lesevorgang kann redundante Endpunkte abfragen. Brechen Sie ausstehende Versuche nach dem ersten erfolgreichen Ergebnis ab und warten Sie auf deren Abschluss. Verwenden Sie dieses Muster nur, wenn Anfragen gefahrlos nebenläufig ausgeführt werden können.

```typescript
const endpoints = ['https://a.example.com/health', 'https://b.example.com/health'];
const controller = new AbortController();
const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(5_000)]);
const requests = endpoints.map(async endpoint => {
  const response = await fetch(endpoint, { signal });
  if (!response.ok) throw new Error(`${endpoint} returned ${response.status}`);
  return response.text();
});
try {
  console.log(await Promise.any(requests));
} finally {
  controller.abort();
  await Promise.allSettled(requests);
}
```

## Nebenläufigkeitssteuerung {#concurrency-control}

### Begrenzte Parallelität {#limited-parallelism}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const commands = hosts.map(host => ({
  command: 'uptime',
  adapter: 'ssh' as const,
  adapterOptions: { type: 'ssh' as const, host, username: 'deploy' },
}));
const result = await $.parallel.settled(commands, { maxConcurrent: 2, timeout: 30_000 });
if (result.failed.length) throw new AggregateError(result.failed, 'Host checks failed');
```

### Stapelverarbeitung {#batch-processing}

Verwenden Sie `maxConcurrent` für eine fortlaufende Arbeitswarteschlange. Eine Batch-Barriere ist sinnvoll, wenn die nächste Gruppe vom vollständigen Ergebnis der aktuellen Gruppe abhängt. Warten Sie auf dieses Ergebnis und prüfen Sie es, bevor Sie eine weitere Gruppe übermitteln.

## Asynchrone Iteratoren und Generatoren {#async-iterators-and-generators}

### Asynchroner Generator für gestreamte Ergebnisse {#async-generator-for-streaming-results}

```typescript
import { $ } from '@xec-sh/core';

async function* inspectHosts(hosts: string[]) {
  for (const host of hosts) {
    const result = await $.ssh(`deploy@${host}`)`uptime`.timeout('30s').nothrow();
    yield { host, result };
  }
}
for await (const { host, result } of inspectHosts(['web1.example.com'])) {
  console.log(host, result.ok);
}
```

### Asynchroner Iterator für Fortschrittsmeldungen {#async-iterator-for-progress-updates}

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`pnpm build`.timeout('5m')) {
  console.log(line);
}
```

Der Iterator gibt vollständige Ausgabezeilen aus. Ausnahmen des Befehls werden weiterhin an den Consumer weitergereicht.

## Ereignisgesteuerte asynchrone Muster {#event-driven-async-patterns}

### Event-Emitter für langlaufende Operationen {#event-emitter-for-long-operations}

Pipeline liefert typisierte Start-, Ausgabe- und Abschluss-Events. Nutzen Sie dessen Observer für den Task-Fortschritt. Schlägt ein Observer fehl, bricht Pipeline den Lauf ab und weist ihn zurück.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('build')
  .step('build', { run: 'pnpm build', timeout: 300_000 })
  .run({}, {
    onEvent(event) {
      if (event.type === 'step-output') process.stdout.write(event.text);
    },
  });
if (!result.success) process.exitCode = 1;
```

## Warteschlangenverwaltung {#queue-management}

### Prioritätswarteschlange {#priority-queue}

Sortieren Sie bei einer endlichen Job-Liste die Befehlsbeschreibungen nach Priorität, bevor Sie sie an `$.parallel` übergeben. Der Scheduler bewahrt die Startreihenfolge innerhalb des Nebenläufigkeitslimits. Das Neupriorisieren bereits laufender Arbeiten erfordert anwendungsspezifisches Scheduling.

## Asynchrone Koordinationsmuster {#async-coordination-patterns}

### Semaphor zur Ressourcenbegrenzung {#semaphore-for-resource-limiting}

Teilen Sie einen Scheduler für Arbeiten, die um dieselbe Ressource konkurrieren. Getrennte Aufrufe von `$.parallel` haben unabhängige Limits. Ein prozessübergreifender kritischer Abschnitt kann das Kernel-gestützte Hilfsprogramm `withFileLock` in [Ops](../../ops/index.md) verwenden.

### Barrieren-Synchronisation {#barrier-synchronization}

Ein Pipeline-Schritt mit mehreren `dependsOn`-Einträgen wird ausführbar, nachdem diese Abhängigkeiten erfolgreich abgeschlossen wurden. Ein Fehler überspringt abhängige Arbeiten und bleibt im Endergebnis sichtbar.

## Asynchrone Pipelines {#async-pipelines}

### Pipeline Builder {#pipeline-builder}

Verwenden Sie [Pipeline](../../ops/pipeline.md) für Befehlsgraphen und [Workflow](../../ops/workflow.md) für Aufgaben, die typisierte Anwendungsdaten weiterreichen. Beide validieren Abhängigkeiten vor der Ausführung. Funktions-Callbacks müssen ihr Abbruchsignal beachten.

## Asynchrone Stream-Verarbeitung {#async-stream-processing}

### Transform-Stream für Befehlsausgaben {#transform-stream-for-command-output}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';

await $`pnpm build`
  .timeout('5m')
  .stdout(createWriteStream('build.log', { mode: 0o600 }))
  .stderr(process.stderr);
```

Der lokale Adapter berücksichtigt Writable-Backpressure sowie den Abschluss. Siehe [Streaming](./streaming.md) für Zeilentransformationen und Abbruch.

## Vollständiges Beispiel eines asynchronen Workflows {#complete-async-workflow-example}

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('verify')
  .task('revision', async ctx => (await ctx.exec`git rev-parse HEAD`).stdout.trim())
  .task('test', async ctx => {
    ctx.log(`Testing ${String(ctx.taskOutput('revision'))}`);
    return ctx.exec`pnpm test`;
  }, { dependsOn: ['revision'], timeout: 300_000 })
  .run();
if (!result.success) process.exitCode = 1;
```
