---
title: "Справочник API"
description: "Полный справочник API для пакетов ядра Xec и CLI"
slug: "/ru/docs/api"
locale: "ru"
canonicalId: "api/index"
canonicalSha256: "1abd7afa1e787d4b"
---

# Справочник API {#api-reference}

## Обзор {#overview}

Полный справочник API для экосистемы Xec, включая базовый движок выполнения (`@xec-sh/core`) и пакет CLI (`@xec-sh/cli`).

## Структура пакетов {#package-structure}

### @xec-sh/core {#xec-shcore}
Базовый движок выполнения, обеспечивающий универсальный запуск команд в различных средах.

- [API движка выполнения](./execution-engine.md) — основной интерфейс выполнения
- [API Process Promise](./process-promise.md) — результаты выполнения команд
- [Справочник типов](./types.md) — определения типов TypeScript

### @xec-sh/ssh {#xec-shssh}
Протокол SSH, доверие к ключам хостов, соединения, каналы, SFTP и туннели. Ядро использует этот пакет для своего SSH-адаптера; импортируйте его напрямую, если вам нужно соединение или канал, а не оркестрация команд.

- [Обзор SSH](../ssh/overview.md) — владение соединением и примеры
- [Безопасность](../ssh/security.md) — доверие, криптография и ограничения
- [Сравнение с ssh2](../ssh/comparison.md) — область применения и различия в API

### @xec-sh/ops {#xec-shops}
Библиотека операций, над которой CLI служит тонкой обёрткой: развёртывания, конвейеры, рабочие процессы, проверки работоспособности, обнаружение целей и секреты.

- [Операции](../ops/index.md) — обзор и точки входа
- [Развёртывание](../ops/deploy.md), [Конвейер](../ops/pipeline.md), [Рабочий процесс](../ops/workflow.md)
- [Состояние (Health)](../ops/health.md), [Обнаружение (Discovery)](../ops/discovery.md), [Секреты](../ops/secrets.md)

### @xec-sh/cli {#xec-shcli}
Интерфейс командной строки для Xec.

- [Система команд](../commands/overview.md) — обзор системы команд
- [Справочник CLI](../commands/cli-reference.md) — полный справочник CLI
- [Конфигурация](../configuration/overview.md) — управление конфигурацией

### @xec-sh/loader {#xec-shloader}
Загрузка скриптов: транспиляция TypeScript, разрешение модулей, REPL и режим отслеживания изменений (`watch`). Используется через `xec run`; также может импортироваться напрямую.

- [Первый скрипт](../scripting/basics/first-script.md) — запуск скриптов
- [Настройка TypeScript](../scripting/basics/typescript-setup.md) — типы для глобальных объектов

### @xec-sh/kit {#xec-shkit}
Терминальный UI: интерактивные запросы, спиннеры, таблицы, индикаторы прогресса и цвета. Доступен в скриптах через глобальный объект `kit`.

- [Kit](../kit/index.md) — компоненты и использование

### @xec-sh/testing {#xec-shtesting}
Утилиты для тестирования: управление фикстурами Docker, кластеры kind, вспомогательные функции SSH. Не имеет зависимостей времени выполнения; используется только в наборах тестов.

О том, как эти пакеты зависят друг от друга, см. в разделе [Архитектура](../introduction/architecture.md).

## Экспорты ядра {#core-exports}

### Основная функция (`$`) {#main-function-}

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

`$.ssh()` принимает либо строку вида `[user@]host[:port]`, либо объект параметров (`Omit<SSHAdapterOptions, 'type'>`). `$.k8s()` принимает либо строку `[namespace/]pod[:container]`, либо объект параметров (`Omit<KubernetesAdapterOptions, 'type'>`). `$.docker()` принимает строку с именем контейнера, объект параметров или вызывается вовсе без аргументов — в этом случае возвращается fluent-API Docker вместо движка, привязанного к конкретной цели.

### Программное выполнение {#programmatic-execution}

`$.run` и `$.raw` являются тегированными шаблонными функциями. Их вызов как обычных функций (`$.run('echo hello')`) отклоняется ещё до выполнения. Используйте `$.exec()` для доверенного текста команды и объект `Command` для явной передачи аргументов исполняемого файла.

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

### Определения типов {#type-definitions}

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

## Краткий справочник {#quick-reference}

### Методы выполнения {#execution-methods}

| Метод | Описание | Возвращает |
|--------|-------------|---------|
| `` $`command` `` | Выполнение через шаблонную строку | `ProcessPromise` |
| `$.execute(command)` | Выполнить объект `Command` | `Promise<ExecutionResult>` |
| `$.ssh(target)` | Контекст выполнения SSH (краткая строка или параметры) | `SSHExecutionContext` |
| `$.docker(container)` | Контекст выполнения Docker (строка имени контейнера или объект параметров) | `ExecutionEngine` |
| `$.docker()` | Fluent-API Docker | `DockerFluentAPI` |
| `$.k8s(target?)` | Контекст выполнения Kubernetes (краткая строка, параметры или пустой вызов) | `K8sExecutionContext` |
| `$.local()` | Локальный контекст выполнения | `ExecutionEngine` |
| `$.with(config)` | Производный движок с объединённой конфигурацией | `ExecutionEngine` |

### Методы ProcessPromise {#processpromise-methods}

| Метод | Описание | Возвращает |
|--------|-------------|---------|
| `.pipe(target)` | Перенаправить вывод в команду, поток или функцию | `ProcessPromise` |
| `.nothrow()` | Не выбрасывать исключение при ненулевом коде завершения | `ProcessPromise` |
| `.quiet()` | Подавить вывод | `ProcessPromise` |
| `.timeout(ms, signal?)` | Задать тайм-аут | `ProcessPromise` |
| `.signal(abortSignal)` | Привязать `AbortSignal` | `ProcessPromise` |
| `.cwd(path)` | Задать рабочую директорию | `ProcessPromise` |
| `.env(vars)` | Задать переменные окружения | `ProcessPromise` |
| `.shell(shell)` | Выбрать оболочку (строка или булево значение) | `ProcessPromise` |
| `.interactive()` | Наследовать stdio для интерактивных команд | `ProcessPromise` |
| `.stdout(stream)` / `.stderr(stream)` | Перенаправить потоки вывода | `ProcessPromise` |
| `.cache(options?)` | Кэшировать результат | `ProcessPromise` |
| `.kill(signal?)` | Завершить процесс | `void` |
| `.text()` | Получить очищенный от лишних пробелов текст вывода | `Promise<string>` |
| `.json()` | Разобрать вывод как JSON | `Promise<T>` |
| `.lines()` | Получить строки вывода | `Promise<string[]>` |
| `.buffer()` | Получить вывод как `Buffer`, повторно закодированный из текста | `Promise<Buffer>` |

`stdin` — это свойство (`NodeJS.WritableStream`), а не метод. Кроме того, `ProcessPromise` поддерживает асинхронную итерацию, отдавая строки по мере их поступления, а не ожидая завершения команды: `for await (const line of $`cmd`)`. Метод `ProcessPromise.buffer()` повторно кодирует уже декодированную строку `stdout`, поэтому он не подходит для двоичных данных; чтобы получить точные байты, записанные командой, вызывайте `.buffer()` у результата `ExecutionResult` после `await` (`(await $`cmd`).buffer()`).

### Типы параметров адаптеров {#adapter-option-types}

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

### Объект Command {#command-object}

`$.execute()` принимает объект `Command`:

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

## Обработка ошибок {#error-handling}

### Типы ошибок {#error-types}

Классы ошибок, экспортируемые из `@xec-sh/core`:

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

### Причина сбоя {#why-a-failure-failed}

Каждый экземпляр `ExecutionError` содержит поле `kind` — стабильную машиночитаемую классификацию — и флаг `recoverable`. Выстраивайте ветвление логики именно на них, а не на тексте сообщения, который может меняться между версиями и инструментами.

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

Значение `kind` может быть одним из следующих: `command-failed`, `outcome-unknown`, `timeout`, `connection-lost`, `connection-refused`, `authentication`, `not-found`, `permission-denied`, `invalid-usage`, `host-key-mismatch` или `unknown`. Повторяемыми (`recoverable`) считаются только `connection-lost` и `connection-refused` — повторная отправка отклонённых учётных данных или обращение к отсутствующему контейнеру лишь умножают ошибку, а несовпадающий с сохранённым ключ хоста ни в коем случае нельзя повторять автоматически, так как удалённый узел может оказаться подменённым.

`classifyFailure(error)` применяет те же правила к любому выброшенному значению, включая необработанную строку stderr от инструмента, который вы вызвали самостоятельно.

### Паттерн Result {#result-pattern}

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

## Расширенное использование {#advanced-usage}

### Повторное использование SSH-соединений {#ssh-connection-reuse}

SSH-адаптер автоматически объединяет соединения в пул — повторные команды к одному и тому же хосту переиспользуют одно соединение. Отдельный объект пула для управления не требуется:

```typescript
import { $ } from '@xec-sh/core';

const server = $.ssh('deploy@server.example.com');

// All of these share a pooled connection
await server`uptime`;
await server`df -h`;
await server`systemctl status app`;
```

### Потоковая обработка {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';

// Stream output line by line
for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Log:', line);
}
```

### Параллельное выполнение {#parallel-execution}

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

`Promise.all` запускает все команды одновременно. Функция `parallel()` добавляет ограничение на количество одновременных задач и сортирует команды по массивам `succeeded` и `failed` на основе кода завершения, так что сбой команды с `.nothrow()` попадает в `failed` как `ExecutionResult`, а не отклоняет весь пакет целиком:

```typescript
import { $, parallel } from '@xec-sh/core';

const targets = ['host1', 'host2', 'host3'];
const { succeeded, failed } = await parallel(
  targets.map(host => $.ssh(host)`uptime`.nothrow()),
  { maxConcurrent: 5 }
);
```

## Связанная документация {#related-documentation}

- [Движок выполнения](./execution-engine.md) — подробный API движка
- [Process Promise](./process-promise.md) — API цепочек промисов
- [Типы](./types.md) — определения типов TypeScript
- [Конфигурация](../configuration/overview.md) — система конфигурации
- [Команды](../commands/overview.md) — справочник команд
- [Примеры](../scripting/basics/first-script.md) — примеры использования
