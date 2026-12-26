---
title: "Monitoraggio dello stato dei servizi"
description: "Monitora lo stato di salute e la disponibilità dei servizi in più ambienti"
slug: "/it/docs/recipes/maintenance/health-checks"
locale: "it"
canonicalId: "recipes/maintenance/health-checks"
canonicalSha256: "65a70c786eca0905"
source_files:
  - packages/ops/src/health/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Monitoraggio dello stato dei servizi {#service-health-monitoring}

## Problema {#problem}

Monitorare lo stato di salute e la disponibilità dei servizi in più ambienti (locale, container, Kubernetes, server remoti) richiede strumenti e approcci diversi. I team hanno bisogno di controlli di integrità coerenti, avvisi automatizzati e tracciamento storico.

## Soluzione {#solution}

Xec offre un approccio unificato al monitoraggio dello stato eseguendo controlli di integrità su tutti i tipi di target mediante la stessa API, consentendo un monitoraggio coerente indipendentemente dall'ambiente di deploy.

## Esempio rapido {#quick-example}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .http('http://127.0.0.1:3000/health', { timeout: 2000, status: 200 })
  .tcp('127.0.0.1', 5432, { timeout: 1000 })
  .run();
console.log(report);
if (!report.healthy) process.exitCode = 1;
```

## Sistema completo di monitoraggio dello stato {#complete-health-monitoring-system}

### 1. Controlli di integrità multi-ambiente {#1-multi-environment-health-checks}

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

### 2. Monitoraggio dello stato dei container Docker {#2-docker-container-health-monitoring}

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

### 3. Monitoraggio dello stato dei pod Kubernetes {#3-kubernetes-pod-health-monitoring}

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

### 4. Monitoraggio continuo dello stato {#4-continuous-health-monitoring}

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

### 5. File di configurazione {#5-configuration-file}

Usa la configurazione ordinaria di Xec per nominare i target; lo script tipizzato `HealthChecker` definisce le sonde effettive. Non esiste un loader YAML implicito separato per lo stato.

```yaml
version: '1.0'
targets:
  hosts:
    production:
      type: ssh
      host: prod.example.com
      user: observer
```

La sonda SSH personalizzata sopra è esplicita riguardo al proprio host. Per usare invece il nome configurato, risolvilo tramite `ConfigurationManager` e `TargetResolver` come mostrato nella [guida alla configurazione](../../configuration/overview.md).

### 6. Configurazione dei task Xec {#6-xec-task-configuration}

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

Salva gli esempi corrispondenti sotto questi percorsi. Un supervisore esterno può gestire il task continuo; `daemon: true` non è un'opzione dei task di Xec.

## Best practice {#best-practices}

### 1. Progettazione dei controlli di integrità {#1-health-check-design}
- **Controlli rapidi**: Mantieni i controlli di integrità sotto i 5 secondi
- **Controlli delle dipendenze**: Verifica le dipendenze critiche (DB, cache, ecc.)
- **Degradazione graduale**: Distingui tra errori critici e non critici
- **Risposte dettagliate**: Includi versione, uptime e stato delle dipendenze

### 2. Strategia di monitoraggio {#2-monitoring-strategy}
- **Controlli multilivello**: Stato dell'applicazione, del sistema e dell'infrastruttura
- **Intervalli appropriati**: Bilancia freschezza dei dati e carico
- **Tracciamento storico**: Archivia le metriche per l'analisi dei trend
- **Ripristino automatizzato**: Implementa l'auto-riparazione ove possibile

### 3. Gestione degli avvisi {#3-alert-management}
- **Avvisi intelligenti**: Evita l'affaticamento da notifiche con soglie adeguate
- **Percorsi di escalation**: Definisci procedure di escalation chiare
- **Integrazione con i runbook**: Collega gli avvisi alle guide di risoluzione
- **Correlazione**: Raggruppa gli avvisi correlati per identificare le cause principali

## Pattern comuni {#common-patterns}

### Implementazione dell'endpoint di stato {#health-endpoint-implementation}
```typescript
// The application owns /health and its DB/cache checks. Xec consumes that contract.
import { HealthChecker } from '@xec-sh/ops';
await HealthChecker.create().http('http://127.0.0.1:3000/health', { status: 200, timeout: 2000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 500 });
```

### Integrazione con il load balancer {#load-balancer-integration}
```bash
# HAProxy health check
backend web_servers
    option httpchk GET /health
    http-check expect status 200
    server web1 10.0.1.10:3000 check
    server web2 10.0.1.11:3000 check
```

## Risoluzione dei problemi {#troubleshooting}

### Problemi comuni {#common-issues}

1. **Falsi positivi**: Il controllo di integrità ha successo ma il servizio è degradato
   - Aggiungi controlli più completi
   - Verifica la funzionalità effettiva, non solo l'esistenza del processo

2. **Servizi instabili (flapping)**: Servizi che falliscono e si riprendono ripetutamente
   - Aumenta gli intervalli di controllo
   - Aggiungi isteresi per evitare rapidi cambi di stato

3. **Errori a cascata**: Un singolo errore genera più avvisi
   - Implementa la mappatura delle dipendenze
   - Usa circuit breaker

## Argomenti correlati {#related-topics}

- [Aggregazione dei log](./log-aggregation.md) - Logging centralizzato
- [Backup e ripristino](./backup-restore.md) - Protezione dei dati
- [Rinnovo dei certificati](./certificate-renewal.md) - Gestione SSL
- [Integrazione con GitHub Actions](../integration/github-actions.md) - Controlli di integrità CI/CD
