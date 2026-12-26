---
title: "Log-Aggregation"
description: "Protokolle über die konfigurierten Xec-Ziele prüfen und korrelieren"
slug: "/de/docs/recipes/maintenance/log-aggregation"
locale: "de"
canonicalId: "recipes/maintenance/log-aggregation"
canonicalSha256: "4000ad360e6f2b9f"
source_files:
  - apps/xec/src/commands/logs.ts
  - packages/ops/src/config/target-resolver.ts
---

# Log-Aggregation {#log-aggregation}

## Problem {#problem}

Ein Vorfall kann lokale Dateien, SSH-Hosts, Docker-Container und Kubernetes-Pods betreffen. Betreiber benötigen eine explizite Quellenauswahl und brauchbare Zeitstempel, ohne das Protokollierungssystem der Anwendung innerhalb eines Deployment-Skripts neu aufzubauen.

## Lösung {#solution}

Verwenden Sie den Xec-Befehl `logs` zur Inspektion. Ein separat konfigurierter Collector- und Speicherdienst übernimmt die dauerhafte Zustellung, Aufbewahrung und Alarmierung. Das Betrachten eines Streams ist kein Beweis dafür, dass jeder Datensatz den dauerhaften Speicher erreicht hat.

## Schnelles Beispiel {#quick-example}

```bash
xec logs hosts.web-1 /var/log/app.log --tail 100 --timestamps
xec logs containers.app --tail 100 --timestamps
xec logs pods.api --tail 100 --timestamps
```

## Vollständige Rezepte zur Log-Aggregation {#complete-log-aggregation-recipes}

### Konfiguration {#configuration}

```yaml
version: '1.0'
targets:
  hosts:
    web-1:
      type: ssh
      host: web-1.example.com
      user: observer
    web-2:
      type: ssh
      host: web-2.example.com
      user: observer
  containers:
    app:
      type: docker
      container: app-container
  pods:
    api:
      type: kubernetes
      pod: api-server
      namespace: production
      context: production-cluster
tasks:
  follow-logs:
    command: xec run scripts/follow-logs.ts
  setup-logging:
    command: xec run scripts/setup-logging.ts
```

Stellen Sie Zielzugangsdaten und Leseberechtigungen separat bereit. Log-Befehle für Docker und Kubernetes laufen auf dem Controller, der über den entsprechenden Client verfügt; sie werden nicht innerhalb des Zielcontainers ausgeführt.

### Log-Aggregation aus mehreren Quellen {#multi-source-log-aggregation}

Verwenden Sie für eine eingegrenzte Vorfallsansicht ein in Anführungszeichen gesetztes Zielmuster:

```bash
xec logs 'hosts.web-*' /var/log/app.log --tail 100 --aggregate --prefix
```

Die Aggregation ordnet erkannte Zeitstempel; sie erfindet keine Uhrensynchronisation. Zeilen ohne erkannten Zeitstempel bleiben ihrer Quelle zugeordnet. Die zielübergreifende Inspektion bewahrt erfolgreiche Ausgaben und lässt den Befehl fehlschlagen, wenn eine ausgewählte Quelle fehlschlägt. Prüfen Sie die Diagnose jeder Quelle, bevor Sie von vollständiger Abdeckung ausgehen.

Warten Sie für ein striktes Skript auf einen Befehl pro deklarierter Quelle. Ein Fehler bei einem einzelnen Ziel lässt den Befehl fehlschlagen:

```typescript
// scripts/collect-logs.ts
await $`xec logs hosts.web-1 /var/log/app.log --tail 100 --timestamps`;
await $`xec logs containers.app --tail 100 --timestamps`;
await $`xec logs pods.api --tail 100 --timestamps`;
```

Um denselben Quellen fortlaufend zu folgen, lassen Sie den gemeinsamen Ausführungslebenszyklus alle drei CLI-Prozesse verwalten:

```typescript
// scripts/follow-logs.ts
await $.parallel.all([
  $`xec logs hosts.web-1 /var/log/app.log --follow --prefix`,
  $`xec logs containers.app --follow --prefix`,
  $`xec logs pods.api --follow --prefix`
], { maxConcurrency: 3 });
```

### Zentralen Logging-Stack einrichten {#setup-centralized-logging-stack}

Halten Sie eine geprüfte Deployment-Deklaration in der Anwendung vor. Fixieren Sie dort die Collector- und Speicher-Images, schränken Sie Lauschendressen ein, konfigurieren Sie die Authentifizierung und definieren Sie Healthchecks sowie persistente Volumes. Xec startet und verifiziert diese Deklaration:

```typescript
// scripts/setup-logging.ts
await $`docker compose -f observability/compose.yaml config --quiet`;
await $`docker compose -f observability/compose.yaml up -d --wait --wait-timeout 120`;
// This project-owned command sends a unique probe and verifies it in the store.
await $`npm run verify:log-delivery`;
```

`up --wait` verifiziert die deklarierten Container-Healthchecks. Nur die Zustellprobe der Anwendung kann eine Ende-zu-Ende-Erfassung nachweisen; von Xec wird implizit keine ELK- oder Loki-Konfiguration generiert.

### Log-Analyse und Alarmierung {#log-analysis-and-alerting}

Validieren Sie bei einer bereits erfassten NDJSON-Datei der Anwendung jeden Datensatz, bevor Sie ihn zählen. Dieses Beispiel meldet ausschließlich Zählerstände; es leitet keine potenziell sensiblen Log-Nachrichten an einen anderen Dienst weiter.

```typescript
// scripts/analyze-logs.ts
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

const file = args[0];
if (!file) throw new Error('Pass an application NDJSON log file');
const input = createReadStream(file, { encoding: 'utf8' });
const lines = createInterface({ input, crlfDelay: Infinity });
const counts = new Map<string, number>();
let records = 0;
try {
  for await (const line of lines) {
    if (!line.trim()) continue;
    const record: unknown = JSON.parse(line);
    if (!record || typeof record !== 'object' || !('level' in record) || typeof record.level !== 'string') {
      throw new Error(`Invalid structured record after ${records} accepted records`);
    }
    counts.set(record.level, (counts.get(record.level) ?? 0) + 1);
    records++;
  }
} finally {
  lines.close();
  input.destroy();
}
console.log(JSON.stringify({ records, counts: Object.fromEntries(counts) }));
```

Alarmschwellen, Benachrichtigungszugangsdaten und Deduplizierung gehören in das Monitoringsystem. Eine fehlerhaft formatierte Datei lässt diese Analyse fehlschlagen, statt die beobachtete Fehleranzahl stillschweigend zu verringern.

## Anwendungsbeispiele {#usage-examples}

```bash
xec logs hosts.web-1 /var/log/app.log --grep ERROR --context 3
xec logs pods.api --previous --tail 100
xec follow-logs
xec run scripts/analyze-logs.ts .observations/app.ndjson
```

## Bewährte Praktiken {#best-practices}

- Verwenden Sie strukturierte Anwendungsdatensätze mit Quelle, Zeitstempel und Korrelations-ID.
- Unterscheiden Sie den Ereigniszeitstempel von der Erfassungszeit und dokumentieren Sie Uhrzeitunsicherheiten.
- Belassen Sie Aufbewahrungs- und Schwärzungsrichtlinien im Collector/Store, nicht in Ad-hoc-Shell-Bereinigungen.
- Verifizieren Sie die Zustellung anhand einer eindeutigen Probe, bevor Sie ein Logging-Deployment abnehmen.
- Begrenzen Sie Vorfallsabfragen und schränken Sie Lesezugriffe auf Logs ein.

## Fehlerbehebung {#troubleshooting}

### Hohes Log-Aufkommen {#high-log-volume}

Prüfen Sie Collector-Backpressure, Erfassungsverzögerung und Festplattenauslastung. Ändern Sie das Log-Level der Anwendung über deren unterstützte Konfiguration. Komprimieren oder löschen Sie keine Dateien, die noch von einem laufenden schreibenden Prozess gehalten werden.

```bash
docker compose -f observability/compose.yaml ps
docker compose -f observability/compose.yaml logs --tail 100
```

### Fehlende Logs {#missing-logs}

Prüfen Sie zuerst eine benannte Quelle, dann den Collector und schließlich die Speicherabfrage. Eine ausgefallene Quelle, ein ungültiger Zeitstempel und eine leere erfolgreiche Abfrage sind unterschiedliche Beobachtungen. Behalten Sie diese Unterscheidung in Vorfallsberichten bei.

## Verwandte Themen {#related-topics}

- [Zustandsprüfungen](health-checks.md)
- [Sicherung und Wiederherstellung](backup-restore.md)
- [GitHub-Actions-Integration](../integration/github-actions.md)
