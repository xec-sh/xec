---
sidebar_position: 2
title: "Жизненный цикл Docker-контейнеров"
description: "Управление жизненным циклом Docker-контейнеров с помощью Xec"
slug: "/ru/docs/targets/docker/container-lifecycle"
locale: "ru"
canonicalId: "targets/docker/container-lifecycle"
canonicalSha256: "7e49876a89e9b021"
---

# Жизненный цикл Docker-контейнеров {#docker-container-lifecycle}

Жизненный цикл контейнера охватывают два fluent-построителя: `$.docker().container(name)` для уже существующего (или планируемого) контейнера и `$.docker().ephemeral(image)` для контейнера, создаваемого заново из образа. Оба вызываются из `$.docker()` без аргументов и реализуют единый набор методов `start`/`stop`/`restart`/`remove`/`status`/`exec`/`info`/`isRunning`/`logs`/`waitForReady` — однако набор параметров, которые каждый из них реально учитывает, различается и описан ниже.

```typescript
import { $ } from '@xec-sh/core';

const app = $.docker().container('my-app');
await app.start();
await app.exec`npm run migrate`;
await app.stop();
```

## Постоянные контейнеры {#persistent-containers}

`.container(name)` обращается к контейнеру по имени. Методы настройки, которые реально влияют на его вызовы `exec`/`run`, — это `.workdir()`, `.user()`, `.env()`/`.addEnv()` и `.lifecycle()`:

```typescript
const app = $.docker()
  .container('my-app')
  .workdir('/app')
  .user('node')
  .env({ NODE_ENV: 'production' })
  .lifecycle({
    beforeStart: () => console.log('starting...'),
    afterStart: () => console.log('started'),
    beforeStop: () => console.log('stopping...'),
  });

await app.start();          // docker start (no-ops if already running)
await app.exec`npm test`;   // workdir/user/env above are applied here
await app.restart();
await app.stop();
await app.remove();         // stops first unless already stopped
```

`.labels()`, `.addLabel()`, `.command()` и `.entrypoint()` также присутствуют у этого построителя (унаследованы от общего базового класса с эфемерным построителем), но не оказывают никакого эффекта на постоянный контейнер — ничто в `.exec()`/`.start()`/`.stop()` их не считывает. Они имеют значение только для `.ephemeral()`.

## Эфемерные контейнеры {#ephemeral-containers}

`.ephemeral(image)` формирует вызов `docker run`. Каждый приведённый ниже сеттер попадает в итоговую команду:

```typescript
const worker = $.docker()
  .ephemeral('node:22-alpine')
  .name('build-worker')
  .env({ NODE_ENV: 'test' })
  .volume('./app', '/app')            // single bind mount, host, container, mode?
  .volumes(['npm-cache:/root/.npm'])  // more volumes, appended
  .ports(['3000:3000'])
  .network('app-network')
  .workdir('/app')
  .user('node')
  .memory('512m')
  .cpus('0.5')
  .restartPolicy('unless-stopped')
  .healthcheck(['CMD', 'curl', '-f', 'http://localhost:3000/health'], {
    interval: '30s', timeout: '5s', retries: 3,
  })
  .pull();                            // pull the image before running

await worker.start();
```

`.name()` влияет на поведение `.exec()`. Если контейнер получил имя **и** запущен, `.exec()`/`.run` выполняет команду внутри этого же запущенного контейнера, как и постоянный построитель:

```typescript
const cache = $.docker().ephemeral('redis:alpine').name('cache').autoRemove();
await cache.start();
await cache.exec`redis-cli ping`;   // execs into the running `cache` container
await cache.exec`redis-cli ping`;   // same container again
await cache.stop();                 // also removes it (autoRemove)
```

До того как `.start()` назначит имя, вызов `.exec()` у безымянного построителя запускает отдельный разовый `docker run --rm ... sh -c '<command>'` — новый контейнер на каждый вызов:

```typescript
const run = $.docker().ephemeral('node:22-alpine').volume('./app', '/app').workdir('/app');
await run.exec`npm test`;   // its own container, removed when it exits
await run.exec`npm test`;   // a *different* container, not the same one
```

Для повторяющихся команд вызовите `.start()` один раз. Безымянный сервис получает сгенерированное имя, доступное через `.build().name`. Последующее выполнение и очистка обращаются к этому сервису. Вызов `.start()` для существующего остановленного сервиса запускает его сохранённый идентификатор Docker. Построитель с заданным именем требует, чтобы цель уже существовала до запуска `.exec()`.

`status()` возвращает наблюдаемое состояние Docker. Эфемерный построитель вычисляет `running`, `healthy` и опубликованные `endpoints` из той же инспекции, включая проверки работоспособности, определённые в образе, и динамически выделенные порты. Необязательный обратный вызов `lifecycle({ healthCheck })` определяет готовность приложения. Ошибки чтения инвентаря и некорректные ответы приводят к отклонению промиса. Подтверждённое отсутствие контейнера даёт `info() === null` и `isRunning() === false`.

## Выполнение команд {#executing-commands}

Оба построителя поддерживают одинаковые два способа вызова:

```typescript
const app = $.docker().container('my-app');

// Tagged template — returns a ProcessPromise (streaming, .pipe(), .nothrow(), ...)
await app.exec`npm run build`;
await app.run`npm run build`;        // .run is an alias for .exec

// String or argv array — returns Promise<ExecutionResult> directly
const result = await app.exec('npm run build');
const result2 = await app.exec(['npm', 'run', 'build']);
```

## Ожидание готовности {#waiting-for-readiness}

`.waitForReady(timeout?)` по умолчанию ждёт 30000 мс. Эфемерный построитель отслеживает состояние запуска и проверку работоспособности контейнера, включая проверки, унаследованные от его образа. Переданный в `lifecycle` обратный вызов `healthCheck` обеспечивает проверку готовности приложения. Контейнер без проверки работоспособности считается готовым сразу после запуска. Постоянный построитель ожидает состояния запуска.

Более низкоуровневый метод `DockerAdapter.waitForHealthy(container, timeout?)` строже — он напрямую опрашивает поле `State.Health.Status` из `docker inspect` и разрешается только при значении `"healthy"`. Если у контейнера нет `HEALTHCHECK` (заданного в образе или переданного в `runContainer`), статус работоспособности никогда не появляется, и этот вызов просто ждёт истечения таймера и выбрасывает исключение.

```typescript
const worker = $.docker().ephemeral('node:24-alpine').name('build-worker');
await worker.waitForReady(60000);

// Or, against the adapter directly, when you need the stricter check
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.waitForHealthy('my-app', 60000);
```

## Базовый адаптер {#the-adapter-underneath}

Именованные вызовы `.exec()` используют `DockerAdapter`, доступный напрямую через `$.getAdapter('docker')`. Команды жизненного цикла используют настроенный движок выполнения хоста и тот же парсер идентификаторов контейнера, что и адаптер. Этот уровень ниже — обычные имена контейнеров и объекты параметров без цепочек вызовов, но у него есть пара возможностей, которых нет у построителей: `getStats()` и двухэтапное создание/запуск вместо только объединённого `run`.

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createContainer({ name: 'db', image: 'postgres:16-alpine' });
await docker.startContainer('db');
// or in one call:
await docker.runContainer({ name: 'db', image: 'postgres:16-alpine', ports: ['5432:5432'] });

const names = await docker.listContainers(true);      // string[], true = include stopped
const info = await docker.inspectContainer('db');     // raw `docker inspect` JSON
await docker.stopContainer('db');
await docker.removeContainer('db', true);              // true = force
```

`getStats(container)` возвращает разобранный JSON из `docker stats --no-stream --format json <container>` — плоскую строку CLI для каждого контейнера (`CPUPerc`, `MemUsage`, `MemPerc`, `NetIO`, `BlockIO`, `PIDs`, а также `Container`/`ID`/`Name`), уже отформатированную в виде человекочитаемых строк. Это не вложенная структура `cpu_stats`/`memory_stats`/`precpu_stats` из HTTP API Docker Engine — в результате не нужно выполнять побайтовые вычисления, достаточно просто прочитать поля.

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
const stats = await docker.getStats('db');
console.log(stats.CPUPerc, stats.MemUsage);
```

## Автоматическое создание и очистка {#auto-creation-and-cleanup}

Настраивается один раз через `configure({ adapters: { docker: { autoCreate: {...} } } })` (см. [Конфигурация адаптера](./overview.md#adapter-configuration)): первый `exec` для имени контейнера, которого ещё не существует, прозрачно создаёт и запускает его из `autoCreate.image`, а `dispose()` удаляет каждый контейнер, созданный таким образом, если задано `autoCreate.autoRemove`.

```typescript
// Dispose the adapter when its work is complete. Engine disposal also releases its adapters.
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.dispose();
```

## Обработка ошибок {#error-handling}

Отклонённая остановка или удаление вызывает ошибку и сохраняет информацию о сбое для вызывающей стороны. `afterStop` выполняется только после подтверждённой остановки или подтверждённого отсутствия контейнера. Удаление разрешает неизменяемый ID контейнера до выполнения мутации и проверяет его отсутствие после. Подмена контейнера другим с тем же именем сообщается явно.

```typescript
import { DockerError } from '@xec-sh/core';

try {
  await $.docker('missing-container')`echo hi`;
} catch (error) {
  if (error instanceof DockerError) {
    console.error(error.container, error.operation, error.message);
  }
}
```

В режиме `exec` без `autoCreate` отсутствующий контейнер завершается ошибкой до
выполнения команды. `.nothrow()` меняет только обработку завершённой команды с ненулевым кодом;
он не превращает ошибки разрешения цели или транспорта в синтетический результат.

## Подтверждённое удаление {#confirmed-removal}

`DockerAdapter.removeContainer(nameOrId, force)` разрешает ссылку по
успешному инвентарю Docker, удаляет этот неизменяемый ID и подтверждает отсутствие перед
завершением. Уже отсутствующий контейнер считается идемпотентным успехом. Недоступный
демон или ошибка прав доступа не могут интерпретироваться как отсутствие. Если другой
контейнер занимает исходное имя во время удаления, операция завершается ошибкой и
оставляет замену нетронутой. Вызывающему коду следует обновить свой инвентарь перед
повтором конфликтующей операции.

В ветке `main` проверки идентичности читают только имена контейнеров и полные ID. Docker может
разрешить цель, пока слой записи другого контейнера находится в процессе удаления.

Для упорядоченного завершения перед удалением используйте
`removeContainer(nameOrId, false, { graceful: true, stopTimeoutSeconds: 30 })`.
Оба шага обращаются к одному и тому же неизменяемому ID. Ошибка остановки предотвращает удаление.
Настроенный таймаут управляющей команды по-прежнему действует; льготный период (grace period) не
разрешает неограниченное по времени выполнение команды. По умолчанию остаётся прямое удаление, а принудительное
удаление применяется только тогда, когда второй аргумент равен `true`.

## Надёжное владение ресурсами при отмене {#durable-ownership-during-cancellation}

Для разового выполнения в Docker передайте стабильный UUID операции и сохраняйте каждый
обратный вызов `onResource(resource, signal)` до возврата управления. Xec регистрирует демон Docker
и идентичность операции до создания, а затем неизменяемый ID контейнера
до выполнения. Восстановление использует ту же идентичность через `inspectExecution`
и `terminateExecution`; оно не повторяет исходную команду.

**Невыпущенное изменение исходного кода:** когда Docker создаёт контейнер, но ответ от него
теряется, Xec также ожидает регистрации восстановленного ID перед удалением
незапущенного контейнера. Запись идентичности после создания использует отдельный ограниченный
сигнал восстановления, поэтому отмена команды не стирает свидетельства,
необходимые для проверки очистки. Соблюдайте переданный в обратный вызов сигнал вместо подстановки
отменённого сигнала самой команды.

Если запись идентичности завершается ошибкой или превышает крайний срок, выполнение остаётся с
неизвестным исходом, а незапущенный контейнер сохраняется для сверки.
Он не запускается и не удаляется молча. Пустой инвентарь без
ранее записанного ID всё ещё не может доказать, что задержанный запрос на создание никогда
не завершится. Эти изменения предотвращают появление новых квитанций с потерянной идентичностью; они не могут
восстановить доказательства, отсутствующие в квитанции, созданной более старой версией.

## Связанные темы {#related-topics}

- [Обзор Docker](./overview.md) — основы цели Docker
- [Интеграция с Compose](./compose-integration.md) — поддержка Docker Compose
- [Управление томами](./volume-management.md) — управление томами
- [Сеть](./networking.md) — сетевое взаимодействие контейнеров
