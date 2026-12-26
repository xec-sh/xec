---
title: "Адаптер Kubernetes"
description: "Виконання команд у подах Kubernetes через kubectl"
slug: "/uk/docs/core/execution-engine/adapters/k8s-adapter"
locale: "uk"
canonicalId: "core/execution-engine/adapters/k8s-adapter"
canonicalSha256: "e2e97aeb60183e1a"
---

# Адаптер Kubernetes {#kubernetes-adapter}

Адаптер Kubernetes дає змогу виконувати команди в наявних подах Kubernetes із прокиданням портів, доступом до логів і копіюванням файлів поверх `kubectl`.

## Огляд {#overview}

Адаптер Kubernetes (`packages/core/src/adapters/kubernetes/index.ts`) викликає `kubectl` і надає:

- **Виконання команд у поді**, включно з конкретним контейнером у багатоконтейнерному поді
- **Прокидання портів** до пода
- **Отримання та потокове читання логів**
- **Копіювання файлів** у под і з нього (через `kubectl cp`)
- **Вибір простору імен та контексту**

Він не створює, не змінює (patch) і не видаляє ресурси кластера — жодних подів, Job, ConfigMap, Secret чи Namespace. Усе тут працює з подом, який уже існує; створення пода виходить за межі адаптера так само, як адаптер SSH не розгортає хост, до якого підключається.

## Базове використання {#basic-usage}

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

`$.k8s(target)` повертає `K8sExecutionContext` із тим самим ланцюжковим API, що й будь-яка інша ціль (`.env()`, `.cd()`, `.timeout()`, `.shell()`, `.retry()`, `.with()`, `.pwd()`, `.which()`, `.transfer` тощо) — крок, написаний для цілі K8s, виконується так само, як для SSH, Docker чи локального середовища.

## Конфігурація пода {#pod-configuration}

### Робота з наявними подами {#working-with-existing-pods}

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

`KubernetesAdapterOptions` також приймає `context` (який контекст кластера використовувати — без нього застосовується поточний `kubectl config current-context`) і `kubeconfig` (шлях до конкретного файлу kubeconfig):

```typescript
const staging = $.k8s({
  pod: 'app-pod',
  namespace: 'staging',
  context: 'staging-cluster'
});
```

## Простір імен та контекст {#namespace-and-context}

Немає API для керування просторами імен (`createNamespace`, `deleteNamespace` і подібних не існує) — `namespace` у цілі лише визначає, у якому просторі імен `kubectl` шукатиме вказаний под:

```typescript
// Default namespace
const defaultNs = $.k8s({ pod: 'my-pod' });

// A specific one
const prodNs = $.k8s({ pod: 'app-pod', namespace: 'production' });
```

### Перенесення даних між подами {#moving-data-between-pods}

Окремого методу для копіювання між просторами імен немає; захопіть вивід і підставте його в наступну команду так само, як зробили б локально:

```typescript
const source = $.k8s({ pod: 'source-pod', namespace: 'dev' });
const dest = $.k8s({ pod: 'dest-pod', namespace: 'staging' });

const data = (await source`cat /data/export.json`).stdout;
await dest`cat > /data/import.json <<'XEC_EOF'
${data}
XEC_EOF`;
```

## Прокидання портів {#port-forwarding}

Прокидання портів — це метод **пода**, доступний через `.pod(name)`: `$.k8s.portForward(...)` не існує; `k8s` — це метод, а не простір імен, і прокидання портів не винесене безпосередньо на контекст:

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

`K8sPortForward` має властивості та методи `.localPort`, `.remotePort`, `.isOpen` і `.close()`. Щоб прокинути кілька портів на тому самому поді, відкрийте окреме прокидання для кожного — пакетної чи багатопортової форми немає.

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

### Потокове читання логів {#streaming-logs}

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

### Логи з кількох подів {#logs-across-several-pods}

Вбудованого виклику агрегації логів за мітками (labels) немає. Отримайте список відповідних подів напряму через `kubectl`, а потім прочитайте кожен:

```typescript
const names = (await $`kubectl get pods -n production -l app=web-server -o jsonpath='{.items[*].metadata.name}'`.text())
  .split(/\s+/);

for (const name of names) {
  const logs = await $.k8s({ namespace: 'production' }).pod(name).logs({ tail: 50 });
  console.log(`${name}:\n${logs}`);
}
```

`KubernetesAdapter.getPodFromSelector(selector, namespace?)` та `.isPodReady(pod, namespace?)` також існують і виконують версію цього сценарію для одного пода (перший збіг за селектором міток і перевірка готовності); до них можна звернутися через `($.getAdapter('kubernetes'))` із приведенням типу до `KubernetesAdapter`, однак для роботи з більш ніж одним подом простіше використати `kubectl get pods`.

## Операції з файлами {#file-operations}

```typescript
const pod = $.k8s({ namespace: 'default' }).pod('app-pod');

// Copy a file (or a directory — kubectl cp handles both) to the pod
await pod.copyTo('/local/config.yaml', '/app/config.yaml');

// Copy from the pod
await pod.copyFrom('/app/logs/error.log', '/local/logs/error.log');

// With a specific container
await pod.copyTo('/local/nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
```

Параметра стиснення немає — `copyTo`/`copyFrom` запускають `kubectl cp` саме так, як це працює в командному рядку. Це нативні виклики для пода; уніфікований крос-цільовий інтерфейс звертається до того самого `kubectl cp` через `$.k8s(pod).transfer.upload(local, remote)` і `.download(remote, local)`, які зберігають простір імен, контейнер і контекст кластера цілі. Лише URL-граматика `$.transfer.copy()` не має гілки для Kubernetes — вона обробляє локальні, SSH та Docker шляхи.

## Багатоконтейнерні поди {#multi-container-pods}

Допоміжний (sidecar) контейнер — проксі сервісної сітки на кшталт Istio, агент логування чи будь-що інше, що працює поряд з основним контейнером у тому самому поді — доступний так само, як будь-який інший контейнер: просто вкажіть його назву явно.

```typescript
// The main container
const app = $.k8s({ pod: 'app-pod', container: 'app', namespace: 'default' });
await app`npm run migrate`;

// A sidecar
const proxy = $.k8s({ pod: 'app-pod', container: 'istio-proxy', namespace: 'default' });
await proxy`curl -s localhost:15000/clusters`;
```

Окремого виклику для «переліку контейнерів у цьому поді» немає — зчитайте його напряму через `kubectl get pod`: `` await $`kubectl get pod app-pod -n default -o jsonpath='{.spec.containers[*].name}'` ``.

## Обробка помилок {#error-handling}

Збої викидають `KubernetesError` або `CommandError`; обидва успадковують `ExecutionError` і мають поле `kind`, за яким слід розгалужувати обробку замість конкретного коду помилки:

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

## Деталі реалізації {#implementation-details}

Адаптер Kubernetes реалізовано в таких файлах:
- `packages/core/src/adapters/kubernetes/index.ts` — основний адаптер, виклик `kubectl`, прокидання портів, потокове читання логів, копіювання файлів
- `packages/core/src/adapters/kubernetes/kubernetes-api.ts` — `K8sExecutionContext`/`K8sPod`, fluent-інтерфейс, показаний на цій сторінці
- `packages/core/src/adapters/kubernetes/kubernetes-utils.ts` — розбір цілей і допоміжні функції

## Див. також {#see-also}

- [Адаптер SSH](/uk/docs/core/execution-engine/adapters/ssh-adapter)
- [Адаптер Docker](/uk/docs/core/execution-engine/adapters/docker-adapter)
- [Потокова передача](/uk/docs/core/execution-engine/features/streaming)
