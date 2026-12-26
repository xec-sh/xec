---
title: "Розгортання Node.js-застосунку"
description: "Розгортайте сервіси Node.js із явними контрактами випуску та приймання"
slug: "/uk/docs/recipes/deployment/node-app-deploy"
locale: "uk"
canonicalId: "recipes/deployment/node-app-deploy"
canonicalSha256: "e0c36e193119b77b"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Розгортання Node.js-застосунку {#nodejs-application-deployment}

## Проблема {#problem}

Оновлення початкового коду, встановлення залежностей, перемикання процесу та працездатний застосунок — це різні стани. Розгортання повинно зберігати це розрізнення та забезпечувати відомий шлях відновлення.

## Рішення {#solution}

Використовуйте спільний `Deployer` для координації цілей. Застосунок сам володіє встановленням випусків, менеджером процесів, сумісністю бази даних і надійним записом попереднього випуску. Xec координує хуки та звітує про результат кожної цілі; він не виводить цей протокол із `git pull` або назви процесу.

## Швидкий приклад {#quick-example}

На цілі вже є перевірені package-скрипти `deploy:release` і `verify:release`. Передавайте незмінний ідентифікатор випуску замість `latest`.

```typescript
const version = args[0];
if (!version || !/^[a-f0-9]{40}$/.test(version)) throw new Error('Pass a full release commit');
const server = $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app');
await server`npm run deploy:release -- ${version}`;
await server`npm run verify:release -- ${version}`;
```

Ці два package-скрипти повинні справді встановлювати/активувати й перевіряти відповідний випуск. Xec не надає команд із такими специфічними для застосунку назвами.

## Повний рецепт розгортання {#complete-deployment-recipe}

### Конфігурація {#configuration}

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

Підготуйте очікуваний ключ хоста та облікові дані перед запуском. Точка входу розгортання застосунку повинна серіалізувати конфліктні оновлення однієї й тієї самої інсталяції.

### Скрипт розгортання {#deployment-script}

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

`deploy:prepare` перевіряє архів, сумісність і доступний випуск для відновлення без перемикання процесів. `deploy:activate` перемикає інсталяцію. `verify:release` перевіряє як ідентичність, так і поведінку. `deploy:restore-reviewed` відновлює надійно зафіксований попередньо прийнятий стан і перевіряє його; він має бути безпечним, якщо підготовка завершилася збоєм до активації. Визначте ці скрипти в цільовому проєкті. Результат `Deployer` у пам'яті не є довготривалим журналом випусків.

### Перевірки перед розгортанням {#pre-deployment-checks}

Перед першою мутацією перевірте ідентичність цілі, вільний дисковий простір, точний дайджест артефакту, сумісність схеми та артефакт для відновлення. Запустіть оголошені перевірки проєкту:

```typescript
const server = $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app');
await server`node --version`;
await server`npm run deploy:preflight`;
```

Не перевстановлюйте продакшен-залежності в активному каталозі як попередню перевірку.

### Валідація після розгортання {#post-deployment-validation}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const expected = args[0];
if (!expected) throw new Error('Pass the expected release identity');
await HealthChecker.create().http('https://staging.example.com/health', { status: 200, timeout: 3000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 1000 });
await $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app')
  `npm run verify:release -- ${expected}`;
```

Самого HTTP 200 недостатньо, щоб відрізнити новий випуск від старого процесу, який усе ще обслуговує трафік.

## Розгортання без простою {#zero-downtime-deployment}

Доступність залежить від контракту готовності застосунку, резервної потужності, коректного завершення активних з'єднань (connection draining) і сумісних переходів стану. Поетапна (rolling) стратегія керує лише порядком оновлення цілей; вона не перетворить одиничний процес або несумісну міграцію на оновлення без простою. Протестуйте реальний перехід і відновлення, перш ніж давати таку гарантію.

## Розгортання на основі Docker {#docker-based-deployment}

Використовуйте [рецепт розгортання Docker](docker-deploy.md) для незмінного образу та явного проєкту Compose. Уникайте збирання на кожному продакшен-хості або перетеговування невідомого образу як попереднього випуску.

## Приклади використання {#usage-examples}

```bash
xec run scripts/deploy.ts 0123456789abcdef0123456789abcdef01234567
```

Прикладовий ідентифікатор потрібно замінити на справжній підготовлений випуск, доступний на цілі.

## Найкращі практики {#best-practices}

Розділяйте підготовку, активацію та приймання. Зберігайте попередній артефакт і політику відновлення даних. Використовуйте блокування на рівні кожної інсталяції, обмежені за часом операції та явні перевірки ідентичності застосунку. Не повторюйте частково виконану мутацію, доки її результат невідомий.

## Поширені шаблони {#common-patterns}

### Конфігурація для окремого середовища {#environment-specific-configuration}

Визначайте оголошену конфігурацію замість інтерпретації назви середовища як імені хоста:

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

Відсутня продакшен-ціль завершується помилкою; вона ніколи мовчки не обирає локальну машину.

### Паралельне розгортання {#parallel-deployment}

Для незалежних інсталяцій налаштуйте `Deployer` зі значеннями `strategy: 'rolling'` і перевіреним лімітом `maxConcurrent`. Хуки повинні розв'язувати `ctx.target` у рушій відповідної інсталяції. Уникайте ще одного необмеженого `Promise.all` поверх уже керованого розгортання.

### Послідовне розгортання з валідацією {#sequential-deployment-with-validation}

Використовуйте `maxConcurrent: 1` і `abortOnFirstFailure: true`. Наступна ціль запускається лише після завершення хуків і перевірки попередньої цілі; ціль із помилкою та пропущені цілі залишаються видимими в результаті.

## Усунення несправностей {#troubleshooting}

### Розгортання завершується збоєм {#deployment-fails}

Перед повторною спробою перевірте результат і вказану ціль:

```typescript
await $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app')`npm run deploy:status`;
```

Команда `deploy:status` застосунку повинна визначати обраний випуск і будь-який незавершений перехід.

### Процедура відкату {#rollback-procedure}

Використовуйте зафіксований випуск відновлення та його перевірений артефакт, а не вгадану ревізію Git. Хук відкату має власну обмежену область відновлення, а про його помилку повідомляється окремо. Відновлення коду не скасовує змін у базі даних; несумісні міграції даних потребують власного плану відновлення.

## Пов'язані теми {#related-topics}

- [Розгортання Docker](docker-deploy.md)
- [Перевірки працездатності](../maintenance/health-checks.md)
- [Резервне копіювання та відновлення](../maintenance/backup-restore.md)
- [API розгортання](../../ops/deploy.md)
