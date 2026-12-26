---
title: "Рецепт інтеграції з GitLab CI"
description: "Повторне використання зафіксованого завдання перевірки Xec і відокремлення доступу до production в окремому завданні GitLab."
slug: "/uk/docs/recipes/integration/gitlab-ci"
locale: "uk"
canonicalId: "recipes/integration/gitlab-ci"
canonicalSha256: "d3f5575cf9148cfa"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Рецепт інтеграції з GitLab CI {#gitlab-ci-integration-recipe}

## Довідник реалізації {#implementation-reference}

[Команда run](../../commands/built-in/run.md) виконує завдання проєкту.
Для явних залежностей між операціями в межах одного завдання (job) використовуйте
[Pipeline API](../../ops/pipeline.md).

## Огляд {#overview}

Оголосіть [спільне завдання ci](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)
у `.xec/config.yaml`. У цьому прикладі використовується npm. Закомітьте
[налаштування реєстру проєкту](../../introduction/installation.md#project-installation),
`package.json` із точною версією залежності CLI та `package-lock.json`. GitLab
надає виконавці (runners), артефакти завдань, захищені змінні та планування запусків.

## Базова конфігурація GitLab CI {#basic-gitlab-ci-configuration}

### Простий конвеєр із Xec {#simple-pipeline-with-xec}

```yaml
image: node:24-bookworm-slim
stages: [verify, deploy]
variables:
  npm_config_cache: $CI_PROJECT_DIR/.npm
default:
  before_script:
    - npm ci
  cache:
    key:
      files: [package-lock.json]
    paths: [.npm/]
verify:
  stage: verify
  script:
    - npx --no-install xec run ci
```

Зафіксуйте дайджест вибраного образу виконавця для незмінних вхідних даних CI. Перевіряйте зміни робочих процесів за допомогою [інструментів конфігурації CI від GitLab](https://docs.gitlab.com/ci/yaml/).

## Розширена конфігурація конвеєра {#advanced-pipeline-configuration}

### Багатосередовищне розгортання {#multi-environment-deployment}

Наведений нижче приклад передбачає захищену проєктну команду з назвою `activate`.
Реєструйте її лише тоді, коли постачальник артефактів може надати схвалений реліз
і його дайджест. Наведене вище завдання перевірки запускає тести й не створює релізу.

```yaml
# Additional job in the pipeline above.
deploy-production:
  stage: deploy
  needs: [verify]
  environment: production
  resource_group: production
  rules:
    - if: '$CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH'
      when: manual
  script:
    - npx --no-install xec activate
  variables:
    RELEASE_COMMIT: $CI_COMMIT_SHA
    DEPLOY_TARGET: production
```

Команда повинна відхиляти відсутні докази релізу та перевіряти артефакт
перед активацією. Налаштуйте захищені облікові дані та середовище
розгортання перед увімкненням завдання. Група ресурсів (resource group) упорядковує завдання
послідовно в межах цього проєкту.

## Налаштування GitLab Runner {#gitlab-runner-configuration}

### Налаштування Docker Executor {#docker-executor-setup}

Виберіть підтримуваний образ виконавця Node 24 з інструментами, потрібними для завдання. Образ Node не містить автоматично Docker, kubectl, Helm чи хмарних CLI. Додавайте їх через перевірений образ виконавця, а не встановлюйте змінні інструменти всередині кожного скрипту.

### Kubernetes Executor {#kubernetes-executor}

Виконавець володіє ідентичністю свого пода та обмеженнями ресурсів. Надавайте завданню лише той доступ до простору імен, який потрібен для розгортання. Не монтуйте необмежений сокет Docker хоста чи kubeconfig із правами cluster-admin лише для запуску Xec.

## Керування секретами {#secret-management}

### Використання змінних GitLab CI {#using-gitlab-ci-variables}

```typescript
// Inside the project's activation command
const commit = process.env.RELEASE_COMMIT;
const target = process.env.DEPLOY_TARGET;
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('A full release commit is required');
if (target !== 'staging' && target !== 'production') throw new Error('Select a declared deployment target');
console.log(`Prepared inputs for ${target} at ${commit}`);
```

За потреби використовуйте захищені, масковані або файлові змінні для облікових даних; не друкуйте їхні значення та не виводьте дамп оточення процесу.

### Інтеграція з Vault {#vault-integration}

Використовуйте налаштовану у виконавці інтеграцію зовнішніх секретів для матеріалізації обмеженого облікового запису. Xec споживає отриманий файл або змінну оточення. Обмін токенами, аудиторія та політика довіри належать цій інтеграції; скрипт не повинен вигадувати неавтентифікований шлях читання з Vault.

## Моніторинг і сповіщення {#monitoring-and-notifications}

### Сповіщення про статус конвеєра {#pipeline-status-notifications}

Надавайте перевагу вбудованій інтеграції сповіщень провайдера. Власний вебхук повинен перевіряти свою відповідь і не виводити URL у журнали:

```typescript
const webhook = process.env.STATUS_WEBHOOK;
if (!webhook) throw new Error('STATUS_WEBHOOK is required');
const response = await fetch(webhook, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ project: process.env.CI_PROJECT_PATH, pipeline: process.env.CI_PIPELINE_ID, status: process.env.CI_JOB_STATUS }),
  signal: AbortSignal.timeout(5000)
});
if (!response.ok) throw new Error(`Notification failed (${response.status})`);
```

Виконуйте це на завершальному етапі провайдера; не дозволяйте успішному сповіщенню замінювати початковий збій завдання.

## Стратегії кешування {#caching-strategies}

### Ефективна конфігурація кешування {#efficient-caching-configuration}

Кешуйте завантаження менеджера пакетів за ключем файлу блокування (lockfile), як показано вище. Тримайте облікові дані та змінний стан розгортання поза кешем. Відновлений кеш не замінює інсталяцію з lockfile або верифікацію артефактів.

## Оптимізація продуктивності {#performance-optimization}

### Паралельне виконання завдань {#parallel-job-execution}

Використовуйте завдання GitLab для незалежних шардованих наборів ОС/середовища виконання чи тестів, а спільний `Pipeline` від Xec — для кроків у межах одного завдання. Уникайте перемноження обох рівнів конкурентності понад потужність виконавця.

## Особливості GitLab {#gitlab-specific-features}

### Конвеєри для запитів на злиття (Merge Request Pipelines) {#merge-request-pipelines}

Запускайте перевірку на запитах на злиття без розкриття production-облікових даних. Конвеєр запиту на злиття не є авторизацією для розгортання його коду в захищене середовище.

### Динамічні дочірні конвеєри {#dynamic-child-pipelines}

Генеруйте дочірню конфігурацію лише з перевірених даних репозиторію та валідуйте її парсером GitLab. Залишайте виконання завдань Xec у явній точці входу скрипту дочірнього завдання; не обчислюйте довільну конфігурацію як JavaScript.

## Конфігурація Xec для GitLab {#xec-configuration-for-gitlab}

Після інсталяції через `npm ci` виконайте попередній перегляд того самого завдання з кореня проєкту.

```bash
npx --no-install xec run ci --dry-run
npx --no-install xec run ci
```

Зберігайте список перевірок у завданні. Завдання GitLab визначає, коли воно запускається і
хто може споживати його результати.

## Характеристики продуктивності {#performance-characteristics}

### Продуктивність конвеєра {#pipeline-performance}

Вимірюйте тривалість інсталяції, збірки, тестування та доставки окремо. Повторно використовуйте схвалений артефакт після верифікації замість повторення збірки під час публікації.

### Виконання завдань {#job-execution}

Задавайте тайм-аути завдань провайдера та тайм-аути операцій на основі виміряної роботи. Скасування повинно дочекатися очищення власних процесів перед тим, як інше завдання повторно використає ту саму інсталяцію.

## Усунення несправностей {#troubleshooting}

### Поширені проблеми {#common-issues}

Відсутність CLI свідчить про неповну інсталяцію за lockfile. Збій розв'язання цілі вказує на відсутню конфігурацію проєкту. Помилка хмарної авторизації стосується контракту облікових даних завдання. Діагностуйте рівень, де стався збій, замість повторного запуску всього розгортання.

## Пов'язані рецепти {#related-recipes}

- [GitHub Actions](github-actions.md)
- [Jenkins](jenkins.md)
- [Розгортання Node.js](../deployment/node-app-deploy.md)

## Дивіться також {#see-also}

- [Pipeline API](../../ops/pipeline.md)
- [Конфігурація](../../configuration/overview.md)
