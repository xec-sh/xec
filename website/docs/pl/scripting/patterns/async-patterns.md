---
title: "Wzorce asynchroniczne"
description: "Współbieżność, anulowanie i planowanie zależności za pomocą Xec"
slug: "/pl/docs/scripting/patterns/async-patterns"
locale: "pl"
canonicalId: "scripting/patterns/async-patterns"
canonicalSha256: "2510fa2d4ac9b151"
---

# Wzorce asynchroniczne do wykonywania poleceń {#async-patterns-for-command-execution}

Polecenia Xec obsługują `await`. Używaj silnika wykonywania do zarządzania własnością procesów oraz standardowych interfejsów Promise API do koordynowania ich wyników.

## Wykonywanie sekwencyjne a równoległe {#sequential-vs-parallel-execution}

### Wykonywanie sekwencyjne {#sequential-execution}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
```

### Wykonywanie równoległe {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(['pnpm lint', 'pnpm typecheck'], {
  maxConcurrent: 2,
  timeout: 120_000,
});
if (result.failed.length) throw new AggregateError(result.failed, 'Checks failed');
```

### Mieszane wykonywanie sekwencyjne i równoległe {#mixed-sequential-and-parallel}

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

## Wzorce kontroli obietnic (Promise) {#promise-control-patterns}

### Promise.allSettled dla odpornego wykonywania {#promiseallsettled-for-resilient-execution}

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

Czeka na każdą wysłaną operację. W przypadku `.nothrow()` sprawdź również `result.ok`, ponieważ spełniona obietnica może zawierać nieudany kod wyjścia.

### Promise.race dla limitów czasu {#promiserace-for-timeouts}

Przekazuj poleceniu jego termin wykonania przez `.timeout()`. Timer ścigający się z poleceniem rozstrzyga wyłącznie zewnętrzną obietnicę i pozostawia polecenie uruchomione.

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm test`.timeout('2m');
```

### Promise.any dla serwerów zapasowych {#promiseany-for-fallback-servers}

Operacja odczytu może odpytywać nadmiarowe punkty końcowe. Anuluj i poczekaj na zakończenie pozostałych prób po uzyskaniu pierwszego pomyślnego wyniku. Stosuj ten wzorzec wyłącznie wtedy, gdy żądania mogą bezpiecznie działać współbieżnie.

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

## Kontrola współbieżności {#concurrency-control}

### Ograniczona równoległość {#limited-parallelism}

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

### Przetwarzanie wsadowe {#batch-processing}

Użyj `maxConcurrent` dla kroczącej kolejki zadań. Bariera wsadowa jest przydatna, gdy kolejna grupa zależy od kompletnego wyniku bieżącej grupy. Zaczekaj na ten wynik i sprawdź go przed wysłaniem kolejnej grupy.

## Asynchroniczne iteratory i generatory {#async-iterators-and-generators}

### Generator asynchroniczny do strumieniowania wyników {#async-generator-for-streaming-results}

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

### Iterator asynchroniczny dla aktualizacji postępu {#async-iterator-for-progress-updates}

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`pnpm build`.timeout('5m')) {
  console.log(line);
}
```

Iterator emituje kompletne linie wyjścia. Wyjątki z polecenia nadal propagują się do konsumenta.

## Wzorce asynchroniczne sterowane zdarzeniami {#event-driven-async-patterns}

### Emiter zdarzeń dla długich operacji {#event-emitter-for-long-operations}

Pipeline dostarcza typowane zdarzenia startu, wyjścia oraz zakończenia. Używaj jego obserwatora do śledzenia postępu zadań. Jeśli obserwator zawiedzie, Pipeline anuluje uruchomienie i odrzuca je.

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

## Zarządzanie kolejką {#queue-management}

### Kolejka priorytetowa {#priority-queue}

Dla skończonej listy zadań posortuj opisy poleceń według priorytetu przed przekazaniem ich do `$.parallel`. Harmonogram zachowuje kolejność wysyłania w ramach limitu współbieżności. Zmiana priorytetu pracy już uruchomionej wymaga harmonogramowania specyficznego dla aplikacji.

## Wzorce koordynacji asynchronicznej {#async-coordination-patterns}

### Semafor do ograniczania zasobów {#semaphore-for-resource-limiting}

Współdziel jeden harmonogram dla zadań konkurujących o ten sam zasób. Osobne wywołania `$.parallel` mają niezależne limity. Sekcja krytyczna między procesami może korzystać z narzędzia `withFileLock` opartego na jądrze systemu w [Ops](../../ops/index.md).

### Synchronizacja barierowa {#barrier-synchronization}

Krok Pipeline z wieloma wpisami `dependsOn` staje się gotowy do uruchomienia po pomyślnym rozstrzygnięciu wszystkich tych zależności. Błąd pomija zależne zadania i pozostaje widoczny w końcowym wyniku.

## Potoki asynchroniczne {#async-pipelines}

### Konstruktor potoku {#pipeline-builder}

Używaj [Pipeline](../../ops/pipeline.md) dla grafów poleceń oraz [Workflow](../../ops/workflow.md) dla zadań przekazujących typowane dane aplikacji. Oba weryfikują zależności przed wykonaniem. Funkcje zwrotne muszą przestrzegać swojego sygnału anulowania.

## Asynchroniczne przetwarzanie strumieni {#async-stream-processing}

### Strumień transformujący dla wyjścia poleceń {#transform-stream-for-command-output}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';

await $`pnpm build`
  .timeout('5m')
  .stdout(createWriteStream('build.log', { mode: 0o600 }))
  .stderr(process.stderr);
```

Adapter lokalny przestrzega przeciwciśnienia (backpressure) zapisu oraz zakończenia strumienia. Zobacz [strumieniowanie](./streaming.md), aby poznać transformacje linii oraz anulowanie.

## Kompletny przykład asynchronicznego przepływu pracy {#complete-async-workflow-example}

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
