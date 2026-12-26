---
title: "API-Referenz"
description: "Vollständige API-Referenz für die Kern- und CLI-Pakete von Xec"
slug: "/de/docs/api"
locale: "de"
canonicalId: "api/index"
canonicalSha256: "1abd7afa1e787d4b"
---

# API-Referenz {#api-reference}

## Überblick {#overview}

Vollständige API-Referenz für das Xec-Ökosystem, einschließlich der Pakete für die zentrale Ausführungs-Engine (@xec-sh/core) und die CLI (@xec-sh/cli).

## Paketstruktur {#package-structure}

### @xec-sh/core {#xec-shcore}
Die zentrale Ausführungs-Engine für universelle Befehlsausführung über verschiedene Umgebungen hinweg.

- [Execution Engine API](./execution-engine.md) - Hauptschnittstelle für die Ausführung
- [Process Promise API](./process-promise.md) - Ergebnisse der Befehlsausführung
- [Typenreferenz](./types.md) - TypeScript-Typdefinitionen

### @xec-sh/ssh {#xec-shssh}
SSH-Protokoll, Hostschlüssel-Vertrauen, Verbindungen, Kanäle, SFTP und Tunnel. Core verwendet
dieses Paket für seinen SSH-Adapter; importieren Sie es direkt, wenn Sie eine Verbindung
oder einen Kanal statt einer Befehls-Orchestrierung benötigen.

- [SSH-Überblick](../ssh/overview.md) - Verbindungsverwaltung und Beispiele
- [Sicherheit](../ssh/security.md) - Vertrauen, Kryptografie und Grenzwerte
- [Vergleich mit ssh2](../ssh/comparison.md) - Funktionsumfang und API-Unterschiede

### @xec-sh/ops {#xec-shops}
Die Operations-Bibliothek, über der die CLI als schlanker Wrapper liegt – Deployments, Pipelines,
Workflows, Integritätsprüfungen, Zielerkennung und Geheimnisse.

- [Operations](../ops/index.md) - Überblick und Einstiegspunkte
- [Deploy](../ops/deploy.md), [Pipeline](../ops/pipeline.md), [Workflow](../ops/workflow.md)
- [Health](../ops/health.md), [Discovery](../ops/discovery.md), [Secrets](../ops/secrets.md)

### @xec-sh/cli {#xec-shcli}
Die Befehlszeilenschnittstelle für Xec.

- [Befehlssystem](../commands/overview.md) - Überblick über das Befehlssystem
- [CLI-Referenz](../commands/cli-reference.md) - Vollständige CLI-Referenz
- [Konfiguration](../configuration/overview.md) - Konfigurationsverwaltung

### @xec-sh/loader {#xec-shloader}
Skript-Laden: die TypeScript-Transformation, der Modul-Resolver, die REPL und der
Watch-Modus. Wird über `xec run` verwendet; auch direkt importierbar.

- [Erstes Skript](../scripting/basics/first-script.md) - Skripte ausführen
- [TypeScript-Einrichtung](../scripting/basics/typescript-setup.md) - Typen für die globalen Objekte

### @xec-sh/kit {#xec-shkit}
Terminal-UI: Eingabeaufforderungen, Spinner, Tabellen, Fortschrittsanzeigen und Farben. Steht
Skripten als globales Objekt `kit` zur Verfügung.

- [Kit](../kit/index.md) - Komponenten und Verwendung

### @xec-sh/testing {#xec-shtesting}
Testwerkzeuge – Verwaltung von Docker-Fixtures, kind-Clustern, SSH-Hilfsfunktionen. Keine
Laufzeitabhängigkeiten; wird nur von Testsuiten verwendet.

Siehe [Architektur](../introduction/architecture.md) zur Übersicht, wie diese Pakete voneinander abhängen.

## Kern-Exporte {#core-exports}

### Hauptfunktion (`$`) {#main-function-}

```typescript
import { $ } from '@xec-sh/core';

// Template literal syntax
const result = await $`ls -la`;

// With target — string shorthands
const sshResult = await $.ssh('deploy@host:2222')`uptime`;
const k8sResult = await $.k8s('prod/api-pod:sidecar')`ls /app`;
const dockerResult = await $.docker('my-app')`ps aux`;

// With target — full options
const dockerResult2 = await $.docker({ container: 'my-app' })`ps aux`;
```

`$.ssh()` akzeptiert entweder eine Zeichenkette im Format `[user@]host[:port]` oder ein Optionsobjekt
(`Omit<SSHAdapterOptions, 'type'>`). `$.k8s()` akzeptiert entweder eine
Zeichenkette im Format `[namespace/]pod[:container]` oder ein Optionsobjekt
(`Omit<KubernetesAdapterOptions, 'type'>`). `$.docker()` akzeptiert einen Containernamen
als Zeichenkette, ein Optionsobjekt oder gar keine Argumente, wodurch statt einer zielgebundenen
Engine die Fluent-Docker-API zurückgegeben wird.

### Programmatische Ausführung {#programmatic-execution}

`$.run` und `$.raw` sind getaggte Templates. Der Aufruf als gewöhnliche Funktionen
(`$.run('echo hello')`) wird vor der Ausführung abgewiesen. Verwenden Sie `$.exec()` für
vertrauenswürdigen Befehlstext und ein `Command`-Objekt für explizite Argumente der ausführbaren Datei.

```typescript
import { $ } from '@xec-sh/core';

// Full control via a Command object
const result = await $.execute({
  command: 'npm install',
  cwd: '/project',
  timeout: 60000,
});

// Command already assembled in a variable
const cmd = 'echo hello';
await $.exec(cmd);

// Interpolated values represent arguments
const message = 'hello; this remains one argument';
await $`printf '%s\n' ${message}`;
```

### Typdefinitionen {#type-definitions}

```typescript
import type {
  ProcessPromise,
  ExecutionResult,
  Command,
  AdapterType,
  SSHAdapterOptions,
  DockerAdapterOptions,
  KubernetesAdapterOptions,
  CallableExecutionEngine,
  SSHExecutionContext,
  K8sExecutionContext,
  K8sPod,
  DockerOptions,
  RetryOptions,
  PipeTarget,
} from '@xec-sh/core';
```

## Kurzreferenz {#quick-reference}

### Ausführungsmethoden {#execution-methods}

| Methode | Beschreibung | Rückgabewert |
|--------|-------------|---------|
| `` $`command` `` | Ausführung über Template-Literal | `ProcessPromise` |
| `$.execute(command)` | Ein `Command`-Objekt ausführen | `Promise<ExecutionResult>` |
| `$.ssh(target)` | SSH-Ausführungskontext (Kurzschreibweise oder Optionen) | `SSHExecutionContext` |
| `$.docker(container)` | Docker-Ausführungskontext (Containernamen-String oder Optionsobjekt) | `ExecutionEngine` |
| `$.docker()` | Fluent-Docker-API | `DockerFluentAPI` |
| `$.k8s(target?)` | Kubernetes-Ausführungskontext (Kurzschreibweise, Optionen oder leer) | `K8sExecutionContext` |
| `$.local()` | Lokaler Ausführungskontext | `ExecutionEngine` |
| `$.with(config)` | Abgeleitete Engine mit zusammengeführter Konfiguration | `ExecutionEngine` |

### Methoden von ProcessPromise {#processpromise-methods}

| Methode | Beschreibung | Rückgabewert |
|--------|-------------|---------|
| `.pipe(target)` | Ausgabe an einen Befehl, Stream oder eine Funktion weiterleiten | `ProcessPromise` |
| `.nothrow()` | Bei Exit-Code ungleich null keine Ausnahme auslösen | `ProcessPromise` |
| `.quiet()` | Ausgabe unterdrücken | `ProcessPromise` |
| `.timeout(ms, signal?)` | Zeitlimit festlegen | `ProcessPromise` |
| `.signal(abortSignal)` | Ein AbortSignal anhängen | `ProcessPromise` |
| `.cwd(path)` | Arbeitsverzeichnis festlegen | `ProcessPromise` |
| `.env(vars)` | Umgebungsvariablen festlegen | `ProcessPromise` |
| `.shell(shell)` | Shell auswählen (String oder Boolean) | `ProcessPromise` |
| `.interactive()` | Standard-I/O für interaktive Befehle erben | `ProcessPromise` |
| `.stdout(stream)` / `.stderr(stream)` | Ausgabestreams umleiten | `ProcessPromise` |
| `.cache(options?)` | Ergebnis zwischenspeichern | `ProcessPromise` |
| `.kill(signal?)` | Prozess beenden | `void` |
| `.text()` | Getrimmte Textausgabe abrufen | `Promise<string>` |
| `.json()` | JSON-Ausgabe parsen | `Promise<T>` |
| `.lines()` | Ausgabezeilen abrufen | `Promise<string[]>` |
| `.buffer()` | Ausgabe als `Buffer` abrufen, aus Text neu kodiert | `Promise<Buffer>` |

`stdin` ist eine Eigenschaft (`NodeJS.WritableStream`), keine Methode. Ein
`ProcessPromise` ist außerdem asynchron iterierbar und streamt Zeilen direkt bei ihrem Eintreffen,
anstatt auf das Ende des Befehls zu warten: `for await (const line of $`cmd`)`.
`ProcessPromise.buffer()` kodiert den bereits dekodierten `stdout`-String neu und ist daher
für Binärausgaben nicht geeignet; rufen Sie stattdessen `.buffer()` auf dem erwarteten
`ExecutionResult` auf (`(await $`cmd`).buffer()`), um exakt die Bytes zu erhalten,
die der Befehl geschrieben hat.

### Optionen-Typen der Adapter {#adapter-option-types}

```typescript
// SSH (programmatic API uses `username`; YAML target config uses `user`)
interface SSHAdapterOptions {
  type: 'ssh';
  host: string;
  username: string;
  port?: number;
  privateKey?: string | Buffer;
  passphrase?: string;
  password?: string;
  sudo?: {
    enabled: boolean;
    password?: string;
    user?: string;
    passwordMethod?: 'stdin' | 'askpass' | 'echo' | 'secure';
  };
}

// Docker
interface DockerAdapterOptions {
  type: 'docker';
  container: string;
  user?: string;
  workdir?: string;
  tty?: boolean;
  runMode?: 'exec' | 'run';
  image?: string;
  volumes?: string[];
  autoRemove?: boolean;
}

// Kubernetes
interface KubernetesAdapterOptions {
  type: 'kubernetes';
  pod: string;
  container?: string;
  namespace?: string;
  execFlags?: string[];
  tty?: boolean;
  stdin?: boolean;
}
```

### Command-Objekt {#command-object}

`$.execute()` erwartet ein `Command`:

```typescript
import { $, type Command } from '@xec-sh/core';

const command = {
  command: process.execPath,
  args: ['--version'],
  shell: false,
  cwd: process.cwd(),
  timeout: '10s',
  maxBuffer: 1024 * 1024,
} satisfies Command;
console.log((await $.execute(command)).stdout);
```

## Fehlerbehandlung {#error-handling}

### Fehlertypen {#error-types}

Die von `@xec-sh/core` exportierten Fehlerklassen:

```typescript
import { $ } from '@xec-sh/core';

import {
  ExecutionError,
  CommandError,
  ConnectionError,
  TimeoutError,
  AdapterError,
  DockerError,
  KubernetesError,
  RetryError,
} from '@xec-sh/core';

try {
  await $`command`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Exit code:', error.exitCode);
    console.log('Stderr:', error.stderr);
  }
}
```

### Warum ein Fehler aufgetreten ist {#why-a-failure-failed}

Jeder `ExecutionError` trägt ein `kind` – eine stabile, maschinenlesbare
Klassifizierung – sowie das Flag `recoverable`. Verzweigen Sie anhand dieser Eigenschaften statt
anhand des Meldungstexts, der sich zwischen Versionen und Werkzeugen ändert.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

import { classifyFailure, isRecoverable, type FailureKind } from '@xec-sh/core';

try {
  await $.docker({ container: 'api' })`./migrate.sh`;
} catch (error) {
  if (error instanceof ExecutionError && error.recoverable) {
    // The daemon went away mid-flight; a fresh connection may succeed.
    console.error('Transport recovery is available:', error.kind);
    // Reconcile the migration outcome before deciding whether to run it again.
  }
}
```

`kind` ist einer der Werte `command-failed`, `outcome-unknown`, `timeout`, `connection-lost`,
`connection-refused`, `authentication`, `not-found`, `permission-denied`,
`invalid-usage`, `host-key-mismatch` oder `unknown`. Nur `connection-lost` und
`connection-refused` werden als `recoverable` gemeldet – das erneute Versuchen abgewiesener
Anmeldeinformationen oder eines fehlenden Containers vervielfacht nur den Fehler, und ein Hostschlüssel,
der nicht mehr mit dem gespeicherten übereinstimmt, darf niemals automatisch erneut versucht werden,
da es sich bei der Gegenstelle um einen Angreifer handeln könnte.

`classifyFailure(error)` wendet dieselben Regeln auf jeden ausgelösten Wert an, einschließlich
eines rohen `stderr`-Strings eines Werkzeugs, das Sie selbst aufgerufen haben.

### Result-Muster {#result-pattern}

```typescript
import { $ } from '@xec-sh/core';

// Using nothrow for Result pattern
const result = await $`command`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed:', result.stderr);
}
```

## Erweiterte Verwendung {#advanced-usage}

### Wiederverwendung von SSH-Verbindungen {#ssh-connection-reuse}

Der SSH-Adapter verwaltet Verbindungen automatisch in einem Pool – wiederholte Befehle gegen
denselben Host nutzen eine gemeinsame Verbindung. Es gibt kein separates Pool-Objekt,
das verwaltet werden müsste:

```typescript
import { $ } from '@xec-sh/core';

const server = $.ssh('deploy@server.example.com');

// All of these share a pooled connection
await server`uptime`;
await server`df -h`;
await server`systemctl status app`;
```

### Stream-Verarbeitung {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';

// Stream output line by line
for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Log:', line);
}
```

### Parallele Ausführung {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const targets = ['host1', 'host2', 'host3'];

const results = await Promise.all(
  targets.map(host =>
    $.ssh(host)`uptime`.nothrow()
  )
);

results.forEach((result, i) => {
  console.log(`${targets[i]}: ${result.stdout}`);
});
```

`Promise.all` startet alle Befehle gleichzeitig. `parallel()` ergänzt eine
Parallelitätsbegrenzung und sortiert Befehle nach Exit-Code in `succeeded` und `failed`, sodass
ein mit `.nothrow()` abgefangener Fehlschlag als `ExecutionResult` in `failed` landet,
anstatt den gesamten Batch abzulehnen:

```typescript
import { $, parallel } from '@xec-sh/core';

const targets = ['host1', 'host2', 'host3'];
const { succeeded, failed } = await parallel(
  targets.map(host => $.ssh(host)`uptime`.nothrow()),
  { maxConcurrent: 5 }
);
```

## Weiterführende Dokumentation {#related-documentation}

- [Execution Engine](./execution-engine.md) - Detaillierte Engine-API
- [Process Promise](./process-promise.md) - Promise-Chain-API
- [Typen](./types.md) - TypeScript-Definitionen
- [Konfiguration](../configuration/overview.md) - Konfigurationssystem
- [Befehle](../commands/overview.md) - Befehlsreferenz
- [Beispiele](../scripting/basics/first-script.md) - Anwendungsbeispiele
