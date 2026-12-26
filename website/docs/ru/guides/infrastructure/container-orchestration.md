---
sidebar_position: 2
title: "Оркестрация контейнеров"
description: "Управление сервисами Docker и рабочими нагрузками Kubernetes через Xec"
slug: "/ru/docs/guides/infrastructure/container-orchestration"
locale: "ru"
canonicalId: "guides/infrastructure/container-orchestration"
canonicalSha256: "8d6935488d524f93"
---

# Оркестрация контейнеров {#container-orchestration}

## Проблема {#problem}

Развёртывание контейнеров объединяет выбор артефакта, управление жизненным
циклом сервиса и проверку готовности приложения. Xec предоставляет общие API
для команд и сервисов Docker, чтобы скрипты могли выполнять эти операции явно
и проверять их результаты.

## Предварительные требования {#prerequisites}

- Xec CLI и его публичные пакеты
- Запущенный демон Docker для примеров с Docker
- Утилита `kubectl` и авторизованный `kubeconfig` для примеров с Kubernetes
- Образы приложений, манифесты и проверки работоспособности, соответствующие
  примерам

## Решение {#solution}

### Шаг 1: Управление контейнерами Docker {#step-1-docker-container-management}

Объявите кандидата с помощью публичного текучего (fluent) API. Задайте ему
уникальное имя и проверку работоспособности приложения перед запуском. В этом
примере предполагается, что образ обслуживает HTTP на порту 3000 и включает
Node.js с поддержкой `fetch`.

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

Сохраняйте активный сервис до тех пор, пока кандидат не пройдёт проверку
готовности и не завершится объявленное переключение трафика. Используйте
`$.docker().container(name)` для инспекции или управления существующим
сервисом через тот же интерфейс жизненного цикла.

### Шаг 2: Рабочие процессы Docker Compose {#step-2-docker-compose-workflows}

Файл Compose определяет зависимости сервисов, тома и проверки
работоспособности. Последовательно используйте одно и то же имя проекта при
сборке, запуске, выполнении команд и просмотре логов.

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

Команда проверки готовности тестирует сам сервис. Наличие имени в выводе
`compose ps` не доказывает ни готовности, ни развёртывания нужной версии
приложения. Для blue-green развёртывания выделите каждой стороне собственный
проект Compose, проверьте кандидата и переключите трафик через настроенный
маршрутизатор приложения.

### Шаг 3: Развёртывания в Kubernetes {#step-3-kubernetes-deployments}

Выполняйте операции в кластере через общий движок команд с явным указанием
контекста и пространства имён. Метод `$.k8s()` предоставляет выполнение команд
в подах, передачу файлов, просмотр логов и проброс портов.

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

Проверки готовности (readiness) и активности (liveness) должны быть описаны в
версионируемом манифесте. Выкатка также должна пройти приёмочные проверки
приложения до вывода предыдущей версии из эксплуатации.

### Шаг 4: Гибридная оркестрация {#step-4-hybrid-orchestration}

Общая проверка может работать как с локальными целями Docker, так и с
Kubernetes. Сохраняйте идентификатор цели в результате, чтобы оператор мог
быстро найти сбойную нагрузку.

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

Используйте задачи Xec для окружающего графа сборки и хуки развёртывания для
активации и отката на уровне приложения. [Задачи](../../configuration/tasks/overview.md),
[Операции развёртывания](../../ops/deploy.md)

### Шаг 5: Управление реестром контейнеров {#step-5-container-registry-management}

Передавайте ограниченные по правам учётные данные реестра через стандартный
ввод. Проверяйте образ перед публикацией и сохраняйте его дайджест вместе с
записью о релизе.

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

Настраивайте политику хранения в реестре с учётом активных версий и ссылок
для отката. Удаление устаревших образов — это отдельная операция, не
связанная с публикацией нового образа.

## Лучшие практики {#best-practices}

- Фиксируйте версии образов и сохраняйте дайджесты из реестра.
- Объявляйте ограничения ресурсов и проверки готовности для каждой рабочей
  нагрузки.
- Привязывайте локальные тестовые порты к loopback-интерфейсу, если внешний
  доступ не требуется.
- Указывайте контекст и пространство имён Kubernetes явно.
- Сохраняйте предыдущий релиз до завершения приёмочных проверок.
- Проверяйте сбои команд и частичные результаты перед повторной попыткой
  мутаций.

## Типичные ошибки {#common-pitfalls}

Состояние `unhealthy` содержит подстроку `healthy`. Сравнивайте
структурированные значения состояния точно или используйте методы `status()` и
`waitForReady()` текучего сервиса. Отделяйте проверку готовности приложения от
факта существования процесса.

## Устранение неполадок {#troubleshooting}

### Проблема: Контейнер не запускается {#issue-container-fails-to-start}

```typescript
import { $ } from '@xec-sh/core';

const container = $.docker().container('myapp-candidate');
console.log(await container.logs({ tail: 50 }));
console.log(await container.status());
```

### Проблема: Под застрял в состоянии Pending {#issue-pod-stuck-in-pending}

```bash
kubectl --context staging -n myapp describe pod myapp-0
kubectl --context staging -n myapp get events --sort-by=.lastTimestamp
kubectl --context staging -n myapp get pvc
```

### Проблема: Ошибки загрузки образа {#issue-image-pull-errors}

```typescript
import { $ } from '@xec-sh/core';

const image = 'registry.example.com/myapp:1.2.3';
await $.docker().pull(image);
await $`kubectl --context staging -n myapp describe pod myapp-0`;
```

Проверьте события пода и настроенную ссылку на секрет `imagePullSecret`. Не
допускайте попадания содержимого учётных данных в диагностический вывод.

### Проблема: Сбой обнаружения сервисов {#issue-service-discovery-failing}

```bash
kubectl --context staging -n myapp get services
kubectl --context staging -n myapp get endpointslices
kubectl --context staging -n myapp get networkpolicies
```

## Связанные руководства {#related-guides}

- [Управление серверами](./server-management.md)
- [Работа в нескольких окружениях](./multi-environment.md)
- [Обработка ошибок](../advanced/error-handling.md)
