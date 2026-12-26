---
title: "Monitorowanie kondycji usług"
description: "Monitoruj kondycję i dostępność usług w wielu środowiskach"
slug: "/pl/docs/recipes/maintenance/health-checks"
locale: "pl"
canonicalId: "recipes/maintenance/health-checks"
canonicalSha256: "65a70c786eca0905"
source_files:
  - packages/ops/src/health/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Monitorowanie kondycji usług {#service-health-monitoring}

## Problem {#problem}

Monitorowanie kondycji oraz dostępności usług w wielu środowiskach (lokalnym, kontenerach, Kubernetes, zdalnych serwerach) wymaga różnych narzędzi i podejść. Zespoły potrzebują spójnego sprawdzania kondycji, automatycznego alertowania oraz śledzenia historii.

## Rozwiązanie {#solution}

Xec zapewnia ujednolicone podejście do monitorowania kondycji poprzez wykonywanie kontroli kondycji na wszystkich typach celów przy użyciu tego samego API, co umożliwia spójne monitorowanie niezależnie od środowiska wdrożenia.

## Szybki przykład {#quick-example}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .http('http://127.0.0.1:3000/health', { timeout: 2000, status: 200 })
  .tcp('127.0.0.1', 5432, { timeout: 1000 })
  .run();
console.log(report);
if (!report.healthy) process.exitCode = 1;
```

## Kompletny system monitorowania kondycji {#complete-health-monitoring-system}

### 1. Kontrole kondycji w wielu środowiskach {#1-multi-environment-health-checks}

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

### 2. Monitorowanie kondycji kontenerów Docker {#2-docker-container-health-monitoring}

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

### 3. Monitorowanie kondycji podów Kubernetes {#3-kubernetes-pod-health-monitoring}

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

### 4. Ciągłe monitorowanie kondycji {#4-continuous-health-monitoring}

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

### 5. Plik konfiguracyjny {#5-configuration-file}

Używaj zwykłej konfiguracji Xec do nazywania celów; typowany skrypt `HealthChecker` definiuje rzeczywiste sondy. Nie ma osobnego niejawnego mechanizmu wczytywania YAML dla kontroli kondycji.

```yaml
version: '1.0'
targets:
  hosts:
    production:
      type: ssh
      host: prod.example.com
      user: observer
```

Powyższa niestandardowa sonda SSH jawnie wskazuje swojego hosta. Aby zamiast tego użyć skonfigurowanej nazwy, rozwiąż ją przez `ConfigurationManager` oraz `TargetResolver`, jak pokazano w [przewodniku konfiguracji](../../configuration/overview.md).

### 6. Konfiguracja zadania Xec {#6-xec-task-configuration}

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

Zapisz odpowiednie przykłady pod tymi ścieżkami. Zadaniem ciągłym może zarządzać zewnętrzny nadzorca (supervisor); `daemon: true` nie jest opcją zadania Xec.

## Dobre praktyki {#best-practices}

### 1. Projektowanie kontroli kondycji {#1-health-check-design}
- **Szybkie kontrole**: Utrzymuj czas kontroli kondycji poniżej 5 sekund
- **Kontrole zależności**: Weryfikuj krytyczne zależności (bazę danych, pamięć podręczną itp.)
- **Łagodna degradacja**: Rozróżniaj błędy krytyczne od niekrytycznych
- **Szczegółowe odpowiedzi**: Dołączaj wersję, czas działania oraz status zależności

### 2. Strategia monitorowania {#2-monitoring-strategy}
- **Kontrole wielopoziomowe**: Kondycja aplikacji, systemu oraz infrastruktury
- **Odpowiednie interwały**: Zachowaj równowagę między aktualnością danych a obciążeniem
- **Śledzenie historii**: Przechowuj metryki do analizy trendów
- **Automatyczne odzyskiwanie**: Wdrażaj samonaprawianie wszędzie tam, gdzie to możliwe

### 3. Zarządzanie alertami {#3-alert-management}
- **Inteligentne alertowanie**: Unikaj zmęczenia alertami dzięki odpowiednim progom
- **Ścieżki eskalacji**: Definiuj przejrzyste procedury eskalacji
- **Integracja z podręcznikami operacyjnymi (runbook)**: Łącz alerty z instrukcjami naprawczymi
- **Korelacja**: Grupuj powiązane alerty, aby identyfikować przyczyny źródłowe

## Typowe wzorce {#common-patterns}

### Implementacja punktu końcowego kondycji {#health-endpoint-implementation}
```typescript
// The application owns /health and its DB/cache checks. Xec consumes that contract.
import { HealthChecker } from '@xec-sh/ops';
await HealthChecker.create().http('http://127.0.0.1:3000/health', { status: 200, timeout: 2000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 500 });
```

### Integracja z balancerem obciążenia {#load-balancer-integration}
```bash
# HAProxy health check
backend web_servers
    option httpchk GET /health
    http-check expect status 200
    server web1 10.0.1.10:3000 check
    server web2 10.0.1.11:3000 check
```

## Rozwiązywanie problemów {#troubleshooting}

### Typowe problemy {#common-issues}

1. **Fałszywie pozytywne wyniki**: Kontrola kondycji przechodzi, lecz usługa jest zdegradowana
   - Dodaj bardziej kompleksowe kontrole
   - Weryfikuj rzeczywistą funkcjonalność, a nie tylko istnienie procesu

2. **Niestabilne usługi (flapping)**: Usługi wielokrotnie ulegają awarii i odzyskują sprawność
   - Zwiększ interwały kontroli
   - Dodaj histerezę, aby zapobiec gwałtownym zmianom stanu

3. **Awarie kaskadowe**: Jedna awaria wyzwala wiele alertów
   - Wdróż mapowanie zależności
   - Używaj wyłączników automatycznych (circuit breakers)

## Powiązane tematy {#related-topics}

- [Agregacja logów](./log-aggregation.md) - Scentralizowane logowanie
- [Kopie zapasowe i przywracanie](./backup-restore.md) - Ochrona danych
- [Odnawianie certyfikatów](./certificate-renewal.md) - Zarządzanie SSL
- [Integracja z GitHub Actions](../integration/github-actions.md) - Kontrole kondycji w CI/CD
