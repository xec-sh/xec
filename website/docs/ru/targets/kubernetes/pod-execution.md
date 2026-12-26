---
sidebar_position: 2
title: "Выполнение в подах"
description: "Выполнение команд внутри подов Kubernetes с помощью Xec"
slug: "/ru/docs/targets/kubernetes/pod-execution"
locale: "ru"
canonicalId: "targets/kubernetes/pod-execution"
canonicalSha256: "7fe9f32da19637d7"
---

# Выполнение в подах {#pod-execution}

Выполнение команд в поде происходит через `kubectl exec`. На этой странице описаны параметры, формирующие этот вызов: выбор пода, TTY/stdin, режим оболочки или raw, окружение и рабочая директория, таймауты и обработка ошибок. Основы `$.k8s(...)` см. в [Обзоре цели Kubernetes](./overview.md), а выбор конкретного контейнера — в разделе [Многоконтейнерные поды](./multi-container.md).

## Прямое выполнение в поде {#direct-pod-execution}

```typescript
import { $ } from '@xec-sh/core';

const processes = await $.k8s({
  pod: 'web-server-abc123',
  namespace: 'production',
})`ps aux`.text();

console.log(processes);
```

## Использование экземпляра пода {#using-a-pod-instance}

Если нужно выполнить несколько команд в одном и том же поде, получите дескриптор один раз:

```typescript
const pod = $.k8s({ namespace: 'default' }).pod('my-app-pod');

const hostname = await pod.exec`hostname`.text();
const processes = await pod.exec`ps aux | grep node`;

console.log(`Pod: ${hostname}`);
```

## Выбор пода по метке {#pod-selection-by-label}

Значение `pod`, начинающееся с `-l`, перед вызовом `exec` разрешается в имя подходящего пода — адаптер находит первый под, соответствующий селектору, и выполняет команду в нём, а не передаёт селектор напрямую:

```typescript
await $.k8s({
  pod: '-l app=web,env=production',
  namespace: 'production',
})`systemctl status nginx`;
```

Сопоставление по glob или регулярным выражениям для имён подов не поддерживается — значение `pod` без префикса `-l` используется как буквальное имя пода.

## TTY и Stdin {#tty-and-stdin}

```typescript
// Full interactive TTY (implies stdin)
await $.k8s({ pod: 'debug-pod', tty: true })`top -b -n 1`;

// Explicitly disable stdin (no -i passed to kubectl)
await $.k8s({ pod: 'worker-pod', stdin: false })`batch-process --config /app/config.json`;
```

`kubectl exec` получает `-i` по умолчанию, если `stdin` явно не задан как `false` — обычные команды уже запускаются с подключённым `stdin`. `tty: true` также добавляет `-t` и всегда подразумевает `-i`, независимо от параметра `stdin`.

## Пользовательские флаги kubectl {#custom-kubectl-flags}

`execFlags` добавляет необработанные аргументы к вызову `kubectl exec`:

```typescript
await $.k8s({
  pod: 'my-pod',
  execFlags: ['--request-timeout=30s'],
})`long-running-command`;
```

## Выполнение через оболочку и в режиме raw {#shell-vs-raw-execution}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
// Through a shell — interpolated values are quoted for it
await pod.exec`ps aux | grep node | wc -l`;
await pod.exec`echo $HOME`;                 // shell expands this

const userInput = 'x; rm -rf /tmp/*';
await pod.exec`echo ${userInput}`;          // safe: shell-escaped, printed literally
await pod.raw`echo ${userInput}`;           // unsafe: spliced into the command as-is
```

Оба варианта по-прежнему выполняются через оболочку внутри пода (конвейеры, `&&` и перенаправления работают в обоих случаях) — разница лишь в том, экранируются ли предварительно интерполированные значения `${}`. `exec` используется по умолчанию и безопасен для недоверенных значений; используйте `raw` только для значений, которым вы уже доверяете или которые должны интерпретироваться как синтаксис оболочки.

## Переменные окружения и рабочая директория {#environment-and-working-directory}

`namespace` и `container` задаются один раз, при вызове `$.k8s(...)` или сокращённого метода — их нельзя изменить через цепочку вызовов. `env` и `cwd` можно:

```typescript
const configured = $.k8s({ pod: 'my-pod' })
  .env({ DATABASE_URL: 'postgres://localhost:5432/mydb' })
  .cd('/app');

await configured`echo "DB: $DATABASE_URL" && pwd`;
```

Оба параметра передаются в под в виде прелюдии оболочки (`cd ... && export ... && <command>`) — они выполняются внутри пода, а не на машине, где запущен Xec.

## Таймауты и повторные попытки {#timeouts-and-retries}

```typescript
const longRunning = $.k8s({ pod: 'batch-processor' }).timeout(300_000); // ms
await longRunning`large-batch-job --input /data/large-file.csv`;

const resilient = $.k8s({ pod: 'api-pod' }).retry({
  maxRetries: 3,
  initialDelay: 1000,
});
await resilient`curl -f http://external-api/data`;
```

## Потоковый вывод {#streaming-output}

`ProcessPromise` поддерживает асинхронную построчную итерацию для любой длительной команды, включая Kubernetes:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const tail = pod.exec`tail -f /var/log/app.log`;

for await (const line of tail) {
  if (line.includes('ERROR')) console.error(line);
}
```

Выйдите из цикла и вызовите `tail.kill()`, чтобы остановить команду. Специально для логов пода (в отличие от произвольной потоковой команды) лучше использовать `pod.streamLogs()` / `pod.follow()` — см. [Потоковая передача логов](./log-streaming.md).

## Обработка ошибок {#error-handling}

```typescript
import { ExecutionError } from '@xec-sh/core';

try {
  await $.k8s({ pod: 'worker-pod' })`failing-command`;
} catch (error) {
  if (error instanceof ExecutionError && error.code === 'KUBERNETES_ERROR') {
    console.log('kubectl failed:', error.message);
    console.log('stderr:', error.details?.stderr);
  }
}
```

Используйте `.nothrow()`, чтобы получить объект результата вместо выброшенного исключения:

```typescript
const result = await $.k8s({ pod: 'test-pod' })`risky-operation`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed with code:', result.exitCode);
  console.log('Error:', result.stderr);
}
```

## Проверка готовности пода {#checking-pod-readiness}

Методы `isPodReady` и `getPodFromSelector` находятся на самом адаптере, а не в контексте пода — обращайтесь к ним через `$.getAdapter('kubernetes')`:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

if (await k8s.isPodReady('my-pod', 'default')) {
  await $.k8s({ pod: 'my-pod' })`echo ready`;
}
```
