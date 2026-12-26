---
title: "Довідник API"
description: "Повний довідник API для пакетів ядра та CLI екосистеми Xec"
slug: "/uk/docs/api"
locale: "uk"
canonicalId: "api/index"
canonicalSha256: "1abd7afa1e787d4b"
---

# Довідник API {#api-reference}

## Огляд {#overview}

Повний довідник API для екосистеми Xec, включно з основним рушієм виконання (@xec-sh/core) та пакетами CLI (@xec-sh/cli).

## Структура пакетів {#package-structure}

### @xec-sh/core {#xec-shcore}
Основний рушій виконання, який забезпечує універсальний запуск команд у різних середовищах.

- [API рушія виконання](./execution-engine.md) — основний інтерфейс виконання
- [API Process Promise](./process-promise.md) — результати виконання команд
- [Довідник типів](./types.md) — визначення типів TypeScript

### @xec-sh/ssh {#xec-shssh}
Протокол SSH, довіра до ключів хоста, з'єднання, канали, SFTP та тунелі. Core використовує цей пакет для свого SSH-адаптера; імпортуйте його безпосередньо, коли вам потрібне з'єднання або канал, а не оркестрація команд.

- [Огляд SSH](../ssh/overview.md) — володіння з'єднанням та приклади
- [Безпека](../ssh/security.md) — довіра, криптографія та обмеження
- [Порівняння з ssh2](../ssh/comparison.md) — обсяг функціональності та відмінності API

### @xec-sh/ops {#xec-shops}
Бібліотека операцій, поверх якої CLI є тонкою обгорткою — розгортання, конвеєри, робочі процеси, перевірки справності, виявлення цілей та секрети.

- [Операції](../ops/index.md) — огляд та точки входу
- [Deploy](../ops/deploy.md), [Pipeline](../ops/pipeline.md), [Workflow](../ops/workflow.md)
- [Health](../ops/health.md), [Discovery](../ops/discovery.md), [Secrets](../ops/secrets.md)

### @xec-sh/cli {#xec-shcli}
Інтерфейс командного рядка для Xec.

- [Система команд](../commands/overview.md) — огляд системи команд
- [Довідник CLI](../commands/cli-reference.md) — повний довідник CLI
- [Конфігурація](../configuration/overview.md) — керування конфігурацією

### @xec-sh/loader {#xec-shloader}
Завантаження скриптів: трансформація TypeScript, розпізнавач модулів, REPL та режим спостереження. Використовується через `xec run`; також може імпортуватися напряму.

- [Перший скрипт](../scripting/basics/first-script.md) — запуск скриптів
- [Налаштування TypeScript](../scripting/basics/typescript-setup.md) — типи для глобальних об'єктів

### @xec-sh/kit {#xec-shkit}
Інтерфейс термінала: інтерактивні запити, спінери, таблиці, індикатори прогресу та кольори. Доступний скриптам як глобальний об'єкт `kit`.

- [Kit](../kit/index.md) — компоненти та використання

### @xec-sh/testing {#xec-shtesting}
Утиліти для тестування — керування фікстурами Docker, кластери kind, допоміжні засоби SSH. Не має залежностей під час виконання; використовується лише тестовими наборами.

Див. [Архітектура](../introduction/architecture.md), щоб дізнатися, як ці пакети залежать один від одного.

## Основні експорти {#core-exports}

### Основна функція (`$`) {#main-function-}

```typescript
import { $ } from '@xec-sh/core';

// Template literal syntax
const result = await $`ls -la`;

// With target — string shorthands
const sshResult = await $.ssh('deploy@host:2222')`uptime`;
const k8sResult = await $.k8s('prod/api-pod:sidecar')`ls /app`;
const dockerResult = await $.docker('my-app')`ps aux`;

// With target — full options
const dockerResult2 = await $.docker({ container: 'my-app' })`ps aux`;
```

`$.ssh()` приймає або рядок `[user@]host[:port]`, або об'єкт параметрів (`Omit<SSHAdapterOptions, 'type'>`). `$.k8s()` приймає або рядок `[namespace/]pod[:container]`, або об'єкт параметрів (`Omit<KubernetesAdapterOptions, 'type'>`). `$.docker()` приймає рядок із назвою контейнера, об'єкт параметрів або викликається без аргументів — у такому разі повертається плинний API Docker замість рушія, прив'язаного до цілі.

### Програмне виконання {#programmatic-execution}

`$.run` та `$.raw` — це теговані шаблонні літерали. Виклик їх як звичайних функцій (`$.run('echo hello')`) відхиляється ще до виконання. Використовуйте `$.exec()` для довіреного тексту команди та об'єкт `Command` для явної передачі аргументів виконуваного файлу.

```typescript
import { $ } from '@xec-sh/core';

// Full control via a Command object
const result = await $.execute({
  command: 'npm install',
  cwd: '/project',
  timeout: 60000,
});

// Command already assembled in a variable
const cmd = 'echo hello';
await $.exec(cmd);

// Interpolated values represent arguments
const message = 'hello; this remains one argument';
await $`printf '%s\n' ${message}`;
```

### Визначення типів {#type-definitions}

```typescript
import type {
  ProcessPromise,
  ExecutionResult,
  Command,
  AdapterType,
  SSHAdapterOptions,
  DockerAdapterOptions,
  KubernetesAdapterOptions,
  CallableExecutionEngine,
  SSHExecutionContext,
  K8sExecutionContext,
  K8sPod,
  DockerOptions,
  RetryOptions,
  PipeTarget,
} from '@xec-sh/core';
```

## Короткий довідник {#quick-reference}

### Методи виконання {#execution-methods}

| Метод | Опис | Повертає |
|--------|-------------|---------|
| `` $`command` `` | Виконання через шаблонний літерал | `ProcessPromise` |
| `$.execute(command)` | Виконати об'єкт `Command` | `Promise<ExecutionResult>` |
| `$.ssh(target)` | Контекст виконання SSH (скорочений рядок або параметри) | `SSHExecutionContext` |
| `$.docker(container)` | Контекст виконання Docker (рядок із назвою контейнера або об'єкт параметрів) | `ExecutionEngine` |
| `$.docker()` | Плинний API Docker | `DockerFluentAPI` |
| `$.k8s(target?)` | Контекст виконання Kubernetes (скорочений рядок, параметри або порожній) | `K8sExecutionContext` |
| `$.local()` | Локальний контекст виконання | `ExecutionEngine` |
| `$.with(config)` | Похідний рушій з об'єднаною конфігурацією | `ExecutionEngine` |

### Методи ProcessPromise {#processpromise-methods}

| Метод | Опис | Повертає |
|--------|-------------|---------|
| `.pipe(target)` | Перенаправити вивід у команду, потік або функцію | `ProcessPromise` |
| `.nothrow()` | Не викидати помилку при ненульовому коді виходу | `ProcessPromise` |
| `.quiet()` | Приглушити вивід | `ProcessPromise` |
| `.timeout(ms, signal?)` | Встановити тайм-аут | `ProcessPromise` |
| `.signal(abortSignal)` | Прикріпити AbortSignal | `ProcessPromise` |
| `.cwd(path)` | Встановити робочий каталог | `ProcessPromise` |
| `.env(vars)` | Встановити змінні середовища | `ProcessPromise` |
| `.shell(shell)` | Обрати оболонку (рядок або булеве значення) | `ProcessPromise` |
| `.interactive()` | Успадкувати stdio для інтерактивних команд | `ProcessPromise` |
| `.stdout(stream)` / `.stderr(stream)` | Перенаправити потоки виводу | `ProcessPromise` |
| `.cache(options?)` | Кешувати результат | `ProcessPromise` |
| `.kill(signal?)` | Завершити процес | `void` |
| `.text()` | Отримати обрізаний текстовий вивід | `Promise<string>` |
| `.json()` | Розібрати вивід як JSON | `Promise<T>` |
| `.lines()` | Отримати рядки виводу | `Promise<string[]>` |
| `.buffer()` | Отримати вивід як `Buffer`, повторно закодований із тексту | `Promise<Buffer>` |

`stdin` — це властивість (`NodeJS.WritableStream`), а не метод. `ProcessPromise` також підтримує асинхронну ітерацію, передаючи рядки по мірі їх надходження, не чекаючи завершення команди: `for await (const line of $`cmd`)`. `ProcessPromise.buffer()` повторно кодує вже декодований рядок `stdout`, тому він не є безпечним для бінарного виводу; натомість викликайте `.buffer()` на об'єкті `ExecutionResult` після очікування (`(await $`cmd`).buffer()`), щоб отримати точні байти, записані командою.

### Типи параметрів адаптерів {#adapter-option-types}

```typescript
// SSH (programmatic API uses `username`; YAML target config uses `user`)
interface SSHAdapterOptions {
  type: 'ssh';
  host: string;
  username: string;
  port?: number;
  privateKey?: string | Buffer;
  passphrase?: string;
  password?: string;
  sudo?: {
    enabled: boolean;
    password?: string;
    user?: string;
    passwordMethod?: 'stdin' | 'askpass' | 'echo' | 'secure';
  };
}

// Docker
interface DockerAdapterOptions {
  type: 'docker';
  container: string;
  user?: string;
  workdir?: string;
  tty?: boolean;
  runMode?: 'exec' | 'run';
  image?: string;
  volumes?: string[];
  autoRemove?: boolean;
}

// Kubernetes
interface KubernetesAdapterOptions {
  type: 'kubernetes';
  pod: string;
  container?: string;
  namespace?: string;
  execFlags?: string[];
  tty?: boolean;
  stdin?: boolean;
}
```

### Об'єкт Command {#command-object}

`$.execute()` приймає `Command`:

```typescript
import { $, type Command } from '@xec-sh/core';

const command = {
  command: process.execPath,
  args: ['--version'],
  shell: false,
  cwd: process.cwd(),
  timeout: '10s',
  maxBuffer: 1024 * 1024,
} satisfies Command;
console.log((await $.execute(command)).stdout);
```

## Обробка помилок {#error-handling}

### Типи помилок {#error-types}

Класи помилок, які експортує `@xec-sh/core`:

```typescript
import { $ } from '@xec-sh/core';

import {
  ExecutionError,
  CommandError,
  ConnectionError,
  TimeoutError,
  AdapterError,
  DockerError,
  KubernetesError,
  RetryError,
} from '@xec-sh/core';

try {
  await $`command`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Exit code:', error.exitCode);
    console.log('Stderr:', error.stderr);
  }
}
```

### Причина збою {#why-a-failure-failed}

Кожна `ExecutionError` містить `kind` — стабільну машинозчитувану класифікацію — та прапорець `recoverable`. Розгалужуйте логіку саме за ними, а не за текстом повідомлення, який змінюється між версіями та інструментами.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

import { classifyFailure, isRecoverable, type FailureKind } from '@xec-sh/core';

try {
  await $.docker({ container: 'api' })`./migrate.sh`;
} catch (error) {
  if (error instanceof ExecutionError && error.recoverable) {
    // The daemon went away mid-flight; a fresh connection may succeed.
    console.error('Transport recovery is available:', error.kind);
    // Reconcile the migration outcome before deciding whether to run it again.
  }
}
```

`kind` приймає одне зі значень: `command-failed`, `outcome-unknown`, `timeout`, `connection-lost`, `connection-refused`, `authentication`, `not-found`, `permission-denied`, `invalid-usage`, `host-key-mismatch` або `unknown`. Лише `connection-lost` та `connection-refused` позначаються як `recoverable` — повторне надсилання відхилених облікових даних або звернення до відсутнього контейнера лише множить помилку, а ключ хоста, який більше не збігається із записаним, ніколи не повинен повторюватися автоматично, оскільки віддалена сторона може бути зловмисником.

`classifyFailure(error)` застосовує ті самі правила до будь-якого викинутого значення, включно із сирим рядком stderr від інструмента, який ви викликали самостійно.

### Патерн Result {#result-pattern}

```typescript
import { $ } from '@xec-sh/core';

// Using nothrow for Result pattern
const result = await $`command`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed:', result.stderr);
}
```

## Розширене використання {#advanced-usage}

### Повторне використання SSH-з'єднань {#ssh-connection-reuse}

SSH-адаптер автоматично об'єднує з'єднання в пул — повторні команди до того самого хоста використовують одне з'єднання. Окремого об'єкта пулу, яким потрібно керувати, немає:

```typescript
import { $ } from '@xec-sh/core';

const server = $.ssh('deploy@server.example.com');

// All of these share a pooled connection
await server`uptime`;
await server`df -h`;
await server`systemctl status app`;
```

### Потокова обробка {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';

// Stream output line by line
for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Log:', line);
}
```

### Паралельне виконання {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const targets = ['host1', 'host2', 'host3'];

const results = await Promise.all(
  targets.map(host =>
    $.ssh(host)`uptime`.nothrow()
  )
);

results.forEach((result, i) => {
  console.log(`${targets[i]}: ${result.stdout}`);
});
```

`Promise.all` запускає всі команди одночасно. `parallel()` додає обмеження конкурентності та сортує команди на `succeeded` і `failed` за кодом виходу, тож збій із `.nothrow()` потрапляє до `failed` як `ExecutionResult`, а не відхиляє весь пакет:

```typescript
import { $, parallel } from '@xec-sh/core';

const targets = ['host1', 'host2', 'host3'];
const { succeeded, failed } = await parallel(
  targets.map(host => $.ssh(host)`uptime`.nothrow()),
  { maxConcurrent: 5 }
);
```

## Пов'язана документація {#related-documentation}

- [Рушій виконання](./execution-engine.md) — докладний API рушія
- [Process Promise](./process-promise.md) — ланцюжковий API промісів
- [Типи](./types.md) — визначення TypeScript
- [Конфігурація](../configuration/overview.md) — система конфігурації
- [Команди](../commands/overview.md) — довідник команд
- [Приклади](../scripting/basics/first-script.md) — приклади використання
