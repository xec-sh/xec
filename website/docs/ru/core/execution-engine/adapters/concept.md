---
sidebar_label: "Концепция"
title: "Концепция адаптеров"
description: "Единый контракт выполнения, жизненного цикла и результатов во всех средах Xec"
slug: "/ru/docs/core/execution-engine/adapters/concept"
locale: "ru"
canonicalId: "core/execution-engine/adapters/concept"
canonicalSha256: "087d05bf81a3238c"
---

# Концепция адаптеров {#adapter-concept}

Адаптер связывает движок выполнения с целевой средой. Команды сохраняют
единый контракт результата, отмены и диагностики, в то время как каждый
адаптер отвечает за транспорт и жизненный цикл процессов, необходимые для
его цели.

## Архитектура системы адаптеров {#adapter-system-architecture}

```mermaid
flowchart TD
    Engine["ExecutionEngine"] --> Base["Shared adapter contract"]
    Base --> Local["Local processes"]
    Base --> SSH["SSH sessions"]
    Base --> Docker["Docker workloads"]
    Base --> Kubernetes["Kubernetes workloads"]
```

## Базовый класс адаптера {#base-adapter-class}

`BaseAdapter` — это внутренняя реализация, общая для всех конкретных
адаптеров. Она объединяет настройки команды по умолчанию, создаёт объекты
результата, маскирует диагностические данные и обеспечивает работу с потоками.
Публичный пакет экспортирует движок и классы конкретных адаптеров. Для
обычного выполнения команд настраивайте движок.

### Конфигурация адаптера {#adapter-configuration}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  defaultTimeout: '30s',
  defaultCwd: process.cwd(),
  maxBuffer: 4 * 1024 * 1024,
});
const run = createCallableEngine(engine);
try {
  console.log(await run`node --version`.text());
} finally {
  await engine.dispose();
}
```

## Жизненный цикл выполнения {#execution-lifecycle}

### 1. Выбор адаптера {#1-adapter-selection}

Выберите среду с помощью API целевого окружения или типизированных параметров
адаптера в команде. Обычная команда `$` использует локальный адаптер.

```typescript
import { $ } from '@xec-sh/core';

await $.ssh({ host: 'server', username: 'deploy' })`uname -s`;
await $.with({
  adapter: 'docker',
  adapterOptions: { type: 'docker', container: 'app' },
})`uname -s`;
await $`node --version`;
```

### 2. Подготовка команды {#2-command-preparation}

Параметры конкретной команды переопределяют значения по умолчанию. Методы
конфигурации возвращают целевой контекст с запрошенными настройками и
сохраняют общие ресурсы адаптера.

```typescript
import { $ } from '@xec-sh/core';

const build = $.cd(process.cwd()).env({ NODE_ENV: 'production' }).timeout('5m');
await build`npm run build`;
```

### 3. Выполнение {#3-execution}

Движок вызывает выбранный адаптер, передавая ему команду, аргументы и
параметры выполнения. Для локального исполняемого файла `shell: false`
сохраняет аргументы как отдельные значения.

```typescript
import { $ } from '@xec-sh/core';

const result = await $.exec(process.execPath, {
  args: ['--version'],
  shell: false,
  timeout: '5s',
});
console.log(result.text());
```

### 4. Обработка результата {#4-result-processing}

Каждая завершённая команда возвращает `ExecutionResult`. Его свойство `ok`
учитывает как код возврата, так и сигнал завершения.

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

function summarize(result: ExecutionResult) {
  return { ok: result.ok, exitCode: result.exitCode, signal: result.signal, duration: result.duration };
}
console.log(summarize(await $`node --version`));
```

## Типы адаптеров {#adapter-types}

### LocalAdapter {#localadapter}

Локальный адаптер управляет процессом операционной системы и его стандартными
потоками ввода-вывода.

```typescript
import { $ } from '@xec-sh/core';
await $.local()`node --version`;
```

### SSHAdapter {#sshadapter}

SSH-цели поддерживают переиспользование соединений, проверку подлинности
хостов, передачу файлов и туннели. Приложению следует привязывать учётные
данные и политику проверки хоста к настроенной цели.

```typescript
import { $ } from '@xec-sh/core';
const remote = $.ssh({ host: 'server.example.com', username: 'deploy', hostKeyChecking: 'strict' });
await remote`uname -s`;
```

### DockerAdapter {#dockeradapter}

Контейнерная цель выполняет команды внутри существующего контейнера. Fluent
API для Docker также предоставляет операции управления жизненным циклом
сервисов и сборки образов.

```typescript
import { $ } from '@xec-sh/core';
await $.docker('app')`node --version`;
console.log(await $.docker().container('app').status());
```

### KubernetesAdapter {#kubernetesadapter}

Фиксируйте контекст кластера и пространство имён вместе с подом. Операции с
подом используют эту цель совместно для выполнения команд, чтения логов,
копирования файлов и проброса портов.

```typescript
import { $ } from '@xec-sh/core';
const target = $.k8s({ pod: 'app-0', namespace: 'staging', context: 'staging' });
await target`node --version`;
console.log(await target.pod('app-0').logs({ tail: 20 }));
```

### Удалённый Docker (через композицию с SSH) {#remote-docker-via-ssh-composition}

Выполняйте команды Docker на удалённом хосте через его SSH-цель.

```typescript
import { $ } from '@xec-sh/core';
const remote = $.ssh('deploy@server.example.com');
await remote`docker exec app node --version`;
```

## Общие возможности адаптеров {#common-adapter-capabilities}

### Потоковая обработка {#stream-processing}

Прикрепляйте колбэки вывода до запуска команды. Промис остаётся доступным
для `await` и сохраняет итоговый результат выполнения.

```typescript
import { $ } from '@xec-sh/core';
await $`npm run build`.stdout(chunk => { process.stdout.write(chunk); });
```

### Маскирование конфиденциальных данных {#sensitive-data-masking}

Регистрируйте учётные данные, которые могут появиться в неразмеченном выводе.
Общая граница использует зарегистрированные значения и распознанные шаблоны
учётных данных при формировании диагностики.

```typescript
import { registerSecret } from '@xec-sh/core';
const secret = process.env.SERVICE_TOKEN;
if (!secret || !registerSecret(secret)) throw new Error('A valid SERVICE_TOKEN is required');
```

### Обработка таймаутов {#timeout-handling}

Адаптер отвечает за дедлайн команды, её отмену и отчёт о завершении процесса.

```typescript
import { $, ExecutionError } from '@xec-sh/core';
try {
  await $`npm test`.timeout('5m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### События адаптеров {#adapter-events}

Подписывайтесь на типизированные события движка.

```typescript
import { $ } from '@xec-sh/core';
$.on('command:complete', event => {
  console.log(event.adapter, event.exitCode, event.duration);
});
$.on('ssh:disconnect', event => {
  console.error(event.host, event.reason);
});
await $`node --version`;
```

## Создание собственного адаптера {#creating-your-own-adapter}

Публичный метод `registerAdapter` принимает контракт адаптера движка.
Класс `BaseAdapter` пока остаётся внутренним, поэтому сторонним реализациям
потребуется публичный контракт расширения, прежде чем они смогут наследовать
его защищённое поведение. Для цели с клиентом командной строки используйте
существующий локальный или SSH-путь выполнения. Новые адаптеры в составе
пакета должны сохранять отмену, точные результаты команд, маскирование
учётных данных и очистку собственных ресурсов через общую реализацию.

## Управление ресурсами {#resource-management}

### Пулы соединений {#connection-pools}

Один экземпляр SSH-адаптера владеет собственным пулом. Команды с совместимыми
настройками хоста, учётной записи и учётных данных переиспользуют этот пул.
Задавайте его ограничения при создании движка.

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const engine = new ExecutionEngine({
  adapters: { ssh: { connectionPool: {
    enabled: true, maxConnections: 10, idleTimeout: 60_000, keepAlive: true,
  } } },
});
try {
  console.log((await engine.execute({ command: 'node', args: ['--version'], shell: false })).text());
} finally {
  await engine.dispose();
}
```

### Ленивая инициализация {#lazy-initialization}

Создание контекста цели описывает назначение операции. Соединение
устанавливается при запуске команды или операции над целью. Дождитесь
завершения всех задач, а затем освободите владеющий движок, чтобы его
транспортные ресурсы могли корректно закрыться.

## Обработка ошибок {#error-handling}

### Типы ошибок {#error-types}

При принятии решений о восстановлении используйте экспортируемые классы
ошибок и `ExecutionError.kind`. Удалённая операция может иметь неизвестный
исход, если соединение прервалось после начала выполнения.

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';
try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) console.error(error.exitCode, error.stderr);
  else if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### Стратегии обработки {#handling-strategies}

Команды чтения для проверки готовности могут использовать общий ограниченный
API повторов. Перед повторной попыткой операции, изменяющей состояние,
проверьте её сохранённый исход.

```typescript
import { $, retry } from '@xec-sh/core';
await retry(() => $`curl --fail --silent --show-error --max-time 5 http://localhost:8080/health`, {
  maxRetries: 3,
  isRetryable: result => [7, 22, 28].includes(result.exitCode),
});
```

## Производительность {#performance}

### Метрики адаптера {#adapter-metrics}

Собирайте метрики команд из событий движка, а метрики пула — из события
метрик SSH.

```typescript
import { $ } from '@xec-sh/core';
let completed = 0;
let totalDuration = 0;
$.on('command:complete', event => {
  completed++;
  totalDuration += event.duration;
  console.log({ completed, meanDuration: totalDuration / completed });
});
$.on('ssh:pool-metrics', event => { console.log(event.metrics); });
await $`node --version`;
```

### Оптимизации {#optimizations}

Переиспользуйте движок, ограничивайте параллелизм доступными ресурсами и
удерживайте вывод в пределах заявленного лимита буфера. Кэшируйте только те
наблюдения, переиспользование которых допустимо с учётом состояния и
требований к актуальности в вашем приложении.

## Заключение {#conclusion}

Общий контракт выполнения позволяет приложениям выбирать целевую среду,
сохраняя типизированные результаты, управление жизненным циклом и
диагностику. Компонуйте операции через этот контракт и оставляйте логику
восстановления, специфичную для приложения, на границе самого приложения.
