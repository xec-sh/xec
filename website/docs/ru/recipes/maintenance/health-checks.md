---
title: "Мониторинг состояния сервисов"
description: "Отслеживание состояния и доступности сервисов в различных окружениях"
slug: "/ru/docs/recipes/maintenance/health-checks"
locale: "ru"
canonicalId: "recipes/maintenance/health-checks"
canonicalSha256: "65a70c786eca0905"
source_files:
  - packages/ops/src/health/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Мониторинг состояния сервисов {#service-health-monitoring}

## Проблема {#problem}

Мониторинг состояния и доступности сервисов в разных окружениях (локальная машина, контейнеры, Kubernetes, удалённые серверы) требует разных инструментов и подходов. Командам нужны единообразные проверки состояния, автоматическое оповещение и хранение истории наблюдений.

## Решение {#solution}

Xec предоставляет единый подход к мониторингу состояния, выполняя проверки на всех типах целей с помощью одного и того же API, что обеспечивает согласованный контроль независимо от среды развёртывания.

## Быстрый пример {#quick-example}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .http('http://127.0.0.1:3000/health', { timeout: 2000, status: 200 })
  .tcp('127.0.0.1', 5432, { timeout: 1000 })
  .run();
console.log(report);
if (!report.healthy) process.exitCode = 1;
```

## Комплексная система мониторинга состояния {#complete-health-monitoring-system}

### 1. Проверки состояния в нескольких окружениях {#1-multi-environment-health-checks}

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

### 2. Мониторинг состояния Docker-контейнеров {#2-docker-container-health-monitoring}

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

### 3. Мониторинг состояния подов Kubernetes {#3-kubernetes-pod-health-monitoring}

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

### 4. Непрерывный мониторинг состояния {#4-continuous-health-monitoring}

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

### 5. Файл конфигурации {#5-configuration-file}

Используйте обычную конфигурацию Xec для именования целей; сами проверки задаются в типизированном скрипте `HealthChecker`. Отдельного неявного YAML-загрузчика проверок состояния нет.

```yaml
version: '1.0'
targets:
  hosts:
    production:
      type: ssh
      host: prod.example.com
      user: observer
```

Пользовательская SSH-проверка выше явно указывает свой хост. Чтобы вместо этого использовать настроенное имя, разрешите его через `ConfigurationManager` и `TargetResolver`, как показано в [руководстве по конфигурации](../../configuration/overview.md).

### 6. Конфигурация задачи Xec {#6-xec-task-configuration}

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

Сохраните соответствующие примеры по этим путям. Непрерывной задачей может управлять внешний супервизор; `daemon: true` не является опцией задачи Xec.

## Лучшие практики {#best-practices}

### 1. Проектирование проверок состояния {#1-health-check-design}
- **Быстрые проверки**: укладывайте проверки состояния менее чем в 5 секунд
- **Проверка зависимостей**: проверяйте критические зависимости (БД, кэш и т. д.)
- **Плавная деградация**: различайте критические и некритические сбои
- **Подробные ответы**: включайте версию, время работы и состояние зависимостей

### 2. Стратегия мониторинга {#2-monitoring-strategy}
- **Многоуровневые проверки**: состояние приложения, системы и инфраструктуры
- **Подходящие интервалы**: соблюдайте баланс между актуальностью данных и нагрузкой
- **Отслеживание истории**: сохраняйте метрики для анализа трендов
- **Автоматическое восстановление**: внедряйте самовосстановление там, где это возможно

### 3. Управление оповещениями {#3-alert-management}
- **Умные оповещения**: избегайте усталости от уведомлений с помощью корректных порогов
- **Пути эскалации**: определите чёткие процедуры эскалации
- **Интеграция с регламентами (runbook)**: связывайте оповещения с инструкциями по устранению
- **Корреляция**: группируйте связанные оповещения для выявления первопричин

## Типовые паттерны {#common-patterns}

### Реализация конечной точки состояния {#health-endpoint-implementation}
```typescript
// The application owns /health and its DB/cache checks. Xec consumes that contract.
import { HealthChecker } from '@xec-sh/ops';
await HealthChecker.create().http('http://127.0.0.1:3000/health', { status: 200, timeout: 2000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 500 });
```

### Интеграция с балансировщиком нагрузки {#load-balancer-integration}
```bash
# HAProxy health check
backend web_servers
    option httpchk GET /health
    http-check expect status 200
    server web1 10.0.1.10:3000 check
    server web2 10.0.1.11:3000 check
```

## Устранение неполадок {#troubleshooting}

### Частые проблемы {#common-issues}

1. **Ложноположительные результаты**: проверка проходит, но сервис деградировал
   - Добавьте более содержательные проверки
   - Проверяйте реальную функциональность, а не только наличие процесса

2. **«Мигающие» сервисы**: сервисы многократно падают и восстанавливаются
   - Увеличьте интервалы проверок
   - Добавьте гистерезис для предотвращения частых переключений состояния

3. **Каскадные сбои**: один отказ вызывает серию оповещений
   - Внедрите карту зависимостей
   - Используйте предохранители (circuit breakers)

## Связанные темы {#related-topics}

- [Агрегация логов](./log-aggregation.md) — централизованное ведение журналов
- [Резервное копирование и восстановление](./backup-restore.md) — защита данных
- [Обновление сертификатов](./certificate-renewal.md) — управление SSL
- [Интеграция с GitHub Actions](../integration/github-actions.md) — проверки состояния в CI/CD
