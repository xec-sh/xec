---
title: "Architektur"
description: "Technische Architektur und Design von Xec"
slug: "/de/docs/introduction/architecture"
locale: "de"
canonicalId: "introduction/architecture"
canonicalSha256: "e4c6bee7c15e42bc"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/adapters/base-adapter.ts
  - apps/xec/src/main.ts
---

# Architektur {#architecture}

## Systemüberblick {#system-overview}

Xec besitzt drei Einstiegspunkte für dasselbe Ausführungsmodell: die CLI für direkte Operationen, TypeScript-Skripte und Bibliotheksaufrufe für programmatische Steuerung sowie Projektaufgaben (Tasks) für wiederholbare Workflows. Core verantwortet die Befehlsausführung; Ops verantwortet die Komposition von Operationen. Die CLI ergänzt Parsing, Konfiguration und Interaktion, ohne eine separate Execution-Engine zu schaffen.

Diese Seite beschreibt die Repository-Architektur. Installierte Versionen stellen ausschließlich ihre veröffentlichte API bereit; eine unveröffentlichte Änderung am Quellcode ist nicht allein deshalb verfügbar, weil sich ihre Dokumentation geändert hat. [Wann man Xec verwendet](./when-to-use.md) erläutert die Wahl zwischen den Einstiegspunkten und deren Grenzen.

## Monorepo-Struktur {#monorepo-structure}

Veröffentlichte Xec-Befehle steuern den Repository-Workflow; Turborepo verwaltet den Workspace-Build-Graphen und den Cache:

:::filetree{title="xec/"}
- `apps/`
  - `xec/` — CLI-Anwendung (@xec-sh/cli) — schlanker Wrapper
- `packages/`
  - `core/` — Shell-Execution-Engine (@xec-sh/core)
  - `ssh/` — SSH-Protokoll, Vertrauen und Verbindungsverwaltung (@xec-sh/ssh)
  - `ops/` — Bibliothek für DevOps-Operationen (@xec-sh/ops)
  - `kit/` — TUI/CLI-Komponenten (@xec-sh/kit)
  - `loader/` — Laden von Skripten und Modulen (@xec-sh/loader)
  - `testing/` — Gemeinsame Test-Hilfsprogramme (@xec-sh/testing)
- `.xec/`
  - `commands/` — Native Projektbefehle und ihre Argument-Schemas
  - `lib/` — Gemeinsame Repository-Befehlsimplementierung
  - `config.yaml` — Projekt-Workflows
- `website/` — Dokumentationsseite auf Basis von Lumen + Prism
- `turbo.json` — Workspace-Task-Graph und Cache
:::
### Paketabhängigkeiten {#package-dependencies}

Pfeile zeigen von jedem Paket auf die Pakete, die es zur Laufzeit importiert. `@xec-sh/testing` ist nicht dargestellt – es hängt von keinen anderen Xec-Paketen ab und wird von Vitest-Testsuiten über seine erforderliche Runner-Peer-Abhängigkeit genutzt.

```mermaid
flowchart TD
    CLI["@xec-sh/cli"] --> OPS["@xec-sh/ops"]
    CLI --> CORE["@xec-sh/core"]
    CLI --> KIT["@xec-sh/kit"]
    CLI --> LOADER["@xec-sh/loader"]
    CORE --> SSH["@xec-sh/ssh"]
    OPS --> CORE
    OPS --> KIT
    OPS --> LOADER
    LOADER --> KIT
```

## Kernkomponenten {#core-components}

### 1. Execution-Engine {#1-execution-engine}

Die Execution-Engine (`packages/core/src/core/execution-engine.ts`) ist die zentrale Komponente, die:

- Befehls-Templates parst
- passende Adapter auswählt
- den Lebenszyklus der Ausführung verwaltet
- Streaming und Pufferung übernimmt
- Fehlerbehandlung bereitstellt

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  const result = await engine.execute({ command: 'printf ready' });
  console.log(result.stdout);
} finally {
  await engine.dispose();
}
```

### 2. Adaptersystem {#2-adapter-system}

Adapter (`packages/core/src/adapters/`) liefern umgebungsspezifische Implementierungen:

#### Basis-Adapter-Schnittstelle {#base-adapter-interface}

```typescript
import type { LocalAdapter } from '@xec-sh/core';

// Inspect the real adapter contract rather than copying a second interface.
type ExecuteCommand = Parameters<LocalAdapter['execute']>[0];
type ExecuteResult = Awaited<ReturnType<LocalAdapter['execute']>>;
```

#### Adapter-Implementierungen {#adapter-implementations}

- **LocalAdapter**: Native Prozessausführung
- **SSHAdapter**: Entfernte Ausführung über SSH
- **DockerAdapter**: Container-Ausführung über die Docker-API
- **KubernetesAdapter**: Pod-Ausführung über `kubectl`

### 3. Command Builder {#3-command-builder}

Die Engine parst Tagged-Templates, maskiert deren interpolierte Werte und übergibt ein `Command` an den gewählten Adapter. Shell-Syntax in Strings bleibt explizit; Werte sind keine Shell-Programme:

```typescript
import { $ } from '@xec-sh/core';

const filename = 'report with spaces.txt';
await $`printf '%s\n' ${filename}`;
```

### 4. Verbindungsverwaltung {#4-connection-management}

#### Verbindungspool {#connection-pool}

```typescript
import { $ } from '@xec-sh/core';

const target = $.ssh('deploy@server.example.com');
try {
  await target`uptime`;
  await target`df -h`;
} finally {
  await $.dispose();
}
```

#### SSH-Verbindungspool {#ssh-connection-pool}

In der veröffentlichten Architektur von 0.13.0 gehört dieser Pool zu `@xec-sh/ssh`. Core verantwortet Befehlspolitik und Ergebniszuordnung, ohne eine zweite Verbindungsregistrierung zu führen. Siehe [Verbindungen und Fehler](../ssh/connections.md).

- Hält persistente SSH-Verbindungen aufrecht
- Konfigurierbare Pool-Größe und Leerlauf-Timeout
- Tote Verbindungen werden verworfen; unsichere entfernte Ergebnisse werden nicht stillschweigend erneut ausgeführt
- Integritätsprüfungen für Verbindungen

### 5. CLI-Schicht {#5-cli-layer}

Die CLI (`apps/xec/src/`) bietet:

- Parsen und Routing von Befehlen
- Laden der Konfiguration
- Ausführung von Skripten
- Verwaltung von Tasks
- Interaktive Funktionen

```bash
xec run scripts/inspect.ts
xec on deploy@server.example.com 'uptime'
xec in app 'node --version'
```

## Datenfluss {#data-flow}

### Ablauf der Befehlsausführung {#command-execution-flow}

Ein Befehl wandert von der CLI über die Engine zum ausgewählten Adapter, und das Ergebnis fließt auf demselben Weg zurück:

```mermaid
sequenceDiagram
    participant User
    participant CLI
    participant Engine
    participant Adapter
    participant Target
    
    User->>CLI: xec command
    CLI->>Engine: execute(command)
    Engine->>Adapter: select & prepare
    Adapter->>Target: execute
    Target-->>Adapter: output/result
    Adapter-->>Engine: process result
    Engine-->>CLI: return result
    CLI-->>User: display output
```

### Laden der Konfiguration {#configuration-loading}

Die Konfiguration wird vor Beginn der Ausführung aus drei Quellen zusammengeführt:

```mermaid
flowchart LR
    A["CLI args"] --> D["Config resolver"]
    B["Config file"] --> D
    C["Env vars"] --> D
    D --> E["Merged config"]
    E --> F["Execution context"]
```

## Verarbeitung von Template-Literalen {#template-literal-processing}

### Parse-Phase {#parse-phase}

```typescript
import { $ } from '@xec-sh/core';

const value = 'one argument; not another command';
await $`printf '%s\n' ${value}`;
```

### Kompilierungsphase {#compilation-phase}

```typescript
import { ExecutionEngine, type Command } from '@xec-sh/core';

const command: Command = {
  command: process.execPath,
  args: ['-e', 'console.log("ready")'],
  shell: false,
};
const engine = new ExecutionEngine();
try { console.log((await engine.execute(command)).stdout); }
finally { await engine.dispose(); }
```

## Fehlerarchitektur {#error-architecture}

### Fehlerhierarchie {#error-hierarchy}

Ausführungsfehler nutzen die exportierten Fehlerklassen in `packages/core/src/core/error.ts`. Eingabe- und Anwendungsfehler können auch gewöhnliche JavaScript-Fehler sein. Verwenden Sie die echten Klassen und stabilen Felder `code`/`kind`:

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try { await $`exit 7`; }
catch (error) {
  if (error instanceof CommandError) console.error(error.exitCode);
  else if (error instanceof ExecutionError) console.error(error.code, error.kind);
  else throw error;
}
```

### Fehlerfluss {#error-flow}

Eine fehlgeschlagene Ausführung erscheint als diejenige Unterklasse, die dem aufgetretenen Fehler entspricht:

```mermaid
flowchart TD
    A["Command execution"] --> B{"Succeeded?"}
    B -->|"exit code 0"| C["ExecutionResult"]
    B -->|"non-zero exit"| D["CommandError"]
    B -->|"timeout"| E["TimeoutError"]
    B -->|"connection failure"| F["ConnectionError"]
```

## Performance-Optimierungen {#performance-optimizations}

### 1. Verbindungs-Pooling {#1-connection-pooling}

- **SSH**: Wiederverwendung von SSH-Verbindungen über mehrere Befehle hinweg
- **Docker**: Beibehaltung von Docker-Client-Verbindungen
- **Kubernetes**: Beibehaltung des explizit ausgewählten Kontexts und der `kubeconfig` für jede Operation

### 2. Lazy Loading {#2-lazy-loading}

```typescript
// A project can load a library only when the operation needs it.
const { Pipeline } = await import('@xec-sh/ops/pipeline');
const plan = Pipeline.create('inspect').step('version', { run: 'node --version' });
const result = await plan.run();
if (!result.success) throw new Error('Inspection failed');
```

### 3. Stream-Verarbeitung {#3-stream-processing}

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`printf 'one\ntwo\n'`) {
  console.log(line);
}
```

### 4. Parallele Ausführung {#4-parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const results = await $.parallel.all([
  $`node --version`,
  $`git --version`,
], { maxConcurrency: 2 });
console.log(results.map(result => result.exitCode));
```

## Sicherheitsarchitektur {#security-architecture}

### 1. Eingabebereinigung {#1-input-sanitization}

```typescript
import { $ } from '@xec-sh/core';

const untrustedFilename = 'file; echo not-a-command';
await $`printf '%s\n' ${untrustedFilename}`;
// $.raw deliberately disables interpolation escaping. Use it only with trusted shell text.
```

### 2. Secret-Verwaltung {#2-secret-management}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const project = new ConfigurationManager();
await project.load();
const secrets = project.getSecretManager();

const apiToken = await secrets.get('API_TOKEN');
if (!apiToken) throw new Error('API_TOKEN is not configured');
// Pass it to the intended authenticated operation; do not print it.
```

### 3. Berechtigungsmodell {#3-permission-model}

Xec läuft mit den Rechten seines lokalen Prozesses und der konfigurierten entfernten Identität. Es ist keine Betriebssystem-Sandbox. Verwenden Sie eingeschränkte Dienstidentitäten und Ziel-Zugangsdaten und aktivieren Sie nur die Adapter und Operationen, die Ihre Anwendung benötigt. Befehlsmaskierung und die Schwärzung in Diagnosedaten ersetzen keine Autorisierung.

## Erweiterungspunkte {#extension-points}

### 1. Benutzerdefinierte Adapter {#1-custom-adapters}

Adapter-Implementierungen folgen dem internen `BaseAdapter`-Vertrag und der Engine-Registry. Dies ist ein Beitrag zu Core und keine separate öffentliche Plugin-API. Der [Leitfaden zur Adapter-Entwicklung](../core/execution-engine/adapters/concept.md) beschreibt Validierung, Streaming, Fehler und Freigabe (`disposal`). Kopieren Sie keine gekürzte Schnittstelle aus der Dokumentation in einen separaten Ausführungsmechanismus.

### 2. Befehls-Hooks {#2-command-hooks}

Nutzen Sie die deklarierten Hooks und Event-Typen der Engine zur Beobachtung. Halten Sie Telemetrie von ausführbaren Eingaben getrennt und bewahren Sie Fehlerweiterleitung sowie Abbruchsemantik. Die [Execution-Engine-Referenz](../api/execution-engine.md) dokumentiert die öffentliche Oberfläche.

### 3. Plugin-System {#3-plugin-system}

Die CLI erkennt Projektbefehle aus `.xec/commands`; Bibliotheken werden über reguläre Imports und Funktionen zusammengesetzt. Es gibt keinen separaten öffentlichen `Plugin.install(xec)`-Vertrag. Siehe [Befehle erstellen](../commands/custom/creating-commands.md).

## Testarchitektur {#testing-architecture}

### Unit-Tests {#unit-testing}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('retains the command exit code', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
});
```

### Integrationstests {#integration-testing}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH output', () => {
  it('preserves output from the fixture', async () => {
    const target = $.ssh(getSSHConfig('alpine-apk'));
    expect(await target`printf ready`.text()).toBe('ready');
  });
}, { containers: ['alpine-apk'], skipIfNoDocker: true });
```

### Test-Hilfsprogramme {#test-utilities}

`@xec-sh/testing` stellt benannte SSH-/Docker-Fixtures, einen Kind-Cluster-Manager, Binärerkennung und Validierung von Shell-Namen bereit. Es erfordert den deklarierten Vitest-Runner; übersprungene Fixtures müssen in den Testergebnissen sichtbar bleiben.

## Build-System {#build-system}

### Turborepo-Pipeline {#turborepo-pipeline}

Das Repository nutzt die gepinnte, veröffentlichte Xec-CLI, um Projektaufgaben aus `.xec/config.yaml` auszuführen. Xec verantwortet die Workflow- und Release-Richtlinie; Turbo verantwortet den Workspace-Abhängigkeitsgraphen, die Build-Reihenfolge und den Task-Cache. `pnpm build` ruft `xec run build` auf, was `turbo run build --filter=@xec-sh/cli` ausführt. Dadurch werden die CLI und ihre vorausgesetzten Builds ausgewählt. `pnpm build:full` baut alle Workspaces.

Builds hängen von den Builds ihrer Workspace-Abhängigkeiten ab. Typprüfungen warten auf diese gebauten öffentlichen Deklarationen und nutzen anschließend den Task-Cache von Turbo wieder. Die gemeinsame TypeScript-Konfiguration und Compiler-Starter sind explizite globale Cache-Eingaben: Eine Änderung an der Art, wie ein Paket kompiliert wird, invalidiert die betroffenen zwischengespeicherten Ergebnisse. Repository-Befehle haben eine separate Typprüfung in `.xec/tsconfig.json` und werden gemeinsam mit den Paketquellen gelintet.

Jedes Paketskript ruft den veröffentlichten Treiber vom Repository-Stammverzeichnis aus auf: beispielsweise `pnpm --dir ../.. run package:build packages/core`. Das Root-Skript verwendet Node, um die gepinnte Xec-CLI direkt auszuführen – auch in einem isolierten Release-Snapshot mit frisch installierten Abhängigkeiten. Die gemeinsame Ops-Pipeline validiert die Compiler-Konfiguration, schreibt in ein privates Nachbarverzeichnis von `dist`, bündelt optional Kit mit Bun und prüft die Ausgabe, bevor `dist` ersetzt wird. Sie bewahrt Source-Map-Pfade und schließt Compiler-Cache-Dateien aus dem Artefakt aus. `xec package clean` entfernt ausschließlich das generierte `dist`-Verzeichnis dieses Pakets. Beide Operationen erwerben dieselbe paketbezogene Sperre (Lock) wie die Release-Vorbereitung.

Kompilierungsfehler lassen das vorherige Artefakt intakt. Eine fehlgeschlagene Installation stellt es wieder her, sofern das Dateisystem diese Wiederherstellung bestätigt; bei fehlgeschlagener Wiederherstellung bleiben das alte und das neue Verzeichnis sowie das Eigentums-Lock zur Inspektion erhalten. Diese Veröffentlichung über zwei Umbenennungen ist keine absturzsichere atomare Dateisystemtransaktion: Ein Prozessabsturz zwischen den Umbenennungen erfordert eine Abstimmung genau dieser Pfade. Bereinigungsfehler bewahren den ursprünglichen Fehler, statt ihn zu verdecken.

Ein Turbo-Cache-Treffer ist ein wiederverwendbares Task-Ergebnis, keine Release-Abnahme. Die Release-API prüft vor der Veröffentlichung gesondert Quellidentität, Archivbytes und Consumer-Verträge. Native Integrationsprüfungen erfordern weiterhin ihre tatsächliche Laufzeitumgebung und externe Fixtures. Sie lassen sich nicht durch ein zuvor zwischengespeichertes Unit-Ergebnis ersetzen.

### TypeScript-Konfiguration {#typescript-configuration}

Builds und Typprüfungen verwenden **TypeScript 7** über den deklarierten Alias `@typescript/native`. Dessen ausführbare `tsc`-Datei wird durch Paketskripte und den gemeinsamen Compiler-Starter ausgewählt. Der `typescript`-Import ist getrennt an die TypeScript 6 JavaScript Compiler API für Werkzeuge gebunden, die Quell-ASTs inspizieren; er wählt nicht den Build-Compiler aus.

Die Root-`tsconfig.json` stellt strenge Typprüfung und `NodeNext`-Modulsemantik bereit. Paketkonfigurationen deklarieren ihre eigenen Quell- und Ausgabegrenzen. JavaScript-Ausgabe und Deklarationsgenerierung sind Teil des Paket-Builds; `typecheck` verwendet `--noEmit`. Die exakt installierten Versionen stammen aus der eingefrorenen Lock-Datei.

Der Wechsel eines Orchestrators macht den Compiler nicht schneller. Bewerten Sie die End-to-End-Build-Geschwindigkeit bei unverändertem Quellcode, Compiler, Rechner und Cache-Zustand, einschließlich der Fälle ohne Änderungen und mit Änderung eines einzelnen Pakets. Halten Sie den Eigentümer von Graph und Cache explizit, anstatt einen zweiten Build-Scheduler innerhalb eines Projektbefehls hinzuzufügen.

## Deployment-Architektur {#deployment-architecture}

### Paketveröffentlichung {#package-publishing}

Das Repository registriert `workspaceRelease` aus `@xec-sh/cli/release`. Seine Richtlinie legt den Paket-Scope, das GitHub-Repository, die Registry sowie die erforderlichen CI- und Archivprüfungen für Core, SSH und Linux-Helfer fest.

```mermaid
flowchart LR
    A["--prepare"] --> B["Checked archives, SHA-512 inventory and local tag"]
    B --> C["--push"]
    C --> D["main and tag on origin"]
    D --> E["Required push CI passes on that commit"]
    E --> F["--ship --managed-registry"]
    F --> G["Registry archives verified"]
    G --> H["GitHub release verified"]
```

Ein erneuter Versuch verwendet die versiegelten Bytes und den ursprünglichen Notizenbereich. Wenn nur noch die GitHub-Wiederherstellung aussteht, überprüft `--github-only` vor dem Schreiben des Releases das vollständige Registry-Inventar. Siehe [Verifizierte Paket-Releases](../ops/release.md) für Voraussetzungen, Authentifizierung und Wiederherstellung.

### Distributionskanäle {#distribution-channels}

Die Omnitron-Registry stellt die öffentlichen npm-Pakete bereit, einschließlich des SSH-Clients. GitHub Releases zeichnet das verifizierte Tag, die Release-Notes und das Paketinventar auf. Das Workspace-Rezept veröffentlicht keine eigenständigen Binärdateien, Docker-Images oder Homebrew-Formeln.

## Dokumentationsarchitektur {#future-architecture}

### Lumen und Prism {#planned-enhancements}

Die Website wird mit den veröffentlichten Paketen Lumen und Prism erstellt, die in `website/package.json` gepinnt sind. Lumen übernimmt Markdown-Kompilierung, Code-Highlighting, Linkprüfungen im Korpus, Suchindexierung und selektive React-Hydration. Prism stellt das gemeinsame Theme, Steuerelemente und barrierefreie Interaktionsprimitive bereit.

Xec führt den Site-Build aus und verifiziert den öffentlichen Routen- und Ankervertrag. Die Beispiele auf der Startseite stammen aus einem einzigen Quellinventar, das von Server-Rendering, interaktiven Tabs, Kopieraktionen und der Compiler-Prüfung der Dokumentation gemeinsam genutzt wird. Der native Befehl `xec docs check` kompiliert Beispiele gegen gebaute öffentliche Workspace-Exporte; er führt sie nicht aus und ersetzt sie nicht durch API-Stubs. Browser-Tests verifizieren die erzeugten Seiten. [Contributing](https://github.com/xec-sh/xec/blob/main/CONTRIBUTING.md) beschreibt die bereichsbezogenen Prüfungen und die Unterscheidung zwischen dem veröffentlichten Treiber und den Kandidaten-Deklarationen im Workspace.

Task-Abhängigkeiten, Pipelines und Workflow-Orchestrierung sind bestehende Fähigkeiten von [Ops](../ops/index.md); die Website implementiert keine eigene Task-Engine.

## Architektonische Verantwortlichkeiten {#summary}

Belassen Sie jede Garantie bei ihrem Eigentümer. Core bewahrt Ausführungsidentität, Ergebnis-, Stream- und Lebenszyklussemantik. Ops komponiert diese Fähigkeiten zu Operationen mit expliziter Fehler- und Wiederherstellungsrichtlinie. Die CLI stellt diese Operationen Menschen und Agenten mit nativer Argumentvalidierung zur Verfügung. Dokumentation und Tests müssen denselben öffentlichen Pfad nutzen; ein gemeldeter Erfolg muss ein beobachtetes Ergebnis beschreiben, keine übersprungene oder nicht implementierte Operation.


## Siehe auch {#related-documentation}

- [Kernkonzepte](./core-concepts.md).
- [Execution-Engine](../core/execution-engine/overview.md).
- [Adapter-Entwicklung](../core/execution-engine/adapters/concept.md).
- [Performance und Optimierung](../core/execution-engine/performance/optimization.md).
