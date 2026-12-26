---
title: "Моніторинг працездатності сервісів"
description: "Відстежуйте стан і доступність сервісів у різних середовищах"
slug: "/uk/docs/recipes/maintenance/health-checks"
locale: "uk"
canonicalId: "recipes/maintenance/health-checks"
canonicalSha256: "65a70c786eca0905"
source_files:
  - packages/ops/src/health/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Моніторинг працездатності сервісів {#service-health-monitoring}

## Проблема {#problem}

Моніторинг працездатності та доступності сервісів у різних середовищах (локальному, контейнерах, Kubernetes, на віддалених серверах) потребує різних інструментів і підходів. Командам потрібні узгоджені перевірки стану, автоматизовані сповіщення та ведення історії спостережень.

## Рішення {#solution}

Xec пропонує уніфікований підхід до моніторингу працездатності, виконуючи перевірки стану на всіх типах цілей через єдиний API, що забезпечує послідовний моніторинг незалежно від середовища розгортання.

## Швидкий приклад {#quick-example}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .http('http://127.0.0.1:3000/health', { timeout: 2000, status: 200 })
  .tcp('127.0.0.1', 5432, { timeout: 1000 })
  .run();
console.log(report);
if (!report.healthy) process.exitCode = 1;
```

## Повна система моніторингу працездатності {#complete-health-monitoring-system}

### 1. Перевірки працездатності в кількох середовищах {#1-multi-environment-health-checks}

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

### 2. Моніторинг працездатності контейнерів Docker {#2-docker-container-health-monitoring}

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

### 3. Моніторинг працездатності подів Kubernetes {#3-kubernetes-pod-health-monitoring}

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

### 4. Безперервний моніторинг працездатності {#4-continuous-health-monitoring}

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

### 5. Файл конфігурації {#5-configuration-file}

Використовуйте звичайну конфігурацію Xec для іменування цілей; типізований скрипт `HealthChecker` визначає самі перевірки. Окремого неявного YAML-завантажувача перевірок працездатності немає.

```yaml
version: '1.0'
targets:
  hosts:
    production:
      type: ssh
      host: prod.example.com
      user: observer
```

Користувацька перевірка SSH вище явно вказує свій хост. Щоб натомість використовувати налаштоване ім'я, розв'яжіть його через `ConfigurationManager` і `TargetResolver`, як показано в [посібнику з конфігурації](../../configuration/overview.md).

### 6. Конфігурація завдання Xec {#6-xec-task-configuration}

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

Збережіть відповідні приклади за цими шляхами. Зовнішній супервізор може керувати безперервним завданням; `daemon: true` не є параметром завдання Xec.

## Найкращі практики {#best-practices}

### 1. Проєктування перевірок працездатності {#1-health-check-design}
- **Швидкі перевірки**: тримайте тривалість перевірок працездатності в межах 5 секунд
- **Перевірки залежностей**: перевіряйте критичні залежності (БД, кеш тощо)
- **Плавна деградація**: розрізняйте критичні та некритичні збої
- **Детальні відповіді**: включайте версію, час роботи без перебоїв (uptime) і стан залежностей

### 2. Стратегія моніторингу {#2-monitoring-strategy}
- **Багаторівневі перевірки**: стан застосунку, системи та інфраструктури
- **Доречні інтервали**: баланс між актуальністю даних і навантаженням
- **Відстеження історії**: зберігайте метрики для аналізу трендів
- **Автоматичне відновлення**: впроваджуйте самовідновлення там, де це можливо

### 3. Керування сповіщеннями {#3-alert-management}
- **Розумне оповіщення**: уникайте втоми від сповіщень за допомогою правильних порогів
- **Шляхи ескалації**: визначте чіткі процедури ескалації
- **Інтеграція з інструкціями (runbook)**: прив'язуйте сповіщення до посібників з усунення проблем
- **Кореляція**: групуйте пов'язані сповіщення для виявлення першопричин

## Типові шаблони {#common-patterns}

### Реалізація кінцевої точки працездатності {#health-endpoint-implementation}
```typescript
// The application owns /health and its DB/cache checks. Xec consumes that contract.
import { HealthChecker } from '@xec-sh/ops';
await HealthChecker.create().http('http://127.0.0.1:3000/health', { status: 200, timeout: 2000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 500 });
```

### Інтеграція з балансувальником навантаження {#load-balancer-integration}
```bash
# HAProxy health check
backend web_servers
    option httpchk GET /health
    http-check expect status 200
    server web1 10.0.1.10:3000 check
    server web2 10.0.1.11:3000 check
```

## Усунення несправностей {#troubleshooting}

### Поширені проблеми {#common-issues}

1. **Хибнопозитивні спрацювання**: перевірка працездатності проходить, але сервіс деградував
   - Додайте більш вичерпні перевірки
   - Перевіряйте фактичну функціональність, а не лише наявність процесу

2. **Нестабільні сервіси (flapping)**: сервіси постійно падають і відновлюються
   - Збільште інтервали перевірок
   - Додайте гістерезис, щоб запобігти частим змінам стану

3. **Каскадні збої**: один збій викликає множинні сповіщення
   - Впровадьте карту залежностей
   - Використовуйте автоматичні вимикачі (circuit breakers)

## Пов'язані теми {#related-topics}

- [Агрегація журналів](./log-aggregation.md) — централізоване журналювання
- [Резервне копіювання та відновлення](./backup-restore.md) — захист даних
- [Оновлення сертифікатів](./certificate-renewal.md) — керування SSL
- [Інтеграція з GitHub Actions](../integration/github-actions.md) — перевірки працездатності в CI/CD
