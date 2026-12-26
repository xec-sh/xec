---
title: "Muster für die Fehlerbehandlung"
description: "Muster für die Fehlerbehandlung in Produktionsskripten"
slug: "/de/docs/scripting/patterns/error-handling"
locale: "de"
canonicalId: "scripting/patterns/error-handling"
canonicalSha256: "65b366f49e274c7a"
---

# Muster für die Fehlerbehandlung {#error-handling-patterns}

Eine robuste Fehlerbehandlung ist für Produktionsskripte entscheidend. Dieser Leitfaden behandelt umfassende Muster zur Fehlerbehandlung für Xec-Skripte – vom einfachen Try-Catch bis hin zu fortgeschrittenen Wiederherstellungsstrategien.

## Grundlegende Fehlerbehandlung {#basic-error-handling}

### Try-Catch-Muster {#try-catch-pattern}

```typescript
import { $, CommandError, sanitizeErrorForDiagnostics } from '@xec-sh/core';

try {
  await $`pnpm test`.timeout('2m');
} catch (error) {
  const diagnostic = sanitizeErrorForDiagnostics(error instanceof Error ? error : new Error(String(error)));
  console.error(diagnostic.message);
  if (error instanceof CommandError) console.error('Exit code', error.exitCode);
  process.exitCode = 1;
}
```

### Befehle ohne Exception {#non-throwing-commands}

Verwenden Sie `.nothrow()`, um Ausnahmen zu verhindern und Fehler manuell zu behandeln:

```javascript
const result = await $`test -f /nonexistent`.nothrow();

if (result.exitCode !== 0) {
  console.log('File does not exist');
} else {
  console.log('File exists');
}

// Using the ok property
if (!result.ok) {
  console.error('Command failed:', result.cause);
}
```

`result.ok` ist nur dann `true`, wenn der Befehl mit null beendet und nicht durch ein Signal abgebrochen wurde; ist es `false`, liefert `result.cause` den kurzen Grund (`exitCode: 1` oder `signal: SIGTERM`).

## Muster zur Fehlerwiederherstellung {#error-recovery-patterns}

### Wiederholung mit exponentiellem Backoff {#retry-with-exponential-backoff}

Erstellen Sie bei jedem Versuch einen frischen Befehl. Wiederholen Sie nur Operationen, deren Effekte sicher wiederholt werden können.

```typescript
import { $ } from '@xec-sh/core';
import { RetryPolicy } from '@xec-sh/ops';

const signal = AbortSignal.timeout(30_000);
const policy = RetryPolicy.create()
  .maxAttempts(3)
  .backoff('exponential', { initial: 250, max: 2_000 })
  .signal(signal)
  .build();
await policy.execute(() => $`pg_isready -h localhost -p 5432`.signal(signal).timeout('5s'));
```

Ein Transportfehler nach einer Zustandsänderung kann zu einem unbekannten Ergebnis führen. Überprüfen Sie den resultierenden Zustand, bevor Sie diese Änderung wiederholen.

### Circuit-Breaker-Muster {#circuit-breaker-pattern}

Ein langlebiger Aufrufer kann die Annahme neuer Arbeit nach wiederholten Fehlschlägen stoppen und nach einer Abkühlphase eine Wiederherstellung testen. Halten Sie diesen Zustand im besitzenden Service und erfassen Sie das betroffene Ziel. Xec liefert Ausführung und Abbruch für angenommene Befehle. Ein kurzlebiges Skript kann bei der ersten fehlgeschlagenen Vorbedingung anhalten.

### Fallback-Strategie {#fallback-strategy}

Der alternative Endpunkt muss denselben Lesevertrag erfüllen. Bewahren Sie beide Ursachen auf, wenn keine der beiden Quellen erfolgreich ist.

```typescript
import { $ } from '@xec-sh/core';

async function readData() {
  try {
    return await $`curl --fail https://primary-api.example.com/data`.timeout('5s').text();
  } catch (primaryError) {
    try {
      return await $`curl --fail https://backup-api.example.com/data`.timeout('5s').text();
    } catch (fallbackError) {
      throw new AggregateError([primaryError, fallbackError], 'Both data sources failed');
    }
  }
}
const data = await readData();
console.log(data);
```

## Strukturierte Fehlertypen {#structured-error-types}

### Benutzerdefinierte Fehlerklassen {#custom-error-classes}

Fügen Sie Domänenkontext hinzu, während die ursprüngliche Ursache erhalten bleibt.

```typescript
class VerificationError extends Error {
  constructor(readonly target: string, cause: unknown) {
    super(`Verification failed for ${target}`, { cause });
    this.name = 'VerificationError';
  }
}
```

## Fehlerkontext und Protokollierung {#error-context-and-logging}

### Kontextuelle Fehlerkapselung {#contextual-error-wrapping}

```typescript
import { $ } from '@xec-sh/core';

async function checkHost(host: string) {
  try {
    return await $.ssh(`deploy@${host}`)`uptime`.timeout('30s');
  } catch (cause) {
    throw new Error(`Health check failed for ${host}`, { cause });
  }
}
```

### Strukturierte Protokollierung {#structured-logging}

Verwenden Sie den gemeinsamen Sanitizer, wenn Sie Fehler in Diagnosedaten schreiben.

```typescript
import { $, sanitizeErrorForDiagnostics } from '@xec-sh/core';

try {
  await $`pnpm test`;
} catch (error) {
  const diagnostic = sanitizeErrorForDiagnostics(error instanceof Error ? error : new Error(String(error)));
  console.error(JSON.stringify({ event: 'test-failed', message: diagnostic.message }));
  process.exitCode = 1;
}
```

## Kontrollierte Degradierung {#graceful-degradation}

### Feature-Flags {#feature-flags}

Prüfen Sie optionale Vorbedingungen vor dem Versand. Halten Sie absichtlich übersprungene Fähigkeiten im Ergebnis fest. Eine erforderliche Vorbedingung sollte die Operation fehlschlagen lassen.

### Behandlung von Teilerfolgen {#partial-success-handling}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(['pnpm typecheck', 'pnpm lint'], { maxConcurrent: 2 });
console.log({ succeeded: result.succeeded.length, failed: result.failed.length });
if (result.failed.length) throw new AggregateError(result.failed, 'Verification incomplete');
```

## Bereinigung und Ressourcenverwaltung {#cleanup-and-resource-management}

### Finally-Blöcke {#finally-blocks}

```typescript
import { $ } from '@xec-sh/core';

const tunnel = await $.ssh('deploy@bastion.example.com').tunnel({
  localPort: 0, remoteHost: '127.0.0.1', remotePort: 8080,
});
try {
  const response = await fetch(`http://127.0.0.1:${tunnel.localPort}/health`, {
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await tunnel.close();
}
```

### Ressourcenpool mit Fehlerwiederherstellung {#resource-pool-with-error-recovery}

Der SSH-Adapter besitzt seinen Verbindungspool. Verwenden Sie eine Engine und stabile Zieloptionen wieder und warten Sie auf die Freigabe, wenn die besitzende Anwendung endet. Ein Befehlsergebnis besteht aus Ausführungsdaten und besitzt keine Methode zur Ressourcenfreigabe.

## Fehleraggregation {#error-aggregation}

### Sammeln mehrerer Fehler {#collecting-multiple-errors}

```typescript
import { $ } from '@xec-sh/core';

const results = await Promise.allSettled([$`pnpm lint`, $`pnpm typecheck`]);
const failures: unknown[] = [];
for (const result of results) {
  if (result.status === 'rejected') failures.push(result.reason);
}
if (failures.length) throw new AggregateError(failures, 'Project checks failed');
```

## Vollständiges Beispiel für die Fehlerbehandlung {#complete-error-handling-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('verify-and-build')
  .step('types', { run: 'pnpm typecheck', timeout: 120_000 })
  .step('tests', { run: 'pnpm test', timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'tests'], timeout: 180_000 })
  .run({}, { concurrency: 2 });
for (const step of result.steps) console.log(step.name, step.success, step.skipped, step.error);
if (!result.success) process.exitCode = 1;
```
