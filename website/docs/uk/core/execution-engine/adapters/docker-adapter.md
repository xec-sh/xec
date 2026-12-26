---
title: "Docker-адаптер"
description: "Виконання команд у Docker-контейнерах"
slug: "/uk/docs/core/execution-engine/adapters/docker-adapter"
locale: "uk"
canonicalId: "core/execution-engine/adapters/docker-adapter"
canonicalSha256: "401e33558fd97003"
---

# Docker-адаптер {#docker-adapter}

Docker-адаптер забезпечує виконання команд у Docker-контейнерах із повним керуванням життєвим циклом і розширеними можливостями.

## Огляд {#overview}

Docker-адаптер (`packages/core/src/adapters/docker/index.ts`) забезпечує виконання команд у контейнерах із такими можливостями:

- **Керування життєвим циклом контейнерів** (створення, запуск, зупинка, видалення)
- **Інтеграція з Docker Compose** для багатоконтейнерних застосунків
- **Керування томами та мережами**
- **Отримання журналів (логів)**
- **Збирання та керування образами**
- **Перевірки працездатності (health checks)**

## Базове використання {#basic-usage}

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

`$.docker(container)` та `$.docker(options)` повертають звичайний `ExecutionEngine`, спрямований на цей контейнер, з таким самим ланцюжковим API, як і будь-яка інша ціль. Одноразовий контейнер видаляється після завершення команди за замовчуванням; `autoRemove: false` зберігає його зупинений стан для перевірки. Об'єкт параметрів також приймає імена, порти, томи, мережі, мітки та точки входу. Для довготривалих сервісів та обмежень ресурсів використовуйте плинний конструктор (fluent builder), наведений нижче.

## Конфігурація контейнера {#container-configuration}

### Робота з наявними контейнерами {#working-with-existing-containers}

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

### Запуск у контейнері, що вже існує {#running-in-a-container-that-already-exists}

`$.docker({ container })` запускає `docker exec`, тому монтування, мережа та час життя контейнера залишаються такими, якими вони вже є. Параметр `volumes` у такому разі відхиляється, а не ігнорується: монтування фіксуються під час створення контейнера, і мовчазне їх прийняття означало б, що команда виконується з файловою системою, яка, на думку викликача, розташована в іншому місці. Вкажіть `image` (або `runMode: 'run'`), щоб створити контейнер із цими монтуваннями.

`Privileged` та `defaultEnv` рушія застосовуються в обох режимах. Раніше вони передавалися в `exec`, але не в `run`, через що одна конфігурація цілі мала два різні значення залежно від режиму, який ніхто не вибирав явно.

### Створення нових контейнерів {#creating-new-containers}

Звичайна форма `$.docker({ image, ... })` виконує одну прикріплену (attached) команду. Вона передає `image`, `container` (ім'я), `volumes`, `workdir`, `user`, `env`, `ports`, `network`, `platform`, `pull`, `labels`, `entrypoint` та `privileged`. Для незалежно керованого сервісу використовуйте плинний конструктор, що повертається викликом `$.docker()` без аргументів:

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

`.start()` запускає `docker run -d` з усім, що було налаштовано до цього моменту, після чого той самий конструктор може виконувати `.exec()` команд у запущеному контейнері, `.stop()`, `.restart()` або `.remove()` його. Нічого не запускається, доки ви не викличете один із цих методів — виклики вище лише формують конфігурацію.

## Скасування та володіння {#cancellation-and-ownership}

Наведений нижче контракт володіння та узгодження доступний у Xec 0.13.0. Він не надається старішим пакетом 0.12.0.

Режим `run` спочатку створює контейнер, отримує його повний незмінний ID, а потім запускає його з підключеними stdout/stderr. Звичайний дескриптор процесу надає цю ідентичність як `handle.resource` (`type: 'docker-container'`, `id`). `handle.pid` досі ідентифікує локальний Docker CLI, а не процес контейнера.

Тайм-аут, `AbortSignal`, `handle.kill()` і звільнення адаптера очікують завершення як локального транспорту, так і власного контейнера. Xec перевіряє стан Docker, запитує обмежену за часом зупинку все ще працюючого контейнера та підтверджує його вихід перед поверненням. Зупинка використовує запитаний сигнал (`SIGTERM` за замовчуванням) із затримкою в одну секунду перед ескалацією з боку Docker; `SIGKILL` не має періоду очікування. Очищення використовує спільний бюджет `managementTimeout` (60 секунд за замовчуванням, також використовується, коли звичайні дедлайни керування вимкнені). Невдале спостереження за станом, зупинка або видалення залишаються помилкою, навіть із `nothrow`. Тайм-аут команди стає кодом виходу 124 лише після цього підтвердження.

`autoRemove: false` зберігає зупинений контейнер. Незапущений контейнер видаляється, якщо приймання (admission) було перервано, тому очікуваний запуск не може уникнути скасування. Непідтверджене створення (`create`) ніколи не дозволяє запуск; його помилка повідомляє, чи було власний незапущений ресурс узгоджено та видалено, чи очищення залишається непідтвердженим. Конкурентно замінене ім'я ніколи не стає ціллю очищення.

Зарезервованій мітці `sh.xec.execution` призначається унікальний UUID операції перед створенням, і її не можна передати через користувацькі параметри. Якщо відповідь на створення втрачена, Xec узгоджує цю мітку в межах дедлайну керування, перевіряє повний ID та мітку й видаляє лише все ще незапущений власний контейнер. Порожні спостереження інвентаря не доводять, що запит в очікуванні ніколи не завершиться. Недоступний демон, неоднозначна ідентичність, неочікуваний працюючий ресурс або вичерпаний дедлайн повертають явну невизначеність із міткою, необхідною для подальшої перевірки; жоден сусідній ресурс не привласнюється.

Режим `exec` звертається до наявного контейнера, часом життя якого Xec не володіє. Зупинка його локального транспорту **не** доводить, що віддалена команда зупинилася, і Xec ніколи не зупиняє весь контейнер під час скасування `exec`. Для завдання, що вимагає підтвердженого скасування, використовуйте власний контейнер у режимі `run` із необхідним доступом до мережі або томів замість обгортки оболонки в довготривалому сервісі. SSH і Kubernetes зберігають власні транспортні контракти; вони не отримують гарантії володіння Docker.

### Довговічне володіння {#durable-ownership}

Зберігайте намір операції перед виконанням. Встановіть `operationId` у її UUID та `retry: { maxRetries: 0 }`. `onResource(resource, signal)` очікується перед `create` з ідентичністю демона та знову перед `start` з повним ID контейнера. Зберігайте кожне значення в тому самому журналі. Відхилення зворотного виклику запобігає наступному ефекту; переданий йому сигнал забезпечує дотримання дедлайну команди.

`ExecutionResource` містить лише `type`, `operationId`, `daemonId` і необов'яковий `id`. Використовуйте `assertExecutionResource` для валідації збережених значень. `inspectExecution(resource)` працює лише на читання. `terminateExecution(resource)` зупиняє та видаляє лише перевірений власний ресурс. Обидві функції перевіряють нативний ID демона; змінений контекст або недосяжний демон не можуть довести відсутність ресурсу. Непідтверджене створення без повного ID залишається невідомим, навіть якщо інвентар порожній.

`ExecutionOutcomeUnknownError` несе `code: 'EXECUTION_OUTCOME_UNKNOWN'`, `kind: 'outcome-unknown'` і типізовані докази щодо ресурсу. Зберігайте бар'єр життєвого циклу операції до узгодження. Звичайне повернення в режимі `run` підтверджує очищення; за `autoRemove: true` зафіксований повний ID відсутній без додаткового запиту інспекції.

Ідентифікатор операції визначає одну спробу. Допуск та ідемпотентне відтворення належать довговічному журналу викликача, а не кешу в пам'яті. Автоматичні повторні спроби з явним ідентифікатором операції відхиляються; інша спроба вимагає нового ID та підтвердженого попереднього результату. `exec` усередині наявного контейнера не може надати цей контракт володіння.

Для обмеженого завдання використовуйте незмінний локальний ID образу, `pull: 'never'` та `resources: { cpus: 0.5, memoryBytes: 268435456, pidsLimit: 32 }`. Ці налаштування застосовуються звичайним адаптером `run` без окремої команди Docker.

## Керування томами {#volume-management}

### Монтування томів {#mounting-volumes}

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

### Операції з томами {#volume-operations}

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

## Конфігурація мережі {#network-configuration}

### Режими мережі {#network-modes}

```typescript
// Host network
const hostNetwork = $.docker().ephemeral('nginx').network('host');

// Custom network
const customNetwork = $.docker().ephemeral('api').network('my-app-network');

// No network
const isolated = $.docker().ephemeral('tool').network('none');
```

### Керування мережами {#network-management}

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

## Інтеграція з Docker Compose {#docker-compose-integration}

### Робота з проєктами Compose {#working-with-compose-projects}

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

### Операції Compose {#compose-operations}

```typescript
const compose = $.docker().compose('docker-compose.yml');

// Restart a service
await compose.restart('web');

// List running services
const running = await compose.ps();

// Build one or more services
await compose.build('web');
```

Наразі в плинно-ланцюжковому API Compose немає підцілі `.scale(...)` або `.service(name)` — за потреби масштабуйте, передаючи `--scale` через сиру команду (`` $.docker().run`compose -f docker-compose.yml up -d --scale worker=3` ``), і звертайтеся до окремого сервісу так само, як до будь-якого контейнера: через `$.docker('<compose-project>_web_1')` або `$.docker().container(name)`, щойно дізнаєтеся ім'я контейнера, надане Compose.

## Життєвий цикл контейнера {#container-lifecycle}

### Керування життєвим циклом {#lifecycle-management}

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

У плинно-ланцюжковому конструкторі немає `.pause()`/`.unpause()` — за потреби призупиніть контейнер звичайною командою: `` $.docker().run`pause my-app` ``.

### Плавне завершення роботи {#graceful-shutdown}

`DockerAdapter.stopContainer(nameOrId, timeoutSeconds)` і
`DockerContainer.stop(timeoutSeconds)` приймають необов'язковий цілочисельний інтервал очікування
від 0 до 600 секунд. Нуль просить Docker зупинитися негайно. Відсутність аргументу зберігає
налаштоване значення за замовчуванням у Docker. Адаптер додає явний інтервал очікування до свого
`managementTimeout` (у мілісекундах, за замовчуванням 60 000), щоб його власний дедлайн запиту
не переривав запитаний інтервал завершення роботи. Викликач RPC повинен передбачити
достатньо часу для обох інтервалів і накладних витрат транспорту.
Явно налаштований `managementTimeout: 0` залишає дедлайн запиту
вимкненим; це не вимикає власний інтервал очікування Docker.

`removeContainer(nameOrId, false, { graceful: true, stopTimeoutSeconds })` використовує той самий контракт зупинки перед видаленням спостережуваної незмінної ідентичності контейнера. Збій транспорту залишається непідтвердженим результатом: перевірте стан перед повторною спробою. Зупинка є нативною операцією життєвого циклу; вона не змінює бажаний стан зовнішнього контролера. Контролер, наприклад Omnitron, може знову запустити контейнер, доки його стек залишається оголошеним як запущений.

### Перевірки працездатності {#health-checks}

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

## Керування образами {#image-management}

### Збирання образів {#building-images}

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

`.execute()` запускає збирання та повертає зібраний тег. Зворотного виклику прогресу по шарах немає — `.progress()` лише вибирає, який із власних стилів виведення Docker (`auto`, `plain`, `tty`) друкується під час збирання.

### Операції з образами {#image-operations}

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

## Журналювання {#logging}

```typescript
const container = $.docker().ephemeral('app').name('app');
await container.start();

// One-shot log retrieval
const logs = await container.logs({ tail: 50, timestamps: true });
console.log(logs);
```

`.logs({ follow: true })` у плинно-ланцюжковому конструкторі все одно очікує на завершення всього виклику `docker logs -f`, який ніколи не закінчується сам по собі — він погано підходить для стеження. Щоб отримувати журнали потоково в міру їх надходження, запускайте команду напряму й дозвольте власному потоковому механізму Xec обробляти її:

```typescript
const container_name = 'app';
for await (const line of $`docker logs -f ${container_name}`) {
  console.log('LOG:', line);
}
```

Для статистики також немає окремого API — запускайте `docker stats` таким самим чином:

```typescript
const container_name = 'app';
const stats = await $`docker stats --no-stream --format '{{json .}}' ${container_name}`.json();
console.log(stats);
```

## Розширені параметри контейнера {#advanced-container-options}

Ефемерний конструктор охоплює більшість того, що надає `docker run`: обмеження ресурсів, політику перезапуску та низку прапорців, важливих для безпеки.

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

Запитуйте контейнери за міткою звичайною командою — фільтра-конструктора на боці Xec немає: `` $.docker().run`ps --filter label=com.example.app=web` ``.

## Обробка помилок {#error-handling}

Збої Docker викидають `DockerError` (містить `container`, `operation` та `originalError`) або, для звичайної команди, спрямованої на `container`, `CommandError` — обидві помилки розширюють `ExecutionError` і містять `kind`, за яким можна розгалужувати логіку замість розбору тексту повідомлення:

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

## Деталі реалізації {#implementation-details}

Docker-адаптер реалізований у таких файлах:
- `packages/core/src/adapters/docker/index.ts` — основна реалізація адаптера, а також низькорівневі допоміжні засоби compose/build
- `packages/core/src/adapters/docker/docker-fluent-api/` — плинний API, показаний на цій сторінці (`ephemeral()`, `container()`, `build()`, `compose()`, `network()`, `volume()`, `swarm()`)
- `packages/core/src/adapters/docker/docker-api.ts` — `DockerContainer`, нижньорівнева обгортка життєвого циклу, що використовується внутрішньо

## Див. також {#see-also}

- [SSH-адаптер](/uk/docs/core/execution-engine/adapters/ssh-adapter)
- [Kubernetes-адаптер](/uk/docs/core/execution-engine/adapters/k8s-adapter)
- [Потокове передавання](/uk/docs/core/execution-engine/features/streaming)
