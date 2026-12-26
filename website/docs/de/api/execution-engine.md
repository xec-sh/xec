---
title: "Execution Engine API"
description: "API-Referenz der zentralen Execution Engine"
slug: "/de/docs/api/execution-engine"
locale: "de"
canonicalId: "api/execution-engine"
canonicalSha256: "582ba6f24a78bca2"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/core/process-context.ts
  - packages/core/src/adapters/base-adapter.ts
---

# Execution Engine API {#execution-engine-api}

## Implementierungsreferenz {#implementation-reference}

**Quelldateien:**
- `packages/core/src/core/execution-engine.ts` – Hauptimplementierung der Engine
- `packages/core/src/core/process-context.ts` – Konstruktion und Zustand von ProcessPromise
- `packages/core/src/adapters/base-adapter.ts` – Basis-Adapter-Schnittstelle (intern – nicht exportiert)

## Klasse: ExecutionEngine {#class-executionengine}

Die Execution Engine führt Befehle über lokale, SSH-, Docker- und Kubernetes-Adapter aus. `$` ist eine aufrufbare Engine. `new ExecutionEngine(config)` stellt `.run` als Template-Tag und `.execute()` für Befehlsobjekte bereit. `createCallableEngine()` stellt dieselbe Instanz als aufrufbares Tag bereit.

### Konstruktor {#constructor}

```typescript
import { createCallableEngine, ExecutionEngine, type ExecutionEngineConfig } from '@xec-sh/core';

const config = {
  defaultCwd: process.cwd(),
  defaultTimeout: '30s',
  defaultEnv: { NODE_ENV: 'development' },
  captureCallSite: true,
  maxBuffer: 4 * 1024 * 1024,
} satisfies ExecutionEngineConfig;

const engine = createCallableEngine(new ExecutionEngine(config));
try {
  console.log(await engine`node --version`.text());
} finally {
  await engine.dispose();
}
```

Das zweite Konstruktorargument ermöglicht es einer abgeleiteten Engine, eine bestehende Zuordnung von Adaptern (und deren aktive Verbindungspools) wiederzuverwenden, statt neue zu erstellen – so bleiben `.with()`, `.cd()`, `.env()` und verwandte Methoden ressourcenschonend und halten SSH-Verbindungen über eine gesamte Methodenkette hinweg offen.

### Konfigurationsaktualisierungen {#configuration-updates}

Der Konstruktor und `engine.config.set()` akzeptieren dieselben Aliase: `env` / `defaultEnv`, `cwd` / `defaultCwd`, `shell` / `defaultShell` sowie `timeout` / `defaultTimeout`. Zeitspannen werden auf Millisekunden normalisiert. Werden beide Schreibweisen angegeben, hat der `default*`-Wert Vorrang; Umgebungsvariablen-Maps werden zusammengeführt, wobei `defaultEnv` bei doppelten Schlüsseln gewinnt.

`config.set()` validiert die gesamte Aktualisierung vor der Zustandsänderung, führt Umgebungsschlüssel zusammen und lässt das Objekt des Aufrufers unverändert. `config.get()` gibt einen Snapshot einfacher Konfigurationsdaten zurück. Nachfolgende Befehle erhalten ihre eigenen aufgelösten Standardwerte, einschließlich `encoding`, `maxBuffer` und der Richtlinie für Exit-Codes ungleich null. Ein laufender Befehl behält seinen ursprünglichen Snapshot, und abgeleitete Engines behalten ihre eigenen Standardwerte bei, während sie Verbindungen gemeinsam nutzen.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ timeout: '30s', env: { APP_ENV: 'development' } });
try {
  engine.config.set({ timeout: '10s', encoding: 'utf8', maxBuffer: 1024 * 1024 });
  const result = await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
  console.log(result.stdout);
} finally {
  await engine.dispose();
}
```

Die Adapterkonfiguration ist bei der Erstellung einer Engine festgelegt. `config.set({ adapters: ... })` wird zurückgewiesen, bevor irgendein Teil der Aktualisierung angewendet wird. Erstellen Sie eine Engine mit den gewünschten Adaptereinstellungen, um Verbindungspools, Cluster-Identität oder Transportrichtlinien zu ändern; `config.set()` rekonfiguriert gemeinsam genutzte Verbindungen nicht stillschweigend. Befehlsbezogene Einstellungen bleiben weiterhin über `.with()` und `execute()` verfügbar.

### Exakte API-Nutzdaten {#exact-api-payloads}

Erfasste Ausgaben werden standardmäßig geschwärzt. Verwenden Sie für strukturierte API-Daten einen befehlsbezogenen Snapshot mit `redactOutput: false`. Dadurch bleiben exakte Werte für `stdout`, `stderr`, `stdall` und dekodiertes JSON erhalten. Fehlerobjekte, Diagnoseereignisse und Fortschrittsmeldungen behalten die Maskierung von Zugangsdaten bei. Die übergeordnete Engine behält ihre bestehenden Standardwerte. Native Prozess-Streams und vom Aufrufer bereitgestellte beschreibbare Ziele übertragen ihre ursprünglichen Bytes.

```typescript
import { $ } from '@xec-sh/core';

const response = await $.with({ redactOutput: false })`docker inspect my-app`;
const containers = response.json<unknown[]>();
console.log(containers.length);
```

Die Schwärzung ist eine Diagnosetransformation, kein Schema-Validator. Beispielsweise kann ein JSON-Feld namens `token` ein Zugangsdatum oder eine Anwendungsdaten-Information sein; Xec kann seine Bedeutung nicht ableiten. Verwenden Sie den Modus für exakte Nutzdaten bei maschinellen Entscheidungen, validieren Sie den dekodierten Wert an Ihrer API-Grenze und protokollieren Sie nur die für die Diagnose erforderlichen Felder. Geben Sie keine vollständige ungeschwärzte Docker-Inspektion aus: Sie kann Zugangsdaten aus der Umgebung enthalten.

### Methoden {#methods}

#### execute() {#execute}

Führt ein vollständig spezifiziertes `Command`-Objekt direkt aus – der unterste Einstiegspunkt, den letztlich jede andere Ausführungsmethode aufruft.

`execute(command: Command): Promise<ExecutionResult>`

**Parameter:**
- `command` – Ein `Command`-Objekt (siehe [Typen](./types.md)). Erfordert mindestens `command: string`.

**Rückgabewert:** `Promise<ExecutionResult>` – ein einfaches Promise, kein `ProcessPromise`. Hier gibt es keine `.nothrow()`/`.pipe()`/`.timeout()`-Kette; diese gehören zu den unten beschriebenen Tagged-Template- und `.exec()`-Formen.

**Beispiel:**
```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
const result = await engine.execute({ command: 'ls -la' });
console.log(result.stdout);
```

Die Übergabe eines einfachen Strings anstelle eines `Command`-Objekts funktioniert nicht – der Adapter liest `command.command`, was bei einem String `undefined` ist, sodass der Aufruf fehlschlägt. Wenn Sie einen Befehl bereits als String vorliegen haben, verwenden Sie stattdessen `$.exec(command, options)`, das ein vollständiges `ProcessPromise` zurückgibt:

```typescript
import { $ } from '@xec-sh/core';

const result = await $.exec('ls -la').nothrow();
```

#### ssh() {#ssh}

Adressiert einen SSH-Host. Gibt einen `SSHExecutionContext` zurück, keine reine `ExecutionEngine` – zusätzlich zur gesamten unten stehenden Engine-Oberfläche enthält er SSH-spezifische Methoden (`.tunnel()`, `.reverseTunnel()`, `.uploadFile()`, `.downloadFile()`, `.uploadDirectory()`).

`ssh(target: string | Omit<SSHAdapterOptions, 'type'>): SSHExecutionContext`

**Parameter:**
- `target` – Kurzschreibweise `[user@]host[:port]` oder ein Optionsobjekt (beachten Sie, dass das Feld `username` heißt, nicht `user`)

**Rückgabewert:** `SSHExecutionContext`

**Beispiel:**
```typescript
import { $ as engine } from '@xec-sh/core';

const sshEngine = engine.ssh('deploy@server.example.com');
await sshEngine`uptime`;

// With detailed target
const sshEngine2 = engine.ssh({
  host: 'server.example.com',
  username: 'deploy',
  port: 2222,
  privateKey: '/path/to/key'
});
```

#### docker() {#docker}

Adressiert einen Docker-Container oder erstellt einen mithilfe der Fluent-API.

`docker(container: string): ExecutionEngine;`

`docker(options: Omit<DockerAdapterOptions, 'type'>): ExecutionEngine;`

`docker(): DockerFluentAPI;`

**Parameter:**
- `container` – Container-Name/ID oder ein Optionsobjekt. Vollständig weglassen für die Fluent-API (`.compose()`, `.network()`, `.volume()`, `.swarm()`, `.pull()`, `.ps()`, …).

**Rückgabewert:** `ExecutionEngine`, wenn ein Container angegeben wird; `DockerFluentAPI`, wenn ohne Argumente aufgerufen.

**Beispiel:**
```typescript
import { $ as engine } from '@xec-sh/core';

const dockerEngine = engine.docker('my-app');
await dockerEngine`npm test`;

// With detailed target (field is `workdir`, not `workingDir`)
const dockerEngine2 = engine.docker({
  container: 'my-app',
  user: 'node',
  workdir: '/app'
});
```

#### k8s() {#k8s}

Adressiert einen Kubernetes-Pod oder erstellt einen mithilfe von `.pod(name)`. Es gibt keinen `kubernetes()`-Alias – `k8s()` ist die einzige Schreibweise.

`k8s(target?: string | Omit<KubernetesAdapterOptions, 'type'>): K8sExecutionContext`

**Parameter:**
- `target` – Kurzschreibweise `[namespace/]pod[:container]`, ein Optionsobjekt oder weggelassen, um das Ziel fluent über `.pod(name)` aufzubauen

**Rückgabewert:** `K8sExecutionContext`

**Beispiel:**
```typescript
import { $ as engine } from '@xec-sh/core';

const k8sEngine = engine.k8s('app-pod');
await k8sEngine`ls /app`;

// With detailed target
const k8sEngine2 = engine.k8s({
  pod: 'app-pod',
  container: 'main',
  namespace: 'production',
  context: 'prod-cluster'
});

// Or reach a pod's extras (portForward, logs, copyTo/copyFrom) explicitly:
const pod = engine.k8s({ pod: 'app-pod', namespace: 'production', context: 'prod-cluster' }).pod('app-pod');
```

#### local() {#local}

Erstellt einen lokalen Ausführungskontext.

`local(): ExecutionEngine`

**Rückgabewert:** `ExecutionEngine` – Neue Engine mit lokalem Kontext

**Beispiel:**
```typescript
import { $ as engine } from '@xec-sh/core';

const localEngine = engine.local();
await localEngine`npm install`;
```

#### cd() {#cd}

Leitet eine Engine mit einem neuen Arbeitsverzeichnis ab. Löst `~` und relative Pfade gegenüber dem aktuellen Pfad auf; verändert `engine` nicht.

`cd(path: string): ExecutionEngine`

**Parameter:**
- `path` – Verzeichnispfad, absolut, relativ oder mit vorangestelltem `~`

**Rückgabewert:** `ExecutionEngine` – Neue Engine mit dem aufgelösten Arbeitsverzeichnis

**Beispiel:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine.cd('/project')`npm run build`;
```

#### env() {#env}

Setzt Umgebungsvariablen.

`env(variables: Record<string, string>): ExecutionEngine`

**Parameter:**
- `variables` – Objekt mit Umgebungsvariablen

**Rückgabewert:** `ExecutionEngine` – Engine mit Umgebungsvariablen

**Beispiel:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine
  .env({ NODE_ENV: 'production' })`npm start`;
```

#### timeout() {#timeout}

Setzt das Ausführungstimeout.

`timeout(duration: number | string): ExecutionEngine`

**Parameter:**
- `duration` – Millisekunden oder ein Zeitspannen-String wie `'30s'`, `'5m'`

**Rückgabewert:** `ExecutionEngine` – Engine mit Timeout

**Beispiel:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine
  .timeout('60s')`long-running-task`;
```

#### parallel {#parallel}

Führt mehrere Befehle mit einer Parallelitätsbegrenzung aus. Dies ist eine **Eigenschaft**, keine aufrufbare Methode – `engine.parallel(...)` wirft einen Fehler; rufen Sie stattdessen eine ihrer Methoden auf.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
type ParallelOptions = Parameters<typeof engine.parallel.settled>[1];
const options = { maxConcurrent: 2 } satisfies ParallelOptions;
const results = await engine.parallel.settled(['npm test', 'npm run lint'], options);
console.log(results.succeeded.length, results.failed.length);
```

| Methode | Ergebnis |
| --- | --- |
| `all(commands, options?)` | Erfolgreiche Ergebnisse; lehnt ab, wenn ein Befehl fehlschlägt |
| `settled(commands, options?)` | Ergebnisse gruppiert in `succeeded` und `failed` |
| `race(commands)` | Erster abgeschlossener Befehl |
| `map(items, fn, options?)` | Gruppierte Ergebnisse aus abgebildeten Befehlen |
| `filter(items, fn, options?)` | Elemente, deren Befehl erfolgreich ist |
| `some(commands, options?)` | Ob mindestens ein Befehl erfolgreich ist |
| `every(commands, options?)` | Ob jeder Befehl erfolgreich ist |

`ParallelOptions.maxConcurrent` begrenzt, wie viele Befehle gleichzeitig laufen (nicht gesetzt bedeutet unbegrenzt). `ParallelResult` sortiert Befehle nach Exit-Code in `succeeded` und `failed` – ein Befehl mit `.nothrow()`, der mit einem Exit-Code ungleich null beendet wird, landet in `failed` und enthält ein `ExecutionResult`, anstatt eine Ausnahme zu werfen.

**Beispiel:**
```typescript
import { $ as engine } from '@xec-sh/core';

const { succeeded, failed } = await engine.parallel.settled(
  ['npm test', 'npm run lint', 'npm run type-check'],
  { maxConcurrent: 2 }
);
```

Für den häufigen Fall, dass ein Befehlsstapel auf der Standard-Engine `$` ausgeführt wird, ist der eigenständige Export `parallel()` kürzer:

```typescript
import { $, parallel } from '@xec-sh/core';

const results = await parallel(['npm test', 'npm run lint'], { maxConcurrent: 2 });
```

### Suche nach ausführbaren Dateien {#executable-lookup}

`await $.which(name)` gibt den ersten Pfad der ausführbaren Datei auf dem ausgewählten Ziel zurück oder `null`, wenn die Suche deren Fehlen bestätigt. `await $.isCommandAvailable(name)` nutzt dieselbe Beobachtung und gibt einen booleschen Wert zurück. Beide leiten Abbrüche, Timeouts, Authentifizierungsfehler und nicht verfügbare Transporte weiter; ein nicht erreichbares Ziel ist kein Beleg dafür, dass der Befehl fehlt. Lokale Windows-Systeme verwenden `where.exe`; POSIX-Ziele werten das Ergebnis von `which` über ihre Shell aus. Der Name wird in beiden Fällen als literales Argument übergeben; ein fehlgeschlagener Remote-Transport kann niemals zu einer fehlenden ausführbaren Datei umgedeutet werden.

## ProcessPromise API {#processpromise-api}

Das verkettbare, verzögerte (lazy) Promise, das von `` $`cmd` `` und `.exec()` zurückgegeben wird. Es wird nichts ausgeführt, bis es awaited, iteriert oder eine der Eigenschaften `.start()`/`.spawned`/`.child`/`.pid` gelesen wird.

### Eigenschaften {#properties}

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessProperties = Pick<ProcessPromise, 'stdin' | 'pid' | 'spawned' | 'child' | 'exitCode'>;
type ProcessHandle = Awaited<ProcessPromise['spawned']>;
```

`stdout`/`stderr` sind hier **keine** Eigenschaften – sie sind Konfigurator-Methoden (`.stdout(stream)`, siehe unten), die festlegen, wohin die Ausgabe geleitet wird. Um die Live-Streams eines laufenden Befehls zu lesen, verwenden Sie `.child.stdout` / `.child.stderr` oder awaiten Sie zuerst `.spawned`.

### Exakte API-Nutzdaten {#exact-api-payloads-1}

Verwenden Sie beim Awaiten eines `ProcessPromise` dieselbe [Richtlinie für befehlsbezogene Nutzdaten](#exact-api-payloads). Das aufgelöste Ergebnis besitzt die erfassten Bytes; das verzögerte Promise konfiguriert die Ausführung und die Stream-Ziele.

### Methoden {#methods-1}

#### pipe() {#pipe}

Leitet die Ausgabe des Befehls an ein anderes Ziel weiter – einen anderen Befehl, einen Stream oder eine Funktion.

`pipe(target: PipeTarget, ...args: unknown[]): ProcessPromise`

`PipeTarget` akzeptiert ein Template-Literal, einen Befehlsstring, ein `Command`-Objekt, ein anderes `ProcessPromise`, einen `Transform`- oder `Writable`-Stream, eine Zeilenverarbeitungsfunktion `(line: string) => void` oder eine bedingte Funktion `(result: ExecutionResult) => Command | string | null`.

**Beispiel:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

await $`cat file.txt`.pipe($`grep pattern`);
await $`cat file.txt`.pipe(fs.createWriteStream('out.txt'));
```

#### nothrow() {#nothrow}

Wirft keinen Fehler bei einem Exit-Code ungleich null.

`nothrow(): ProcessPromise`

**Beispiel:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`test -f file.txt`.nothrow();
if (!result.ok) {
  console.log('File does not exist');
}
```

#### quiet() {#quiet}

Unterdrückt die Ausgabe.

`quiet(): ProcessPromise`

**Beispiel:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm install`.quiet();
```

#### timeout() {#timeout-1}

Lässt den Befehl nach einer bestimmten Dauer fehlschlagen.

`timeout(duration: number | string, timeoutSignal?: string): ProcessPromise`

**Beispiel:**
```typescript
import { $ } from '@xec-sh/core';

await $`slow-command`.timeout('5s');
```

#### signal() {#signal}

Hängt ein `AbortSignal` an. Ein Abbruch beendet den Prozess; der awaited-Aufruf wird mit einem `CommandError` (signalisierter Exit) abgelehnt, nicht mit einem generischen `AbortError`.

`signal(signal: AbortSignal): ProcessPromise`

**Beispiel:**
```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof CommandError && error.signal) {
    console.log('Operation cancelled:', error.signal);
  }
}
```

#### cwd() {#cwd}

Setzt das Arbeitsverzeichnis für diese Ausführung.

`cwd(path: string): ProcessPromise`

**Beispiel:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm build`.cwd('/project');
```

#### env() {#env-1}

Setzt Umgebungsvariablen für diese Ausführung.

`env(variables: Record<string, string>): ProcessPromise`

**Beispiel:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm start`.env({ PORT: '3000' });
```

#### start() {#start}

Startet die Ausführung ohne zu awaiten. Nützlich, wenn Sie `.child`/`.spawned`/`.pid` benötigen, bevor der Befehl beendet ist.

`start(): ProcessPromise`

**Beispiel:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`long-server-process`.start();
const handle = await p.spawned;
console.log('pid:', handle.pid);
```

#### cache() {#cache}

Zwischenspeichert das Ergebnis dieses einzelnen Befehls. Der Schlüssel setzt sich aus Befehl + cwd + env + Ziel zusammen, sodass derselbe Befehl auf verschiedenen Hosts oder Containern niemals kollidiert.

`cache(options?: { key?: string; ttl?: number; invalidateOn?: string[] }): ProcessPromise`

**Beispiel:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`curl https://api.example.com/data`.cache({ ttl: 5000 });
```

#### kill() {#kill}

Beendet den Prozess sowie alles, was er gestartet hat (den gesamten Prozessbaum, nicht nur das unmittelbare Kind).

`kill(signal?: NodeJS.Signals): void`

#### stdin {#stdin}

Keine Methode – eine beschreibbare Stream-Eigenschaft. Schreibvorgänge werden gepuffert und weitergeleitet, sobald der Prozess startet, sodass kein vorheriges `.start()` erforderlich ist.

`readonly stdin: NodeJS.WritableStream`

**Beispiel:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`cat`;
p.stdin.write('Hello, World!\n');
p.stdin.end();
const result = await p;
```

#### lines() {#lines}

Gibt die Ausgabe als Array von Zeilen zurück.

`lines(): Promise<string[]>`

**Beispiel:**
```typescript
import { $ } from '@xec-sh/core';

const lines = await $`ls -la`.lines();
lines.forEach(line => console.log(line));
```

#### json() {#json}

Parst die getrimmte Ausgabe als JSON.

`json<T = any>(): Promise<T>`

**Beispiel:**
```typescript
import { $ } from '@xec-sh/core';

const data = await $`cat package.json`.json();
console.log(data.name, data.version);
```

#### text() {#text}

Gibt die getrimmte Ausgabe als String zurück.

`text(): Promise<string>`

**Beispiel:**
```typescript
import { $ } from '@xec-sh/core';

const content = await $`cat README.md`.text();
```

#### buffer() {#buffer}

Gibt die Ausgabe als `Buffer` zurück. Auf diese Weise aufgerufen – direkt auf dem nicht-awaited `ProcessPromise` – kodiert es den bereits dekodierten `stdout`-String erneut, sodass es für binäre Ausgaben **nicht** sicher ist. Für die exakten Bytes, die ein Befehl geschrieben hat, rufen Sie stattdessen `.buffer()` auf dem awaited `ExecutionResult` auf:

`buffer(): Promise<Buffer>`

**Beispiel:**
```typescript
import { $ } from '@xec-sh/core';

const lossyBuffer = await $`cat image.png`.buffer();       // not binary-safe
const exactBuffer = (await $`cat image.png`).buffer();     // binary-safe
```

### Asynchrone Iteration {#async-iteration}

Die Iteration wendet Backpressure an, während der Konsument eine Zeile verarbeitet. Erfasste Befehlsausgaben unterliegen weiterhin `maxBuffer`. Ein normaler Exit ungleich null wird gemeldet, nachdem alle Ausgabezeilen ausgeliefert wurden, sofern nicht `.nothrow()` angefordert wurde. Das Verlassen der Schleife stoppt diesen Befehl und wartet auf dessen Abschluss; schlägt die Bestätigung der Bereinigung fehl, wird weiterhin abgelehnt, anstatt einen erfolgreichen Stopp zu melden.
Ein lokaler Abbruch wird nach bestätigtem Prozessende und bestätigter Ausgabebereinigung als `aborted: true` im Ergebnis und im `CommandError` vermerkt. Dies bleibt von einem gewöhnlichen Fehler unter Windows unterscheidbar, wo das Beenden eines Prozessbaums den Exit-Code 1 ohne POSIX-Signal erzeugen kann. Native Exit-Codes und Signale bleiben unverändert; `ok` ist für einen abgebrochenen Befehl `false`, selbst wenn sein Shutdown-Handler mit null beendet wird.

Ein `ProcessPromise` ist asynchron iterierbar und streamt Zeilen direkt bei ihrem Eintreffen, statt auf das Ende des Befehls zu warten – das richtige Werkzeug für Follow-Befehle:

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Line:', line);
}
```

## Execution Result {#execution-result}

Das Ergebnisobjekt, zu dem ein awaited `ProcessPromise` (oder `execute()`) aufgelöst wird.

```typescript
import type { ExecutionResult } from '@xec-sh/core';

function summarize(result: ExecutionResult) {
  return {
    succeeded: result.ok,
    exitCode: result.exitCode,
    signal: result.signal,
    output: result.stdall,
    durationMs: result.duration,
    metadata: result.toMetadata(),
  };
}
```

## Fehlerbehandlung {#error-handling}

### ExecutionError und CommandError {#executionerror-and-commanderror}

`ExecutionError` ist die Basisklasse für Ausführungs- und Adapterfehler. Sie trägt ein stabiles `kind: FailureKind` und einen `recoverable`-Getter, um anhand des *Grundes* eines Fehlers statt anhand von Nachrichtentext zu verzweigen.

```typescript
import type { ExecutionError } from '@xec-sh/core';

type FailureDetails = Pick<ExecutionError, 'kind' | 'code' | 'details' | 'recoverable'>;
```

`CommandError` ist der Fehler, der tatsächlich geworfen wird, wenn ein Befehl mit einem Exit-Code ungleich null endet – er erweitert `ExecutionError` und fügt die Felder hinzu, auf die die meisten Aufrufer zugreifen:

```typescript
import type { CommandError } from '@xec-sh/core';

type CommandFailure = Pick<CommandError,
  'command' | 'exitCode' | 'signal' | 'stdout' | 'stderr' | 'duration' | 'callSite'>;
```

**Beispiel:**
```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Exit code:', error.exitCode);
    console.log('Stderr:', error.stderr);
  }
}
```

Siehe [Typen](./types.md) für die vollständige Liste von `FailureKind` und die weiteren Fehlerklassen (`TimeoutError`, `MaxBufferExceededError`, `RetryError`, `AdapterError`, `ConnectionError`, `DockerError`, `KubernetesError`).

## Erweiterte Funktionen {#advanced-features}

### Verbindungs-Pooling {#connection-pooling}

SSH-Verbindungen werden pro Adapter gepoolt und automatisch wiederverwendet. Um den Pool abzustimmen, konfigurieren Sie den SSH-Adapter direkt:

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 10,
        idleTimeout: 300000,     // 5 minutes
        keepAlive: true,
        autoReconnect: true
      }
    }
  }
});

// Connections are reused automatically
for (let i = 0; i < 100; i++) {
  await engine.ssh('server')`echo test`;
}
```

### Stream-Verarbeitung {#stream-processing}

Verarbeiten Sie Ausgaben bei ihrem Eintreffen über den asynchronen Iterator – nicht über `.lines()`, das auf das Befehlsende wartet und ein Array zurückgibt:

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Log:', line);
}
```

Für den Zugriff auf Live-Streams auf niedrigerer Ebene verwenden Sie `.child`, sobald der Befehl gestartet wurde:

```typescript
import { $ } from '@xec-sh/core';

const p = $`tail -f /var/log/app.log`.start();
const handle = await p.spawned;
handle.stdout?.on('data', chunk => console.log('Log:', chunk.toString()));
```

### Abort-Signal {#abort-signal}

Brechen Sie lang laufende Operationen ab. Der Befehl wird durch das resultierende Signal beendet, sodass die Ablehnung ein `CommandError` ist, kein einfacher `AbortError`:

```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();

// Cancel after 5 seconds
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof CommandError && error.signal) {
    console.log('Operation cancelled:', error.signal);
  }
}
```

## Leistungsmerkmale {#performance-characteristics}

Die Befehlskonstruktion erfolgt verzögert (lazy). Abgeleitete Engines teilen sich Adapterinstanzen und SSH-Verbindungspools. `maxBuffer` begrenzt die erfasste Ausgabe, und `parallel` stellt ein Parallelitätslimit bereit. Messen Sie den Ausführungs-Overhead mit dem gebauten Paket, der Ziel-Shell und dem Transport, die Ihre Anwendung nutzt. Verbindungslatenz und Speicherbedarf von Kindprozessen hängen von dieser Umgebung ab.

## Verwandte Dokumentation {#related-documentation}

- [Process Promise](./process-promise.md) – Detaillierte ProcessPromise-API
- [Typen](./types.md) – TypeScript-Typdefinitionen
- [Konfiguration](../configuration/overview.md) – Konfigurationssystem
- [Befehle](../commands/overview.md) – Befehlsreferenz
- [Beispiele](../scripting/basics/command-execution.md) – Anwendungsbeispiele
