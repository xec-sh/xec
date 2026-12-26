---
sidebar_position: 1
sidebar_label: "Übersicht"
title: "@xec-sh/ops — DevOps-Operationsbibliothek"
description: "Bereitstellung, Pipelines, Workflows, Integritätsprüfungen, Erkennung — alles als Bibliothek"
slug: "/de/docs/ops"
locale: "de"
canonicalId: "ops/index"
canonicalSha256: "2e91a933f5aad7e8"
---

# @xec-sh/ops {#xec-shops}

Verwenden Sie Ops direkt in einem Node.js-Programm oder importieren Sie dieselben Funktionen in einem [Xec-Projektbefehl](../guides/automation/workflow-design.md). Übergeben Sie Projekteingaben durch den Aufrufer und teilen Sie die Implementierung über Repositories hinweg.

## Installation {#installation}

Konfigurieren Sie die [Projekt-Registry](../introduction/installation.md#project-installation) für pnpm 12.

```bash
pnpm add --save-exact @xec-sh/ops@0.13.10
```

## Module {#modules}

| Modul | Zweck | Einstiegspunkt |
|--------|---------|-----------|
| [Deploy](./deploy) | Bereitstellung mit Strategien & Rollback | `Deployer` |
| [Pipeline](./pipeline) | CI/CD-Pipeline mit Matrix-Builds | `Pipeline` |
| [Workflow](./workflow) | DAG-basierte Aufgabenorchestrierung | `Workflow` |
| [Health](./health) | HTTP-/TCP-/Befehls-Integritätsprüfungen | `HealthChecker` |
| [Discovery](./discovery) | Docker-/K8s-/SSH-Infrastrukturerkennung | `Discovery` |
| [Release](./release) | Unveränderliche Pakete vorbereiten und Veröffentlichung abgleichen | `@xec-sh/ops/release` |
| [Site](../guides/automation/workflow-design.md) | Eine gebaute Website gegen einen Routenvertrag prüfen | `@xec-sh/ops/site` |
| [Abhängigkeitsprüfung](#design-principles) | Jedes pnpm-Lockfile-Dokument gegen OSV prüfen | `@xec-sh/ops/audit` |
| [Retry](./retry) | Wiederholungsrichtlinien mit Backoff | `RetryPolicy` |
| [Config](./config) | Konfigurationsverwaltung | `ConfigurationManager` |
| [Secrets](./secrets) | Verschlüsselte Secret-Verwaltung | `SecretManager` |

## Schnellbeispiel {#quick-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

// Read-only checks on the current machine; each step owns its executable.
const result = await Pipeline.create('toolchain')
  .step('node', { run: 'node --version' })
  .step('git', { run: 'git --version' })
  .run();

if (!result.success) throw new Error('Toolchain check failed');
console.log(result.summary);
```

Für Remote-Operationen binden Sie explizit einen SSH-, Docker- oder Kubernetes-Executor. Zielnamen im Deployment sind Labels; sie machen aus einem lokalen Executor keine Remote-Verbindung. Siehe [Deployment-Zielbindung](./deploy.md).

## Projektoperationen wiederverwenden {#design-principles}

Verwenden Sie eine [Aufgabe](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline) für eine feste Abfolge. Wenn mehrere Repositories dieselbe Validierung benötigen, rufen Sie deren öffentliche API aus einem Projektbefehl auf. Diese Online-Prüfung liest beispielsweise das committete pnpm-Lockfile aus dem Arbeitsverzeichnis ein.

```typescript
import { readFile } from 'node:fs/promises';
import { auditPnpmLock } from '@xec-sh/ops/audit';

const lock = await readFile('pnpm-lock.yaml', 'utf8');
const count = await auditPnpmLock(lock);
console.log('Checked ' + count + ' locked package versions');
```

Die Prüfung schließt den Paketmanager und Plattformpakete auch dann ein, wenn die aktuelle Maschine sie nicht installiert hat. Sie sendet Paketnamen und -versionen an OSV. Prüfen Sie, ob dies für private Paketnamen zulässig ist. Funde, eine unvollständige Antwort oder ein Netzwerkfehler lassen die Operation fehlschlagen. Im Xec-Checkout führt `pnpm exec xec verify --audit` diese Prüfung aus.

Das [Site-Beispiel](../guides/automation/workflow-design.md) prüft generiertes HTML offline. Für ein pnpm-Workspace-Release deklarieren Sie Workflow und Archivrichtlinie einmalig mit [`workspaceRelease`](./release.md#use-the-library-in-another-workspace) aus `@xec-sh/cli/release`. Seine Implementierung verwendet dieselben Ops-Release-APIs.

## Gemeinsame lokale Build-Caches {#shared-local-build-caches}

`withKernelFileLock` serialisiert Prozesse über dieselbe lokale Sperrdatei. Es unterstützt macOS mit `lockf` und Linux mit `flock`. Andere Plattformen erhalten eine explizite Fehlermeldung.

```typescript
import { mkdir } from 'node:fs/promises';
import { $ } from '@xec-sh/core';
import { withKernelFileLock } from '@xec-sh/ops/utils/file-lock';

await mkdir('.build-cache', { recursive: true, mode: 0o700 });
await withKernelFileLock('.build-cache/runtime.lock', async () => {
  await $`pnpm run build`;
}, 30);
```

Das übergeordnete Verzeichnis muss dem aktuellen Benutzer gehören und über private Berechtigungen verfügen. Symlinks, hart verlinkte Sperrdateien und Dateien, die von anderen Benutzern beschreibbar sind, werden abgelehnt. Das Zeitlimit für den Erwerb wird in Sekunden angegeben. Null fordert einen sofortigen Versuch an.

Der geöffnete Dateideskriptor hält die Sperre, bis der Callback abgeschlossen ist. Bei Prozessbeendigung gibt der Kernel sie frei. Belassen Sie die Sperrdatei zwischen Operationen an Ort und Stelle, damit jeder Beteiligte denselben Inode sperrt. Ergebnis und Fehler des Callbacks werden an den Aufrufer weitergeleitet.

## Skript-Hilfsfunktionen {#script-utilities}

Xec-Skripte erhalten dieselben Hilfsfunktionen, die auch `@xec-sh/ops` exportiert.

```typescript
import { which, ps, parseArgs } from '@xec-sh/ops';

const executable = await which('node');
const processes = await ps();
const args = parseArgs(['--format=json', '--verbose', '--', '-literal']);
console.log({ executable, count: processes.length, args });
```

Ab 0.12.0 ist `which` asynchron. Es nutzt die gemeinsame Execution Engine und gibt `null` nur bei bestätigter Abwesenheit zurück. Ausführungs- und Transportfehler werden weitergeleitet. `ps` meldet Befehls- und Parsing-Fehler ebenfalls an den Aufrufer.

`parseArgs` bewahrt Positionsargumente in `_`, Werte mit `=`, negative Zahlenwerte und Argumente nach `--`. Sein Dictionary besitzt keinen Object-Prototyp. Der Optionsname `_` ist für Positionsargumente reserviert. Verwenden Sie für ein deklariertes Optionsschema und Kurzoptionsgruppen `util.parseArgs` von Node.
