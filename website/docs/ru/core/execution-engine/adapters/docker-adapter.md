---
title: "Адаптер Docker"
description: "Выполнение команд в контейнерах Docker"
slug: "/ru/docs/core/execution-engine/adapters/docker-adapter"
locale: "ru"
canonicalId: "core/execution-engine/adapters/docker-adapter"
canonicalSha256: "401e33558fd97003"
---

# Адаптер Docker {#docker-adapter}

Адаптер Docker обеспечивает выполнение команд внутри контейнеров Docker с полным управлением жизненным циклом и расширенными возможностями.

## Обзор {#overview}

Адаптер Docker (`packages/core/src/adapters/docker/index.ts`) предоставляет выполнение команд в контейнерах с поддержкой:

- **Управления жизненным циклом контейнера** (создание, запуск, остановка, удаление)
- **Интеграции с Docker Compose** для многоконтейнерных приложений
- **Управления томами и сетями**
- **Получения логов**
- **Сборки и управления образами**
- **Проверок состояния (health checks)**

## Базовое использование {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Execute in an existing container — by name (shorthand) or options object
const container = $.docker('my-app');
// same as: $.docker({ container: 'my-app' })

const files = await container`ls -la /app`.text();
console.log(files);

// Execute in a new, one-off container from an image
const ephemeral = $.docker({
  image: 'node:18-alpine',
});

await ephemeral`npm --version`;
```

Как `$.docker(container)`, так и `$.docker(options)` возвращают обычный `ExecutionEngine`, нацеленный на этот контейнер, с тем же API цепочек вызовов, что и у любой другой цели. Одноразовый контейнер по умолчанию удаляется после завершения команды; `autoRemove: false` сохраняет его в остановленном состоянии для инспекции. Объект параметров также принимает имена, порты, тома, сети, метки и точки входа (entrypoints). Для долгоживущих сервисов и ограничений ресурсов используйте текучий построитель (fluent builder), показанный ниже.

## Конфигурация контейнера {#container-configuration}

### Работа с существующими контейнерами {#working-with-existing-containers}

```typescript
// Connect to a running container
const existing = $.docker('web-server');

// Execute commands
await existing`ps aux`;
for await (const line of existing`tail -f /var/log/nginx/access.log`) {
  console.log(line);
}

// With a specific user
const asRoot = $.docker({
  container: 'database',
  user: 'root'
});
```

### Запуск в уже существующем контейнере {#running-in-a-container-that-already-exists}

`$.docker({ container })` запускает `docker exec`, поэтому монтирования, сеть и время жизни контейнера остаются такими, какими они уже были. Параметр `volumes` в этом случае отклоняется, а не игнорируется: монтирования фиксируются при создании контейнера, и их тихое принятие означало бы, что команда выполняется в файловой системе, которая, по мнению вызывающего кода, находилась в другом месте. Передайте `image` (или `runMode: 'run'`), чтобы создать контейнер с нужными монтированиями.

`Privileged` и `defaultEnv` движка применяются в обоих режимах. Раньше они доходили до `exec`, но не до `run`, из-за чего одна и та же конфигурация цели означала две разные вещи в зависимости от режима, который никто явно не выбирал.

### Создание новых контейнеров {#creating-new-containers}

Обычная форма `$.docker({ image, ... })` запускает одну подключённую (attached) команду. Она передаёт `image`, `container` (имя), `volumes`, `workdir`, `user`, `env`, `ports`, `network`, `platform`, `pull`, `labels`, `entrypoint` и `privileged`. Для независимо управляемого сервиса используйте текучий построитель, возвращаемый вызовом `$.docker()` без аргументов:

```typescript
// Create a named container from an image
const newContainer = $.docker()
  .ephemeral('ubuntu:22.04')
  .name('temp-ubuntu')
  .command(['sleep', '3600']);

await newContainer.start();

// With environment variables
const withEnv = $.docker()
  .ephemeral('postgres:15')
  .name('test-db')
  .env({
    POSTGRES_USER: 'admin',
    POSTGRES_PASSWORD: 'secret',
    POSTGRES_DB: 'testdb'
  });

await withEnv.start();

// With port mapping (host:container)
const webApp = $.docker()
  .ephemeral('nginx:alpine')
  .name('web')
  .port(8080, 80)
  .port(8443, 443);

await webApp.start();
```

`.start()` запускает `docker run -d` со всем настроенным к этому моменту, после чего тот же построитель может выполнять `.exec()` в работающем контейнере, а также вызывать `.stop()`, `.restart()` или `.remove()`. Ничего не выполняется, пока вы не вызовете один из этих методов — вызовы выше только формируют конфигурацию.

## Отмена и владение {#cancellation-and-ownership}

Описанный ниже контракт владения и сверки доступен в Xec 0.13.0. Он не предоставляется в более старом пакете 0.12.0.

Режим `run` сначала создаёт контейнер, получает его полный неизменяемый ID, а затем запускает его с подключёнными stdout/stderr. Обычный дескриптор процесса раскрывает эту идентичность как `handle.resource` (`type: 'docker-container'`, `id`). `handle.pid` по-прежнему идентифицирует локальный Docker CLI, а не процесс внутри контейнера.

Тайм-аут, `AbortSignal`, `handle.kill()` и освобождение адаптера дожидаются завершения как локального транспорта, так и принадлежащего им контейнера. Xec проверяет состояние Docker, запрашивает ограниченную по времени остановку для ещё работающего контейнера и подтверждает его выход перед возвратом управления. Остановка использует запрошенный сигнал (по умолчанию SIGTERM) с одной секундой до эскалации со стороны Docker; у SIGKILL льготного периода нет. Очистка использует общий бюджет `managementTimeout` (по умолчанию 60 секунд; также применяется, когда обычные дедлайны управления отключены). Сбой наблюдения состояния, остановки или удаления остаётся ошибкой, в том числе при `nothrow`. Тайм-аут команды приводит к коду возврата 124 только после этого подтверждения.

`autoRemove: false` сохраняет остановленный контейнер. Незапущенный контейнер удаляется, если допуск (admission) был прерван, чтобы ожидающий запуск не мог избежать отмены. Неподтверждённый `create` никогда не разрешает запуск; его ошибка сообщает, был ли сверен и удалён принадлежащий операции незапущенный ресурс, или очистка осталась неподтверждённой. Конкурентно заменённое имя никогда не становится целью очистки.

Зарезервированной метке `sh.xec.execution` перед созданием присваивается уникальный UUID операции, и её нельзя передать через пользовательские параметры. Если ответ на `create` потерян, Xec сверяет эту метку в пределах дедлайна управления, проверяет полный ID и метку и удаляет только всё ещё незапущенный принадлежащий операции контейнер. Наблюдение пустого списка ресурсов не доказывает, что ожидающий запрос никогда не сможет завершиться. Недоступный демон, неоднозначная идентичность, неожиданно работающий ресурс или исчерпанный дедлайн возвращают явную неопределённость с меткой, необходимой для последующей инспекции; никакой соседний ресурс не перехватывается.

Режим `exec` обращается к существующему контейнеру, временем жизни которого Xec не владеет. Остановка его локального транспорта **не** доказывает, что удалённая команда завершилась, и Xec никогда не останавливает весь контейнер при отмене `exec`. Для задачи, требующей подтверждённой отмены, используйте принадлежащий операции контейнер в режиме `run` с необходимым доступом к сети или томам вместо обёртки оболочки в долгоживущем сервисе. SSH и Kubernetes сохраняют собственные транспортные контракты; они не приобретают гарантию владения Docker.

### Долговечное владение {#durable-ownership}

Сохраняйте намерение операции перед выполнением. Установите `operationId` равным её UUID и задайте `retry: { maxRetries: 0 }`. `onResource(resource, signal)` ожидается перед `create` с идентификатором демона и повторно перед `start` с полным ID контейнера. Записывайте каждое значение в один и тот же журнал. Отклонение колбэка предотвращает следующий эффект; передаваемый ему сигнал контролирует дедлайн команды.

`ExecutionResource` содержит только `type`, `operationId`, `daemonId` и необязательный `id`. Используйте `assertExecutionResource` для валидации сохранённых значений. `inspectExecution(resource)` работает только на чтение. `terminateExecution(resource)` останавливает и удаляет только подтверждённый принадлежащий операции ресурс. Обе функции проверяют нативный ID демона; сменившийся контекст или недоступный демон не могут доказать отсутствие ресурса. Неподтверждённый `create` без полного ID остаётся неопределённым, даже если список ресурсов пуст.

`ExecutionOutcomeUnknownError` несёт `code: 'EXECUTION_OUTCOME_UNKNOWN'`, `kind: 'outcome-unknown'` и типизированные доказательства ресурса. Сохраняйте барьер жизненного цикла операции до завершения сверки. Обычный возврат в режиме `run` подтверждает очистку; при `autoRemove: true` зафиксированный полный ID отсутствует без дополнительного запроса инспекции.

Один `operationId` идентифицирует одну попытку. Допуск и идемпотентный повтор относятся к долговечному журналу вызывающей стороны, а не к кэшу в памяти. Автоматические повторы с явным `operationId` отклоняются; следующая попытка требует нового ID и подтверждённого предыдущего исхода. Выполнение `exec` внутри существующего контейнера не может обеспечить такой контракт владения.

Для ограниченной задачи используйте неизменяемый локальный ID образа, `pull: 'never'` и `resources: { cpus: 0.5, memoryBytes: 268435456, pidsLimit: 32 }`. Эти настройки принудительно применяются обычным адаптером `run` без отдельной команды Docker.

## Управление томами {#volume-management}

### Монтирование томов {#mounting-volumes}

```typescript
// Bind mount
const withBindMount = $.docker()
  .ephemeral('node:18')
  .volume('/local/path', '/container/path')
  .volume('/host/data', '/data', 'ro'); // read-only

// Named volume
const withNamedVolume = $.docker()
  .ephemeral('mysql:8')
  .volumes([
    'mysql-data:/var/lib/mysql',
    'mysql-config:/etc/mysql/conf.d'
  ]);
```

### Операции с томами {#volume-operations}

```typescript
// Copy files to/from a container, via $.transfer's docker:// URLs
await $.transfer.copy('/local/config.json', 'docker://app:/app/config.json');
await $.transfer.copy('docker://app:/app/logs', '/local/backup/logs', { recursive: true });

// Create a named volume
await $.docker().volume('app-data').create();

// Check it exists / inspect it
const exists = await $.docker().volume('app-data').exists();
const info = await $.docker().volume('app-data').inspect();

// Remove a volume
await $.docker().volume('old-data').remove();
```

## Конфигурация сети {#network-configuration}

### Сетевые режимы {#network-modes}

```typescript
// Host network
const hostNetwork = $.docker().ephemeral('nginx').network('host');

// Custom network
const customNetwork = $.docker().ephemeral('api').network('my-app-network');

// No network
const isolated = $.docker().ephemeral('tool').network('none');
```

### Управление сетями {#network-management}

```typescript
// Create a network
await $.docker().network('app-network').create({
  driver: 'bridge',
  subnet: '172.20.0.0/16',
  gateway: '172.20.0.1'
});

// Connect a running container to it
await $.docker().network('app-network').connect('web', {
  alias: ['web-service']
});

// Disconnect
await $.docker().network('app-network').disconnect('web');
```

## Интеграция с Docker Compose {#docker-compose-integration}

### Работа с проектами Compose {#working-with-compose-projects}

```typescript
// $.docker() with no arguments returns the fluent API; .compose(file?) from there
const compose = $.docker().compose('docker-compose.yml').withProject('myapp');

// Start services
await compose.up(/* detached */ true, /* build */ true);

// Execute a command in a service
await compose.exec('web', 'npm run migrate');

// View logs
const webLogs = await compose.logs('web', /* follow */ false, /* tail */ 100);

// Stop services
await compose.down(/* removeVolumes */ true);
```

### Операции Compose {#compose-operations}

```typescript
const compose = $.docker().compose('docker-compose.yml');

// Restart a service
await compose.restart('web');

// List running services
const running = await compose.ps();

// Build one or more services
await compose.build('web');
```

В текучем API Compose сейчас нет подцели `.scale(...)` или `.service(name)` — масштабируйте, передавая `--scale` через обычную команду, если это нужно (`` $.docker().run`compose -f docker-compose.yml up -d --scale worker=3` ``), а к отдельному сервису обращайтесь так же, как к любому контейнеру — через `$.docker('<compose-project>_web_1')` или `$.docker().container(name)`, когда вам известно имя контейнера, назначенное Compose.

## Жизненный цикл контейнера {#container-lifecycle}

### Управление жизненным циклом {#lifecycle-management}

```typescript
const container = $.docker().ephemeral('app:latest').name('my-app');

// Start container
await container.start();

// Check status
const status = await container.status();
console.log(status.running, status.healthy);

// Restart
await container.restart();

// Remove
await container.remove();
```

На текучем построителе нет методов `.pause()`/`.unpause()` — при необходимости ставьте контейнер на паузу обычной командой: `` $.docker().run`pause my-app` ``.

### Плавное завершение {#graceful-shutdown}

`DockerAdapter.stopContainer(nameOrId, timeoutSeconds)` и `DockerContainer.stop(timeoutSeconds)` принимают необязательный целочисленный льготный интервал от 0 до 600 секунд. Ноль запрашивает у Docker немедленную остановку. Отсутствие параметра сохраняет настроенное в Docker значение по умолчанию. Адаптер прибавляет явно заданный льготный интервал к своему `managementTimeout` (в миллисекундах, по умолчанию 60 000), чтобы собственный дедлайн запроса не прервал запрошенный интервал завершения работы. Вызывающий через RPC должен закладывать достаточно времени для обоих интервалов и накладных расходов транспорта. Явно настроенный `managementTimeout: 0` оставляет дедлайн запроса отключённым; он не отключает собственный льготный интервал Docker.

`removeContainer(nameOrId, false, { graceful: true, stopTimeoutSeconds })` использует тот же контракт остановки перед удалением обнаруженной неизменяемой идентичности контейнера. Сбой транспорта остаётся неподтверждённым исходом: проверьте состояние перед повтором. Остановка — это нативная операция жизненного цикла; она не изменяет желаемое состояние внешнего контроллера. Контроллер, такой как Omnitron, может снова запустить контейнер, пока его стек остаётся объявленным как запущенный.

### Проверки состояния {#health-checks}

```typescript
const healthy = $.docker()
  .ephemeral('app')
  .name('app')
  .healthcheck(['CMD', 'curl', '-f', 'http://localhost/health'], {
    interval: '30s',
    timeout: '3s',
    retries: 3,
    startPeriod: '40s'
  });

await healthy.start();

// Wait for the container to be running and, since a healthcheck is
// configured, for it to report healthy
await healthy.waitForReady(60000);

// Check status directly
const status = await healthy.status();
if (!status.healthy) {
  console.error('Container unhealthy');
}
```

## Управление образами {#image-management}

### Сборка образов {#building-images}

```typescript
// Build from a Dockerfile
await $.docker()
  .build('./app', 'myapp:latest')
  .dockerfile('Dockerfile')
  .buildArg('NODE_VERSION', '18')
  .buildArg('ENV', 'production')
  .execute();

// Multi-stage build, targeting a specific stage
await $.docker()
  .build('.', 'app:prod')
  .dockerfile('Dockerfile.multi')
  .target('production')
  .execute();

// Control Docker's own build-progress output format
await $.docker()
  .build('.', 'app:dev')
  .progress('plain')
  .execute();
```

`.execute()` запускает сборку и разрешается тегом, который был собран. Колбэк прогресса по слоям отсутствует — `.progress()` лишь выбирает один из собственных стилей вывода Docker (`auto`, `plain`, `tty`), печатаемых во время сборки.

### Операции с образами {#image-operations}

```typescript
// Pull an image
await $.docker().pull('node:18-alpine');

// Tag and push, as plain docker commands — there's no dedicated wrapper
await $.docker().run`tag app:latest app:v1.0.0`;
await $.docker().run`push myregistry.com/app:latest`;

// Remove an image
await $.docker().rmi('old-app:v0.9.0');

// List images
const images = await $.docker().images();
```

## Логирование {#logging}

```typescript
const container = $.docker().ephemeral('app').name('app');
await container.start();

// One-shot log retrieval
const logs = await container.logs({ tail: 50, timestamps: true });
console.log(logs);
```

`.logs({ follow: true })` на текучем построителе всё равно ожидает завершения всего вызова `docker logs -f`, который сам по себе никогда не заканчивается — он плохо подходит для отслеживания в реальном времени. Чтобы получать логи по мере их поступления, запускайте команду напрямую и позвольте собственной потоковой обработке Xec заняться этим:

```typescript
const container_name = 'app';
for await (const line of $`docker logs -f ${container_name}`) {
  console.log('LOG:', line);
}
```

Для статистики отдельного API тоже нет — запускайте `docker stats` тем же способом:

```typescript
const container_name = 'app';
const stats = await $`docker stats --no-stream --format '{{json .}}' ${container_name}`.json();
console.log(stats);
```

## Расширенные параметры контейнера {#advanced-container-options}

Построитель одноразовых контейнеров покрывает большую часть того, что предоставляет `docker run`: ограничения ресурсов, политику перезапуска и набор флагов, важных для безопасности.

```typescript
const configured = $.docker()
  .ephemeral('app')
  .memory('512m')
  .cpus('0.5')
  .restartPolicy('unless-stopped')
  .privileged(false)
  .capAdd(['NET_ADMIN'])
  .capDrop(['ALL'])
  .labels({
    'com.example.app': 'web',
    'com.example.version': '1.0.0'
  });
```

Запрашивайте контейнеры по метке обычной командой — на стороне Xec нет построителя фильтров: `` $.docker().run`ps --filter label=com.example.app=web` ``.

## Обработка ошибок {#error-handling}

Сбои Docker выбрасывают `DockerError` (содержит `container`, `operation` и `originalError`) или, для обычной команды, нацеленной на `container`, `CommandError` — оба наследуются от `ExecutionError` и несут поле `kind`, по которому можно ветвиться вместо разбора текста сообщения:

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const container = $.docker('app');

try {
  await container`command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    if (error.kind === 'not-found') {
      console.error('Container does not exist');
    } else if (error.kind === 'connection-refused') {
      console.error('Docker daemon not accessible');
    }
  }
}
```

## Детали реализации {#implementation-details}

Адаптер Docker реализован в следующих модулях:
- `packages/core/src/adapters/docker/index.ts` — основная реализация адаптера, а также низкоуровневые вспомогательные средства compose и build
- `packages/core/src/adapters/docker/docker-fluent-api/` — текучий API, показанный на этой странице (`ephemeral()`, `container()`, `build()`, `compose()`, `network()`, `volume()`, `swarm()`)
- `packages/core/src/adapters/docker/docker-api.ts` — `DockerContainer`, более низкоуровневая обёртка жизненного цикла, используемая внутри

## См. также {#see-also}

- [Адаптер SSH](/ru/docs/core/execution-engine/adapters/ssh-adapter)
- [Адаптер Kubernetes](/ru/docs/core/execution-engine/adapters/k8s-adapter)
- [Потоковая передача](/ru/docs/core/execution-engine/features/streaming)
