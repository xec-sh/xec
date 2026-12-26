---
title: "Інтеграції"
description: "Посібники з інтеграції для CI/CD, хмарних провайдерів і сторонніх інструментів"
slug: "/uk/docs/integrations"
locale: "uk"
canonicalId: "integrations/index"
canonicalSha256: "5cc807f5dfc4a5b2"
---

# Інтеграції {#integrations}

## Огляд {#overview}

Почніть з одного [завдання перевірки](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline),
яке запускається на машині розробника. Провайдер виділяє раннер, отримує потрібну
ревізію коду та встановлює зафіксовані залежності. Запустіть там це саме завдання
перед додаванням середовищ або облікових даних розгортання.

## Платформи CI/CD {#cicd-platforms}

### Доступні інтеграції {#available-integrations}
- [GitHub Actions](../recipes/integration/github-actions.md) — робочі процеси GitHub Actions із Xec
- [GitLab CI](../recipes/integration/gitlab-ci.md) — конвеєри GitLab CI/CD
- [Jenkins](../recipes/integration/jenkins.md) — інтеграція з конвеєрами Jenkins
- [Інтеграція з AWS](../recipes/integration/aws-integration.md) — інтеграція із сервісами AWS

Загальні рекомендації щодо CI/CD:
- [Посібник із конвеєрів CI/CD](../guides/automation/ci-cd-pipelines.md) — побудова конвеєрів CI/CD за допомогою Xec

## Контейнерні платформи та оркестрація {#container--orchestration-platforms}

### Docker {#docker}
- [Цілі Docker](../targets/docker/overview.md) — налаштування цілей Docker
- [Docker Compose](../targets/docker/compose-integration.md) — інтеграція з Docker Compose
- [Життєвий цикл контейнера](../targets/docker/container-lifecycle.md) — керування контейнерами
- [Мережа Docker](../targets/docker/networking.md) — налаштування мережі
- [Томи Docker](../targets/docker/volume-management.md) — керування томами

### Kubernetes {#kubernetes}
- [Цілі Kubernetes](../targets/kubernetes/overview.md) — налаштування цілей K8s
- [Виконання в подах](../targets/kubernetes/pod-execution.md) — виконання команд у подах
- [Перенаправлення портів](../targets/kubernetes/port-forwarding.md) — перенаправлення сервісів
- [Потокове передавання журналів](../targets/kubernetes/log-streaming.md) — журнали в реальному часі
- [Багатоконтейнерні поди](../targets/kubernetes/multi-container.md) — складні конфігурації подів

## Робочі процеси розробки {#development-workflows}

### Рецепти розгортання {#deployment-recipes}
- [Розгортання Node.js](../recipes/deployment/node-app-deploy.md) — розгортання застосунків Node.js
- [Розгортання статичних сайтів](../recipes/deployment/static-site-deploy.md) — розгортання статичних вебсайтів
- [Розгортання Docker](../recipes/deployment/docker-deploy.md) — розгортання контейнерів
- [Розгортання Kubernetes](../recipes/deployment/k8s-deploy.md) — автоматизація розгортання в K8s

### Керування інфраструктурою {#infrastructure-management}
- [Керування серверами](../guides/infrastructure/server-management.md) — керування багатьма серверами
- [Оркестрація контейнерів](../guides/infrastructure/container-orchestration.md) — робочі процеси Docker/K8s

## Швидкі приклади інтеграції {#quick-integration-examples}

### GitHub Actions {#github-actions}

Скористайтеся [повним робочим процесом](../recipes/integration/github-actions.md#complete-cicd-workflow),
щоб налаштувати Node і зафіксований бінарний файл pnpm. Після замороженого встановлення
перевірки запускаються одним кроком.

```yaml
- run: pnpm exec xec run ci
```

### Інтеграція з Docker {#docker-integration}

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

### Інтеграція з AWS {#aws-integration}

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

### Розгортання в Kubernetes {#kubernetes-deployment}

```typescript
async function deployToK8s(context: string, namespace: string, deployment: string, image: string) {
  // Use the same explicit context and namespace for change and acceptance.
  const kubeArgs = ['--context', context, '--namespace', namespace];
  await $`kubectl ${kubeArgs} set image ${`deployment/${deployment}`} ${`app=${image}`}`;
  await $`kubectl ${kubeArgs} rollout status ${`deployment/${deployment}`} --timeout=10m`.timeout(610_000);
}
```

### Інтеграція з GitLab CI {#gitlab-ci-integration}

[Рецепт для GitLab](../recipes/integration/gitlab-ci.md) використовує npm. Запустіть
`npm ci`, а потім `npx --no-install xec run ci` у завданні перевірки.
Зберігайте облікові дані середовищ в окремому захищеному завданні.

### Конвеєр Jenkins {#jenkins-pipeline}

Обидва [стилі конвеєрів Jenkins](../recipes/integration/jenkins.md) запускають те саме
завдання після отримання коду та встановлення залежностей. Використовуйте мітки агентів для вибору середовища виконання.
Зафіксуйте код завершення завдання перед обробленням звітів.

## Шаблони інтеграції {#integration-patterns}

### Обробники вебхуків {#webhook-handlers}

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

### Інтеграції через API {#api-integrations}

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

### Сповіщення Slack {#slack-notifications}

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

### Автоматизація на основі подій {#event-driven-automation}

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

## Міркування щодо безпеки {#security-considerations}

### Керування секретами {#secret-management}

1. **Ніколи не додавайте секрети** до системи контролю версій
2. **Використовуйте змінні середовища** або сервіси керування секретами
3. **Регулярно оновлюйте облікові дані** (ротація)
4. **Обмежуйте область дії секретів** мінімально необхідними правами
5. **Аудитуйте доступ до секретів** за допомогою журналювання

Докладніше про безпечне поводження з обліковими даними див.:
- [Команда Secrets](../commands/built-in/secrets.md) — керування секретами за допомогою Xec

### Безпека мережі {#network-security}

1. **Використовуйте SSH-ключі** замість паролів
2. **Застосовуйте білі списки IP-адрес**, де це можливо
3. **Використовуйте VPN або бастіон-хости** для доступу до продакшену
4. **Увімкніть журнал аудиту** для всіх операцій
5. **Використовуйте TLS/SSL** для всіх з'єднань

## Оптимізація продуктивності {#performance-optimization}

### Пул з'єднань {#connection-pooling}

```typescript
// Engines derived from $ share its adapter pool. The CLI disposes it at exit.
const server = $.ssh({ host: 'prod.example.com', username: 'deploy' });
await server`node --version`;
await server`df -h`;
```

Докладніше про пул з'єднань:
- [Пул з'єднань](../core/execution-engine/features/connection-pooling.md) — керування SSH-з'єднаннями

### Стратегії кешування {#caching-strategies}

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

## Усунення несправностей {#troubleshooting}

### Поширені проблеми {#common-issues}

1. **Помилки автентифікації** — перевірте облікові дані та права доступу
2. **Мережеві тайм-аути** — скоригуйте значення тайм-аутів і перевірте з'єднання
3. **Обмеження частоти запитів (rate limiting)** — реалізуйте затримку (backoff) і логіку повторних спроб
4. **Зміни в API** — підтримуйте актуальність SDK та інтеграцій
5. **Обмеження ресурсів** — відстежуйте споживання та масштабуйтеся за потреби

### Прийоми налагодження {#debug-techniques}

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

## Пов'язана документація {#related-documentation}

- [Конвеєри CI/CD](../guides/automation/ci-cd-pipelines.md) — найкращі практики CI/CD
- [Довідник API](../api/index.md) — документація базового API
- [Конфігурація](../configuration/overview.md) — посібник із налаштування
- [Рецепти](../recipes/index.md) — приклади інтеграцій
- [Шаблони](../patterns/index.md) — поширені шаблони та найкращі практики
