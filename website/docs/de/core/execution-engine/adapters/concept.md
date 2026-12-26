---
sidebar_label: "Konzept"
title: "Adapter-Konzept"
description: "Gemeinsame Ausführung, Lebenszyklus und Ergebnisse über alle Xec-Umgebungen hinweg"
slug: "/de/docs/core/execution-engine/adapters/concept"
locale: "de"
canonicalId: "core/execution-engine/adapters/concept"
canonicalSha256: "087d05bf81a3238c"
---

# Adapter-Konzept {#adapter-concept}

Ein Adapter verbindet die Execution Engine mit einer Zielumgebung. Befehle behalten einen gemeinsamen Ergebnis-, Abbruch- und Diagnosevertrag bei, während jeder Adapter den für sein Ziel erforderlichen Transport und Prozesslebenszyklus verantwortet.

## Architektur des Adaptersystems {#adapter-system-architecture}

```mermaid
flowchart TD
    Engine["ExecutionEngine"] --> Base["Shared adapter contract"]
    Base --> Local["Local processes"]
    Base --> SSH["SSH sessions"]
    Base --> Docker["Docker workloads"]
    Base --> Kubernetes["Kubernetes workloads"]
```

## Basisklasse BaseAdapter {#base-adapter-class}

`BaseAdapter` ist die interne Implementierung, die von den konkreten Adaptern gemeinsam genutzt wird. Sie führt Befehlsstandards zusammen, erstellt Ergebnisse, maskiert Diagnosedaten und stellt die Stream-Verarbeitung bereit. Das öffentliche Paket exportiert die Engine sowie die konkreten Adapterklassen. Konfigurieren Sie die Engine für die reguläre Befehlsausführung.

### Adapterkonfiguration {#adapter-configuration}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  defaultTimeout: '30s',
  defaultCwd: process.cwd(),
  maxBuffer: 4 * 1024 * 1024,
});
const run = createCallableEngine(engine);
try {
  console.log(await run`node --version`.text());
} finally {
  await engine.dispose();
}
```

## Ausführungslebenszyklus {#execution-lifecycle}

### 1. Adapterauswahl {#1-adapter-selection}

Wählen Sie die Umgebung über deren Target-API oder über die typisierten Adapteroptionen des Befehls aus. Ein regulärer `$`-Befehl verwendet den lokalen Adapter.

```typescript
import { $ } from '@xec-sh/core';

await $.ssh({ host: 'server', username: 'deploy' })`uname -s`;
await $.with({
  adapter: 'docker',
  adapterOptions: { type: 'docker', container: 'app' },
})`uname -s`;
await $`node --version`;
```

### 2. Befehlsvorbereitung {#2-command-preparation}

Werte pro Befehl überschreiben Standardeinstellungen. Konfigurationsmethoden geben ein Ziel mit den gewünschten Einstellungen zurück und behalten die gemeinsam genutzten Adapterressourcen bei.

```typescript
import { $ } from '@xec-sh/core';

const build = $.cd(process.cwd()).env({ NODE_ENV: 'production' }).timeout('5m');
await build`npm run build`;
```

### 3. Ausführung {#3-execution}

Die Engine ruft den ausgewählten Adapter mit Befehl, Argumenten und Ausführungsoptionen auf. Bei einer lokalen ausführbaren Datei bewahrt `shell: false` die Argumente als getrennte Werte.

```typescript
import { $ } from '@xec-sh/core';

const result = await $.exec(process.execPath, {
  args: ['--version'],
  shell: false,
  timeout: '5s',
});
console.log(result.text());
```

### 4. Ergebnisverarbeitung {#4-result-processing}

Jeder abgeschlossene Befehl gibt ein `ExecutionResult` zurück. Seine Eigenschaft `ok` berücksichtigt sowohl den Exit-Code als auch das Beendigungssignal.

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

function summarize(result: ExecutionResult) {
  return { ok: result.ok, exitCode: result.exitCode, signal: result.signal, duration: result.duration };
}
console.log(summarize(await $`node --version`));
```

## Adaptertypen {#adapter-types}

### LocalAdapter {#localadapter}

Der lokale Adapter verwaltet den Betriebssystemprozess und dessen Standard-Streams.

```typescript
import { $ } from '@xec-sh/core';
await $.local()`node --version`;
```

### SSHAdapter {#sshadapter}

SSH-Ziele unterstützen die Wiederverwendung von Verbindungen, verifizierte Host-Identitäten, Dateiübertragungen und Tunnel. Eine Anwendung sollte Anmeldedaten und die Richtlinie zur Host-Verifizierung an ihr konfiguriertes Ziel binden.

```typescript
import { $ } from '@xec-sh/core';
const remote = $.ssh({ host: 'server.example.com', username: 'deploy', hostKeyChecking: 'strict' });
await remote`uname -s`;
```

### DockerAdapter {#dockeradapter}

Ein Container-Ziel führt Befehle innerhalb eines bestehenden Containers aus. Die Fluent-API für Docker stellt außerdem Operationen für den Service-Lebenszyklus und das Erstellen von Images bereit.

```typescript
import { $ } from '@xec-sh/core';
await $.docker('app')`node --version`;
console.log(await $.docker().container('app').status());
```

### KubernetesAdapter {#kubernetesadapter}

Legen Sie Cluster-Kontext und Namespace gemeinsam mit dem Pod fest. Pod-Operationen nutzen dieses Ziel gemeinsam für Befehle, Logs, Dateikopien und Port-Weiterleitungen.

```typescript
import { $ } from '@xec-sh/core';
const target = $.k8s({ pod: 'app-0', namespace: 'staging', context: 'staging' });
await target`node --version`;
console.log(await target.pod('app-0').logs({ tail: 20 }));
```

### Entferntes Docker (über SSH-Komposition) {#remote-docker-via-ssh-composition}

Führen Sie Docker-Befehle auf dem entfernten Host über dessen SSH-Ziel aus.

```typescript
import { $ } from '@xec-sh/core';
const remote = $.ssh('deploy@server.example.com');
await remote`docker exec app node --version`;
```

## Gemeinsame Adapterfähigkeiten {#common-adapter-capabilities}

### Stream-Verarbeitung {#stream-processing}

Hängen Sie Ausgabe-Callbacks an, bevor Sie den Befehl starten. Das Promise bleibt mit `await` nutzbar und behält das endgültige Ausführungsergebnis bei.

```typescript
import { $ } from '@xec-sh/core';
await $`npm run build`.stdout(chunk => { process.stdout.write(chunk); });
```

### Maskierung sensibler Daten {#sensitive-data-masking}

Registrieren Sie Anmeldedaten, die in unmarkierten Ausgaben erscheinen könnten. Die gemeinsame Schnittstelle verwendet registrierte Werte sowie erkannte Muster von Zugangsdaten in Diagnosedaten.

```typescript
import { registerSecret } from '@xec-sh/core';
const secret = process.env.SERVICE_TOKEN;
if (!secret || !registerSecret(secret)) throw new Error('A valid SERVICE_TOKEN is required');
```

### Timeout-Behandlung {#timeout-handling}

Der Adapter ist für Befehlsfrist, Abbruch und die Meldung der Beendigung verantwortlich.

```typescript
import { $, ExecutionError } from '@xec-sh/core';
try {
  await $`npm test`.timeout('5m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### Adapter-Ereignisse {#adapter-events}

Abonnieren Sie typisierte Ereignisse direkt auf der Engine.

```typescript
import { $ } from '@xec-sh/core';
$.on('command:complete', event => {
  console.log(event.adapter, event.exitCode, event.duration);
});
$.on('ssh:disconnect', event => {
  console.error(event.host, event.reason);
});
await $`node --version`;
```

## Eigenen Adapter erstellen {#creating-your-own-adapter}

Die öffentliche Methode `registerAdapter` akzeptiert den Adaptervertrag der Engine. `BaseAdapter` bleibt derzeit intern, daher benötigen Implementierungen von Drittanbietern einen öffentlichen Erweiterungsvertrag, bevor sie dessen geschütztes Verhalten erben können. Verwenden Sie für ein Ziel mit einem Kommandozeilen-Client den bestehenden lokalen oder SSH-Ausführungspfad. Neue paketinterne Adapter müssen Abbruch, exakte Befehlsergebnisse, Maskierung von Anmeldedaten und die Bereinigung eigener Ressourcen über die gemeinsame Implementierung sicherstellen.

## Ressourcenverwaltung {#resource-management}

### Verbindungspools {#connection-pools}

Ein SSH-Adapter verwaltet seinen eigenen Pool. Befehle, die kompatible Host-, Konto- und Anmeldedaten-Einstellungen ansprechen, verwenden diesen Pool wieder. Konfigurieren Sie dessen Grenzwerte bei der Erstellung der Engine.

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const engine = new ExecutionEngine({
  adapters: { ssh: { connectionPool: {
    enabled: true, maxConnections: 10, idleTimeout: 60_000, keepAlive: true,
  } } },
});
try {
  console.log((await engine.execute({ command: 'node', args: ['--version'], shell: false })).text());
} finally {
  await engine.dispose();
}
```

### Verzögerte Initialisierung {#lazy-initialization}

Das Erstellen eines Zielkontexts beschreibt den Zielort einer Operation. Die zugehörige Verbindung wird erst aufgebaut, wenn ein Befehl oder eine Zieloperation startet. Warten Sie auf den Abschluss aller Aufgaben und geben Sie dann die besitzende Engine frei, damit ihre Transportressourcen geschlossen werden können.

## Fehlerbehandlung {#error-handling}

### Fehlertypen {#error-types}

Verwenden Sie exportierte Fehlerklassen und `ExecutionError.kind` für Wiederherstellungsentscheidungen. Eine entfernte Operation kann ein unbekanntes Ergebnis haben, wenn die Verbindung nach Beginn der Ausführung abbricht.

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';
try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) console.error(error.exitCode, error.stderr);
  else if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### Behandlungsstrategien {#handling-strategies}

Schreibgeschützte Bereitschaftsprüfungen können die gemeinsame begrenzte Retry-API nutzen. Überprüfen Sie das dauerhafte Ergebnis einer zustandsverändernden Operation, bevor Sie sich für einen weiteren Versuch entscheiden.

```typescript
import { $, retry } from '@xec-sh/core';
await retry(() => $`curl --fail --silent --show-error --max-time 5 http://localhost:8080/health`, {
  maxRetries: 3,
  isRetryable: result => [7, 22, 28].includes(result.exitCode),
});
```

## Leistung {#performance}

### Adapter-Metriken {#adapter-metrics}

Erfassen Sie Befehlsmesswerte über Engine-Ereignisse und Pool-Messwerte über das SSH-Metrikereignis.

```typescript
import { $ } from '@xec-sh/core';
let completed = 0;
let totalDuration = 0;
$.on('command:complete', event => {
  completed++;
  totalDuration += event.duration;
  console.log({ completed, meanDuration: totalDuration / completed });
});
$.on('ssh:pool-metrics', event => { console.log(event.metrics); });
await $`node --version`;
```

### Optimierungen {#optimizations}

Verwenden Sie die Engine wieder, begrenzen Sie die Parallelität auf die verfügbaren Ressourcen und halten Sie Ausgaben innerhalb des deklarierten Pufferlimits. Cachen Sie nur Beobachtungen, deren Wiederverwendung für die Zustands- und Aktualitätsanforderungen der Anwendung zulässig ist.

## Fazit {#conclusion}

Der gemeinsame Ausführungsvertrag ermöglicht es Anwendungen, ihre Umgebung frei zu wählen und dabei typisierte Ergebnisse, Lebenszyklus-Eigentümerschaft und Diagnosefunktionen beizubehalten. Setzen Sie Operationen über diesen Vertrag zusammen und belassen Sie anwendungsspezifische Wiederherstellungslogik an der Anwendungsgrenze.
