---
sidebar_position: 5
sidebar_label: "Ökosystem"
title: "Das Xec-Ökosystem"
description: "Überblick über das Xec-Ökosystem — Pakete, Architektur und Integrationen"
slug: "/de/docs/introduction/ecosystem"
locale: "de"
canonicalId: "introduction/ecosystem"
canonicalSha256: "cea0581970973e74"
---

# Das Xec-Ökosystem {#the-xec-ecosystem}

Xec trennt Befehlsausführung, SSH-Verbindungen, Operationen, Skriptladen, Terminal-UI und Testinfrastruktur in Pakete mit klaren Zuständigkeiten. Die CLI setzt diese Fähigkeiten für die Projektautomatisierung zusammen. Diese Beispiele verwenden Xec 0.13.10. Das SSH-Paket wurde erstmals in 0.13.0 ausgeliefert.

## Architektur {#architecture}

Die Pakete bilden Schichten: eine schlanke CLI auf Basis der Operationsbibliothek, die wiederum auf der Ausführungs-Engine und den übrigen Basispaketen aufbaut. Pfeile zeigen von jedem Paket zu dem, wovon es abhängt; `@xec-sh/testing` steht für sich — es wird nur von Testsuiten verwendet.

```mermaid
flowchart TD
    subgraph FOUNDATION["Foundation packages"]
        CORE["@xec-sh/core<br/>Shell execution engine"]
        LOADER["@xec-sh/loader<br/>Script loading, modules"]
        KIT["@xec-sh/kit<br/>TUI/CLI components"]
        TESTING["@xec-sh/testing<br/>Test utilities"]
    end
    CLI["@xec-sh/cli<br/>Thin CLI wrapper"] --> OPS["@xec-sh/ops<br/>DevOps operations library"]
    CORE --> SSH["@xec-sh/ssh<br/>Connections and channels"]
    OPS --> CORE
    OPS --> LOADER
    OPS --> KIT
    LOADER --> KIT
```

## Pakete {#packages}

Konfigurieren Sie die [Projekt-Registry für pnpm 12](./installation.md#project-installation), bevor Sie diese Beispiele verwenden. Dieselbe URL stellt Xec und öffentliche Abhängigkeiten bereit.

### @xec-sh/core {#xec-shcore}
Die Shell-Ausführungs-Engine. Verwenden Sie sie, um Befehle lokal, über SSH, in Docker-Containern oder in Kubernetes-Pods auszuführen.

```bash
pnpm add --save-exact @xec-sh/core@0.13.10
```

```typescript
import { $, configure } from '@xec-sh/core';

// Local execution
const result = await $`echo "Hello, world!"`;

// SSH
const $ssh = $.ssh({ host: 'server.example.com', username: 'deploy' });
await $ssh`docker-compose up -d`;

// Docker
const $docker = $.docker({ container: 'my-app' });
await $docker`npm run build`;

// Kubernetes
const $k8s = $.k8s({ pod: 'api-server', namespace: 'production' });
await $k8s`cat /var/log/app.log`;

// Utilities
import { echo, sleep, glob, kill, parseDuration } from '@xec-sh/core';
await sleep('5s');
echo`Build complete!`;
const files = await glob('src/**/*.ts');
```

### @xec-sh/ssh {#xec-shssh}

```bash
pnpm add --save-exact @xec-sh/ssh@0.13.10
```

Der eigene SSH-Client: Host-Vertrauen, Kryptografie, Verbindungs-Leases, Kanäle, SFTP und Portweiterleitung. Core delegiert diese Mechanik an ihn. Anwendungen wie Terminals und Dateimanager können ihn unabhängig von der Befehlsausführung nutzen. Siehe [den SSH-Bibliotheksleitfaden](../ssh/overview.md) und [den Vergleich mit ssh2](../ssh/comparison.md) für die SSH-API.

### @xec-sh/linux-fs {#xec-shlinux-fs}

```bash
pnpm add --save-exact @xec-sh/linux-fs@0.13.10
```

Dieses optionale Paket veröffentlicht eine synchronisierte reguläre Datei auf Linux x64 und arm64. `renameNoReplace` nimmt ein offenes Verzeichnis-Handle und zwei Namen in diesem Verzeichnis entgegen. Ein bereits vorhandenes Ziel gibt `EEXIST` zurück. Ein fehlgeschlagener Verzeichnis-Sync meldet, dass die Veröffentlichung bereits stattgefunden hat. Aufrufer können diese Unterscheidung nutzen, um einen Datensatz nach einer Unterbrechung abzugleichen.

`describeLinuxTree` erfasst einen vertrauenswürdigen Quellbaum vor der Auslieferung. `linuxTreeVerifierPath` ermittelt den unabhängigen statischen Verifizierer für x64 oder arm64. Ein empfangender Administrator kann einen vollständigen bereitgestellten Linux-Baum prüfen, bevor er ein Installationsprogramm ausführt. Der Verifizierer prüft Eigentümerschaft, Berechtigungen, Inhalt und interne symbolische Links. Bewahren Sie den Verifizierer außerhalb der Übertragung auf und authentifizieren Sie ihn separat.

### @xec-sh/ops {#xec-shops}
Die DevOps-Operationsbibliothek. Verwenden Sie sie eigenständig in jedem Projekt — keine CLI erforderlich.

```bash
pnpm add --save-exact @xec-sh/ops@0.13.10
```

```typescript
import { Deployer, HealthChecker, Pipeline, Workflow, Discovery } from '@xec-sh/ops';

// Deploy with health checks
const deployer = Deployer.create({
  name: 'api',
  targets: ['web-1', 'web-2'],
  strategy: 'rolling',
  hooks: {
    deploy: async (ctx) => { await ctx.exec`docker pull myapp:${ctx.version}`; },
    verify: async (ctx) => ctx.healthCheck(),
  },
});
await deployer.deploy('v1.2.3');

// CI/CD Pipeline
const result = await Pipeline.create('ci')
  .step('test', { run: 'pnpm test', matrix: { node: ['22', '24'] } })
  .step('build', { run: 'pnpm build', dependsOn: ['test'] })
  .step('deploy', { run: 'pnpm deploy', dependsOn: ['build'], condition: ctx => ctx.branch === 'main' })
  .run({ branch: 'main' });

// Health checks
const report = await HealthChecker.create()
  .http('https://api.example.com/health')
  .tcp('db.example.com', 5432)
  .command('docker ps', { contains: 'my-service' })
  .run();

// Infrastructure discovery
const targets = await Discovery.create()
  .docker({ label: 'env=prod' })
  .kubernetes({ namespace: 'production' })
  .scan();

// Configuration management
import { ConfigurationManager } from '@xec-sh/ops';
const config = new ConfigurationManager({
  projectRoot: '/my/project',
  configDirName: '.myapp',       // Custom config dir
  envPrefix: 'MYAPP_',           // Custom env prefix
});
```

### @xec-sh/kit {#xec-shkit}
TUI-Komponenten zum Erstellen von CLI-Oberflächen — Eingabeaufforderungen, Spinner, Tabellen, Farben.

```bash
pnpm add --save-exact @xec-sh/kit@0.13.10
```

```typescript
import { text, select, confirm, spinner, prism, table, date } from '@xec-sh/kit';

const name = await text({ message: 'Project name?' });
const framework = await select({
  message: 'Framework?',
  options: [
    { value: 'next', label: 'Next.js' },
    { value: 'nuxt', label: 'Nuxt' },
  ],
});
const s = spinner();
s.start('Installing...');
// ...
s.stop('Done!');
```

### @xec-sh/loader {#xec-shloader}
Laden von Skripten, Modulauflösung, REPL, TypeScript-Transformation.

```bash
pnpm add --save-exact @xec-sh/loader@0.13.10
```

```typescript
import { ScriptExecutor, ModuleLoader, startREPL, FileWatcher, PluginManager } from '@xec-sh/loader';

// Execute TypeScript scripts
const executor = new ScriptExecutor();
await executor.executeScript('./deploy.ts');

// Watch mode
const watcher = new FileWatcher('./src', { extensions: ['.ts'] });
watcher.on('change', (event) => console.log(`Changed: ${event.relativePath}`));
watcher.start();

// Plugin system
const plugins = new PluginManager();
plugins.register({
  name: 'alias',
  resolveSpecifier: (spec) => spec.startsWith('@/') ? spec.replace('@/', './src/') : undefined,
});
```

### @xec-sh/testing {#xec-shtesting}
Vitest-Hilfsfunktionen für Docker-/SSH-/Kubernetes-Testumgebungen. Vitest 5.1 ist eine erforderliche Peer-Abhängigkeit; führen Sie Folgendes in einer `*.test.ts`-Datei mit `pnpm exec vitest run` aus.

```bash
pnpm add --save-exact -D @xec-sh/testing@0.13.10 vitest@^5.1.0
```

```typescript
import { it } from 'vitest';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH Tests', () => {
  it('should execute on remote', async () => {
    const config = getSSHConfig('ubuntu-apt');
    // ...
  });
});
```

### @xec-sh/cli {#xec-shcli}
Das `xec`-Kommandozeilenwerkzeug — ein schlanker Wrapper über `@xec-sh/ops`.

```bash
pnpm add --save-dev --save-exact @xec-sh/cli@0.13.10
pnpm exec xec run deploy.ts
pnpm exec xec on server-1 "docker-compose up -d"
pnpm exec xec in my-container "npm test"
```

## Wann welches Paket verwenden {#when-to-use-which-package}

| Anwendungsfall | Paket |
|----------|---------|
| SSH-Kanäle, Dateiübertragung und Verbindungsbesitz | `@xec-sh/ssh` |
| Shell-Scripting in TypeScript | `@xec-sh/core` |
| DevOps-Automatisierungsbibliothek | `@xec-sh/ops` |
| CLI-Werkzeuge erstellen | `@xec-sh/kit` |
| Laden von Skripten/Modulen | `@xec-sh/loader` |
| Testinfrastruktur | `@xec-sh/testing` |
| Sofort einsatzbereite CLI | `@xec-sh/cli` |

## Zentrale Designprinzipien {#key-design-principles}

1. **Library-first** — Die gesamte Funktionalität liegt in Bibliotheken (`core`, `ops`), die CLI ist nur ein schlanker Wrapper
2. **Kein Vendor Lock-in** — Jedes Paket lässt sich unabhängig verwenden
3. **Typsicher** — Vollständiges TypeScript im Strict Mode, kein `any` in öffentlichen APIs
4. **Laufzeitübergreifend** — Läuft unter Node.js, Bun und Deno
5. **Komponierbar** — Pakete lassen sich je nach Bedarf kombinieren
6. **Produktionstauglich** — Connection-Pooling, Wiederholungsrichtlinien, Health-Checks, Secret-Verwaltung
