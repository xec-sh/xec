---
title: "Рецепт интеграции с GitLab CI"
description: "Переиспользование зафиксированной задачи проверки Xec и изоляция доступа к продакшену в отдельной задаче GitLab"
slug: "/ru/docs/recipes/integration/gitlab-ci"
locale: "ru"
canonicalId: "recipes/integration/gitlab-ci"
canonicalSha256: "d3f5575cf9148cfa"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Рецепт интеграции с GitLab CI {#gitlab-ci-integration-recipe}

## Справочник по реализации {#implementation-reference}

[Команда run](../../commands/built-in/run.md) выполняет задачу проекта.
Для явных зависимостей между операциями внутри задания используйте
[Pipeline API](../../ops/pipeline.md).

## Обзор {#overview}

Объявите [общую задачу ci](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)
в `.xec/config.yaml`. В этом примере используется npm. Зафиксируйте в репозитории
[настройки реестра проекта](../../introduction/installation.md#project-installation),
`package.json` с точной зависимостью CLI и `package-lock.json`. GitLab
предоставляет раннеры, артефакты заданий, защищённые переменные и планировщик.

## Базовая конфигурация GitLab CI {#basic-gitlab-ci-configuration}

### Простой конвейер с Xec {#simple-pipeline-with-xec}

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

Фиксируйте дайджест выбранного образа раннера для неизменяемости входных данных CI. Проверяйте изменения рабочего процесса с помощью [инструментов проверки конфигурации GitLab CI](https://docs.gitlab.com/ci/yaml/).

## Продвинутая конфигурация конвейера {#advanced-pipeline-configuration}

### Развёртывание в несколько сред {#multi-environment-deployment}

Приведённый ниже пример предполагает наличие защищённой команды проекта с именем `activate`.
Регистрируйте её только тогда, когда производитель артефакта может предоставить одобренный релиз
и его дайджест. Задача проверки выше запускает тесты и не создаёт релиз.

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

Команда должна отклонять отсутствующие свидетельства релиза и проверять артефакт
перед активацией. Настройте защищённые учётные данные и среду развёртывания
до включения задания. Группа ресурсов сериализует задания
внутри этого проекта.

## Настройка GitLab Runner {#gitlab-runner-configuration}

### Настройка Docker-исполнителя {#docker-executor-setup}

Выберите поддерживаемый образ раннера с Node 24 и инструментами, необходимыми для задания. Образ Node не включает автоматически Docker, kubectl, Helm или облачные CLI. Добавляйте их в проверенный образ раннера, вместо того чтобы устанавливать изменяемые инструменты внутри каждого скрипта.

### Исполнитель Kubernetes {#kubernetes-executor}

Раннер управляет идентичностью своего пода и ограничениями ресурсов. Предоставляйте заданию доступ только к тому пространству имён, которое требуется для развёртывания. Не монтируйте неограниченный сокет Docker хоста или kubeconfig с правами cluster-admin только ради запуска Xec.

## Управление секретами {#secret-management}

### Использование переменных GitLab CI {#using-gitlab-ci-variables}

```typescript
// Inside the project's activation command
const commit = process.env.RELEASE_COMMIT;
const target = process.env.DEPLOY_TARGET;
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('A full release commit is required');
if (target !== 'staging' && target !== 'production') throw new Error('Select a declared deployment target');
console.log(`Prepared inputs for ${target} at ${commit}`);
```

Используйте защищённые, маскированные или файловые переменные для учётных данных соответствующим образом; не печатайте их значения и не выводите окружение процесса целиком.

### Интеграция с Vault {#vault-integration}

Используйте настроенную в раннере интеграцию с внешними секретами для материализации ограниченных учётных данных. Xec потребляет итоговый файл или переменную окружения. Обмен токенов, аудитория и политика доверия принадлежат этой интеграции; скрипт не должен изобретать неаутентифицированный путь чтения Vault.

## Мониторинг и уведомления {#monitoring-and-notifications}

### Уведомления о статусе конвейера {#pipeline-status-notifications}

Предпочитайте встроенную интеграцию уведомлений провайдера. Пользовательский вебхук должен проверять ответ и не допускать попадания URL в журналы:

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

Запускайте это на этапе финализации провайдера; не позволяйте успешному уведомлению подменить исходный сбой задания.

## Стратегии кэширования {#caching-strategies}

### Эффективная настройка кэширования {#efficient-caching-configuration}

Кэшируйте загрузки пакетного менеджера по ключу lock-файла, как показано выше. Не допускайте попадания учётных данных и изменяемого состояния развёртывания в кэш. Восстановленный кэш не заменяет установку по lock-файлу или проверку артефакта.

## Оптимизация производительности {#performance-optimization}

### Параллельное выполнение заданий {#parallel-job-execution}

Используйте задания GitLab для независимых шардов ОС/среды выполнения или тестов, а общий `Pipeline` Xec — для шагов внутри задания. Избегайте умножения обоих уровней параллелизма сверх ёмкости раннера.

## Особенности GitLab {#gitlab-specific-features}

### Конвейеры для запросов на слияние {#merge-request-pipelines}

Запускайте проверку в merge request без раскрытия учётных данных продакшена. Конвейер запроса на слияние не является авторизацией на развёртывание его исходного кода в защищённую среду.

### Динамические дочерние конвейеры {#dynamic-child-pipelines}

Генерируйте дочернюю конфигурацию только из проверенных данных репозитория и валидируйте её парсером GitLab. Держите выполнение задач Xec в явной точке входа скрипта дочернего задания; не вычисляйте произвольную конфигурацию как JavaScript.

## Конфигурация Xec для GitLab {#xec-configuration-for-gitlab}

После установки через `npm ci` выполните предварительный просмотр той же задачи из корня проекта.

```bash
npx --no-install xec run ci --dry-run
npx --no-install xec run ci
```

Храните список проверок внутри задачи. Задание GitLab определяет, когда она запускается и
кто может использовать её результаты.

## Характеристики производительности {#performance-characteristics}

### Производительность конвейера {#pipeline-performance}

Измеряйте длительность установки, сборки, тестирования и доставки по отдельности. Переиспользуйте принятый артефакт после проверки, вместо того чтобы повторять сборку во время публикации.

### Выполнение заданий {#job-execution}

Задавайте крайние сроки заданий провайдера и тайм-ауты операций на основе измеренной работы. Отмена должна дождаться очистки собственных процессов, прежде чем другое задание переиспользует ту же установку.

## Устранение неполадок {#troubleshooting}

### Частые проблемы {#common-issues}

Отсутствующий CLI указывает на неполную установку по lock-файлу. Ошибка разрешения цели указывает на отсутствующую конфигурацию проекта. Сбой облачной авторизации относится к контракту учётных данных задания. Диагностируйте отказавший уровень, вместо того чтобы повторять всё развёртывание целиком.

## Связанные рецепты {#related-recipes}

- [GitHub Actions](github-actions.md)
- [Jenkins](jenkins.md)
- [Развёртывание Node.js](../deployment/node-app-deploy.md)

## Смотрите также {#see-also}

- [Pipeline API](../../ops/pipeline.md)
- [Конфигурация](../../configuration/overview.md)
