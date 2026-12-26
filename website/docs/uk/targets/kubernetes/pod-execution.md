---
sidebar_position: 2
title: "Виконання в подах"
description: "Виконання команд усередині подів Kubernetes за допомогою Xec"
slug: "/uk/docs/targets/kubernetes/pod-execution"
locale: "uk"
canonicalId: "targets/kubernetes/pod-execution"
canonicalSha256: "7fe9f32da19637d7"
---

# Виконання в подах {#pod-execution}

Виконання команд у поді відбувається через `kubectl exec`. На цій сторінці розглянуто параметри, які формують цей виклик: вибір пода, TTY/stdin, оболонка проти прямого запуску, змінні середовища й робочий каталог, таймаути та обробка помилок. Основи `$.k8s(...)` див. у [Огляді цілі Kubernetes](./overview.md), а вибір конкретного контейнера — у [Багатоконтейнерних подах](./multi-container.md).

## Пряме виконання в поді {#direct-pod-execution}

```typescript
import { $ } from '@xec-sh/core';

const processes = await $.k8s({
  pod: 'web-server-abc123',
  namespace: 'production',
})`ps aux`.text();

console.log(processes);
```

## Використання екземпляра пода {#using-a-pod-instance}

Щоб виконати кілька команд в одному й тому самому поді, отримайте посилання на нього один раз:

```typescript
const pod = $.k8s({ namespace: 'default' }).pod('my-app-pod');

const hostname = await pod.exec`hostname`.text();
const processes = await pod.exec`ps aux | grep node`;

console.log(`Pod: ${hostname}`);
```

## Вибір пода за міткою {#pod-selection-by-label}

Значення `pod`, яке починається з `-l`, розв'язується у відповідну назву пода перед запуском виклику exec — адаптер знаходить перший под, що відповідає селектору, та виконує `exec` саме в ньому, а не з передачею самого селектора:

```typescript
await $.k8s({
  pod: '-l app=web,env=production',
  namespace: 'production',
})`systemctl status nginx`;
```

Зіставлення назв подів за glob-шаблонами або регулярними виразами не підтримується — значення `pod` без префікса `-l` використовується як буквальна назва пода.

## TTY і Stdin {#tty-and-stdin}

```typescript
// Full interactive TTY (implies stdin)
await $.k8s({ pod: 'debug-pod', tty: true })`top -b -n 1`;

// Explicitly disable stdin (no -i passed to kubectl)
await $.k8s({ pod: 'worker-pod', stdin: false })`batch-process --config /app/config.json`;
```

`kubectl exec` за замовчуванням отримує `-i`, якщо `stdin` явно не задано як `false` — звичайні команди вже запускаються з підключеним stdin. `tty: true` також додає `-t` і завжди передбачає `-i`, незалежно від параметра `stdin`.

## Додаткові прапорці kubectl {#custom-kubectl-flags}

`execFlags` додає сирі аргументи до виклику `kubectl exec`:

```typescript
await $.k8s({
  pod: 'my-pod',
  execFlags: ['--request-timeout=30s'],
})`long-running-command`;
```

## Виконання через оболонку та напряму {#shell-vs-raw-execution}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
// Through a shell — interpolated values are quoted for it
await pod.exec`ps aux | grep node | wc -l`;
await pod.exec`echo $HOME`;                 // shell expands this

const userInput = 'x; rm -rf /tmp/*';
await pod.exec`echo ${userInput}`;          // safe: shell-escaped, printed literally
await pod.raw`echo ${userInput}`;           // unsafe: spliced into the command as-is
```

Обидва варіанти все одно виконуються через оболонку всередині пода (конвеєри, `&&` і перенаправлення працюють в обох) — різниця лише в тому, чи екрануються попередньо інтерпольовані значення `${}`. `exec` використовується за замовчуванням і є безпечним для недовірених значень; застосовуйте `raw` лише для значень, яким ви вже довіряєте або які мають бути синтаксисом оболонки.

## Середовище та робочий каталог {#environment-and-working-directory}

`namespace` і `container` задаються один раз під час виклику `$.k8s(...)` або скороченої форми — їх не можна змінити через ланцюжок методів. Натомість `env` і `cwd` можна:

```typescript
const configured = $.k8s({ pod: 'my-pod' })
  .env({ DATABASE_URL: 'postgres://localhost:5432/mydb' })
  .cd('/app');

await configured`echo "DB: $DATABASE_URL" && pwd`;
```

Обидва потрапляють у под як преамбула оболонки (`cd ... && export ... && <command>`) — вони виконуються всередині пода, а не на машині, де запущено Xec.

## Таймаути та повторні спроби {#timeouts-and-retries}

```typescript
const longRunning = $.k8s({ pod: 'batch-processor' }).timeout(300_000); // ms
await longRunning`large-batch-job --input /data/large-file.csv`;

const resilient = $.k8s({ pod: 'api-pod' }).retry({
  maxRetries: 3,
  initialDelay: 1000,
});
await resilient`curl -f http://external-api/data`;
```

## Потоковий вивід {#streaming-output}

`ProcessPromise` підтримує асинхронне построкове ітерування для будь-якої тривалої команди, включно з Kubernetes:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const tail = pod.exec`tail -f /var/log/app.log`;

for await (const line of tail) {
  if (line.includes('ERROR')) console.error(line);
}
```

Вийдіть із циклу та викличте `tail.kill()`, щоб зупинити процес. Спеціально для журналів пода (на відміну від довільної потокової команди) краще використовувати `pod.streamLogs()` / `pod.follow()` — див. [Потокове передавання журналів](./log-streaming.md).

## Обробка помилок {#error-handling}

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

Використовуйте `.nothrow()`, щоб отримати результат замість викидання винятку:

```typescript
const result = await $.k8s({ pod: 'test-pod' })`risky-operation`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed with code:', result.exitCode);
  console.log('Error:', result.stderr);
}
```

## Перевірка готовності пода {#checking-pod-readiness}

`isPodReady` і `getPodFromSelector` розташовані в адаптері, а не в контексті пода — звертайтеся до них через `$.getAdapter('kubernetes')`:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

if (await k8s.isPodReady('my-pod', 'default')) {
  await $.k8s({ pod: 'my-pod' })`echo ready`;
}
```
