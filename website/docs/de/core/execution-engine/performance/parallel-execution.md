---
title: "Parallele Ausführung"
description: "Befehle nebenläufig über verschiedene Umgebungen hinweg ausführen"
slug: "/de/docs/core/execution-engine/performance/parallel-execution"
locale: "de"
canonicalId: "core/execution-engine/performance/parallel-execution"
canonicalSha256: "a07d151fad8238d0"
---

# Parallele Ausführung {#parallel-execution}

Führen Sie Befehle nebenläufig über mehrere Umgebungen hinweg aus, um den Durchsatz zu maximieren und die Gesamtausführungszeit zu verkürzen.

## Überblick {#overview}

Die parallele Ausführung (`packages/core/src/utils/parallel.ts`) bietet:

- **Nebenläufige Befehlsausführung** über verschiedene Umgebungen hinweg
- **Begrenzung der Nebenläufigkeit**, um Ressourcenerschöpfung zu verhindern
- **Ergebnisaggregation** mit Fehlerbehandlung
- **Fortschrittsverfolgung** für lang laufende Operationen

## Die reale API {#the-real-api}

`parallel(commands, options)` führt Lazy-Befehle mit einer Begrenzung der Nebenläufigkeit aus und gibt geordnete `results`, `succeeded`, `failed` sowie die verstrichene `duration` zurück. Ein durch ein Signal beendetes oder mit einem Exit-Code ungleich null abgeschlossenes Ergebnis landet in `failed`, auch wenn `.nothrow()` aktiviert ist. Ein abgelehnter Befehl landet als Fehler in `failed`.

```typescript
import { $, parallel } from '@xec-sh/core';

const outcomes = await parallel([$`node --version`, $`git --version`], { maxConcurrent: 2 });
console.log(outcomes.results);
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Tool checks failed');
```

`$.parallel` bietet `all`, `settled`, `race`, `map`, `filter`, `some` und `every`. Die Callbacks von `map` und `filter` geben einen Befehl zurück. `$.batch` akzeptiert `concurrency` und `onProgress`.

## Grundlegende parallele Ausführung {#basic-parallel-execution}

### Promise.all-Muster {#promiseall-pattern}

```typescript
import { $ } from '@xec-sh/core';

const results = await Promise.all([$`node --version`, $`git --version`]);
console.log(results.map(result => result.stdout.trim()));
```

`ProcessPromise` ist ein Lazy-Thenable, das von nativen Promise-Kombinatoren akzeptiert wird. `Promise.all` lehnt ab, sobald eine Eingabe fehlschlägt, während die übrigen Befehle weiterlaufen können.

### Promise.allSettled für Ausfallsicherheit {#promiseallsettled-for-resilience}

```typescript
// Continue even if some fail
const results = await Promise.allSettled([
  $`risky-command1`,
  $`risky-command2`,
  $`risky-command3`
]);

// Separate successes and failures
const successes = results
  .filter(r => r.status === 'fulfilled')
  .map(r => r.value);

const failures = results
  .filter(r => r.status === 'rejected')
  .map(r => r.reason);

console.log(`${successes.length} succeeded, ${failures.length} failed`);
```

`parallel()` und `$.parallel.settled()` weiter oben liefern dieselbe Aufteilung in `succeeded`/`failed`, ohne dass die Ergebnisse von `Promise.allSettled` entpackt werden müssen.

## Nebenläufigkeitssteuerung {#concurrency-control}

### Parallelität begrenzen {#limiting-parallelism}

```typescript
import { $, parallel } from '@xec-sh/core';

const files = ['README.md', 'package.json', 'pnpm-lock.yaml'];
const outcomes = await parallel(files.map(file => $`wc -c ${file}`), { maxConcurrent: 2 });
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'File measurement failed');
```

`maxConcurrent` muss eine positive sichere Ganzzahl oder `Infinity` sein; ein ungültiges Limit führt vor der Ausführung zur Ablehnung. `maxConcurrency` ist ein Alias. Derselbe Scheduler und dasselbe Limit gelten für `filter` und `some`; beide warten auf gestartete Aufgaben, bevor sie zurückkehren.

`timeout` ist eine Frist pro Befehl in Millisekunden (`0` deaktiviert sie). Sie kombiniert sich mit dem vorhandenen Abbruchsignal des Befehls und dem umgebenden `within()`-Scope. Halten Sie `ProcessPromise`-Eingaben lazy, damit der Scheduler sein Limit und seine Frist vor der Ausführung anwenden kann. Ein explizit an anderer Stelle gestarteter Befehl besitzt bereits seine eigene Laufzeit.

## Map-Reduce-Muster {#map-reduce-pattern}

### Paralleles Map {#parallel-map}

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
const outcomes = await $.parallel.map(files, file => $`wc -c ${file}`, { maxConcurrent: 2 });
console.log(outcomes);
```

### Reduce mit Parallelität {#reduce-with-parallelism}

```typescript
import { $, parallel } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
const outcomes = await parallel(files.map(file => $`wc -c < ${file}`), { maxConcurrent: 2 });
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'File measurement failed');
const total = outcomes.succeeded.reduce((bytes, result) => bytes + Number(result.stdout.trim()), 0);
console.log(total);
```

## Fortschrittsverfolgung {#progress-tracking}

```typescript
import { $ } from '@xec-sh/core';

const checks = ['node --version', 'git --version'];
const outcomes = await $.batch(checks, {
  concurrency: 2,
  onProgress: (completed, total, succeeded, failed) => {
    console.log(`${completed}/${total}, ${succeeded} succeeded, ${failed} failed`);
  },
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Checks failed');
```

## Fehlerbehandlung bei paralleler Ausführung {#error-handling-in-parallel}

### Behandlung von Teilfehlern {#partial-failure-handling}

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1.example.com', 'web-2.example.com'];
const outcomes = await parallel(
  hosts.map(host => $.ssh({ host, username: 'deploy' })`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 },
);
outcomes.results.forEach((outcome, index) => console.log(hosts[index], outcome));
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Some services are unavailable');
```

### Fast-Fail vs. Fail-Safe {#fast-fail-vs-fail-safe}

Bei endlicher Nebenläufigkeit stoppt `stopOnError: true` das Planen neuer Aufgaben nach einem beobachteten Fehler. Bereits gestartete Befehle laufen zu Ende. `stopOnError: false` ist der Standardwert und sammelt jedes Ergebnis ein. Unbegrenzte Nebenläufigkeit reicht alle Befehle ein, bevor Ergebnisse beobachtet werden können; verwenden Sie daher ein endliches Limit, wenn das Stoppen weiterer Arbeit wichtig ist.

```typescript
import { $, parallel } from '@xec-sh/core';

const outcomes = await parallel([$`pnpm test:unit`, $`pnpm test:integration`], {
  maxConcurrent: 1,
  stopOnError: true,
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Test sequence stopped');
```

## Best Practices {#best-practices}

### Empfehlungen ✅ {#dos-}

Halten Sie Befehle lazy, bis der Limiter sie einplant. Wählen Sie ein für die Zielressourcen geeignetes Limit, behalten Sie die Zuordnung zwischen Eingabe und Ergebnis bei und melden Sie alle beobachteten Fehler. Verwenden Sie Task-Abhängigkeiten für Operationen, die eine feste Reihenfolge erfordern.

### Zu vermeiden ❌ {#donts-}

Vermeiden Sie es, jeden Befehl bereits zu starten, bevor Sie ihn an den Limiter übergeben. Ein fehlgeschlagenes Promise bricht keine Geschwister-Operationen ab. Prüfen Sie den Zustand gestarteter Mutationen, bevor Sie einen Batch erneut ausführen.

## Implementierungsdetails {#implementation-details}

Die parallele Ausführung ist implementiert in:
- `packages/core/src/utils/parallel.ts` - `parallel()`, `ParallelEngine` (`$.parallel`)
- `packages/core/src/utils/parallel-default.ts` - der eigenständige `parallel()`-Export, gebunden an das Standard-`$`
- `packages/core/src/utils/retry-adapter.ts` - der eigenständige `retry()`-Export und `RetryError`

## Siehe auch {#see-also}

- [Leistungsoptimierung](/de/docs/core/execution-engine/performance/optimization)
- [Verbindungswiederverwendung](/de/docs/core/execution-engine/performance/connection-reuse)
- [Fehlerbehandlung](/de/docs/core/execution-engine/features/error-handling)
- [Komposition](/de/docs/core/execution-engine/api/composition)
