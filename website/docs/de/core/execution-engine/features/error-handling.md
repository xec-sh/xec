---
title: "Fehlerbehandlung"
description: "Fehlertypen, Exit-Code-Erklärung und Fehlerklassifizierung"
slug: "/de/docs/core/execution-engine/features/error-handling"
locale: "de"
canonicalId: "core/execution-engine/features/error-handling"
canonicalSha256: "b9c5769ed497b830"
---

# Fehlerbehandlung {#error-handling}

Verwenden Sie abgeschlossene Befehlsergebnisse für Entscheidungen anhand von Exit-Codes und klassifizierte Fehler für Störungen, die ein verlässliches Ergebnis verhindert haben. Das Wiederholen einer Operation ist eine davon getrennte Entscheidung: Eine verlorene Antwort beweist nicht, dass deren Auswirkung auf dem Zielsystem fehlgeschlagen ist.

## Überblick {#overview}

Die Fehlerbehandlung (`packages/core/src/core/error.ts`) bietet:

- **Result-Muster** für explizite Fehlerbehandlung
- **Eine stabile Fehlerklassifizierung** (`kind`) für programmatische Verzweigungen, unabhängig vom Wortlaut der Fehlermeldung
- **Automatische Wiederholungslogik** mit exponentiellem Backoff
- **Erhalt des Fehlerkontexts** über alle Adapter hinweg
- **Strategien für kontrollierte Degradierung** (Graceful Degradation)
- **Ereignisbasierte Protokollierung** und Wiederherstellung

## Result-Muster {#result-pattern}

### Grundlegende Verwendung {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Using nothrow() to get a Result instead of throwing
const result = await $`command-that-might-fail`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.error('Exit code:', result.exitCode);
  console.error('Stderr:', result.stderr);
}
```

### Definition des Result-Typs {#result-type-definition}

Importieren Sie `ExecutionResult` aus `@xec-sh/core`. Seine Eigenschaften `ok`, `exitCode`, `signal` und `cause` beschreiben den Abschluss. `stdout`, `stderr`, `stdall` und `buffer()` stellen erfasste Ausgaben bereit. Zu den Metadaten gehören `command`, `duration`, `startedAt`, `finishedAt`, `adapter`, `host` und `container`. `throwIfFailed()` wandelt ein nicht erfolgreiches abgeschlossenes Ergebnis in einen `CommandError` um.

In Xec 0.13.0 ändert `.nothrow()` ausschließlich die Behandlung eines abgeschlossenen, nicht erfolgreichen Ergebnisses. Fehler bei Eingabeauflösung, Authentifizierung, Prozessstart, Abbruch sowie Fehler mit ungewissem Ausgang bleiben Ablehnungen (Rejections) – auch über `.text()` und `.cache()`. Abgelehnte oder ungewisse Versuche werden nicht als abgeschlossene Ergebnisse zwischengespeichert; abgeschlossene Ergebnisse mit Exit-Code ungleich null können zwischengespeichert werden, wenn `.nothrow()` explizit gesetzt ist. Ein Adapter kann eine bestätigte Beendigung nach einem Abbruch als Ergebnis mit seinem Signal oder `aborted`-Nachweis melden. Er muss diesen Endzustand feststellen, anstatt ihn aus einem abgefangenen Fehler abzuleiten.

Die veröffentlichte Version 0.12.0 weist einen Defekt auf, der solche Fehler unter `.nothrow()` in einen synthetischen Exit-Code 1 umwandeln kann. Behandeln Sie diesen synthetischen Wert nicht als Nachweis für einen Abschluss auf dem Zielsystem oder als Berechtigung für einen Wiederholungsversuch; nutzen Sie den werfenden Pfad, bis Sie auf die korrigierte Version aktualisieren.

## Fehlerklassen {#error-classes}

`CommandError`, `ConnectionError`, `TimeoutError`, `AdapterError`, `DockerError`, `KubernetesError` und `MaxBufferExceededError` erben von `ExecutionError`. Dessen `code` identifiziert den Fehlertyp, `kind` klassifiziert die Störung und `details` enthält adapterspezifischen Kontext.

`RetryError` erbt von `Error` und protokolliert die versuchten Ergebnisse. Verwenden Sie die öffentlichen Klassen für `instanceof`-Prüfungen.

### Behandlung spezifischer Fehler {#handling-specific-errors}

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try {
  await $.ssh({ host: 'web-1', username: 'deploy' })`systemctl is-active api`;
} catch (error) {
  if (error instanceof CommandError) console.error('Service check exited', error.exitCode);
  else if (error instanceof ExecutionError) console.error('Transport failure', error.kind);
  throw error;
}
```

### Warum ein Fehler aufgetreten ist {#why-a-failure-failed}

```typescript
import { $, classifyFailure } from '@xec-sh/core';

try {
  await $.docker('api')`./migrate.sh`;
} catch (error) {
  const kind = classifyFailure(error);
  if (kind === 'outcome-unknown' || kind === 'connection-lost') {
    console.error('Inspect migration state before deciding whether to repeat it');
  }
  throw new Error(`Migration failed (${kind})`, { cause: error });
}
```

Die Klassifizierungen sind `command-failed`, `outcome-unknown`, `timeout`, `connection-lost`, `connection-refused`, `authentication`, `not-found`, `permission-denied`, `invalid-usage`, `host-key-mismatch` und `unknown`. `recoverable` kennzeichnet Verbindungsfehler, bei denen ein neuer Transport erfolgreich sein kann. Anwendungen müssen unabhängig davon feststellen, ob das Wiederholen einer Operation sicher ist.

## Wiederholungslogik {#retry-logic}

### Automatische Wiederholungen {#automatic-retries}

```typescript
import { $, retry } from '@xec-sh/core';

// retry() takes a function returning a command, not a chained call.
// It retries when the command throws a CommandError (the default for a
// command that isn't .nothrow()'d) — other failures propagate immediately.
const result = await retry(() => $`curl --fail --silent https://api.example.com/health`, {
  maxRetries: 5,
  initialDelay: 1000,      // ms before the first retry
  maxDelay: 10000,         // cap on the delay between retries
  backoffMultiplier: 2,    // exponential backoff
  onRetry: (attempt, result, nextDelay) => {
    console.log(`Retry ${attempt} after exit code ${result.exitCode}, waiting ${nextDelay}ms`);
  }
});
```

Sind alle Versuche ausgeschöpft, wird ein `RetryError` geworfen, der `attempts`, `lastResult` sowie alle Zwischenergebnisse in `results` enthält:

```typescript
import { $, retry, RetryError } from '@xec-sh/core';

try {
  await retry(() => $`curl --fail --silent https://api.example.com/health`, { maxRetries: 3 });
} catch (error) {
  if (error instanceof RetryError) {
    console.log(`Failed after ${error.attempts} attempts`);
    console.log('Last exit code:', error.lastResult.exitCode);
  }
}
```

Dieselben Optionen stehen als verkettbare Methode zur Verfügung und gelten für jeden Befehl, der über die abgeleitete Engine ausgeführt wird – praktisch, wenn Sie nicht jeden Aufruf einzeln in `retry(() => ...)` einwickeln möchten:

```typescript
await $.retry({ maxRetries: 3 })`unstable-service`;
```

### Bedingte Wiederholungen {#conditional-retries}

```typescript
import { $, retry } from '@xec-sh/core';

await retry(() => $`curl --fail --silent --show-error https://api.example.com/health`, {
  maxRetries: 3,
  initialDelay: 500,
  jitter: true,
  isRetryable: result => [7, 28, 52, 56].includes(result.exitCode),
});
```

Dieses Beispiel wiederholt eine schreibgeschützte Integritätsprüfung bei ausgewählten `curl`-Verbindungsfehlern. Ein Transportfehler außerhalb von `CommandError` wird sofort weitergegeben.

### Backoff {#backoff}

```typescript
import { $, retry } from '@xec-sh/core';

await retry(() => $`curl --fail --silent https://api.example.com/health`, {
  maxRetries: 3,
  initialDelay: 500,
  maxDelay: 5000,
  backoffMultiplier: 2,
  jitter: true,
  isRetryable: result => [7, 28].includes(result.exitCode),
});
```

`backoffMultiplier: 1` ergibt eine konstante Verzögerung. `maxRetries` schließt den ersten Versuch nicht mit ein. Dieselben Kernoptionen stehen über `$.retry(options)` zur Verfügung.

## Fehlerkontext {#error-context}

### Kontext aus einem Ergebnis oder Fehler lesen {#reading-context-from-a-result-or-error}

```typescript
const remote = $.ssh({ host: 'server.com', username: 'user' });

const result = await remote`failing-command`.nothrow();
if (!result.ok) {
  console.log('Context:', {
    adapter: result.adapter,
    host: result.host,
    command: result.command,
    duration: result.duration,
  });
}
```

Alles, was ein `ExecutionError` über den Fehlschlag weiß, steht in `.details` – die Struktur hängt von der jeweiligen Klasse ab. `CommandError.details` enthält `exitCode`, `signal`, `stdout`, `stderr`, `duration` und `callSite`; `ConnectionError.details` enthält `host` und `originalError`.

```typescript
import { $, CommandError } from '@xec-sh/core';
const remote = $.ssh({ host: 'web-1', username: 'deploy' });
try {
  await remote`failing-command`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Failed at:', error.callSite);
    console.log('Stderr:', error.stderr);
  }
}
```

### Benutzerdefinierten Kontext hinzufügen {#adding-custom-context}

Es gibt keine eingebaute Möglichkeit, beliebigen benutzerdefinierten Kontext (einen Deployment-Namen, eine Service-Version) an einen geworfenen Fehler anzuhängen. Verwenden Sie stattdessen die standardmäßige `cause`-Kette:

```typescript
try {
  await $`command`;
} catch (error) {
  throw new Error('deployment failed for web-api@1.2.3', { cause: error });
}
```

## Fehlerwiederherstellung {#error-recovery}

### Fallback-Ketten {#fallback-chains}

Definieren Sie alternative Ziele nur für Lesevorgänge, deren Datenkonsistenz eine Ersetzung erlaubt. Ein fehlgeschlagenes Deployment oder eine fehlgeschlagene Migration erfordert eine Prüfung des ursprünglichen Ziels. Bewahren Sie den ursprünglichen Fehler, wenn Sie die nicht verfügbare Operation melden. Xec stellt die Fehlerklassifizierung bereit, damit die Anwendung diese Entscheidung treffen kann.

### Circuit-Breaker-Muster {#circuit-breaker-pattern}

Ein Circuit Breaker gehört zur Service-Richtlinie des Aufrufers. Definieren Sie Fehlerschwelle, Abklingzeit, schreibgeschützte Wiederherstellungsprüfung und gemeinsamen Zustand explizit, wenn ein Workflow dies benötigt. Xec stellt für diese Richtlinie klassifizierte Fehler und Ausführungsereignisse bereit. Sein SSH-Verbindungspool verwaltet die Transport-Wiederverwendung unabhängig davon.

## Timeout-Behandlung {#timeout-handling}

### Befehls-Timeouts {#command-timeouts}

```typescript
import { ExecutionError } from '@xec-sh/core';

// Simple timeout
try {
  await $`long-running-command`.timeout(5000);  // 5 seconds
} catch (error) {
  if (error instanceof ExecutionError && error.kind === 'timeout') {
    console.log('Command timed out:', error.message);
  }
}

// Timeout with a custom signal
await $`server-process`.timeout(10000, 'SIGTERM');

// A duration string reads better than a bare number of milliseconds
await $`graceful-shutdown`.timeout('10s', 'SIGTERM');
```

`.timeout()` akzeptiert eine Dauer und ein optionales Signal — es gibt keine separate Grace-Period-Option, um nach einem erfolglosen Signal ein `SIGKILL` zu erzwingen.

Ein bestätigtes lokales Timeout kann einen `TimeoutError` erzeugen. Nach dem Versand an ein Remote-Ziel kann eine Fristüberschreitung stattdessen einen `ExecutionOutcomeUnknownError` erzeugen, weil kein Abschluss bestätigt wurde. Behandeln Sie sowohl `timeout` als auch `outcome-unknown` entsprechend ihrem Nachweis; wer nur `timeout` prüft, übersieht ungewisse Remote-Operationen. Ein Timeout oder ein geschlossener Kanal allein beweist keine Beendigung auf dem Zielsystem.

### Kaskadierende Timeouts {#cascading-timeouts}

```typescript
// Different timeouts for different stages
async function deployWithTimeouts() {
  const remote = $.ssh({ host: 'server.com', username: 'deploy' });
  
  // Quick commands with short timeout
  await remote`git pull`.timeout(10000);
  
  // Build with longer timeout
  await remote`npm run build`.timeout(60000);
  
  // Deployment with very long timeout
  await remote`npm run deploy`.timeout(300000);
}
```

## Validierung und Zusicherungen {#validation-and-assertions}

### Eingabevalidierung {#input-validation}

```typescript
import { $ } from '@xec-sh/core';

async function checkService(service: string) {
  const allowed = new Set(['api', 'worker']);
  if (!allowed.has(service)) throw new Error('Unknown managed service');
  return $`systemctl is-active ${service}`;
}

console.log(await checkService('api'));
```

Validieren Sie die Operation und ihre Argumente vor der Ausführung. Template-Interpolation maskiert Argumentwerte. Eine Befehlszeichenkette nur auf wenige verbotene Teilzeichenketten zu prüfen, beweist nicht, dass das gesamte Shell-Programm sicher ist.

### Ausgabezusicherungen {#output-assertions}

Auf `ProcessPromise` gibt es kein eingebautes `.assert()` — prüfen Sie das Ergebnis direkt:

```typescript
const result = await $`echo "test"`;
if (result.exitCode !== 0 || !/test/.test(result.stdout)) {
  throw new Error(`Unexpected output: ${result.stdout}`);
}

// Or against a health check's parsed output
const status = await $`health-check`.json();
if (status.status !== 'healthy') {
  throw new Error('Health check failed');
}
```

## Fehleraggregation {#error-aggregation}

### Parallele Fehlerbehandlung {#parallel-error-handling}

```typescript
import { $, parallel } from '@xec-sh/core';

// parallel() sorts commands into succeeded/failed by exit code, so a
// .nothrow()'d failure lands in `failed` as an ExecutionResult rather than
// rejecting the whole batch
async function deployToAllServers(servers: string[]) {
  const { failed } = await parallel(
    servers.map(server => $.ssh(server)`deploy.sh`.nothrow())
  );
  
  if (failed.length > 0) {
    console.error('Deployment failures:', failed);
    throw new Error(`${failed.length} of ${servers.length} servers failed`);
  }
}
```

### Fehlerzusammenfassungen {#error-summaries}

```typescript
import { ExecutionError } from '@xec-sh/core';
// Summarize multiple errors
class ErrorSummary {
  private errors: ExecutionError[] = [];
  
  add(error: ExecutionError) {
    this.errors.push(error);
  }
  
  getSummary() {
    const byCode = this.errors.reduce((acc, err) => {
      acc[err.code] = (acc[err.code] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    
    return {
      total: this.errors.length,
      byCode,
      mostCommon: Object.entries(byCode)
        .sort(([,a], [,b]) => b - a)[0],
      samples: this.errors.slice(0, 3)
    };
  }
}
```

## Protokollierung und Debugging {#logging-and-debugging}

### Fehlerprotokollierung {#error-logging}

`command:complete` meldet Ergebnisse, die vom Adapter zurückgegeben wurden. Ein abgeschlossener Exit-Code ungleich null mit `.nothrow()` erreicht daher dieses Ereignis. Bei der standardmäßigen werfenden Richtlinie wird derselbe Exit-Code zu einem `CommandError` und erreicht zusammen mit Transport- und Ausführungsfehlern `command:error`. Halten Sie Observer für Ergebnisse und Ablehnungen konsistent mit der für den Befehl verwendeten Richtlinie:

```typescript
$.on('command:complete', ({ command, exitCode, duration }) => {
  if (exitCode !== 0) {
    console.error({ level: 'ERROR', command, exitCode, duration });
  }
});

$.on('command:error', ({ command, error, duration, timestamp }) => {
  console.error({
    timestamp: timestamp.toISOString(),
    level: 'ERROR',
    command,
    error,      // the error message, as a string
    duration,
  });
});

// $.verbose echoes every command (with secrets masked) to stderr before it
// runs — the closest built-in equivalent to a debug mode. It only exists on
// the top-level global $; a derived engine needs .config.set({ verbose: true }).
$.verbose = true;
await $`failing-command`;
```

### Fehlertelemetrie {#error-telemetry}

```typescript
// Event listeners do not turn background I/O into awaited execution work.
// Handle delivery failure locally; do not let telemetry hide command failure.
$.on('command:error', ({ command, error, duration }) => {
  void fetch('https://telemetry.example.com/errors', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    signal: AbortSignal.timeout(5_000),
    body: JSON.stringify({
      service: 'xec-automation',
      command,
      error,
      duration,
      timestamp: Date.now()
    })
  }).then(response => {
    if (!response.ok) console.error('Error telemetry was rejected', response.status);
  }).catch(() => console.error('Error telemetry could not be delivered'));
});
```

## Bewährte Praktiken {#best-practices}

### Empfohlen ✅ {#dos-}

Klassifizieren Sie den tatsächlichen Fehler, bewahren Sie die Ursache (`cause`), begrenzen Sie Wiederholungen und Fristen und prüfen Sie den Zustand nach einem ungewissen Remote-Ausgang. Halten Sie Authentifizierungsfehler, Autorisierungsfehler und abgeschlossene Exit-Codes ungleich null in der Diagnose unterscheidbar.

### Zu vermeiden ❌ {#donts-}

Vermeiden Sie es, Nebeneffekte allein deshalb zu wiederholen, weil eine Verbindung wiederherstellbar ist, fehlgeschlagene Ergebnisse zu verschlucken oder nach einer ungewissen Änderung das Ziel zu wechseln. Melden Sie die Operation und das Ziel zusammen mit dem ursprünglichen Fehler.

## Implementierungsdetails {#implementation-details}

Die Fehlerbehandlung ist implementiert in:
- `packages/core/src/types/result.ts` – Definition des Typs `ExecutionResult`
- `packages/core/src/core/result.ts` – Implementierung von `ExecutionResult`
- `packages/core/src/core/error.ts` – Fehlerklassen und `explainExitCode`
- `packages/core/src/core/failure-kind.ts` – Klassifizierung `FailureKind`
- `packages/core/src/utils/retry-adapter.ts` – Implementierung der Wiederholungslogik

## Siehe auch {#see-also}

- [Ausführungs-API](/de/docs/core/execution-engine/api/execution-api)
- [Verbindungs-Pooling](/de/docs/core/execution-engine/features/connection-pooling)
- [Leistungsoptimierung](/de/docs/core/execution-engine/performance/optimization)
- [Debugging-Leitfaden](/de/docs/guides/development/debugging)
