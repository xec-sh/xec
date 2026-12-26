---
sidebar_position: 2
title: "Fehlerbehandlung"
description: "Befehlsfehler klassifizieren, Ergebnisse bewahren und Wiederherstellung verifizieren"
slug: "/de/docs/guides/advanced/error-handling"
locale: "de"
canonicalId: "guides/advanced/error-handling"
canonicalSha256: "fda8736b6c025667"
---

# Fehlerbehandlung {#error-handling}

## Problemstellung {#problem}

Ein Befehl kann vor dem Start fehlschlagen, mit einem Fehlercode enden, ein
Zeitlimit überschreiten oder nach einer Änderung des Remote-Zustands die
Verbindung verlieren. Zeichnen Sie das beobachtete Ergebnis auf und lassen Sie
die Anwendung entscheiden, welche Vorgänge sicher wiederholt werden können.

Die CLI-Diagnose bewahrt verschachtelte `Error.cause`-Erklärungen sowie
parallele Fehler aus `AggregateError`. Die Textausgabe zeigt sie an, ohne dass
der Verbose-Modus erforderlich ist; JSON und YAML enthalten ein `causes`-Array.
Beide verwenden dieselbe Schwärzung von Zugangsdaten. Zyklische Referenzen
werden dedupliziert; ein Limit von 32 Ursachen wird explizit gemeldet, wenn
weitere Einträge ausgelassen werden.

## Voraussetzungen {#prerequisites}

- Xec-CLI und ihre öffentlichen Pakete
- JavaScript-Promises und `async`/`await`
- Eine anwendungsspezifische Integritätsprüfung und ein Wiederherstellungsverfahren für Deployments

## Lösung {#solution}

### Schritt 1: Grundlegende Fehlerbehandlung {#step-1-basic-error-handling}

Xec lehnt Exit-Codes ungleich null standardmäßig ab. `CommandError` stellt das
Ergebnis des fehlgeschlagenen Befehls bereit. `ExecutionError.kind` klassifiziert
zudem Transport- und Lebenszyklusfehler.

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) {
    console.error(error.exitCode, error.stderr);
  } else if (error instanceof ExecutionError) {
    console.error(error.kind, error.message);
  }
  throw error;
}
```

Prüfen Sie bei einem erwarteten Exit-Code ungleich null das Ergebnis explizit.
Auch bei `.nothrow()` führen Transportfehler weiterhin zu einer Ablehnung.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git diff --quiet`.nothrow();
if (result.exitCode === 1) {
  console.log('Working tree contains changes');
} else if (!result.ok) {
  throw new Error(`Git inspection failed with exit ${result.exitCode}`);
}
```

### Schritt 2: Fehlerkontext und Anreicherung {#step-2-error-context-and-enrichment}

Hängen Sie den ursprünglichen Fehler als `cause` an. Begrenzen Sie den
strukturierten Kontext auf Felder, die der Operator benötigt, etwa eine Vorgangs-
und Zielkennung.

```typescript
import { $ } from '@xec-sh/core';

async function buildApplication(projectDirectory: string): Promise<void> {
  try {
    await $.cd(projectDirectory)`npm run build`;
  } catch (cause) {
    throw new Error(`Build failed in ${projectDirectory}`, { cause });
  }
}

await buildApplication(process.cwd());
```

Die Ursache bewahrt den Xec-Fehlertyp und das klassifizierte Ergebnis. Vermeiden
Sie das Serialisieren einer gesamten Konfiguration oder Umgebung, da diese
Zugangsdaten enthalten kann.

### Schritt 3: Fehlerbehandlung bei Remote-Ausführung {#step-3-remote-execution-error-handling}

Verwenden Sie das eigene Timeout des Befehls und den gemeinsamen Helfer
`parallel`. Die Ergebnisse bewahren die Eingabereihenfolge, einschließlich der
Fehler, die zurückgegeben wurden, bevor ein Befehl abgeschlossen werden konnte.

```typescript
import { $, parallel, ExecutionError } from '@xec-sh/core';

const hosts = ['deploy@web-1', 'deploy@web-2'];
const result = await parallel(
  hosts.map(host => $.ssh(host)`systemctl is-active app`.timeout('10s').nothrow()),
  { maxConcurrent: 2 }
);

for (const [index, observation] of result.results.entries()) {
  if (observation instanceof ExecutionError) {
    console.error(hosts[index], observation.kind, observation.message);
  } else if (observation instanceof Error) {
    console.error(hosts[index], observation.message);
  } else {
    console.log(hosts[index], observation.exitCode, observation.stdout.trim());
  }
}
if (result.failed.length > 0) process.exitCode = 1;
```

Ein `outcome-unknown`-Fehler erfordert das Auslesen des dauerhaften Zustands
der Remote-Anwendung, bevor eine Mutation erneut versucht wird. Ein
Verbindungsfehler allein kann nicht nachweisen, ob die Remote-Operation wirksam
wurde.

### Schritt 4: Transaktionsartige Fehlerwiederherstellung {#step-4-transaction-style-error-recovery}

Nutzen Sie den Transaktionsmechanismus der Datenbank für Vorgänge, die ihn
unterstützen. Die folgenden PostgreSQL-Migrationsdateien müssen
transaktionskompatibles SQL enthalten. `ON_ERROR_STOP` lässt einen SQL-Fehler
den Befehl zum Scheitern bringen, und `--single-transaction` hält beide Dateien
in einer einzigen Transaktion.

```typescript
import { $ } from '@xec-sh/core';

await $`psql --dbname app --set ON_ERROR_STOP=1 --single-transaction \
  --file migrations/schema.sql --file migrations/data.sql`;
```

Dienstübergreifende Vorgänge erfordern eine explizite Wiederherstellung.
Definieren Sie die vorherige Version, ihr Wiederherstellungsverfahren und einen
Verifizierungsschritt im Deployment-Vertrag der Anwendung. Bewahren Sie Fehler
sowohl vom versuchten Vorgang als auch von der Wiederherstellung. Dieser Wrapper
nimmt diese Verfahren vom Aufrufer entgegen.

```typescript
export async function withRecovery(
  apply: () => Promise<void>,
  restore: () => Promise<void>,
  verifyRestored: () => Promise<void>
): Promise<void> {
  try {
    await apply();
  } catch (failure) {
    try {
      await restore();
      await verifyRestored();
    } catch (recoveryFailure) {
      throw new AggregateError([failure, recoveryFailure], 'Operation and recovery failed');
    }
    throw new Error('Operation failed and the previous state was verified', { cause: failure });
  }
}
```

Verwenden Sie diesen Wrapper nur, wenn die Anwendung das Ergebnis des
fehlgeschlagenen Vorgangs bestimmen kann und die deklarierte Wiederherstellung
unterstützt. Bewahren Sie den dauerhaften Deployment-Datensatz und alle für
dieses Verfahren erforderlichen Backups auf. Für Multi-Ziel-Strategien nutzen
Sie die gemeinsame Deployment-API: [Deployment-Operationen](../../ops/deploy.md).

### Schritt 5: Fehleraggregation und Berichterstattung {#step-5-error-aggregation-and-reporting}

Die Engine gibt bereits strukturierte Befehlsereignisse aus. Abonnieren Sie
diese einmalig und leiten Sie nur die Felder weiter, die Ihr Logging-Backend
benötigt.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ defaultTimeout: '30s' });
engine.on('command:error', event => {
  console.error(JSON.stringify({
    type: 'command:error',
    at: event.timestamp,
    adapter: event.adapter,
    error: event.error,
  }));
});
engine.on('command:complete', event => {
  console.log(JSON.stringify({
    type: 'command:complete',
    at: event.timestamp,
    duration: event.duration,
    exitCode: event.exitCode,
  }));
});

try {
  await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
} finally {
  await engine.dispose();
}
```

## Bewährte Praktiken {#best-practices}

- Warten Sie jeden Vorgang und dessen Bereinigung ab, bevor Sie das Skript beenden.
- Nutzen Sie Exit-Codes, Signale und `FailureKind` bei der Entscheidung über die Wiederherstellung.
- Wiederholen Sie rein lesende oder idempotente Befehle mit einer begrenzten Richtlinie.
- Verifizieren Sie den wiederhergestellten Zustand, bevor Sie die Wiederherstellung als abgeschlossen protokollieren.
- Halten Sie Secrets aus Kontextfeldern fern und nutzen Sie die gemeinsame Schwärzungsgrenze.

## Häufige Fallstricke {#common-pitfalls}

Eine in einer Variablen gespeicherte Befehlszeichenkette gehört in
`$.exec(command)`. Eine getaggte Interpolation stellt ein Argument dar. Bauen
Sie dynamische Befehle wann immer möglich aus einer vertrauenswürdigen
ausführbaren Datei und separaten Argumenten auf.

```typescript
import { $ } from '@xec-sh/core';

const script = 'build';
await $.exec('npm', { args: ['run', script], shell: false });
```

## Fehlerbehebung {#troubleshooting}

### Problem: Wiederholen, was der Fehler bereits aussagt {#issue-restating-what-the-error-already-says}

Die Fehlermeldung enthält den Befehlsfehler und die Aufrufstelle. Prüfen Sie
einzelne Felder für Entscheidungen und geben Sie die Meldung zur Diagnose aus.

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) console.error(error.message);
  throw error;
}
```

### Problem: Selbstgebaute Nebenläufigkeit für einfaches Fan-Out {#issue-hand-rolled-concurrency-for-simple-fan-out}

`parallel()` begrenzt die Ausführung und sammelt Erfolgs- und Fehlerergebnisse.

```typescript
import { parallel } from '@xec-sh/core';

const result = await parallel(['npm run lint', 'npm test'], { maxConcurrent: 2 });
if (result.failed.length > 0) throw new AggregateError(result.failed, 'Checks failed');
```

### Problem: Fehler ohne Kontext {#issue-errors-without-context}

Fangen Sie Fehler am abgewarteten Einstiegspunkt ab. Ein abgelehnter
Top-Level-Vorgang sollte nach der abgewarteten Bereinigung einen fehlerhaften
Exit-Status hinterlassen.

```typescript
import { $, dispose } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  await dispose();
}
```

### Problem: Verlorene Fehlerdetails {#issue-lost-error-details}

Verwenden Sie das Standardfeld `cause`, wenn Sie eine Meldung auf
Vorgangsebene hinzufügen.

```typescript
import { $ } from '@xec-sh/core';

try {
  await $`npm test`;
} catch (cause) {
  throw new Error('Release qualification failed', { cause });
}
```

### Problem: Timeout-Behandlung {#issue-timeout-handling}

Hängen Sie das Zeitlimit an den Befehl an, damit der Adapter die Beendigung und
deren Bestätigung übernimmt. Ein Timeout in einem unabhängigen Promise lässt
den Prozess weiterlaufen.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`npm test`.timeout('5m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### Problem: Ressourcenlecks {#issue-resource-leaks}

Geben Sie die eigene Engine in `finally` frei. Schließen Sie Ressourcen, die über
deren Ziel-API bezogen wurden – wie etwa Tunnel –, in dem Gültigkeitsbereich, in
dem sie erstellt wurden.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  console.log((await engine.execute({ command: 'node', args: ['--version'], shell: false })).text());
} finally {
  await engine.dispose();
}
```

## Verwandte Anleitungen {#related-guides}

- [Debugging](../development/debugging.md)
- [Tests](../automation/testing.md)
- [Sicherheit](./security.md)
