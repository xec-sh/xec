---
sidebar_label: "Übersicht"
title: "Universelle Execution Engine"
description: "Architektur und Prinzipien der universellen Befehlsausführungs-Engine von Xec"
slug: "/de/docs/core/execution-engine/overview"
locale: "de"
canonicalId: "core/execution-engine/overview"
canonicalSha256: "838ffb2270b8891d"
---

# Universelle Execution Engine {#universal-execution-engine}

Die Execution Engine (`ExecutionEngine`) bildet das Herzstück des Xec-Systems und ermöglicht eine einheitliche Befehlsausführung in vielfältigen Umgebungen. Sie bietet eine universelle API für die Arbeit mit lokalen Prozessen, SSH-Verbindungen, Docker-Containern und Kubernetes-Pods.

## Kernkonzepte {#core-concepts}

### Universelle Ausführung {#universal-execution}

Die Engine abstrahiert umgebungsspezifische Details, sodass derselbe Code auf verschiedenen Zielsystemen funktioniert:

```typescript
import { $ } from '@xec-sh/core';

// Local execution
await $`ls -la`;

// SSH execution — string shorthand or options object
const remote = $.ssh('user@server.com');           // [user@]host[:port]
// const remote = $.ssh({ host: 'server.com', username: 'user' });
await remote`ls -la`;

// Docker execution
const container = $.docker({ container: 'my-app' });
await container`ls -la`;

// Kubernetes execution — string shorthand or options object
const pod = $.k8s('my-pod');                       // [namespace/]pod[:container]
// const pod = $.k8s({ pod: 'my-pod', namespace: 'default' });
await pod`ls -la`;

// The pod object API: $.k8s().pod(name) returns a K8sPod whose
// commands run via .exec (the pod object itself is not callable)
await $.k8s().pod('my-pod').exec`ls -la`;
```

### Engine-Architektur {#engine-architecture}

Die Engine parst das Template-Literal, erstellt und maskiert den Befehl und leitet ihn anschließend an den Adapter für die Zielumgebung weiter:

```mermaid
flowchart TD
    Engine["ExecutionEngine<br/>template literal API · escaping ·<br/>configuration · events"]

    subgraph Adapters["Adapters"]
        Local["Local"]
        SSH["SSH"]
        Docker["Docker"]
        K8s["Kubernetes"]
    end

    Engine --> Local
    Engine --> SSH
    Engine --> Docker
    Engine --> K8s
```

## Lebenszyklus eines Befehls {#command-lifecycle}

### 1. Befehlserstellung {#1-command-building}

Befehle werden über Template-Literale mit automatischer Maskierung erstellt:

```typescript
const file = "file with spaces.txt";
const dangerous = "'; rm -rf /";

// Safe escaping — each value becomes one POSIX-quoted argument
await $`cat ${file}`;        // cat 'file with spaces.txt'
await $`echo ${dangerous}`;  // echo ''\''; rm -rf /'
```

### 2. Kontextkonfiguration {#2-context-configuration}

Befehle werden mit Ausführungskontext angereichert:

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  defaultTimeout: 30_000,
  defaultCwd: '/app',
  defaultEnv: { NODE_ENV: 'production' },
}));
await run`pnpm build`.cwd('/projects/app').env({ DEBUG: 'true' }).timeout(60_000);
```

### 3. Adapterauswahl {#3-adapter-selection}

Die Engine wählt automatisch den passenden Adapter aus:

```typescript
// Explicit selection via method
const ssh = $.ssh({ host: 'server', username: 'deploy' });

// Automatic selection via options — adapterOptions.type must match adapter
await $.execute({
  command: 'ls',
  adapter: 'docker',
  adapterOptions: { type: 'docker', container: 'app' }
});
```

### 4. Ausführung und Ergebnisverarbeitung {#4-execution-and-result-processing}

```typescript
const result = await $`ls -la`;

// Result contains:
result.stdout;      // Standard output
result.stderr;      // Error output
result.exitCode;    // Exit code
result.ok;          // true when exitCode === 0
result.duration;    // Execution time (ms)
result.startedAt;   // Start time
result.finishedAt;  // Finish time
```

## ProcessPromise-API {#processpromise-api}

`ProcessPromise` ist ein erweitertes Promise mit zusätzlichen Methoden zur Ausführungssteuerung:

### Stream-Verwaltung {#stream-management}

```typescript
// Output redirection
await $`ls -la`
  .stdout(process.stdout)
  .stderr(process.stderr);

// Interactive mode
await $`npm init`.interactive();

// Quiet mode (no output)
await $`npm install`.quiet();
```

### Fehlerbehandlung {#error-handling}

```typescript
// Don't throw on error
const result = await $`may-fail`.nothrow();
if (result.exitCode !== 0) {
  console.log('Command failed:', result.stderr);
}

// Retry on failure (engine-level: $.retry() returns a derived engine)
await $.retry({
  maxRetries: 3,
  initialDelay: 1000
})`flaky-command`;
```

### Ausführungssteuerung {#execution-control}

```typescript
// Timeout
await $`long-running`.timeout(5000);

// Cancellation via AbortSignal
const controller = new AbortController();
const promise = $`sleep 100`.signal(controller.signal);
setTimeout(() => controller.abort(), 1000);

// Force termination
const proc = $`server`;
setTimeout(() => proc.kill(), 5000);
```

### Ergebnisumwandlung {#result-transformation}

```typescript
// Get trimmed text
const text = await $`cat file.txt`.text();

// Parse JSON
const data = await $`cat config.json`.json();

// Array of lines
const lines = await $`ls`.lines();

// Buffer
const buffer = await $`cat binary.dat`.buffer();
```

## Piping {#piping}

Die Engine unterstützt Unix-ähnliche Pipes:

```typescript
import { $ } from '@xec-sh/core';

await $`cat file.txt`.pipe($`grep pattern`).pipe($`wc -l`);
await $`ls -la`.pipe((line: string) => {
  if (line.includes('.txt')) console.log(line);
});
```

## Parallele Ausführung {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const commands = ['pnpm test:unit', 'pnpm test:integration', 'pnpm test:e2e'];
const outcomes = await $.batch(commands, {
  concurrency: 2,
  onProgress: (completed, total) => console.log(`${completed}/${total}`),
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Test batch failed');
```

## Events und Monitoring {#events-and-monitoring}

Die Engine bietet ein Event-System für das Monitoring:

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine();

$.on('command:start', ({ command, cwd }) => {
  console.log(`Starting: ${command} in ${cwd}`);
});

$.on('command:complete', ({ command, exitCode, duration }) => {
  console.log(`Completed: ${command} (${exitCode}) in ${duration}ms`);
});

$.on('command:error', ({ command, error }) => {
  console.error(`Failed: ${command}`, error);
});
```

## Ergebnis-Caching {#result-caching}

```typescript
// Cache command results
const data = await $`expensive-operation`.cache({
  ttl: 60000,  // 1 minute
  key: 'operation-result'
});

// Subsequent calls return cached result
const cached = await $`expensive-operation`.cache({
  key: 'operation-result'
});
```

## Kontextuelle Ausführung {#contextual-execution}

```typescript
// Create context with settings
const context = $.with({
  cwd: '/app',
  env: { NODE_ENV: 'production' },
  timeout: 30000
});

// All commands in context inherit settings
await context`npm install`;
await context`npm build`;
await context`npm test`;

// Nested contexts — within() is a standalone import, not a $ method
import { within } from '@xec-sh/core';

await within(async () => {
  // $.defaults() inside a within() scope writes to the scope instead of
  // the process-wide engine, so this cwd change doesn't leak outside the
  // callback. $.cd('/project') would not do this — it returns a new
  // engine rather than mutating $, so a bare $.cd(...) statement with a
  // discarded return value has no effect.
  $.defaults({ cwd: '/project' });
  await $`npm install`;
  await $`npm test`;
});
```

## Befehlsvorlagen {#command-templates}

```typescript
// Create a template
const gitClone = $.template('git clone {{repo}} {{dir}}', {
  defaults: { dir: '.' },
  validate: (params) => {
    if (!params.repo?.startsWith('http')) {
      throw new Error('Invalid repo URL');
    }
  }
});

// Use the template
await gitClone.execute($, {
  repo: 'https://github.com/user/repo.git',
  dir: '/projects/repo'
});
```

## Hilfswerkzeuge und Helferfunktionen {#utilities-and-helpers}

### Temporäre Dateien {#temporary-files}

`$.withTempDir` erstellt ein neues privates Verzeichnis (Modus `0700` unter POSIX) und räumt es auf, sobald der Callback endet – auch wenn eine Ausnahme geworfen wird. Verwenden Sie die Option `dir`, um das übergeordnete Verzeichnis festzulegen, und `prefix`, um das Verzeichnis zu benennen.

```typescript
import { $ } from '@xec-sh/core';

await $.withTempFile(async path => {
  await $.writeFile(path, 'temporary data');
  console.log(await $`wc -c ${path}`.text());
});

const repository = 'https://github.com/xec-sh/xec.git';
await $.withTempDir(async directory => {
  await $`git clone --depth 1 ${repository} ${directory}`;
});
```

### Hilfsfunktionen {#helper-functions}

Eigenständige Hilfsfunktionen, die vom Paket exportiert werden:

```typescript
import { echo, glob, sleep, parseDuration } from '@xec-sh/core';

const files = await glob('src/**/*.ts');
echo`Found ${files.length} TypeScript sources`;
await sleep('100ms');
console.log(parseDuration('30s'));
```

### Dateiübertragung {#file-transfer}

```typescript
// Between environments: ssh://user@host/path, docker://container:/path
await $.transfer.copy(
  '/local/file.txt',
  'ssh://deploy@server/app/file.txt'
);

// With progress
await $.transfer.sync('/source', 'docker://app:/dest', {
  onProgress: (progress) => {
    console.log(`${progress.transferredBytes}/${progress.totalBytes} bytes`);
  }
});
```

### Interaktive Eingabeaufforderungen {#interactive-prompts}

Interaktive Eingabeaufforderungen sind nicht Teil von `@xec-sh/core` – sie befinden sich in `@xec-sh/kit`, dem separaten Paket für TUI/CLI-Komponenten:

```typescript
import { text, confirm, select, password } from '@xec-sh/kit';

const name = await text({ message: 'Enter name:' });
const proceed = await confirm({ message: 'Continue?' });
const option = await select({
  message: 'Choose:',
  options: [{ value: 'dev' }, { value: 'staging' }, { value: 'prod' }],
});
const secret = await password({ message: 'Password:' });
```

## Fehlerbehandlung {#error-handling-1}

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error({ exitCode: error.exitCode, stderr: error.stderr });
}

const result = await $`test -f config.json`.nothrow();
if (!result.ok) console.log('Configuration check failed', result.exitCode);
```

## Laufzeitunterstützung {#runtime-support}

`@xec-sh/core` läuft unter Node.js 20+, Bun und Deno mit derselben API. Der lokale Adapter nutzt die gemeinsame `node:child_process`-API der Laufzeitumgebungen mit einer einheitlichen Implementierung für Abbruch, Streaming und Bereinigung. Beim Importieren des Pakets werden ausschließlich Node-Builtins geladen – die Adapter für SSH, Docker und Kubernetes werden erst bei der ersten Verwendung verzögert (lazy) geladen.

```typescript
import { RuntimeDetector } from '@xec-sh/core';

RuntimeDetector.detect(); // 'node' | 'bun' | 'deno'
```

## Leistung und Optimierungen {#performance-and-optimizations}

### Connection Pooling {#connection-pooling}

SSH und andere Adapter verwalten automatisch Verbindungspools:

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'server.example.com', username: 'deploy' });
for (const file of ['/srv/app/config.json', '/srv/app/package.json']) {
  await remote`test -r ${file}`;
}
```

### Verzögerte Initialisierung {#lazy-initialization}

Adapter werden erst bei der ersten Verwendung erstellt:

```typescript
// Docker adapter created only here
await $.docker({ container: 'app' })`ls`;
```

### Stream-Verarbeitung {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';

await $`generate-report`.stdout(process.stdout);
```

## Sicherheit {#security}

### Automatische Maskierung {#automatic-escaping}

Alle Werte in Template-Literalen werden automatisch maskiert – jeder interpolierte Wert wird genau ein Shell-Argument:

```typescript
const userInput = "'; DROP TABLE users; --";
const sql = `SELECT * FROM data WHERE name = ${userInput}`; // plain JS string
await $`mysql -e ${sql}`;
// Safe: the whole -e argument is one escaped token
```

Umschließen Sie eine Interpolation innerhalb des Templates niemals mit eigenen Anführungszeichen (`` $`mysql -e "... ${userInput} ..."` ``). Xec maskiert jeden Wert für eine Position ohne umgebende Anführungszeichen; wenn Sie diesen maskierten Wert in selbst geschriebene Anführungszeichen einsetzen, entspricht die Position nicht mehr der, für die er maskiert wurde, und ein Wert mit `"` kann Ihre Anführungszeichen vorzeitig schließen und zur Shell durchdringen – bauen Sie stattdessen wie oben gezeigt das gesamte Argument als einen einzigen interpolierten Wert zusammen.

### Maskierung sensibler Daten {#sensitive-data-masking}

Die Maskierung ist in jedem Adapter standardmäßig aktiviert: Passwörter, Token und Schlüssel, die den integrierten Mustern entsprechen, werden in Events und Fehlermeldungen durch `[REDACTED]` ersetzt. Sie wird pro Adapter konfiguriert:

Jede integrierte Regel legt fest, was eine Schwärzung stehen lassen soll, sodass die Struktur rund um ein Zugangsdatum erhalten bleibt – `PGPASSWORD=[REDACTED]` und `postgres://user:[REDACTED]@host/db` statt eines bloßen `[REDACTED]` oder, wie es früher war, `postgres://user[REDACTED]host` mit verschlucktem `:` und `@`. Muster, die Sie hier selbst angeben, haben keine deklarierte Form, sodass das Beibehaltene aus dem Treffer abgeleitet wird.

Ob ein Name als Secret gilt, entscheidet seine Groß-/Kleinschreibung. Ein **großgeschriebener** Bezeichner, der irgendwo `PASSWORD`, `TOKEN`, `KEY`, `SECRET`, `PWD` oder `APIKEY` enthält, wird geschwärzt – `PGPASSWORD`, `APIKEY`, `DB_PASSWORD`, `GOOGLE_API_KEY` –, weil ein großgeschriebener Bezeichner eine Umgebungsvariable ist. Ein **kleingeschriebener** Name muss zusammengesetzt sein: `db_password` und `stripe_api_key` werden geschwärzt, `monkey=banana` und `whiskey=irish` nicht, weil ein kleingeschriebenes Wort mit „key“ meist ein normales Wort ist.

Der Preis für die Großschreibungs-Hälfte ist `MONKEY=`, was niemand schreibt. Der Preis dafür, eine der beiden Hälften falsch zu treffen, ist in beide Richtungen real: zu breit geschrieben wird gewöhnliche Ausgabe bei jedem Befehl umgeschrieben, der sie ausgibt; zu eng verliert den häufigsten Namen für ein Secret überhaupt.

Die Konfiguration wird bei jeder Verwendung neu gelesen, sodass Änderungen an `sensitiveDataMasking` über `updateConfig` ab der nächsten maskierten Zeichenkette wirksam werden.

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine({
  adapters: {
    local: {
      sensitiveDataMasking: {
        enabled: true,
        patterns: [/password=\w+/gi],
        replacement: '[REDACTED]'
      }
    }
  }
});
```

#### Werte, die Sie bereits kennen {#values-you-already-know}

Ein Muster erkennt ein Zugangsdatum an seiner Form. Das ist die bestmögliche Vermutung, wenn über den Text nichts bekannt ist, und wie jede Vermutung übersieht sie Fälle: Ein Passwort in einer eigenen Zeile ohne Schlüssel daneben sieht exakt aus wie normale Ausgabe.

Wenn Sie den Wert selbst vorliegen haben – aus einem Secret Store gelesen, abgefragt, entschlüsselt –, registriert `registerSecret` ihn, und jeder Masker im Prozess schwärzt ihn ab diesem Moment anhand seiner Identität:

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops/secrets/index';

const secrets = new SecretManager();
const password = await secrets.getRequired('pg');
if (!registerSecret(password)) throw new Error('Database credential cannot be safely redacted');
await $`psql -c '\dt'`.env({ PGPASSWORD: password });
```

Die Registry gilt prozessweit und ist append-only. Die Garantie lautet, dass die Zeichenkette in nichts erscheint, was dieser Prozess ausgibt – einschließlich einer Meldung, die tief in einem Adapter geworfen wird, der noch nie etwas von Secret Stores gehört hat –, und nichts wird entfernt, weil ein Zeitfenster, in dem ein Wert nicht mehr geschwärzt wird, ein Zeitfenster ist, in dem er durchsickern kann.

Werte unter vier Zeichen werden abgelehnt, und `registerSecret` gibt `false` zurück, damit Sie dies melden können: Die Schwärzung ist eine buchstäbliche Ersetzung, und die Registrierung von `"ok"` würde jedes `ok` in jedem Stream umschreiben. Wenn kein Secret registriert ist, kostet die Prüfung genau einen Eigenschaftszugriff.

## Integration mit async/await {#integration-with-asyncawait}

Die Engine ist vollständig kompatibel mit `async`/`await` und Promise-APIs:

```typescript
// Promise chaining
$`npm test`
  .then(result => console.log('Tests passed'))
  .catch(error => console.error('Tests failed'));

// Promise.all
const [test, lint, build] = await Promise.all([
  $`npm test`,
  $`npm run lint`,
  $`npm run build`
]);

// Promise.race
const fastest = await Promise.race([
  $`fetch-from-cache`,
  $`fetch-from-api`
]);
```

## Erweiterbarkeit {#extensibility}

### Adapter registrieren {#registering-adapters}

`$.registerAdapter(name, adapter)` existiert tatsächlich, aber das Schreiben eines eigenen Adapters derzeit nicht: Jeder Adapter erbt von der abstrakten Klasse `BaseAdapter`, die nicht aus `@xec-sh/core` exportiert wird und von mehreren weiteren rein internen Klassen abhängt (`StreamHandler`, `ProgressReporter`, dem maskierenden Stream-Filter). Es gibt heute keinen unterstützten Weg, einen benutzerdefinierten Adapter außerhalb des Pakets zu implementieren – `registerAdapter` existiert für die vier integrierten Adapter, um sich selbst zu registrieren, nicht als öffentlicher Erweiterungspunkt.

### Event-Listener {#event-listeners}

```typescript
import { $ } from '@xec-sh/core';

$.on('command:start', event => console.log({ command: event.command }));
$.on('command:complete', event => console.log({ duration: event.duration, exitCode: event.exitCode }));
await $`node --version`;
```

## Anwendungsbeispiele {#usage-examples}

### CI/CD-Pipeline {#cicd-pipeline}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

async function build(projectDirectory: string) {
  const run = createCallableEngine(new ExecutionEngine({ defaultCwd: projectDirectory }));
  try {
    await run`pnpm install --frozen-lockfile`;
    await run`pnpm build`;
    await run`pnpm test`;
  } finally {
    await run.dispose();
  }
}
```

### Datenverarbeitung {#data-processing}

```typescript
async function processLogs() {
  // Get logs from different sources
  const [app1, app2, db] = await $.parallel.all([
    $.docker({ container: 'app1' })`tail -n 1000 /logs/app.log`,
    $.docker({ container: 'app2' })`tail -n 1000 /logs/app.log`,
    $.ssh({ host: 'db-server', username: 'deploy' })`tail -n 1000 /var/log/mysql/error.log`
  ]);
  
  // Process and aggregate
  const errors = [app1.stdout, app2.stdout, db.stdout]
    .flatMap(output => output.split('\n'))
    .filter(line => line.includes('ERROR'));
  
  // Save results
  await $`echo ${errors.join('\n')} > errors-report.txt`;
}
```

### System-Monitoring {#system-monitoring}

`$.parallel.map()` erstellt einen Befehl pro Element und führt diese mit einer Parallelitätsgrenze aus – sein Callback muss einen `string`, ein `Command` oder ein `ProcessPromise` zurückgeben, keinen beliebigen berechneten Wert, und die Methode selbst löst zu einem `ParallelResult` auf statt zu einem Array der Rückgabewerte Ihres Callbacks. Das Sammeln mehrerer unterschiedlicher Metriken pro Server und das Zusammenführen zu einem Objekt pro Server ist stattdessen ein klassisches Concurrent-Map-Problem:

```typescript
async function monitorSystem() {
  const servers = ['web1', 'web2', 'db1'];

  while (true) {
    const metrics = await Promise.all(
      servers.map(async (server) => {
        const ssh = $.ssh({ host: `${server}.local`, username: 'monitor' });

        const cpu = await ssh`top -bn1 | grep "Cpu(s)"`.text();
        const memory = await ssh`free -m | grep "Mem:"`.text();
        const disk = await ssh`df -h | grep "/dev/sda1"`.text();

        return { server, cpu, memory, disk };
      })
    );

    console.table(metrics);
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
}
```

## Fazit {#conclusion}

Die `ExecutionEngine` bietet eine leistungsfähige und flexible API für die Befehlsausführung in unterschiedlichen Umgebungen. Ihre zentralen Vorteile:

- **Universalität**: Eine einheitliche API für alle Umgebungen
- **Sicherheit**: Automatische Maskierung von Argumenten und sensiblen Daten
- **Leistung**: Connection Pooling und Caching
- **Komfort**: Intuitive API mit moderner JavaScript-Unterstützung
- **Erweiterbarkeit**: Adapter- und Event-Systeme

Die Engine dient als Fundament für den Aufbau komplexer Automatisierungssysteme, CI/CD-Pipelines und Werkzeuge für das Infrastrukturmanagement.
