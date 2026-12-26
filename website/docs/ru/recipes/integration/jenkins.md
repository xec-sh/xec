---
title: "Рецепт интеграции с Jenkins"
description: "Использование одной и той же задачи проверки Xec в декларативных и скриптовых конвейерах Jenkins."
slug: "/ru/docs/recipes/integration/jenkins"
locale: "ru"
canonicalId: "recipes/integration/jenkins"
canonicalSha256: "eea4b669745d8c40"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Рецепт интеграции с Jenkins {#jenkins-integration-recipe}

## Ссылка на реализацию {#implementation-reference}

`apps/xec/src/commands/run.ts` реализует точку входа для запуска скриптов; `packages/ops/src/pipeline/index.ts` предоставляет общие шаги и результаты.

## Обзор {#overview}

Jenkins управляет выбором агентов, учётными данными и границами заданий. Используйте [общую задачу ci](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline), чтобы у разработчиков и Jenkins был единый список проверок. Выберите любой из двух стилей конвейера ниже.

## Декларативный конвейер {#declarative-pipeline}

### Базовый конвейер Jenkins {#basic-jenkins-pipeline}

Выделите агента с меткой `node24`, установленной Node 24 и необходимыми инструментами. В этих примерах используется npm. Зафиксируйте в репозитории [настройки реестра проекта](../../introduction/installation.md#project-installation), закреплённую версию зависимости `@xec-sh/cli` и lock-файл npm.

```groovy
pipeline {
  agent { label 'node24' }
  options {
    disableConcurrentBuilds()
    timeout(time: 30, unit: 'MINUTES')
  }
  stages {
    stage('Install') { steps { sh 'npm ci' } }
    stage('Verify') { steps { sh 'npx --no-install xec run ci' } }
  }
}
```

В этом примере используются шаги Unix-агента. На агенте Windows применяйте шаг Jenkins `bat` или `powershell`. Доступные директивы и плагины см. в документации по [синтаксису конвейеров Jenkins](https://www.jenkins.io/doc/book/pipeline/syntax/).

## Расширенный конвейер с Docker {#advanced-pipeline-with-docker}

### Многоэтапный конвейер Docker {#multi-stage-docker-pipeline}

Используйте проверенного агента с поддержкой Docker только тогда, когда приложение действительно собирает или разворачивает образы. Храните проверку дайджеста образа и приёмку артефакта в скрипте развёртывания Xec самого приложения. Запуск Xec внутри контейнера не даёт автоматически безопасного доступа к демону Docker на хосте.

## Скриптовый конвейер {#scripted-pipeline}

### Динамическая генерация конвейера {#dynamic-pipeline-generation}

```groovy
node('node24') {
  checkout scm
  stage('Install') { sh 'npm ci' }
  stage('Verify') { sh 'npx --no-install xec run ci' }
}
```

Ограничивайте динамически выбираемые этапы только проверенными данными проекта. Не формируйте команды оболочки из текста pull request.

## Общая библиотека Jenkins {#jenkins-shared-library}

### Библиотека конвейеров Xec {#xec-pipeline-library}

Сосредоточьте выбор агентов и привязку учётных данных в общей библиотеке. Из проверяемого проекта вызывайте `npx --no-install xec run ci`. В таком случае изменение набора проверок потребует одного ревью в репозитории проекта.

## Конвейер Blue Ocean {#blue-ocean-pipeline}

### Визуальная настройка конвейера {#visual-pipeline-configuration}

Называйте этапы Jenkins по значимым границам, таким как установка, проверка и активация. Структурированные события конвейера Xec описывают шаги внутри этапа. Визуализатор меняет представление, а не контракт выполнения.

## Jenkins Configuration as Code {#jenkins-configuration-as-code}

### JCasC с заданиями Xec {#jcasc-with-xec-jobs}

Управляйте метками агентов, учётными данными и конфигурацией заданий через установленный плагин Jenkins Configuration as Code и плагины заданий. Xec не предоставляет отдельной схемы JCasC. Проверяйте конфигурацию на соответствие точным версиям плагинов на данном контроллере.

## Управление учётными данными {#credentials-management}

### Использование учётных данных Jenkins {#using-jenkins-credentials}

В отдельном защищённом задании привязывайте учётные данные только на время выполнения одобренной [команды проекта](../../commands/custom/creating-commands.md). В этом примере предполагается наличие определённой в проекте команды `activate`, которая проверяет прошедший ревью staging-релиз. Никогда не запускайте это задание на недоверенной ветке или коммите.

```groovy
node('node24') {
  checkout scm
  sh 'npm ci'
  withCredentials([string(credentialsId: 'staging-deploy-token', variable: 'DEPLOY_TOKEN')]) {
    sh 'npx --no-install xec activate'
  }
}
```

Команда читает `process.env.DEPLOY_TOKEN` и не должна допускать попадания этого токена в журналы. Права на развёртывание по-прежнему определяются настроенным провайдером.

## Мониторинг производительности {#performance-monitoring}

### Сбор метрик конвейера {#pipeline-metrics-collection}

Фиксируйте длительность и код завершения этапа проверки. Если задание уже использует [Ops-конвейер](../../ops/pipeline.md), результат его запуска также содержит `duration`, `status` и разбивку по шагам. Собирайте эти данные из исходного запуска. Сохраняйте информацию о неудачном исходе, даже если выгрузка метрик прошла успешно.

## Агенты Jenkins с Xec {#jenkins-agents-with-xec}

### Конфигурация агента Docker {#docker-agent-configuration}

Собирайте образ агента на основе проверенного базового образа Node 24 и закрепляйте его дайджест в Jenkins. Устанавливайте зависимости проекта по lock-файлу во время задания. Храните учётные данные SSH, реестра и облака вне образа.

### Агент Kubernetes {#kubernetes-agent}

Плагин Kubernetes для Jenkins владеет подом агента. Его сервисный аккаунт должен соответствовать необходимым правам задания, а лимиты ресурсов должны учитывать объявленный параллелизм. Агент Kubernetes сам по себе не является целевой средой развёртывания.

## Конфигурация Xec для Jenkins {#xec-configuration-for-jenkins}

Перед изменением конфигурации агента воспроизведите выполнение задания из корня репозитория на той же версии Node.

```bash
npm ci
npx --no-install xec inspect tasks
npx --no-install xec run ci
```

Если задача `ci` отсутствует, проверьте объявление задач и рабочую директорию.

## Характеристики производительности {#performance-characteristics}

### Производительность конвейера {#pipeline-performance}

Измеряйте установку пакетов, компиляцию, тесты и передачу файлов раздельно. Переиспользуйте проверенные артефакты и кэши загрузки пакетов, не кэшируя при этом учётные данные или изменяемое состояние установки.

### Советы по оптимизации {#optimization-tips}

Распараллеливайте независимые задания проверки в пределах ёмкости агентов. Сериализуйте операции, изменяющие одну и ту же инсталляцию. Не запускайте одновременно матрицу Jenkins и неограниченный внутренний пул воркеров на одной машине.

## Устранение неполадок {#troubleshooting}

### Частые проблемы {#common-issues}

Проверьте версию Node на агенте, установку по lock-файлу, корень проекта и область действия учётных данных провайдера. Если задание было прервано, дождитесь завершения принадлежащей ему очистки и изучите зафиксированное состояние цели перед перезапуском развёртывания.

## Связанные рецепты {#related-recipes}

- [GitHub Actions](github-actions.md)
- [GitLab CI](gitlab-ci.md)
- [Развёртывание в Docker](../deployment/docker-deploy.md)

## Смотрите также {#see-also}

- [API конвейера](../../ops/pipeline.md)
- [Команда CLI Run](../../commands/built-in/run.md)
