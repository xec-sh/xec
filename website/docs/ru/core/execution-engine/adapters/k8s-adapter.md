---
title: "Адаптер Kubernetes"
description: "Выполнение команд в подах Kubernetes через kubectl"
slug: "/ru/docs/core/execution-engine/adapters/k8s-adapter"
locale: "ru"
canonicalId: "core/execution-engine/adapters/k8s-adapter"
canonicalSha256: "e2e97aeb60183e1a"
---

# Адаптер Kubernetes {#kubernetes-adapter}

Адаптер Kubernetes позволяет выполнять команды внутри существующих подов Kubernetes, а также предоставляет проброс портов, доступ к логам и копирование файлов поверх `kubectl`.

## Обзор {#overview}

Адаптер Kubernetes (`packages/core/src/adapters/kubernetes/index.ts`) вызывает `kubectl` и обеспечивает:

- **Выполнение команд в поде**, включая выбор конкретного контейнера в многоконтейнерном поде
- **Проброс портов** к поду
- **Получение и потоковое чтение логов**
- **Копирование файлов** в под и из него (через `kubectl cp`)
- **Выбор пространства имён и контекста**

Адаптер не создаёт, не изменяет и не удаляет ресурсы кластера — ни поды, ни Job, ни ConfigMap, ни Secret, ни Namespace. Все операции работают только с уже существующим подом; создание подов выходит за рамки его задач — точно так же, как SSH-адаптер не подготавливает хост, к которому подключается.

## Базовое использование {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Execute in an existing pod — string shorthand or options object
const pod = $.k8s('production/my-app-7d9f8c6b5-x2vjm');
// same as: $.k8s({ pod: 'my-app-7d9f8c6b5-x2vjm', namespace: 'production' })

const files = await pod`ls -la /app`.text();
console.log(files);

// Execute in a specific container of a multi-container pod
const container = $.k8s({
  pod: 'multi-container-pod',
  container: 'app',
  namespace: 'default'
});

await container`cat /etc/config/app.yaml`;
```

Вызов `$.k8s(target)` возвращает объект `K8sExecutionContext` с тем же цепочечным API, что и у любого другого целевого адаптера (`.env()`, `.cd()`, `.timeout()`, `.shell()`, `.retry()`, `.with()`, `.pwd()`, `.which()`, `.transfer` и т. д.) — шаг, написанный для цели Kubernetes, выполняется так же, как для SSH, Docker или локальной среды.

## Настройка пода {#pod-configuration}

### Работа с существующими подами {#working-with-existing-pods}

```typescript
// Connect to a running pod
const existing = $.k8s({
  pod: 'web-server-abc123',
  namespace: 'production'
});

// Execute commands
await existing`ps aux`;
for await (const line of existing`tail -f /var/log/app.log`) {
  console.log(line);
}

// A specific container
const sidecar = $.k8s({
  pod: 'app-pod',
  container: 'logging-agent',
  namespace: 'monitoring'
});
```

`KubernetesAdapterOptions` также принимает `context` (какой контекст кластера использовать — если он не задан, применяется текущий `kubectl config current-context`) и `kubeconfig` (путь к конкретному файлу kubeconfig):

```typescript
const staging = $.k8s({
  pod: 'app-pod',
  namespace: 'staging',
  context: 'staging-cluster'
});
```

## Пространство имён и контекст {#namespace-and-context}

API для управления пространствами имён отсутствует (методов `createNamespace`, `deleteNamespace` и подобных нет) — параметр `namespace` у цели лишь определяет, в каком пространстве имён `kubectl` будет искать указанный под:

```typescript
// Default namespace
const defaultNs = $.k8s({ pod: 'my-pod' });

// A specific one
const prodNs = $.k8s({ pod: 'app-pod', namespace: 'production' });
```

### Передача данных между подами {#moving-data-between-pods}

Специального метода для копирования между пространствами имён нет; считывайте вывод одной команды и передавайте его в следующую так же, как при локальном выполнении:

```typescript
const source = $.k8s({ pod: 'source-pod', namespace: 'dev' });
const dest = $.k8s({ pod: 'dest-pod', namespace: 'staging' });

const data = (await source`cat /data/export.json`).stdout;
await dest`cat > /data/import.json <<'XEC_EOF'
${data}
XEC_EOF`;
```

## Проброс портов {#port-forwarding}

Проброс портов — это метод **пода**, доступный через `.pod(name)`: метода `$.k8s.portForward(...)` не существует, так как `k8s` является методом, а не пространством имён, и проброс не вынесен непосредственно на уровень контекста:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-service-7d9f8c6b5-x2vjm');

// Forward a fixed local port to a pod port
const forward = await pod.portForward(8080, 80);

// Access the pod locally
const response = await fetch('http://localhost:8080');

// Close forwarding
await forward.close();
```

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'data', context: 'development' }).pod('database-pod');
const forward = await pod.portForwardDynamic(5432);
try {
  await $`psql -h 127.0.0.1 -p ${forward.localPort} -U app -d app -c 'SELECT 1'`;
} finally {
  await forward.close();
}
```

Объект `K8sPortForward` предоставляет свойства `.localPort`, `.remotePort`, `.isOpen` и метод `.close()`. Чтобы пробросить несколько портов одного пода, откройте несколько пробросов — пакетного или многопортового варианта вызова нет.

## Логи {#logs}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('app-pod');

// One-shot retrieval
const logs = await pod.logs({ tail: 100, timestamps: true });

// A specific container's logs
const nginxLogs = await pod.logs({ container: 'nginx' });

// The previous instance of a crashed/restarted container
const crashLogs = await pod.logs({ previous: true, container: 'app' });
```

### Потоковое чтение логов {#streaming-logs}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'production', context: 'production' }).pod('worker-0');
const stream = await pod.follow(line => { process.stdout.write(line); }, {
  container: 'app', tail: 100, timeout: 60_000,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

### Логи нескольких подов {#logs-across-several-pods}

Встроенного вызова для агрегации логов по меткам нет. Получите список подходящих подов через `kubectl` напрямую, а затем прочитайте логи каждого из них:

```typescript
const names = (await $`kubectl get pods -n production -l app=web-server -o jsonpath='{.items[*].metadata.name}'`.text())
  .split(/\s+/);

for (const name of names) {
  const logs = await $.k8s({ namespace: 'production' }).pod(name).logs({ tail: 50 });
  console.log(`${name}:\n${logs}`);
}
```

Также доступны методы `KubernetesAdapter.getPodFromSelector(selector, namespace?)` и `.isPodReady(pod, namespace?)`, реализующие одноподовый вариант такой проверки (первое совпадение по селектору меток и проверка готовности); к ним можно обратиться через `($.getAdapter('kubernetes'))` с приведением к типу `KubernetesAdapter`, однако при работе более чем с одним подом проще использовать `kubectl get pods`.

## Операции с файлами {#file-operations}

```typescript
const pod = $.k8s({ namespace: 'default' }).pod('app-pod');

// Copy a file (or a directory — kubectl cp handles both) to the pod
await pod.copyTo('/local/config.yaml', '/app/config.yaml');

// Copy from the pod
await pod.copyFrom('/app/logs/error.log', '/local/logs/error.log');

// With a specific container
await pod.copyTo('/local/nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
```

Параметра сжатия нет — методы `copyTo` и `copyFrom` запускают `kubectl cp` ровно так же, как он работает в командной строке. Это нативные методы уровня пода; единый кросс-целевой интерфейс вызывает тот же `kubectl cp` через `$.k8s(pod).transfer.upload(local, remote)` и `.download(remote, local)`, сохраняя пространство имён, контейнер и контекст кластера цели. Только URL-синтаксис `$.transfer.copy()` не имеет варианта для Kubernetes — он поддерживает только локальные пути, SSH и Docker.

## Многоконтейнерные поды {#multi-container-pods}

Доступ к sidecar-контейнеру — прокси сервисной сетки вроде Istio, агенту сбора логов или любому другому контейнеру, работающему рядом с основным в одном поде, — выполняется так же, как к любому контейнеру: укажите его имя явно.

```typescript
// The main container
const app = $.k8s({ pod: 'app-pod', container: 'app', namespace: 'default' });
await app`npm run migrate`;

// A sidecar
const proxy = $.k8s({ pod: 'app-pod', container: 'istio-proxy', namespace: 'default' });
await proxy`curl -s localhost:15000/clusters`;
```

Специального метода для получения списка контейнеров в поде нет — прочитайте его напрямую через `kubectl get pod`: `` await $`kubectl get pod app-pod -n default -o jsonpath='{.spec.containers[*].name}'` ``.

## Обработка ошибок {#error-handling}

При сбоях выбрасывается `KubernetesError` или `CommandError`; оба класса наследуются от `ExecutionError` и содержат поле `kind`, по которому удобно ветвить обработку вместо проверки конкретного кода ошибки:

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const pod = $.k8s({ pod: 'app-pod', namespace: 'default' });

try {
  await pod`command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    if (error.kind === 'not-found') {
      console.error('Pod or container does not exist');
    } else if (error.kind === 'connection-refused' || error.kind === 'connection-lost') {
      console.error('Cluster unreachable — check kubeconfig and context');
    }
  }
}
```

## Детали реализации {#implementation-details}

Адаптер Kubernetes реализован в следующих файлах:
- `packages/core/src/adapters/kubernetes/index.ts` — основной адаптер, вызов `kubectl`, проброс портов, потоковое чтение логов, копирование файлов
- `packages/core/src/adapters/kubernetes/kubernetes-api.ts` — классы `K8sExecutionContext` и `K8sPod`, формирующие цепочечный API, описанный на этой странице
- `packages/core/src/adapters/kubernetes/kubernetes-utils.ts` — разбор целевых параметров и вспомогательные функции

## См. также {#see-also}

- [Адаптер SSH](/ru/docs/core/execution-engine/adapters/ssh-adapter)
- [Адаптер Docker](/ru/docs/core/execution-engine/adapters/docker-adapter)
- [Потоковая передача данных](/ru/docs/core/execution-engine/features/streaming)
