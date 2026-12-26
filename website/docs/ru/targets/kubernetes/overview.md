---
sidebar_position: 1
title: "Обзор целевой среды Kubernetes"
description: "Выполнение команд внутри подов Kubernetes через kubectl exec с указанием пода, пространства имён, контейнера и мультикластерного контекста"
slug: "/ru/docs/targets/kubernetes/overview"
locale: "ru"
canonicalId: "targets/kubernetes/overview"
canonicalSha256: "7c3f7ed6c488b883"
---

# Обзор целевой среды Kubernetes {#kubernetes-target-overview}

## Обзор {#overview}

Целевые среды Kubernetes выполняют команды внутри подов путём вызова `kubectl exec`. Xec не обращается к Kubernetes API напрямую — он управляет бинарным файлом `kubectl` точно так же, как это делаете вы в терминале. Адаптер расположен в `packages/core/src/adapters/kubernetes/`.

## Предварительные требования {#prerequisites}

```bash
kubectl version --client
kubectl cluster-info
kubectl config current-context
```

Адаптер ищет `kubectl` в стандартных путях установки (Homebrew, Docker Desktop, типовые каталоги Linux) и при отсутствии там обращается к `kubectl` из `PATH`. Если ваш бинарный файл находится в другом месте, задайте `kubectlPath` явно.

## Базовое выполнение {#basic-execution}

```typescript
import { $ } from '@xec-sh/core';

// Shorthand: [namespace/]pod[:container]
await $.k8s('api-pod')`ls -la /app`;
await $.k8s('prod/api-7d9f')`hostname`;
await $.k8s('prod/api-7d9f:sidecar')`ps aux`;

// Object form — the only form that accepts every option
await $.k8s({ pod: 'api-pod', namespace: 'production', container: 'app' })`npm test`;
```

Вызов `$.k8s(target)` принимает ровно один аргумент — либо сокращённую строку, либо объект параметров; сочетать их нельзя. Цепочечного метода `.container(...)` для последующего доопределения нет — указывайте контейнер в исходном вызове или через суффикс `:container` в сокращённой строке.

## Цепочки вызовов {#chaining}

`$.k8s(...)` возвращает контекст, который можно уточнить перед выполнением команд:

```typescript
const app = $.k8s({ pod: 'api-pod' })
  .cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30000)                              // milliseconds; duration strings such as '30s' also work
  .retry({ maxRetries: 3, initialDelay: 1000 });

await app`npm test`;
```

Каждый вызов возвращает новый контекст без изменения текущего, поэтому композиция работает так же, как и у других адаптеров. Метод `.env(...)` объединяет переменные с уже заданными, а остальные методы заменяют соответствующие настройки.

## API работы с подом {#the-pod-api}

Метод `.pod(name)` возвращает дескриптор, привязанный к конкретному поду в пространстве имён, уже заданном в контексте, с возможностями шире обычного `exec`:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');

await pod.exec`hostname`;                // through a shell, interpolated values quoted
await pod.raw`echo "no escaping here"`;  // values interpolated literally

await pod.logs({ tail: 100 });
await pod.portForward(8080, 80);
await pod.copyTo('./config.json', '/app/config.json');
```

Оба метода `pod.exec` и `pod.raw` возвращают тот же `ProcessPromise`, что и любая команда Xec — работают `.nothrow()`, `.timeout()`, построчный перебор через `for await` и `.pipe()`. Подробнее о выборе контейнера см. в разделах [Выполнение в подах](./pod-execution.md) и [Многоконтейнерные поды](./multi-container.md), а о каждой из возможностей — в [Потоковом чтении логов](./log-streaming.md), [Пробросе портов](./port-forwarding.md) и [Операциях с файлами](./file-operations.md).

## Кластер и контекст {#cluster-and-context}

Каждый вызов может указывать собственный кластер:

```typescript
await $.k8s({ pod: 'api', context: 'production-cluster', kubeconfig: '/etc/kubernetes/production.yaml' })`whoami`;
```

Без указания `context` цель выполняется в том контексте, на который в данный момент указывает `kubectl config current-context` на запускающей машине — задавайте его явно для любых операций, которые обязаны попасть в конкретный кластер независимо от локального состояния `kubectl` у оператора.

Чтобы задать общие значения по умолчанию для всех вызовов `$.k8s(...)` вместо их повторения, настройте адаптер заранее один раз:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    kubernetes: {
      context: 'production-cluster',
      kubeconfig: '/etc/kubernetes/production.yaml',
      namespace: 'production',
      kubectlPath: '/usr/local/bin/kubectl',
      kubectlTimeout: 30000,
    },
  },
});
```

Значения, переданные в конкретный вызов `$.k8s(...)`, переопределяют эти настройки по умолчанию.

## Низкоуровневый доступ к адаптеру {#low-level-adapter-access}

Для задач, выходящих за пределы API пода — проверки готовности пода, разрешения селектора меток или запуска произвольной команды `kubectl`, — обращайтесь к адаптеру напрямую:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

await k8s.isPodReady('api-pod', 'production');
const pod = await k8s.getPodFromSelector('app=web', 'production');
const { stdout } = await k8s.executeKubectl(['get', 'pods', '-o', 'name'], {
  context: 'production-cluster', throwOnNonZeroExit: true,
  timeout: 10_000, maxBuffer: 1024 * 1024,
});
```

Конструктор `new KubernetesAdapter(config)` создаёт отдельный экземпляр вне движка с той же структурой конфигурации, что и `configure()` выше. Он не управляется через `$`, поэтому после завершения работы вызовите его собственный метод `.dispose()`.

## Обработка ошибок {#error-handling}

По умолчанию `executeKubectl` при обычном ненулевом коде возврата возвращает `{ stdout, stderr, exitCode }`. Передайте `throwOnNonZeroExit: true`, чтобы в этом случае выбрасывалось исключение. Сбой запуска процесса, превышение лимита вывода, таймаут или отмена по-прежнему отклоняют промис и никогда не преобразуются в успешный пустой результат. Таймауты и отмена дожидаются завершения очистки принадлежащего операции процесса.

При отклонённом вызове `kubectl` используется `ExecutionError` с `code: 'KUBERNETES_ERROR'` — поля `stdout` и `stderr` находятся в `.details`, а не непосредственно в объекте ошибки:

```typescript
import { ExecutionError } from '@xec-sh/core';

try {
  await $.k8s('worker-pod')`failing-command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    console.error(error.code, error.details?.stderr);
  }
}

// Or without throwing
const result = await $.k8s('worker-pod')`risky-operation`.nothrow();
if (!result.ok) {
  console.error(result.exitCode, result.stderr);
}
```

## См. также {#related}

- [Выполнение в подах](./pod-execution.md)
- [Многоконтейнерные поды](./multi-container.md)
- [Проброс портов](./port-forwarding.md)
- [Потоковое чтение логов](./log-streaming.md)
- [Операции с файлами](./file-operations.md)
- [Цели Kubernetes в `.xec/config.yaml`](../../configuration/targets/kubernetes-targets.md)
- [`xec in` — выполнение команд в подах из CLI](../../commands/built-in/in.md)
