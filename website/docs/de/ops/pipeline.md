---
sidebar_position: 3
sidebar_label: "Pipeline"
title: "CI/CD-Pipeline-Engine"
description: "Sequentielle und parallele Schrittausführung mit der Klasse Pipeline"
slug: "/de/docs/ops/pipeline"
locale: "de"
canonicalId: "ops/pipeline"
canonicalSha256: "5a4ca4271de47010"
---

# Pipeline-Engine {#pipeline-engine}

Definieren Sie mehrstufige CI/CD-Pipelines mit Abhängigkeits-DAG, Matrix-Builds, bedingter Ausführung und Wiederholungsversuchen.

## Einfache Pipeline {#basic-pipeline}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('ci')
  .env({ NODE_ENV: 'test' })
  .step('install', { run: 'pnpm install' })
  .step('lint', { run: 'pnpm lint', dependsOn: ['install'] })
  .step('test', { run: 'pnpm test', dependsOn: ['install'] })
  .step('build', { run: 'pnpm build', dependsOn: ['lint', 'test'] })
  .run();

console.log(result.summary); // { total: 4, passed: 4, failed: 0, skipped: 0 }
```

## Funktionen {#features}

### Abhängigkeiten {#dependencies}
Schritte laufen erst, wenn ihre Abhängigkeiten abgeschlossen sind:

```typescript
import { Pipeline } from '@xec-sh/ops';

await Pipeline.create('build')
  .step('a', { run: 'echo a' })
  .step('b', { run: 'echo b', dependsOn: ['a'] })
  .step('c', { run: 'echo c', dependsOn: ['a'] })  // b and c can run in parallel
  .step('d', { run: 'echo d', dependsOn: ['b', 'c'] }) // waits for both
  .run({}, { concurrency: 2 });
```

### Matrix-Builds {#matrix-builds}
Führen Sie denselben Schritt für jede Parameterkombination aus. Matrixwerte werden zu Umgebungsvariablen. Wählen Sie im Befehl explizit die passende Laufzeitumgebung oder das passende Remote-Ziel, wenn eine Variante eine andere Node-Version oder ein anderes Betriebssystem benötigt.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('test', {
    run: 'pnpm test',
    matrix: {
      node: ['22', '24'],
      os: ['linux', 'macos'],
    },
  })
  // Creates four parameter combinations on the current executor.
  .run();
```

### Befehlsumgebung {#command-environment}

Standardmäßig erhalten Befehle Variablen, die auf der Pipeline, dem Lauf, der Matrixvariante, dem Schritt und dem Befehl deklariert sind – in genau dieser Reihenfolge. Verwenden Sie das `env`-Feld eines Schritts, um einen Wert an ein SSH-Ziel zu übergeben. Lokale Befehle erben außerdem die lokale Prozessumgebung. Bedingungen und Funktionsschritte werden lokal ausgeführt und können Host-Variablen über `ctx.env` lesen.

Die **0.13.0-API** fügt einem lokalen `Command`-Objekt `envMode: 'replace'` hinzu. Nur die `env`-Werte dieses Befehls werden an den Kindprozess übergeben; ein ausgelassenes `env` bedeutet eine leere Zuordnung. Pipeline-, Lauf-, Matrix- und Schrittvariablen, Engine-Standards, Umgebungs-Variablen des Hosts sowie `preferLocal`-`PATH`-Erweiterungen werden ausgeschlossen. Geben Sie `PATH` explizit an, wenn ausführbare Dateien über ihren Namen aufgelöst werden. Eine Shell oder ein gestartetes Tool kann eigene Variablen anlegen; dies steuert die Prozesseingabe und ist keine OS-Sandbox. Remote-Adapter lehnen eine Ersetzung ab, anstatt vorzugeben, die Umgebung einer SSH-Sitzung, eines Containers oder eines Pods zu leeren. Dies ist eine Befehlsoption der Bibliothek und kein YAML-Task-Feld. Das Standard-Zusammenführungsverhalten bleibt unverändert.

### Bedingte Ausführung {#conditional-execution}
Überspringen Sie Schritte anhand von Laufzeitbedingungen:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('deploy', {
    run: 'pnpm deploy',
    condition: (ctx) => ctx.branch === 'main',
  })
  .run({ branch: 'feature' }); // skipped
```

### Wiederholungsversuche (Retry) {#retry}

Der aktuelle Quellcode prüft vor dem Start alle Schritte. Geben Sie für die Anzahl der Versuche eine positive, in JavaScript sicher darstellbare ganze Zahl an. Das Zeitlimit eines Schritts muss eine positive ganze Zahl in Millisekunden sein, die Wartezeit vor einem weiteren Versuch mindestens null. `run.timeout` eines Befehls hat Vorrang vor dem Zeitlimit des Schritts und akzeptiert Zeitangaben von Core wie `'1.5s'`. Der Wert 0 deaktiviert das Zeitlimit des Befehls. Zeitlimit und Wartezeit dürfen jeweils höchstens 2.147.483.647 ms betragen.

Wiederholen Sie nur Schritte, deren Wirkungen gefahrlos wiederholt werden können. Diese Richtlinie wiederholt einen fehlgeschlagenen Schritt; sie gleicht kein unsicheres früheres Remote-Ergebnis ab:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('e2e', {
    run: 'pnpm test:e2e',
    retry: { maxAttempts: 3, delay: 5000 },
  })
  .run();
```

### Bei Fehler fortfahren {#continue-on-error}
Verwenden Sie `continueOnError` nur, wenn ein Fehlschlag akzeptabel ist. Ein Schritt mit dieser Option kann nach einer fehlgeschlagenen Abhängigkeit ausgeführt werden. Schlagen seine eigenen Versuche fehl, vermerkt die Pipeline `continued: true` zusammen mit dem Fehler und behandelt den Schritt bei Abhängigkeitsprüfungen als erfolgreich. Ein Abbruch stoppt die Ausführung weiterhin.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('lint', {
    run: 'pnpm lint',
    continueOnError: true,
  })
  .run();
```

### Funktionsschritte {#function-steps}
Verwenden Sie TypeScript-Funktionen anstelle von Shell-Befehlen:

```typescript
import * as fs from 'node:fs/promises';
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('validate', {
    run: async (ctx) => {
      const config = JSON.parse(await fs.readFile('config.json', { encoding: 'utf8', signal: ctx.signal }));
      if (!config.version) throw new Error('Missing version');
    },
  })
  .run();
```

## Kontext {#context}

Der Pipeline-Kontext steht in Bedingungen und Funktionsschritten zur Verfügung:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('release')
  .env({ CI: 'true' })
  .step('deploy', {
    run: async (ctx) => {
      console.log(ctx.env['CI']);        // 'true'
      console.log(ctx.branch);        // from run() options
      console.log(ctx.outputs);       // step outputs
    },
    condition: (ctx) => ctx.branch === 'main',
  })
  .run({ branch: 'main', commit: 'abc123' });
```

## Beobachtbare, abbrechbare Ausführung {#observable-cancellable-execution}

Befehle nutzen die asynchrone Xec-Engine. Setzen Sie `concurrency` explizit, um unabhängige Schrittgruppen parallel auszuführen; der Standardwert ist eins. Matrixvarianten teilen sich den Slot ihrer Gruppe und laufen sequentiell. Der gesamte Graph wird vor der Ausführung validiert: doppelte Namen, unbekannte Abhängigkeiten und Zyklen führen zu Fehlern.

```typescript
import { Pipeline } from '@xec-sh/ops';

const controller = new AbortController();
const result = await Pipeline.create('verify')
  .step('types', { run: 'pnpm typecheck' })
  .step('tests', { run: 'pnpm test' })
  .run({}, {
    concurrency: 2,
    signal: controller.signal,
    outputLimit: 64 * 1024,
    onEvent: async (event) => {
      // step-start, step-output and step-complete, with timestamps and attempts.
      // Await your journal here: observer failures cancel and reject the run.
      console.log(event);
    },
  });
console.log(result.status); // success | failed | cancelled
```

Jeder Schritt behält ein begrenztes UTF-8-Ausgabeende pro Stream; `outputTruncated` gibt an, ob Inhalt ausgelassen wurde. Stream-Observer erhalten alle Chunks mit Backpressure. Ein gesprächiger Befehl schlägt nicht allein deshalb fehl, weil sein aufbewahrtes Protokoll voll ist. Persistieren oder schwärzen Sie Ausgaben im Host gemäß dessen eigener Richtlinie.

**Im aktuellen Quellcode** breitet ein fehlgeschlagener Schritt Überspringungen über vor ihm deklarierte abhängige Schritte aus. Das aufbewahrte Ausgabeende enthält nur vollständige Zeichen und kann leer sein, wenn das letzte Zeichen das Byte-Limit überschreitet. Die beiden Ausgabestreams können Observer gleichzeitig benachrichtigen. Der Schrittabschluss wartet auf beide Streams und ihre ausstehenden Callbacks, selbst wenn ein Stream vorzeitig schließt. Der erste Observer-Fehler lässt den Lauf fehlschlagen.

Ein Observer erhält bei Abschluss eine Momentaufnahme. Änderungen daran beeinflussen weder die aufgezeichnete Ausgabe noch die Prüfung der Abhängigkeiten. Ein Abbruch über den Kontext oder die Ausführungsoptionen während des Wartens auf einen `step-start`-Observer verhindert den Start dieses Versuchs.

Zeichenketten-Befehle verwenden eine Shell. Ein `Command`-Objekt nutzt standardmäßig die direkte Ausführung; verwenden Sie also `{ command: process.execPath, args: ['script.mjs', userInput] }`, wenn Werte reine Daten bleiben müssen. `execute` kann die bestehende Xec-Engine des Hosts bereitstellen.

Liefert der Host ein vollständiges Core-Ergebnis, prüft der aktuelle Quellcode neben dem Exitcode auch `ok`, `signal` und `aborted`. Das Beendigungssignal bleibt beim Schritt gespeichert, selbst wenn ein Ausgabestream vorzeitig schließt. Meldet ein Befehl einen Abbruch, wird er weder wiederholt noch als erfolgreicher Schritt gewertet. Das eigene `signal` eines `Command`-Objekts gilt vor dem Start, während der Ausführung und während der Wartezeiten zwischen Versuchen. Ein Abbruch über dieses Signal beendet den Schritt. Unabhängige Schritte können weiterhin ausgeführt werden.

Ein Abbruch stoppt die Aufnahme weiterer Schritte und wartet auf aktive Executoren. Funktionsschritte müssen mit `ctx.signal` kooperieren; eine JavaScript-Funktion kann innerhalb ihres Hosts nicht sicher zwangsbeendet werden. Verwenden Sie für benutzerdefinierte Skripte die nachstehende API für separate Prozesse. Ein Remote-Abbruch signalisiert den SSH-Kanal; er kann nicht garantieren, dass ein Remote-Job, der sich als Daemon abgekoppelt hat oder Signale ignoriert, angehalten wurde. Prüfen Sie dessen Zustand, bevor Sie Wirkungen wiederholen. Wiederholungsversuche erfordern idempotente Schritte. `cache` bleibt ein reserviertes Feld und speichert keine Ausführungsergebnisse zwischen.

## TypeScript-Skripte in einem separaten Prozess {#typescript-scripts-in-a-separate-process}

```typescript
import { Pipeline, prepareScript } from '@xec-sh/ops';

const script = await prepareScript(
  'const result = await $target`uname -s`; console.log(result.stdout);',
  { cwd: process.cwd(), params: { environment: 'staging' } },
);
try {
  const result = await Pipeline.create('inspect')
    .step('script', { run: script.command, timeout: 30_000 })
    .run();
  if (!result.success) throw new Error(result.steps[0]?.stderr);
} finally {
  await script.dispose();
}
```

`prepareScript` kompiliert TypeScript über den bestehenden Loader und liefert einen Befehl für Xec, ohne den Quelltext im Aufrufer auszuführen. Skripte erhalten `$`, `$target`, `params`, `args`, `argv`, `__filename` und `__dirname`. `$` adressiert den lokalen Host. Mit `target: { type: 'ssh', host, username, hostKeyChecking: 'strict' }` adressiert `$target` diesen SSH-Host, während Skript-Orchestrierung und JavaScript-Dateisystemoperationen lokal bleiben.

Der Quelltext liegt in einem privaten temporären Verzeichnis unterhalb von `cwd`, was eine normale Projekt-Modulauflösung ermöglicht. Abhängigkeiten müssen bereits installiert sein. Rufen Sie nach Abschluss des Befehls – einschließlich bei einem Abbruch – immer `dispose()` auf; ein Absturz des Hosts kann sein temporäres Verzeichnis für eine administrative Bereinigung zurücklassen. Parameter und SSH-Zugangsdaten werden über stdin übertragen, nicht über Befehlsargumente. Es wird keine Datei mit Zugangsdaten erstellt. Dies ist Prozessisolation, **keine Sicherheits-Sandbox**: Das Skript besitzt die Berechtigungen des aufrufenden Betriebssystembenutzers. Von Agenten geschriebener oder nicht vertrauenswürdiger Code erfordert eine externe Sandbox und eine separat autorisierte Ausführungsgrenze.
