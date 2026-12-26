---
sidebar_position: 2
title: "Життєвий цикл Docker-контейнера"
description: "Керування життєвим циклом Docker-контейнерів за допомогою Xec"
slug: "/uk/docs/targets/docker/container-lifecycle"
locale: "uk"
canonicalId: "targets/docker/container-lifecycle"
canonicalSha256: "7e49876a89e9b021"
---

# Життєвий цикл Docker-контейнера {#docker-container-lifecycle}

Життєвий цикл контейнера охоплюють два текучі конструктори: `$.docker().container(name)` для контейнера, який уже існує (або існуватиме), і `$.docker().ephemeral(image)` для нового контейнера, створеного з образу. Обидва викликаються з `$.docker()` без аргументів і реалізують однаковий набір методів `start`/`stop`/`restart`/`remove`/`status`/`exec`/`info`/`isRunning`/`logs`/`waitForReady` — проте перелік параметрів, які кожен із них справді враховує, різниться (докладніше нижче).

```typescript
import { $ } from '@xec-sh/core';

const app = $.docker().container('my-app');
await app.start();
await app.exec`npm run migrate`;
await app.stop();
```

## Постійні контейнери {#persistent-containers}

`.container(name)` адресує контейнер за іменем. Сеттери, які справді впливають на його виклики `exec`/`run`, — це `.workdir()`, `.user()`, `.env()`/`.addEnv()` і `.lifecycle()`:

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

Методи `.labels()`, `.addLabel()`, `.command()` і `.entrypoint()` також присутні на цьому конструкторі (успадковані від спільного базового класу з ефемерним конструктором), але на постійному контейнері не мають жодного ефекту — ніщо в `.exec()`/`.start()`/`.stop()` їх не читає. Вони мають значення лише для `.ephemeral()`.

## Ефемерні контейнери {#ephemeral-containers}

`.ephemeral(image)` формує виклик `docker run`. Кожен із наведених нижче сеттерів потрапляє до підсумкової команди:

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

`.name()` визначає поведінку `.exec()`. Якщо задано ім'я **та** контейнер запущено, `.exec()`/`.run` виконує команду всередині цього самого запущеного контейнера — так само, як у постійному конструкторі:

```typescript
const cache = $.docker().ephemeral('redis:alpine').name('cache').autoRemove();
await cache.start();
await cache.exec`redis-cli ping`;   // execs into the running `cache` container
await cache.exec`redis-cli ping`;   // same container again
await cache.stop();                 // also removes it (autoRemove)
```

До того як `.start()` призначить ім'я, `.exec()` на безіменному конструкторі запускає разовий `docker run --rm ... sh -c '<command>'` — новий контейнер на кожен виклик:

```typescript
const run = $.docker().ephemeral('node:22-alpine').volume('./app', '/app').workdir('/app');
await run.exec`npm test`;   // its own container, removed when it exits
await run.exec`npm test`;   // a *different* container, not the same one
```

Для повторних команд викличте `.start()` один раз. Безіменний сервіс отримує згенероване ім'я, доступне через `.build().name`. Подальше виконання та очищення звертаються саме до цього сервісу. Виклик `.start()` на наявному зупиненому сервісі запускає його зафіксовану Docker-ідентичність. Іменований конструктор вимагає, щоб його ціль існувала до запуску `.exec()`.

`status()` повертає спостережений стан Docker. Ефемерний конструктор виводить `running`, `healthy` і опубліковані `endpoints` із тієї самої інспекції, включно з перевірками працездатності, визначеними в образі, та динамічно виділеними портами. Необов'язковий зворотний виклик `lifecycle({ healthCheck })` забезпечує перевірку готовності застосунку. Помилки читання інвентарю та некоректні відповіді відхиляються. Підтверджена відсутність дає `info() === null` і `isRunning() === false`.

## Виконання команд {#executing-commands}

Обидва конструктори підтримують однакові дві конвенції виклику:

```typescript
const app = $.docker().container('my-app');

// Tagged template — returns a ProcessPromise (streaming, .pipe(), .nothrow(), ...)
await app.exec`npm run build`;
await app.run`npm run build`;        // .run is an alias for .exec

// String or argv array — returns Promise<ExecutionResult> directly
const result = await app.exec('npm run build');
const result2 = await app.exec(['npm', 'run', 'build']);
```

## Очікування готовності {#waiting-for-readiness}

`.waitForReady(timeout?)` за замовчуванням чекає 30000 мс. Ефемерний конструктор відстежує стан запуску та перевірку працездатності контейнера, зокрема перевірки, успадковані з його образу. Переданий зворотний виклик життєвого циклу `healthCheck` забезпечує готовність застосунку. Контейнер без перевірки працездатності вважається готовим одразу після запуску. Постійний конструктор очікує переходу в стан запуску.

Нижчорівневий `DockerAdapter.waitForHealthy(container, timeout?)` суворіший — він безпосередньо опитує `State.Health.Status` із `docker inspect` і завершується успіхом лише при значенні `"healthy"`. Якщо контейнер не має `HEALTHCHECK` (заданого в образі або переданого до `runContainer`), статус працездатності ніколи не з'являється, і цей виклик просто вичерпує тайм-аут і викидає виняток.

```typescript
const worker = $.docker().ephemeral('node:24-alpine').name('build-worker');
await worker.waitForReady(60000);

// Or, against the adapter directly, when you need the stricter check
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.waitForHealthy('my-app', 60000);
```

## Адаптер під капотом {#the-adapter-underneath}

Іменовані виклики `.exec()` використовують `DockerAdapter`, доступний безпосередньо через `$.getAdapter('docker')`. Команди життєвого циклу використовують налаштований рушій виконання хоста та той самий парсер ідентичності контейнера, що й адаптер. Він нижчорівневий — звичайні імена контейнерів та об'єкти параметрів, без ланцюжкових викликів — але має кілька можливостей, яких немає в конструкторів: `getStats()` і двоетапне створення/запуск замість єдиного комбінованого `run`.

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

`getStats(container)` повертає розпарсений JSON із `docker stats --no-stream --format json <container>` — плаский рядок CLI для контейнера (`CPUPerc`, `MemUsage`, `MemPerc`, `NetIO`, `BlockIO`, `PIDs`, а також `Container`/`ID`/`Name`), уже відформатований як людиночитабельні рядки. Це не вкладена структура `cpu_stats`/`memory_stats`/`precpu_stats` із Docker Engine HTTP API — у результаті не потрібно виконувати побайтових обчислень, достатньо просто читати поля.

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
const stats = await docker.getStats('db');
console.log(stats.CPUPerc, stats.MemUsage);
```

## Автостворення та очищення {#auto-creation-and-cleanup}

Налаштовується один раз через `configure({ adapters: { docker: { autoCreate: {...} } } })` (див. [Конфігурація адаптера](./overview.md#adapter-configuration)): перший виклик exec до імені контейнера, якого ще не існує, прозоро створює та запускає контейнер з `autoCreate.image`, а `dispose()` видаляє кожен створений таким чином контейнер, якщо задано `autoCreate.autoRemove`.

```typescript
// Dispose the adapter when its work is complete. Engine disposal also releases its adapters.
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.dispose();
```

## Оброблення помилок {#error-handling}

Відхилена зупинка або видалення завершуються помилкою та зберігають її доступною для викликача. `afterStop` виконується лише після підтвердженої зупинки або підтвердженої відсутності. Видалення визначає незмінний ID контейнера перед зміною стану й перевіряє відсутність після неї. Про заміну контейнером із тим самим іменем повідомляється явно.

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

У режимі exec без `autoCreate` відсутній контейнер відхиляється до виконання
команди. `.nothrow()` змінює лише оброблення завершеної команди з ненульовим кодом; він
не перетворює збої визначення цілі чи транспорту на синтетичний результат.

## Підтверджене видалення {#confirmed-removal}

`DockerAdapter.removeContainer(nameOrId, force)` розв'язує посилання за
успішним інвентарем Docker, видаляє цей незмінний ID і підтверджує відсутність перед
завершенням. Вже відсутній контейнер вважається ідемпотентним успіхом. Недоступний
демон або помилка доступу не можуть трактуватися як відсутність. Якщо під час
видалення початкове ім'я займе інший контейнер, операція відхиляється і
залишає заміну недоторканою. Викликачам слід оновити інвентар перед
повторною спробою конфліктної операції.

У `main` перевірки ідентичності читають лише імена контейнерів і повні ID. Docker може
визначати ціль, поки видаляється записуваний шар іншого контейнера.

Для впорядкованого завершення перед видаленням використовуйте
`removeContainer(nameOrId, false, { graceful: true, stopTimeoutSeconds: 30 })`.
Обидва кроки спрямовані на той самий незмінний ID. Невдала зупинка запобігає видаленню.
Налаштований тайм-аут керуючої команди все одно діє; пільговий період не
дозволяє необмежену за часом команду. Типовим залишається пряме видалення, а примусове
видалення вмикається лише тоді, коли другий аргумент дорівнює `true`.

## Довготривале володіння під час скасування {#durable-ownership-during-cancellation}

Для разового виконання Docker передайте стабільний UUID операції та збережіть кожен
зворотний виклик `onResource(resource, signal)` перед поверненням. Xec реєструє демон
Docker та ідентичність операції перед створенням, а потім незмінний ID контейнера
перед виконанням. Відновлення використовує ту саму ідентичність через `inspectExecution`
і `terminateExecution`; воно не повторює початкову команду.

**Зміна в неопублікованому вихідному коді:** коли Docker створює контейнер, але його
відповідь втрачається, Xec також очікує реєстрації відновленого ID перед видаленням
незапущеного контейнера. Записи ідентичності після створення використовують окремий
обмежений сигнал відновлення, тому скасування команди не стирає доказів,
необхідних для підтвердження очищення. Дотримуйтеся сигналу зворотного виклику замість
підміни його перерваним сигналом команди.

Якщо запис ідентичності завершується помилкою або перевищує граничний час, виконання
залишається з невідомим результатом, а незапущений контейнер зберігається для узгодження.
Його ані запускають, ані мовчки видаляють. Порожній інвентар без
попередньо записаного ID усе одно не може довести, що затриманий запит на створення
ніколи не завершиться. Ці зміни запобігають появі нових квитанцій із втраченою ідентичністю;
вони не можуть відновити докази, відсутні у квитанції, створеній старішим випуском.

## Пов'язані теми {#related-topics}

- [Огляд Docker](./overview.md) — основи цілей Docker
- [Інтеграція з Compose](./compose-integration.md) — підтримка Docker Compose
- [Керування томами](./volume-management.md) — керування томами
- [Мережа](./networking.md) — мережа контейнерів
