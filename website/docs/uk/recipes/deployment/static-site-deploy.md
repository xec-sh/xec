---
title: "Розгортання статичного сайту"
description: "Публікація підготовленого статичного сайту та перевірка його реального джерела обслуговування"
slug: "/uk/docs/recipes/deployment/static-site-deploy"
locale: "uk"
canonicalId: "recipes/deployment/static-site-deploy"
canonicalSha256: "cec61910572a5768"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Розгортання статичного сайту {#static-site-deployment}

## Проблема {#problem}

Потрібно опублікувати відомий статичний артефакт, не втрачаючи попереднього релізу та не плутаючи успішне завантаження файлів із фактичним обслуговуванням нового вмісту.

## Рішення {#solution}

Збирайте сайт один раз, зберігайте вихідні файли та ідентифікатор релізу, а потім використовуйте шлях розгортання, передбачений провайдером хостингу. Xec оркеструє цей процес і перевіряє його результат. Інвалідація кешу та активація джерела (origin) — це окремі операції.

## Швидкий приклад {#quick-example}

Цей сценарій розміщує підготовлену збірку за незмінним префіксом S3. Він навмисно не видаляє поточний сайт і не змінює його джерело обслуговування:

```typescript
const bucket = process.env.SITE_BUCKET;
const commit = args[0];
if (!bucket || !/^[a-z0-9][a-z0-9.-]+$/.test(bucket)) throw new Error('Select SITE_BUCKET');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Pass the prepared source commit');
await $`npm run verify:site-artifact -- ${commit}`;
const destination = `s3://${bucket}/releases/${commit}/`;
await $`aws s3 cp dist/ ${destination} --recursive`;
console.log(`Staged ${destination}; origin activation and acceptance are still required`);
```

`verify:site-artifact` — це перевірка проєкту, яка підтверджує, що `dist/` належить саме цьому коміту. Налаштовуйте облікові дані AWS поза скриптом.

## Повні рецепти розгортання {#complete-deployment-recipes}

### Конфігурація {#configuration}

```yaml
version: '1.0'
tasks:
  site:build:
    command: npm run build
  site:stage:
    params:
      - name: commit
        required: true
    command: xec run scripts/stage-site.ts ${params.commit}
  site:deploy:
    params:
      - name: commit
        required: true
    command: xec run scripts/deploy-site.ts ${params.commit}
```

Тримайте збірку та завантаження окремо, щоб повторні спроби не перезбирали інший артефакт непомітно.

### Багатоплатформний скрипт розгортання {#multi-platform-deployment-script}

Використовуйте одну перевірену точку входу провайдера замість вигадування універсальної реалізації перемикання джерела. Ці скрипти проєкту реалізують контракти розгортання та відновлення для вказаного хоста:

```typescript
// scripts/deploy-site.ts
import { Deployer } from '@xec-sh/ops';
const provider = process.env.SITE_PROVIDER;
const commit = args[0];
if (provider !== 's3' && provider !== 'nginx') throw new Error('Select s3 or nginx');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Pass a full commit');
const result = await Deployer.create({
  name: 'static-site', targets: [provider], strategy: 'all-at-once', timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await ctx.exec`npm run site:prepare -- ${ctx.target} ${ctx.version}`; },
    deploy: async ctx => { await ctx.exec`npm run site:activate -- ${ctx.target} ${ctx.version}`; },
    verify: async ctx => (await ctx.exec`npm run site:verify -- ${ctx.target} ${ctx.version}`).ok,
    rollback: async ctx => { await ctx.exec`npm run site:restore-reviewed -- ${ctx.target}`; }
  }
}).deploy(commit);
console.log(result);
if (!result.success) throw new Error('Site activation or acceptance failed');
```

Для S3 проєкт керує префіксом бакета та джерелом CDN. Для Nginx — незмінним каталогом і селектором обслуговування. `site:verify` має запитувати публічне джерело та порівнювати очікуваний маркер релізу. Зберігайте попередній селектор і артефакт; відкат коду не відкочує зовнішні дані.

### Розгортання CDN з оптимізацією {#cdn-deployment-with-optimization}

Після успішного перемикання джерела інвалідуйте лише ті шляхи, яких вимагає обрана політика кешування, та дочекайтеся завершення цієї інвалідації:

```typescript
const distribution = process.env.CLOUDFRONT_DISTRIBUTION;
if (!distribution) throw new Error('CLOUDFRONT_DISTRIBUTION is required');
const id = (await $`aws cloudfront create-invalidation --distribution-id ${distribution} --paths ${'/*'} --query Invalidation.Id --output text`.text()).trim();
if (!id || id === 'None') throw new Error('CloudFront did not return an invalidation ID');
await $`aws cloudfront wait invalidation-completed --distribution-id ${distribution} --id ${id}`.timeout(660_000);
```

[Засіб очікування інвалідації AWS](https://docs.aws.amazon.com/cli/latest/reference/cloudfront/wait/invalidation-completed.html) підтверджує завершення інвалідації, а не коректність роботи застосунку. Після цього завантажте й перевірте публічний реліз.

## Керування SSL-сертифікатами {#ssl-certificate-management}

Використовуйте життєвий цикл сертифікатів провайдера хостингу або [рецепт оновлення сертифікатів](../maintenance/certificate-renewal.md) для явно керованого хоста. Не генеруйте конфігурацію Nginx, яка мовчки вимикає перевірку сертифіката або перезаписує слухач (listener) іншого сайту.

## Оптимізація продуктивності {#performance-optimization}

Дозвольте збирачу сайту відповідати за стиснення, хеші вмісту та карти джерел (source maps). Завантажуйте незмінні ресурси з їхньою перевіреною політикою кешування, а HTML і метадані релізу залишайте придатними для повторної валідації. Не перейменовуйте та не стискайте файли gzip після генерації посилань на них, якщо інструмент збірки також не оновлює ці посилання.

## Приклади використання {#usage-examples}

```bash
xec run scripts/stage-site.ts 0123456789abcdef0123456789abcdef01234567
SITE_PROVIDER=s3 xec run scripts/deploy-site.ts 0123456789abcdef0123456789abcdef01234567
```

Використовуйте реальний підготовлений коміт і реалізуйте названі обробники провайдера перед активацією.

## Найкращі практики {#best-practices}

Перевіряйте відносні шляхи до ресурсів, перенаправлення, якірні фрагменти та базовий URL продакшну. Зберігайте попередньо прийнятий артефакт. Перевіряйте як HTML, так і типові ресурси через реальне публічне джерело, включно із заголовками кешування.

## Усунення несправностей {#troubleshooting}

### Проблеми з кешем {#cache-issues}

```typescript
const origin = process.env.SITE_URL;
if (!origin || new URL(origin).protocol !== 'https:') throw new Error('Select an HTTPS SITE_URL');
const response = await fetch(origin, { signal: AbortSignal.timeout(5000) });
console.log({ status: response.status, cacheControl: response.headers.get('cache-control'), age: response.headers.get('age') });
if (!response.ok) throw new Error('Published site is not reachable');
```

Перевірте вибір джерела перед повторною інвалідацією кешу.

### Помилки CORS {#cors-errors}

Налаштовуйте лише ті джерела (origins), методи та заголовки, які потрібні застосунку. CORS — це політика браузера; вона не автентифікує доступ до приватного бакета й не замінює перевірку авторизації доступу до файлу.

## Пов'язані теми {#related-topics}

- [Розгортання в Docker](docker-deploy.md)
- [GitHub Actions](../integration/github-actions.md)
- [Оновлення сертифікатів](../maintenance/certificate-renewal.md)
