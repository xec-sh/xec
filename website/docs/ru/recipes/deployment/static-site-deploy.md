---
title: "Развёртывание статических сайтов"
description: "Публикация собранного статического сайта и проверка фактического источника отдачи"
slug: "/ru/docs/recipes/deployment/static-site-deploy"
locale: "ru"
canonicalId: "recipes/deployment/static-site-deploy"
canonicalSha256: "cec61910572a5768"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Развёртывание статических сайтов {#static-site-deployment}

## Задача {#problem}

Опубликовать известный статический артефакт, не потеряв предыдущий релиз и не перепутав успешную загрузку файлов с фактической раздачей нового содержимого.

## Решение {#solution}

Соберите сайт один раз, сохраните результат сборки и идентификатор релиза, затем используйте штатный путь развёртывания провайдера хостинга. Xec оркестрирует этот путь и проверяет результат. Инвалидация кэша и переключение источника отдачи (origin) — это отдельные операции.

## Быстрый пример {#quick-example}

Этот сценарий размещает готовую сборку по неизменяемому префиксу в S3. Он намеренно не удаляет текущий сайт и не меняет его источник отдачи:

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

`verify:site-artifact` — это проверка проекта, подтверждающая, что каталог `dist/` соответствует этому коммиту. Учётные данные AWS настраиваются вне скрипта.

## Полные рецепты развёртывания {#complete-deployment-recipes}

### Конфигурация {#configuration}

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

Разделяйте сборку и загрузку, чтобы повторные попытки не пересобрали незаметно другой артефакт.

### Мультиплатформенный скрипт развёртывания {#multi-platform-deployment-script}

Используйте одну проверенную точку входа провайдера вместо изобретения универсальной реализации переключения источников. Эти скрипты проекта реализуют контракты развёртывания и восстановления для указанного хоста:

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

В случае S3 проект управляет префиксом бакета и источником CDN. В случае Nginx он управляет неизменяемым каталогом и селектором обслуживания. Задача `site:verify` должна запрашивать публичный адрес и сверять ожидаемый маркер релиза. Сохраняйте предыдущий селектор и артефакт; откат кода не откатывает внешние данные.

### Развёртывание через CDN с оптимизацией {#cdn-deployment-with-optimization}

После успешного переключения источника инвалидируйте только пути, требуемые выбранной политикой кэширования, и дождитесь завершения инвалидации:

```typescript
const distribution = process.env.CLOUDFRONT_DISTRIBUTION;
if (!distribution) throw new Error('CLOUDFRONT_DISTRIBUTION is required');
const id = (await $`aws cloudfront create-invalidation --distribution-id ${distribution} --paths ${'/*'} --query Invalidation.Id --output text`.text()).trim();
if (!id || id === 'None') throw new Error('CloudFront did not return an invalidation ID');
await $`aws cloudfront wait invalidation-completed --distribution-id ${distribution} --id ${id}`.timeout(660_000);
```

Команда [ожидания инвалидации AWS](https://docs.aws.amazon.com/cli/latest/reference/cloudfront/wait/invalidation-completed.html) подтверждает завершение самой инвалидации, но не корректность работы приложения. После этого обязательно запросите и проверьте публичный релиз.

## Управление SSL-сертификатами {#ssl-certificate-management}

Используйте жизненный цикл сертификатов провайдера хостинга или [рецепт обновления сертификатов](../maintenance/certificate-renewal.md) для явно управляемого хоста. Не генерируйте конфигурацию Nginx, которая незаметно отключает проверку сертификата или перезаписывает блок `listener` другого сайта.

## Оптимизация производительности {#performance-optimization}

Позвольте сборщику сайта управлять сжатием, хешами содержимого и картами исходного кода (source maps). Загружайте неизменяемые ресурсы с соответствующей политикой кэширования, а для HTML и метаданных релиза оставляйте возможность ревалидации. Не переименовывайте и не сжимайте gzip файлы после генерации ссылок, если инструмент сборки также не обновляет эти ссылки.

## Примеры использования {#usage-examples}

```bash
xec run scripts/stage-site.ts 0123456789abcdef0123456789abcdef01234567
SITE_PROVIDER=s3 xec run scripts/deploy-site.ts 0123456789abcdef0123456789abcdef01234567
```

Используйте реальный подготовленный коммит и реализуйте указанные перехватчики (hooks) провайдера до активации.

## Лучшие практики {#best-practices}

Проверяйте относительные пути к ресурсам, перенаправления, якорные ссылки и базовый URL продакшена. Сохраняйте ранее принятый артефакт. Проверяйте и HTML, и типовые статические ресурсы через реальный публичный адрес, включая заголовки кэширования.

## Устранение неполадок {#troubleshooting}

### Проблемы с кэшем {#cache-issues}

```typescript
const origin = process.env.SITE_URL;
if (!origin || new URL(origin).protocol !== 'https:') throw new Error('Select an HTTPS SITE_URL');
const response = await fetch(origin, { signal: AbortSignal.timeout(5000) });
console.log({ status: response.status, cacheControl: response.headers.get('cache-control'), age: response.headers.get('age') });
if (!response.ok) throw new Error('Published site is not reachable');
```

Перед повторной инвалидацией кэша проверьте, какой источник (origin) выбран в данный момент.

### Ошибки CORS {#cors-errors}

Настраивайте только те источники (origins), методы и заголовки, которые действительно нужны приложению. CORS — это политика браузера; он не аутентифицирует доступ к приватному бакету и не заменяет проверку авторизации доступа к файлам.

## Связанные темы {#related-topics}

- [Развёртывание в Docker](docker-deploy.md)
- [GitHub Actions](../integration/github-actions.md)
- [Обновление сертификатов](../maintenance/certificate-renewal.md)
