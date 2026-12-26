---
sidebar_position: 2
title: "Оркестрація контейнерів"
description: "Керування сервісами Docker та робочими навантаженнями Kubernetes за допомогою Xec"
slug: "/uk/docs/guides/infrastructure/container-orchestration"
locale: "uk"
canonicalId: "guides/infrastructure/container-orchestration"
canonicalSha256: "8d6935488d524f93"
---

# Оркестрація контейнерів {#container-orchestration}

## Проблема {#problem}

Розгортання контейнерів поєднує вибір артефактів, життєвий цикл сервісу та готовність застосунку. Xec надає спільні API для команд і сервісів Docker, щоб скрипти могли тримати ці операції явними та перевіряти їхні результати.

## Передумови {#prerequisites}

- Xec CLI та його публічні пакети
- Запущений демон Docker для прикладів Docker
- kubectl і авторизований kubeconfig для прикладів Kubernetes
- Образи застосунків, маніфести та перевірки працездатності, що відповідають прикладам

## Рішення {#solution}

### Крок 1: Керування контейнерами Docker {#step-1-docker-container-management}

Оголосіть кандидата через публічний fluent API. Надайте йому окрему назву та перевірку працездатності застосунку перед запуском. Цей приклад припускає, що образ обслуговує HTTP на порту 3000 і містить Node.js із підтримкою `fetch`.

```typescript
import { $ } from '@xec-sh/core';

const candidate = $.docker().ephemeral('registry.example.com/myapp:1.2.3')
  .name('myapp-candidate')
  .autoRemove(false)
  .ports(['127.0.0.1:8081:3000'])
  .env({ NODE_ENV: 'production' })
  .command(['node', 'dist/index.js'])
  .healthcheck(
    'node -e "fetch(\'http://127.0.0.1:3000/health\').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"',
    { interval: '5s', timeout: '3s', retries: 3 }
  );

await candidate.start();
await candidate.waitForReady(60_000);
const status = await candidate.status();
if (!status.running || status.healthy !== true) throw new Error('Candidate is not ready');
console.log(status.containers);
```

Залишайте активний сервіс працювати, доки кандидат не пройде перевірку готовності й оголошене перемикання трафіку не завершиться успішно. Використовуйте `$.docker().container(name)`, щоб перевіряти наявний сервіс або керувати ним через той самий інтерфейс життєвого циклу.

### Крок 2: Робочі процеси Docker Compose {#step-2-docker-compose-workflows}

Файл Compose визначає залежності сервісу, томи та перевірки працездатності. Послідовно обирайте одну й ту саму назву проєкту під час збирання, запуску, виконання команд і читання журналів.

```typescript
import { $, retry } from '@xec-sh/core';

const compose = $.docker().compose('compose.yaml').withProject('myproject');
await compose.build();
await compose.up();
await retry(() => compose.exec('database', 'pg_isready -U postgres'), {
  maxRetries: 15,
  initialDelay: 1000,
  maxDelay: 1000,
  isRetryable: result => result.exitCode === 1 || result.exitCode === 2,
});
await compose.exec('app', 'npm run migrate');
await compose.exec('app', 'curl --fail --silent --show-error --max-time 5 http://localhost:3000/health');
console.log(await compose.ps());
```

Команда перевірки готовності тестує сам сервіс. Поява імені у виводі compose ps не доводить ані готовності, ані розгорнутої версії застосунку. Для blue-green розгортання виділіть кожній стороні власний проєкт Compose, перевірте кандидата та перемкніть трафік через налаштований маршрутизатор застосунку.

### Крок 3: Розгортання в Kubernetes {#step-3-kubernetes-deployments}

Виконуйте операції з кластером через спільний командний рушій із явним зазначенням контексту та простору імен. `$.k8s()` надає виконання команд у подах, передачу файлів, журнали та проброс портів.

```typescript
import { $ } from '@xec-sh/core';

const cluster = ['--context', 'staging', '--namespace', 'myapp'];
await $.exec('kubectl', {
  args: [...cluster, 'apply', '-f', 'k8s/staging/'],
  shell: false,
  timeout: '2m',
});
await $.exec('kubectl', {
  args: [...cluster, 'rollout', 'status', 'deployment/myapp', '--timeout=120s'],
  shell: false,
  timeout: '130s',
});
const pods = await $.exec('kubectl', {
  args: [...cluster, 'get', 'pods', '-l', 'app=myapp', '-o', 'json'],
  shell: false,
}).json<{ items: { metadata: { name: string } }[] }>();
if (pods.items.length === 0) throw new Error('Deployment has no matching pods');
for (const pod of pods.items) {
  const target = $.k8s({ pod: pod.metadata.name, namespace: 'myapp', context: 'staging' });
  await target`node --version`;
}
```

Проби готовності (readiness) та живучості (liveness) мають бути в версіонованому маніфесті. Розгортання також повинне пройти приймальні перевірки застосунку перед виведенням з експлуатації попередньої версії.

### Крок 4: Гібридна оркестрація {#step-4-hybrid-orchestration}

Спільна перевірка може працювати як з локальними цілями Docker, так і з цілями Kubernetes. Зберігайте ідентифікатор цілі в результаті, щоб оператор міг знайти робоче навантаження, яке зазнало збою.

```typescript
import { $, parallel } from '@xec-sh/core';

const targets = [
  { name: 'local/myapp', exec: $.docker('myapp') },
  { name: 'staging/myapp-0', exec: $.k8s({ pod: 'myapp-0', namespace: 'myapp', context: 'staging' }) },
];
const result = await parallel(
  targets.map(target => target.exec`curl --fail --silent --show-error --max-time 5 http://localhost:3000/health`.nothrow()),
  { maxConcurrent: 2 }
);
for (const [index, observation] of result.results.entries()) {
  console.log(targets[index]?.name, observation instanceof Error ? observation.message : observation.exitCode);
}
if (result.failed.length) throw new AggregateError(result.failed, 'Workload checks failed');
```

Використовуйте завдання Xec для супровідного графа збирання, а хуки розгортання — для специфічної для застосунку активації та відкату. [Завдання](../../configuration/tasks/overview.md), [Операції розгортання](../../ops/deploy.md)

### Крок 5: Керування реєстром контейнерів {#step-5-container-registry-management}

Передавайте облікові дані реєстру з обмеженими правами через стандартний ввід. Перевіряйте образ перед публікацією та зберігайте його дайджест разом із записом про реліз.

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const registry = 'registry.example.com';
const image = `${registry}/myapp:1.2.3`;
const secrets = new SecretManager({ type: 'env' });
const token = await secrets.getRequired('registry-token');
if (!registerSecret(token)) throw new Error('Registry token is too short to register');
await $.exec('docker', {
  args: ['login', registry, '--username', 'automation', '--password-stdin'],
  shell: false,
  stdin: token,
});
await $.docker().build('.', image).execute();
await $`trivy image --exit-code 1 --severity CRITICAL ${image}`;
await $.docker().run`push ${image}`;
console.log(await $.docker().run`image inspect ${image} --format '{{json .RepoDigests}}'`.text());
```

Налаштуйте політику зберігання в реєстрі з урахуванням активних посилань і посилань для відкату. Видалення старих образів є окремою операцією від публікації нового.

## Найкращі практики {#best-practices}

- Фіксуйте версії образів і записуйте дайджести з реєстру.
- Оголошуйте обмеження ресурсів і перевірки готовності для кожного робочого навантаження.
- Прив'язуйте локальні тестові порти до loopback-інтерфейсу, коли зовнішній доступ не потрібен.
- Зберігайте контекст і простір імен Kubernetes явними.
- Зберігайте попередній реліз до завершення приймальних перевірок.
- Перевіряйте збої команд і часткові результати перед повторним виконанням мутацій.

## Поширені помилки {#common-pitfalls}

Стан `unhealthy` містить підрядок `healthy`. Порівнюйте структуровані значення стану точно або використовуйте методи `status()` і `waitForReady()` fluent-сервісу. Відокремлюйте готовність застосунку від самого факту існування процесу.

## Усунення несправностей {#troubleshooting}

### Проблема: Контейнер не запускається {#issue-container-fails-to-start}

```typescript
import { $ } from '@xec-sh/core';

const container = $.docker().container('myapp-candidate');
console.log(await container.logs({ tail: 50 }));
console.log(await container.status());
```

### Проблема: Под застряг у стані Pending {#issue-pod-stuck-in-pending}

```bash
kubectl --context staging -n myapp describe pod myapp-0
kubectl --context staging -n myapp get events --sort-by=.lastTimestamp
kubectl --context staging -n myapp get pvc
```

### Проблема: Помилки завантаження образу {#issue-image-pull-errors}

```typescript
import { $ } from '@xec-sh/core';

const image = 'registry.example.com/myapp:1.2.3';
await $.docker().pull(image);
await $`kubectl --context staging -n myapp describe pod myapp-0`;
```

Перевірте події поду та налаштоване посилання на секрет завантаження образу. Не допускайте потрапляння вмісту облікових даних у діагностичне виведення.

### Проблема: Збій виявлення сервісів {#issue-service-discovery-failing}

```bash
kubectl --context staging -n myapp get services
kubectl --context staging -n myapp get endpointslices
kubectl --context staging -n myapp get networkpolicies
```

## Пов'язані посібники {#related-guides}

- [Керування серверами](./server-management.md)
- [Робота в різних середовищах](./multi-environment.md)
- [Обробка помилок](../advanced/error-handling.md)
