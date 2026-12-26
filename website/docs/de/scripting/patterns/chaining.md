---
title: "Verkettungsmuster"
description: "Ausführungseinstellungen, Pipelines und Ergebnistransformationen mit öffentlichen Xec-APIs zusammensetzen"
slug: "/de/docs/scripting/patterns/chaining"
locale: "de"
canonicalId: "scripting/patterns/chaining"
canonicalSha256: "6c9c56e2267498e4"
---

# Muster zur Methodenverkettung {#method-chaining-patterns}

Konfigurieren Sie einen Befehl vor dem Start, warten Sie auf sein Ergebnis und transformieren Sie es anschließend. Gemeinsame Engines übertragen Standardwerte über mehrere Befehle hinweg. Pipeline und Workflow beschreiben Abhängigkeiten zwischen Schritten.

## Grundlegende Methodenverkettung {#basic-method-chaining}

### Verkettungsmethoden von ProcessPromise {#processpromise-chain-methods}

```typescript
import { $ } from '@xec-sh/core';

const result = await $`pnpm test`
  .cwd('./app')
  .env({ CI: 'true' })
  .timeout('2m')
  .quiet();
console.log(result.exitCode);
```

Jeder Befehl wird genau einmal ausgeführt. Mehrfaches Awaiten desselben `ProcessPromise` beobachtet dieselbe Ausführung. Wenden Sie Modifikatoren an, bevor Sie `await` verwenden, `.spawned` lesen oder das Ergebnis pipen.

### Bedingte Verkettung {#conditional-chaining}

```typescript
import { $ } from '@xec-sh/core';

const command = $`pnpm test`.timeout(process.env.CI ? '5m' : '2m');
if (process.env.CI) command.env({ CI: 'true' });
await command;
```

## Builder-Muster-Ketten {#builder-pattern-chains}

### Befehls-Builder {#command-builder}

Eine mit `.cd()`, `.env()` und `.timeout()` konfigurierte Engine stellt wiederverwendbare Standardwerte bereit. Modifikatoren pro Befehl können diese überschreiben.

```typescript
import { $ } from '@xec-sh/core';

const app = $.cd('./app').env({ NODE_ENV: 'test' }).timeout('2m');
await app`pnpm lint`;
await app`pnpm test`.timeout('5m');
```

### Pipeline-Builder {#pipeline-builder}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('verify')
  .step('types', { run: 'pnpm typecheck', timeout: 120_000 })
  .step('test', { run: 'pnpm test', timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'test'] })
  .run({}, { concurrency: 2 });

if (!result.success) throw new Error('Verification failed');
```

Die Pipeline validiert Abhängigkeiten vor der Ausführung. Ihr Ergebnis enthält fehlgeschlagene, übersprungene und abgebrochene Schritte. Der Aufrufer muss `success` prüfen, wenn er entscheidet, ob fortgefahren werden soll.

## Funktionale Verkettung {#functional-chaining}

### Komposition mit der Pipe-Funktion {#pipe-function-composition}

Transformieren Sie abgeschlossene Ausgaben mit gewöhnlichen typisierten Funktionen.

```typescript
import { $ } from '@xec-sh/core';

const branches = (await $`git branch --format=${'%(refname:short)'}`.lines())
  .map(branch => branch.trim())
  .filter(Boolean)
  .sort();
console.log(branches);
```

### Verkettbarer Wrapper {#chainable-wrapper}

Verwenden Sie die öffentliche Engine, um ein Anwendungsverzeichnis einmalig zu binden. Eine kleine Domänenfunktion kann deren `ProcessPromise` zurückgeben und bewahrt dabei `.timeout()`, `.signal()` und `.nothrow()` für Aufrufer.

```typescript
import { $ } from '@xec-sh/core';

function checkProject(directory: string) {
  return $.cd(directory)`pnpm typecheck`;
}
await checkProject('./app').timeout('2m');
```

## Komplexe Verkettungsmuster {#complex-chain-patterns}

### Verzweigende Ketten {#branching-chains}

```typescript
import { $ } from '@xec-sh/core';

const branch = await $`git branch --show-current`.text();
if (branch.trim() === 'main') {
  await $`pnpm test`;
} else {
  await $`pnpm typecheck`;
}
```

### Ketten-Router {#chain-router}

Validieren Sie eine externe Auswahl gegen die Befehle, die Ihre Anwendung zulässt. Halten Sie Skripttext im Eigentum der Anwendung.

```typescript
import { $ } from '@xec-sh/core';

const commands = new Map([
  ['test', 'pnpm test'],
  ['build', 'pnpm build'],
]);
const command = commands.get(process.argv[2] ?? 'test');
if (!command) throw new Error('Choose test or build');
await $.exec(command).timeout('5m');
```

## Asynchrone Verkettungsmuster {#async-chain-patterns}

### Sequenzielle Kette {#sequential-chain}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
await $`pnpm test`;
```

Das Standardverhalten eines Befehls wirft bei einem fehlgeschlagenen Exit eine Ausnahme. Eine fehlgeschlagene Installation verhindert daher, dass die nächste Anweisung ausgeführt wird.

### Parallele Kette {#parallel-chain}

Übergeben Sie Befehlsbeschreibungen an den Scheduler, sodass dieser steuert, wann jeder Befehl startet.

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(
  ['pnpm typecheck', 'pnpm lint', 'pnpm test'],
  { maxConcurrent: 2, timeout: 300_000 },
);
if (result.failed.length) throw new AggregateError(result.failed, 'Checks failed');
```

Ein bereits gestartetes Promise verbraucht Ressourcen, bevor der Scheduler es erhält. Übergeben Sie Strings oder `Command`-Objekte, wenn das Nebenläufigkeitslimit den Startzeitpunkt steuern muss.

## Transformationsketten {#transformation-chains}

### Ergebnistransformationskette {#result-transformer-chain}

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git status --porcelain`.quiet();
const paths = result.stdout.split(/\r?\n/).filter(Boolean).map(line => line.slice(3));
console.log({ changedFiles: paths.length, paths });
```

`ProcessPromise.pipe()` transformiert gepufferte Befehlsausgaben nach dem Abschluss. Live-Ausgaben verwenden `.stdout()`, `.stderr()` oder den asynchronen Zeilen-Iterator. Siehe [Stream-Verarbeitung](./streaming.md).

## Vollständiges Verkettungsbeispiel {#complete-chaining-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('package')
  .env({ CI: 'true' })
  .step('install', { run: 'pnpm install --frozen-lockfile', timeout: 180_000 })
  .step('types', { run: 'pnpm typecheck', dependsOn: ['install'], timeout: 120_000 })
  .step('test', { run: 'pnpm test', dependsOn: ['install'], timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'test'], timeout: 180_000 })
  .run({}, {
    concurrency: 2,
    onEvent(event) {
      if (event.type === 'step-complete') console.log(event.step, event.result.success);
    },
  });

if (!result.success) process.exitCode = 1;
```
