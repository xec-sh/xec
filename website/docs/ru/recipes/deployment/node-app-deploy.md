---
title: "Развёртывание Node.js-приложений"
description: "Развёртывание сервисов Node.js с явными контрактами выпуска и приёмки"
slug: "/ru/docs/recipes/deployment/node-app-deploy"
locale: "ru"
canonicalId: "recipes/deployment/node-app-deploy"
canonicalSha256: "e0c36e193119b77b"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Развёртывание Node.js-приложений {#nodejs-application-deployment}

## Задача {#problem}

Обновление исходного кода, установка зависимостей, переключение процесса и работоспособное приложение — это разные состояния. Развёртывание должно сохранять это различие и обеспечивать известный путь восстановления.

## Решение {#solution}

Используйте общий класс `Deployer` для координации целей. Приложение само отвечает за установку релиза, менеджер процессов, совместимость базы данных и надёжно сохраняемую запись о предыдущем релизе. Xec координирует хуки и сообщает результат по каждой цели; он не выводит этот протокол из `git pull` или имени процесса.

## Быстрый пример {#quick-example}

Цель уже содержит прошедшие ревью скрипты пакета `deploy:release` и `verify:release`. Передавайте неизменяемый идентификатор релиза, а не `latest`.

```typescript
const version = args[0];
if (!version || !/^[a-f0-9]{40}$/.test(version)) throw new Error('Pass a full release commit');
const server = $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app');
await server`npm run deploy:release -- ${version}`;
await server`npm run verify:release -- ${version}`;
```

Эти два скрипта пакета должны действительно устанавливать/активировать и проверять указанный релиз. Xec не предоставляет встроенных команд с этими специфичными для приложения именами.

## Полный рецепт развёртывания {#complete-deployment-recipe}

### Конфигурация {#configuration}

```yaml
version: '1.0'
targets:
  hosts:
    staging:
      type: ssh
      host: staging.example.com
      user: deploy
      hostKeyChecking: strict
    production:
      type: ssh
      host: production.example.com
      user: deploy
      hostKeyChecking: strict
tasks:
  deploy:
    description: Deploy and verify a prepared release
    params:
      - name: commit
        required: true
    command: xec run scripts/deploy.ts ${params.commit}
```

Подготовьте ожидаемый ключ хоста и учётные данные до запуска. Точка входа развёртывания приложения должна сериализовать конфликтующие обновления одной и той же инсталляции.

### Скрипт развёртывания {#deployment-script}

```typescript
// scripts/deploy.ts
import { ConfigurationManager, TargetResolver, createTargetEngine, Deployer } from '@xec-sh/ops';
const version = args[0] ?? process.env.RELEASE_COMMIT;
const environment = process.env.DEPLOY_TARGET ?? 'staging';
if (environment !== 'staging' && environment !== 'production') throw new Error('Select staging or production');
if (!version || !/^[a-f0-9]{40}$/.test(version)) throw new Error('Pass a full release commit');
const config = new ConfigurationManager();
await config.load();
const target = await new TargetResolver(config.getConfig()).resolve(`hosts.${environment}`);
const server = (await createTargetEngine(target)).cd('/srv/app');
const result = await Deployer.create({
  name: 'node-service',
  targets: [target.id],
  strategy: 'rolling',
  maxConcurrent: 1,
  abortOnFirstFailure: true,
  timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await server`npm run deploy:prepare -- ${ctx.version}`.signal(ctx.signal); },
    deploy: async ctx => { await server`npm run deploy:activate -- ${ctx.version}`.signal(ctx.signal); },
    verify: async ctx => (await server`npm run verify:release -- ${ctx.version}`.signal(ctx.signal).nothrow()).ok,
    rollback: async ctx => { await server`npm run deploy:restore-reviewed`.signal(ctx.signal); }
  }
}).deploy(version);
console.log(result);
if (!result.success) throw new Error('Deployment failed; inspect target and rollback results');
```

`deploy:prepare` проверяет архив, совместимость и доступный релиз для восстановления без переключения процессов. `deploy:activate` переключает инсталляцию. `verify:release` проверяет как идентичность релиза, так и его поведение. `deploy:restore-reviewed` восстанавливает надёжно сохранённое ранее принятое состояние и проверяет его; скрипт должен безопасно отрабатывать, даже если подготовка завершилась ошибкой до активации. Определите эти скрипты в целевом проекте. Результат `Deployer` в памяти не является долговечным журналом релизов.

### Предварительные проверки {#pre-deployment-checks}

Перед первой мутацией проверьте идентичность цели, доступное дисковое пространство, точный дайджест артефакта, совместимость схемы и артефакт для восстановления. Запустите объявленные проверки проекта:

```typescript
const server = $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app');
await server`node --version`;
await server`npm run deploy:preflight`;
```

Не переустанавливайте продакшен-зависимости в активном каталоге в качестве предварительной проверки.

### Пост-развёртывающая валидация {#post-deployment-validation}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const expected = args[0];
if (!expected) throw new Error('Pass the expected release identity');
await HealthChecker.create().http('https://staging.example.com/health', { status: 200, timeout: 3000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 1000 });
await $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app')
  `npm run verify:release -- ${expected}`;
```

Сам по себе код HTTP 200 не позволяет отличить новый релиз от старого процесса, который всё ещё обслуживает трафик.

## Развёртывание без простоя (Zero-Downtime) {#zero-downtime-deployment}

Доступность зависит от контракта готовности приложения, резерва мощностей, плавного завершения соединений (connection draining) и совместимых переходов состояния. Стратегия rolling управляет лишь порядком обновления целей; она не превратит один процесс или несовместимую миграцию в обновление без простоя. Проверьте фактический переход и восстановление, прежде чем давать такую гарантию.

## Развёртывание на основе Docker {#docker-based-deployment}

Используйте [рецепт развёртывания в Docker](docker-deploy.md) для работы с неизменяемым образом и явным проектом Compose. Избегайте сборки на каждом продакшен-хосте или перетегирования неизвестного образа как предыдущего релиза.

## Примеры использования {#usage-examples}

```bash
xec run scripts/deploy.ts 0123456789abcdef0123456789abcdef01234567
```

Идентификатор из примера необходимо заменить реальным подготовленным релизом, доступным для цели.

## Лучшие практики {#best-practices}

Разделяйте подготовку, активацию и приёмку. Сохраняйте предыдущий артефакт и политику восстановления данных. Используйте блокировку на уровне инсталляции, ограниченные по времени операции и явные проверки идентичности приложения. Не повторяйте частично выполненную мутацию, пока не станет известен её результат.

## Распространённые паттерны {#common-patterns}

### Конфигурация для конкретной среды {#environment-specific-configuration}

Разрешайте объявленную конфигурацию вместо интерпретации имени среды как имени хоста:

```typescript
import { ConfigurationManager, TargetResolver, createTargetEngine } from '@xec-sh/ops';
const environment = args[0];
if (environment !== 'staging' && environment !== 'production') throw new Error('Select staging or production');
const config = new ConfigurationManager();
await config.load();
const target = await new TargetResolver(config.getConfig()).resolve(`hosts.${environment}`);
const engine = await createTargetEngine(target);
await engine`hostname`;
```

Отсутствующая продакшен-цель завершается ошибкой; она никогда не переключается молча на локальную машину.

### Параллельное развёртывание {#parallel-deployment}

Для независимых инсталляций настройте `Deployer` со `strategy: 'rolling'` и проверенным ограничением `maxConcurrent`. Хуки должны разрешать `ctx.target` в движок соответствующей инсталляции. Избегайте оборачивания уже управляемого развёртывания в дополнительный неограниченный `Promise.all`.

### Последовательное развёртывание с валидацией {#sequential-deployment-with-validation}

Используйте `maxConcurrent: 1` и `abortOnFirstFailure: true`. Следующая цель запускается только после завершения хуков и проверки предыдущей цели; сбойная цель и пропущенные цели остаются видны в результате.

## Устранение неполадок {#troubleshooting}

### Сбой развёртывания {#deployment-fails}

Перед повторной попыткой проверьте результат и конкретную именованную цель:

```typescript
await $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app')`npm run deploy:status`;
```

Команда `deploy:status` приложения должна определять выбранный релиз и любой незавершённый переход.

### Процедура отката {#rollback-procedure}

Используйте зафиксированный релиз восстановления и его проверенный артефакт, а не угаданную ревизию Git. Хук отката имеет собственную ограниченную область восстановления, и его ошибка сообщается отдельно. Восстановление кода не отменяет изменения в базе данных; несовместимые миграции данных требуют собственного плана восстановления.

## Связанные темы {#related-topics}

- [Развёртывание в Docker](docker-deploy.md)
- [Проверки работоспособности](../maintenance/health-checks.md)
- [Резервное копирование и восстановление](../maintenance/backup-restore.md)
- [API развёртывания](../../ops/deploy.md)
