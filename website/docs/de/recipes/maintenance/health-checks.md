---
title: "Überwachung der Dienstintegrität"
description: "Dienstintegrität und Verfügbarkeit über mehrere Umgebungen hinweg überwachen"
slug: "/de/docs/recipes/maintenance/health-checks"
locale: "de"
canonicalId: "recipes/maintenance/health-checks"
canonicalSha256: "65a70c786eca0905"
source_files:
  - packages/ops/src/health/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Überwachung der Dienstintegrität {#service-health-monitoring}

## Problem {#problem}

Die Überwachung von Integrität und Verfügbarkeit von Diensten über mehrere Umgebungen hinweg (lokal, Container, Kubernetes, Remote-Server) erfordert unterschiedliche Werkzeuge und Ansätze. Teams benötigen einheitliche Integritätsprüfungen, automatisierte Benachrichtigungen und eine Verlaufsverfolgung.

## Lösung {#solution}

Xec bietet einen einheitlichen Ansatz für die Integritätsüberwachung, indem Prüfungen über alle Zieltypen hinweg über dieselbe API ausgeführt werden – so ist eine konsistente Überwachung unabhängig von der Bereitstellungsumgebung möglich.

## Schnellbeispiel {#quick-example}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .http('http://127.0.0.1:3000/health', { timeout: 2000, status: 200 })
  .tcp('127.0.0.1', 5432, { timeout: 1000 })
  .run();
console.log(report);
if (!report.healthy) process.exitCode = 1;
```

## Vollständiges System zur Integritätsüberwachung {#complete-health-monitoring-system}

### 1. Umgebungsübergreifende Integritätsprüfungen {#1-multi-environment-health-checks}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const checker = HealthChecker.create()
  .http('https://staging.example.com/health', { timeout: 5000 })
  .custom('production-service', async () => {
    const result = await $.ssh({ host: 'prod.example.com', username: 'observer' })
      `curl --fail --silent http://localhost:3000/health`.timeout(5000).nothrow();
    return result.ok;
  });
const report = await checker.run();
for (const check of report.checks) console.log(check.name, check.healthy, check.error ?? check.message);
if (!report.healthy) throw new Error('One or more services failed their declared check');
```

### 2. Integritätsüberwachung von Docker-Containern {#2-docker-container-health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const checker = HealthChecker.create().custom('app-container', async () => {
  const result = await $`docker inspect --format=${'{{.State.Health.Status}}'} app-container`.timeout(5000).nothrow();
  return result.ok && result.stdout.trim() === 'healthy';
});
const report = await checker.run();
console.log(report);
// Running without a declared healthcheck is not evidence of application health.
if (!report.healthy) process.exitCode = 1;
```

### 3. Integritätsüberwachung von Kubernetes-Pods {#3-kubernetes-pod-health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .command('kubectl --context staging --namespace myapp wait --for=condition=Ready pod --all --timeout=10s', { timeout: 15_000 })
  .http('https://staging.example.com/health', { timeout: 3000 })
  .run();
console.log(report);
if (!report.healthy) process.exitCode = 1;
// Pod readiness and application health are separate observations.
```

### 4. Kontinuierliche Integritätsüberwachung {#4-continuous-health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
import { getExecutionSignal } from '@xec-sh/core';
import { setTimeout as delay } from 'node:timers/promises';
const signal = getExecutionSignal();
const checker = HealthChecker.create().http('http://127.0.0.1:3000/health', { timeout: 2000 });
while (true) {
  signal?.throwIfAborted();
  const report = await checker.run({ signal });
  console.log(JSON.stringify(report));
  await delay(10_000, undefined, { signal });
}
// A supervisor owns this process; alert routing belongs to the monitoring system.
```

### 5. Konfigurationsdatei {#5-configuration-file}

Verwenden Sie die reguläre Xec-Konfiguration, um Ziele zu benennen; das typisierte `HealthChecker`-Skript definiert die eigentlichen Probes. Es gibt keinen separaten impliziten YAML-Loader für Integritätsprüfungen.

```yaml
version: '1.0'
targets:
  hosts:
    production:
      type: ssh
      host: prod.example.com
      user: observer
```

Die benutzerdefinierte SSH-Probe oben gibt ihren Host explizit an. Um stattdessen den konfigurierten Namen zu verwenden, lösen Sie ihn über `ConfigurationManager` und `TargetResolver` auf, wie in der [Konfigurationsanleitung](../../configuration/overview.md) beschrieben.

### 6. Xec-Aufgabenkonfiguration {#6-xec-task-configuration}

```yaml
version: '1.0'
tasks:
  health:check:
    description: Run the bounded health-check script once
    command: xec run scripts/health-check.ts
  health:monitor:
    description: Run the continuous monitor in the foreground
    command: xec run scripts/continuous-monitor.ts
```

Speichern Sie die entsprechenden Beispiele unter diesen Pfaden. Ein externer Supervisor kann die kontinuierliche Aufgabe verwalten; `daemon: true` ist keine Xec-Aufgabenoption.

## Bewährte Praktiken {#best-practices}

### 1. Gestaltung von Integritätsprüfungen {#1-health-check-design}
- **Schnelle Prüfungen**: Halten Sie Integritätsprüfungen unter 5 Sekunden
- **Abhängigkeitsprüfungen**: Überprüfen Sie kritische Abhängigkeiten (DB, Cache usw.)
- **Kontrollierte Degradation**: Unterscheiden Sie zwischen kritischen und nicht-kritischen Ausfällen
- **Detaillierte Antworten**: Geben Sie Version, Betriebszeit und Abhängigkeitsstatus zurück

### 2. Überwachungsstrategie {#2-monitoring-strategy}
- **Mehrstufige Prüfungen**: Anwendungs-, System- und Infrastrukturintegrität
- **Angemessene Intervalle**: Ausgewogenes Verhältnis zwischen Aktualität und Last
- **Verlaufsverfolgung**: Metriken für Trendanalysen speichern
- **Automatisierte Wiederherstellung**: Wo möglich, Selbstheilung implementieren

### 3. Alarmverwaltung {#3-alert-management}
- **Intelligente Alarmierung**: Alarmmüdigkeit durch geeignete Schwellenwerte vermeiden
- **Eskalationspfade**: Klare Eskalationsverfahren definieren
- **Runbook-Integration**: Alarme mit Anleitungen zur Fehlerbehebung verknüpfen
- **Korrelation**: Zusammengehörige Alarme gruppieren, um Grundursachen zu identifizieren

## Häufige Muster {#common-patterns}

### Implementierung eines Health-Endpunkts {#health-endpoint-implementation}
```typescript
// The application owns /health and its DB/cache checks. Xec consumes that contract.
import { HealthChecker } from '@xec-sh/ops';
await HealthChecker.create().http('http://127.0.0.1:3000/health', { status: 200, timeout: 2000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 500 });
```

### Integration mit Load Balancern {#load-balancer-integration}
```bash
# HAProxy health check
backend web_servers
    option httpchk GET /health
    http-check expect status 200
    server web1 10.0.1.10:3000 check
    server web2 10.0.1.11:3000 check
```

## Fehlerbehebung {#troubleshooting}

### Häufige Probleme {#common-issues}

1. **Falsch positive Ergebnisse**: Die Integritätsprüfung besteht, aber der Dienst ist beeinträchtigt
   - Fügen Sie umfassendere Prüfungen hinzu
   - Überprüfen Sie die tatsächliche Funktionalität, nicht nur die reine Existenz des Prozesses

2. **Instabile Dienste (Flapping)**: Dienste schlagen wiederholt fehl und erholen sich wieder
   - Erhöhen Sie die Prüfintervalle
   - Fügen Sie eine Hysterese hinzu, um schnelle Zustandswechsel zu verhindern

3. **Kaskadierende Ausfälle**: Ein Ausfall löst mehrere Alarme aus
   - Implementieren Sie eine Abhängigkeitsabbildung
   - Verwenden Sie Circuit Breaker

## Verwandte Themen {#related-topics}

- [Log-Aggregation](./log-aggregation.md) - Zentralisiertes Logging
- [Sicherung & Wiederherstellung](./backup-restore.md) - Datenschutz
- [Zertifikatserneuerung](./certificate-renewal.md) - SSL-Verwaltung
- [GitHub-Actions-Integration](../integration/github-actions.md) - CI/CD-Integritätsprüfungen
