---
title: "Интеграции"
description: "Руководства по интеграции с CI/CD, облачными провайдерами и сторонними инструментами"
slug: "/ru/docs/integrations"
locale: "ru"
canonicalId: "integrations/index"
canonicalSha256: "5cc807f5dfc4a5b2"
---

# Интеграции {#integrations}

## Обзор {#overview}

Начните с одной [задачи проверки](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline),
которая выполняется на машине разработчика. Провайдер подготавливает раннер, извлекает
нужную ревизию и устанавливает зафиксированные зависимости. Запускайте там ту же задачу
до добавления сред выполнения или учётных данных доставки.

## Платформы CI/CD {#cicd-platforms}

### Доступные интеграции {#available-integrations}
- [GitHub Actions](../recipes/integration/github-actions.md) — рабочие процессы GitHub Actions с Xec
- [GitLab CI](../recipes/integration/gitlab-ci.md) — конвейеры GitLab CI/CD
- [Jenkins](../recipes/integration/jenkins.md) — интеграция с конвейерами Jenkins
- [Интеграция с AWS](../recipes/integration/aws-integration.md) — интеграция со службами AWS

Общие рекомендации по CI/CD:
- [Руководство по конвейерам CI/CD](../guides/automation/ci-cd-pipelines.md) — построение конвейеров CI/CD с Xec

## Платформы контейнеризации и оркестрации {#container--orchestration-platforms}

### Docker {#docker}
- [Цели Docker](../targets/docker/overview.md) — настройка цели Docker
- [Docker Compose](../targets/docker/compose-integration.md) — интеграция с Docker Compose
- [Жизненный цикл контейнеров](../targets/docker/container-lifecycle.md) — управление контейнерами
- [Сеть в Docker](../targets/docker/networking.md) — настройка сети
- [Тома Docker](../targets/docker/volume-management.md) — управление томами

### Kubernetes {#kubernetes}
- [Цели Kubernetes](../targets/kubernetes/overview.md) — настройка цели K8s
- [Выполнение в подах](../targets/kubernetes/pod-execution.md) — выполнение команд в подах
- [Проброс портов](../targets/kubernetes/port-forwarding.md) — проброс портов сервисов
- [Потоковая передача логов](../targets/kubernetes/log-streaming.md) — логи в реальном времени
- [Многоконтейнерные поды](../targets/kubernetes/multi-container.md) — сложные конфигурации подов

## Рабочие процессы разработки {#development-workflows}

### Рецепты развёртывания {#deployment-recipes}
- [Развёртывание Node.js](../recipes/deployment/node-app-deploy.md) — развёртывание Node.js-приложений
- [Развёртывание статических сайтов](../recipes/deployment/static-site-deploy.md) — развёртывание статических сайтов
- [Развёртывание в Docker](../recipes/deployment/docker-deploy.md) — развёртывание контейнеров
- [Развёртывание в Kubernetes](../recipes/deployment/k8s-deploy.md) — автоматизация развёртывания в K8s

### Управление инфраструктурой {#infrastructure-management}
- [Управление серверами](../guides/infrastructure/server-management.md) — управление множеством серверов
- [Оркестрация контейнеров](../guides/infrastructure/container-orchestration.md) — рабочие процессы Docker/K8s

## Быстрые примеры интеграции {#quick-integration-examples}

### GitHub Actions {#github-actions}

Используйте [полный рабочий процесс](../recipes/integration/github-actions.md#complete-cicd-workflow)
для настройки Node и зафиксированного бинарного файла pnpm. После установки зависимостей по lock-файлу один
шаг выполняет все проверки.

```yaml
- run: pnpm exec xec run ci
```

### Интеграция с Docker {#docker-integration}

```typescript
import { $ } from '@xec-sh/core';

// The remote compose.yaml owns ports, volumes and service configuration.
async function deployDocker(tag: string) {
  if (!/^[a-zA-Z0-9_.-]+$/.test(tag)) throw new Error('Invalid image tag');
  const image = `registry.example.com/myapp:${tag}`;
  await $`docker build -t ${image} .`;
  await $`docker push ${image}`;
  const remote = $.ssh({ host: 'prod.example.com', username: 'deploy' })
    .cd('/srv/myapp').env({ APP_IMAGE: image });
  // compose.yaml reads APP_IMAGE. up replaces the container; restart would not.
  await remote`docker compose pull`;
  await remote`docker compose up -d --wait`;
}
```

### Интеграция с AWS {#aws-integration}

```typescript
async function deployToECS(cluster: string, service: string) {
  const registry = process.env.ECR_REGISTRY;
  if (!registry) throw new Error('ECR_REGISTRY is required');
  await $`aws ecr get-login-password --region us-east-1`
    .pipe($`docker login --username AWS --password-stdin ${registry}`);
  const image = `${registry}/${service}:latest`;
  await $`docker build -t ${image} .`;
  await $`docker push ${image}`;
  // The service task definition must reference this image tag.
  await $`aws ecs update-service --cluster ${cluster} --service ${service} --force-new-deployment`;
  await $`aws ecs wait services-stable --cluster ${cluster} --services ${service}`.timeout(600_000);
}
```

### Развёртывание в Kubernetes {#kubernetes-deployment}

```typescript
async function deployToK8s(context: string, namespace: string, deployment: string, image: string) {
  // Use the same explicit context and namespace for change and acceptance.
  const kubeArgs = ['--context', context, '--namespace', namespace];
  await $`kubectl ${kubeArgs} set image ${`deployment/${deployment}`} ${`app=${image}`}`;
  await $`kubectl ${kubeArgs} rollout status ${`deployment/${deployment}`} --timeout=10m`.timeout(610_000);
}
```

### Интеграция с GitLab CI {#gitlab-ci-integration}

В [рецепте для GitLab](../recipes/integration/gitlab-ci.md) используется npm. Запускайте
`npm ci`, а затем `npx --no-install xec run ci` в задании проверки.
Учётные данные среды храните в отдельном защищённом задании.

### Конвейер Jenkins {#jenkins-pipeline}

Оба [стиля конвейеров Jenkins](../recipes/integration/jenkins.md) запускают одну и ту же
задачу после извлечения кода и установки зависимостей. Используйте метки агентов для выбора среды выполнения.
Сохраняйте код завершения задачи перед обработкой отчётов.

## Паттерны интеграции {#integration-patterns}

### Обработчики вебхуков {#webhook-handlers}

```typescript
// Invoke only after the HTTP boundary authenticates the sender, verifies the
// signature on raw bytes and authorizes this repository. Do not expose this as
// an unauthenticated endpoint. The checkout is an isolated, unprivileged CI workspace.
async function validateVerifiedCommit(commit: string) {
  if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit)) throw new Error('Expected a full Git object ID');
  const checkedOut = await $`git rev-parse HEAD`.text();
  if (checkedOut.trim() !== commit) throw new Error('Checkout does not match the verified event');
  await $`npm ci`;
  await $`npx --no-install xec run ci`;
}
```

### Интеграции с API {#api-integrations}

```typescript
async function createJiraIssue(title: string, description: string) {
  const { JIRA_URL, JIRA_USER, JIRA_TOKEN } = process.env;
  if (!JIRA_URL || !JIRA_USER || !JIRA_TOKEN) throw new Error('Jira credentials and URL are required');
  const response = await fetch(new URL('/rest/api/2/issue', JIRA_URL), {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    headers: {
      Authorization: `Basic ${Buffer.from(`${JIRA_USER}:${JIRA_TOKEN}`).toString('base64')}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ fields: {
      project: { key: 'PROJ' }, summary: title, description, issuetype: { name: 'Task' }
    } })
  });
  if (!response.ok) throw new Error(`Jira returned HTTP ${response.status}`);
  return response.json();
}
```

### Уведомления в Slack {#slack-notifications}

```typescript
async function notifySlack(webhook: string, message: string) {
  const response = await fetch(webhook, {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: message })
  });
  if (!response.ok) throw new Error(`Notification failed with HTTP ${response.status}`);
}
```

### Событийно-ориентированная автоматизация {#event-driven-automation}

```typescript
import { Pipeline } from '@xec-sh/ops';

// The trusted event handler selects this versioned pipeline.
const result = await Pipeline.create('delivery')
  .step('tests', { run: 'npm test' })
  .step('build', { run: 'npm run build', dependsOn: ['tests'] })
  .step('deploy', { run: 'npm run deploy', dependsOn: ['build'] })
  .run({}, { onEvent: event => { console.log(event.type); } });
if (!result.success) throw new Error('Delivery failed');
```

## Вопросы безопасности {#security-considerations}

### Управление секретами {#secret-management}

1. **Никогда не коммитьте секреты** в систему контроля версий
2. **Используйте переменные окружения** или сервисы управления секретами
3. **Регулярно обновляйте (ротируйте) учётные данные**
4. **Ограничивайте область действия секретов** минимально необходимыми правами
5. **Аудируйте доступ к секретам** через логирование

О безопасной работе с учётными данными смотрите:
- [Команда Secrets](../commands/built-in/secrets.md) — управление секретами с помощью Xec

### Сетевая безопасность {#network-security}

1. **Используйте SSH-ключи** вместо паролей
2. **Настраивайте белые списки IP-адресов**, где это возможно
3. **Используйте VPN или бастион-хосты** для доступа к продакшену
4. **Включайте журнал аудита** для всех операций
5. **Используйте TLS/SSL** для всех соединений

## Оптимизация производительности {#performance-optimization}

### Пулинг соединений {#connection-pooling}

```typescript
// Engines derived from $ share its adapter pool. The CLI disposes it at exit.
const server = $.ssh({ host: 'prod.example.com', username: 'deploy' });
await server`node --version`;
await server`df -h`;
```

Подробнее о пулинге соединений:
- [Пулинг соединений](../core/execution-engine/features/connection-pooling.md) — управление SSH-соединениями

### Стратегии кэширования {#caching-strategies}

```typescript
// Cache only observations whose staleness is acceptable; refresh before mutation.
const cache = new Map<string, { checkedAt: number; healthy: boolean }>();
async function getHealth(url: string) {
  const cached = cache.get(url);
  if (cached && Date.now() - cached.checkedAt < 5_000) return cached.healthy;
  const response = await fetch(url, { signal: AbortSignal.timeout(2_000) });
  const healthy = response.ok;
  cache.set(url, { checkedAt: Date.now(), healthy });
  return healthy;
}
```

## Устранение неполадок {#troubleshooting}

### Распространённые проблемы {#common-issues}

1. **Ошибки аутентификации** — проверьте учётные данные и права доступа
2. **Сетевые таймауты** — скорректируйте значения таймаутов и проверьте связность
3. **Ограничение частоты запросов (Rate limiting)** — реализуйте экспоненциальную задержку и логику повторных попыток
4. **Изменения в API** — поддерживайте SDK и интеграции в актуальном состоянии
5. **Ограничения ресурсов** — отслеживайте нагрузку и масштабируйтесь соответствующим образом

### Методы отладки {#debug-techniques}

```bash
# Enable debug output
xec --verbose run scripts/deploy.ts

# Test connectivity
xec on hosts.production echo test

# Verify credentials
xec inspect --validate

# Check API access
curl -H "Authorization: Bearer $TOKEN" https://api.example.com/status
```

## Связанная документация {#related-documentation}

- [Конвейеры CI/CD](../guides/automation/ci-cd-pipelines.md) — лучшие практики CI/CD
- [Справочник API](../api/index.md) — документация основного API
- [Конфигурация](../configuration/overview.md) — руководство по конфигурации
- [Рецепты](../recipes/index.md) — примеры интеграций
- [Паттерны](../patterns/index.md) — распространённые паттерны и лучшие практики
