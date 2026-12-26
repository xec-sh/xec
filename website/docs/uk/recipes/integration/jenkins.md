---
title: "Рецепт інтеграції з Jenkins"
description: "Використовуйте одне й те саме завдання перевірки Xec у декларативних та скриптових конвеєрах Jenkins."
slug: "/uk/docs/recipes/integration/jenkins"
locale: "uk"
canonicalId: "recipes/integration/jenkins"
canonicalSha256: "eea4b669745d8c40"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Рецепт інтеграції з Jenkins {#jenkins-integration-recipe}

## Посилання на реалізацію {#implementation-reference}

`apps/xec/src/commands/run.ts` реалізує точку входу скрипту; `packages/ops/src/pipeline/index.ts` надає спільні кроки та результати.

## Огляд {#overview}

Jenkins вибирає агентів, облікові дані та межі завдань. Використовуйте [спільне завдання ci](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline), щоб надати розробникам і Jenkins єдиний перелік перевірок. Оберіть будь-який із наведених нижче стилів конвеєра.

## Декларативний конвеєр {#declarative-pipeline}

### Базовий конвеєр Jenkins {#basic-jenkins-pipeline}

Підготуйте агента з міткою `node24`, на якому встановлено Node 24 і необхідні інструменти. У цих прикладах використовується npm. Додайте до коміту [налаштування реєстру проєкту](../../introduction/installation.md#project-installation), закріплену залежність `@xec-sh/cli` та lockfile npm.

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

У цьому прикладі використовуються кроки для Unix-агентів. На Windows-агенті використовуйте кроки Jenkins `bat` або `powershell`. Див. [синтаксис конвеєрів Jenkins](https://www.jenkins.io/doc/book/pipeline/syntax/) щодо встановлених директив і плагінів.

## Розширений конвеєр із Docker {#advanced-pipeline-with-docker}

### Багатоетапний конвеєр Docker {#multi-stage-docker-pipeline}

Використовуйте перевіреного агента з підтримкою Docker, коли застосунок справді збирає або розгортає образи. Зберігайте дайджест образу та процедуру прийняття артефакту у скрипті розгортання Xec вашого застосунку. Запуск Xec усередині контейнера не надає автоматично безпечного доступу до демона Docker хоста.

## Скриптовий конвеєр {#scripted-pipeline}

### Динамічна генерація конвеєра {#dynamic-pipeline-generation}

```groovy
node('node24') {
  checkout scm
  stage('Install') { sh 'npm ci' }
  stage('Verify') { sh 'npx --no-install xec run ci' }
}
```

Обмежуйте динамічно обрані етапи лише перевіреними даними проєкту. Не формуйте код оболонки з тексту pull-запитів.

## Спільна бібліотека Jenkins {#jenkins-shared-library}

### Бібліотека конвеєра Xec {#xec-pipeline-library}

Залишайте вибір агента та прив'язку облікових даних у спільній бібліотеці. Викликайте `npx --no-install xec run ci` з вивантаженого репозиторію проєкту. Тоді зміна перевірок вимагатиме лише одного перегляду в репозиторії проєкту.

## Конвеєр Blue Ocean {#blue-ocean-pipeline}

### Візуальна конфігурація конвеєра {#visual-pipeline-configuration}

Називайте етапи Jenkins відповідно до змістовних меж, як-от встановлення, перевірка та активація. Структуровані події конвеєра Xec описують кроки всередині етапу. Засіб візуалізації змінює представлення, а не контракт виконання.

## Jenkins Configuration as Code {#jenkins-configuration-as-code}

### JCasC із завданнями Xec {#jcasc-with-xec-jobs}

Керуйте мітками агентів, обліковими даними та конфігурацією завдань через встановлені плагіни Jenkins Configuration as Code та плагіни завдань. Xec не надає окремої схеми JCasC. Перевіряйте конфігурацію на відповідність точним версіям плагінів на цьому контролері.

## Керування обліковими даними {#credentials-management}

### Використання облікових даних Jenkins {#using-jenkins-credentials}

В окремому захищеному завданні прив'язуйте облікові дані лише на час виконання затвердженої [команди проєкту](../../commands/custom/creating-commands.md). У цьому прикладі припускається наявність визначеної у проєкті команди `activate`, яка перевіряє схвалений проміжний реліз. Ніколи не запускайте це завдання на недовіреній копії коду.

```groovy
node('node24') {
  checkout scm
  sh 'npm ci'
  withCredentials([string(credentialsId: 'staging-deploy-token', variable: 'DEPLOY_TOKEN')]) {
    sh 'npx --no-install xec activate'
  }
}
```

Команда читає `process.env.DEPLOY_TOKEN` і не повинна допускати потрапляння цього значення до журналів. Дозволи на розгортання все одно належать налаштованому провайдеру.

## Моніторинг продуктивності {#performance-monitoring}

### Збір метрик конвеєра {#pipeline-metrics-collection}

Фіксуйте тривалість і статус виходу етапу перевірки. Коли завдання вже використовує [конвеєр Ops](../../ops/pipeline.md), результат його запуску також містить `duration`, `status` і покрокову деталізацію. Збирайте ці дані з початкового виклику. Зберігайте статус збою, навіть якщо завантаження метрик пройшло успішно.

## Агенти Jenkins із Xec {#jenkins-agents-with-xec}

### Конфігурація Docker-агента {#docker-agent-configuration}

Збирайте образ агента на основі перевіреного базового образу Node 24 та закріпіть його дайджест у Jenkins. Встановлюйте залежності проєкту за lockfile усередині завдання. Тримайте облікові дані SSH, реєстру та хмарних сервісів поза межами образу.

### Агент Kubernetes {#kubernetes-agent}

Плагін Jenkins Kubernetes володіє подом агента. Його сервісний акаунт має відповідати необхідному рівню доступу завдання, а обмеження ресурсів повинні відповідати оголошеній конкурентності. Агент Kubernetes не стає автоматично ціллю розгортання.

## Конфігурація Xec для Jenkins {#xec-configuration-for-jenkins}

Перш ніж змінювати конфігурацію агента, відтворіть завдання з кореня репозиторію на тій самій версії Node.

```bash
npm ci
npx --no-install xec inspect tasks
npx --no-install xec run ci
```

Якщо `ci` відсутнє, перевірте оголошення завдання та робочий каталог.

## Характеристики продуктивності {#performance-characteristics}

### Продуктивність конвеєра {#pipeline-performance}

Вимірюйте встановлення пакетів, компіляцію, тести та передачу файлів окремо. Повторно використовуйте перевірені артефакти та кеші завантаження пакетів без кешування облікових даних або змінного стану встановлення.

### Поради щодо оптимізації {#optimization-tips}

Розпаралелюйте незалежні завдання перевірки в межах потужності агента. Серіалізуйте зміни до одного екземпляра встановлення. Не запускайте одночасно матрицю Jenkins і необмежений внутрішній пул воркерів на тій самій машині.

## Усунення несправностей {#troubleshooting}

### Поширені проблеми {#common-issues}

Перевірте версію Node на агенті, встановлення за lockfile, корінь проєкту та область дії облікових даних провайдера. Якщо завдання перервано, дочекайтеся завершення власного очищення та перевірте зафіксований стан цілі перед перезапуском розгортання.

## Пов'язані рецепти {#related-recipes}

- [GitHub Actions](github-actions.md)
- [GitLab CI](gitlab-ci.md)
- [Розгортання Docker](../deployment/docker-deploy.md)

## Див. також {#see-also}

- [API конвеєра](../../ops/pipeline.md)
- [Команда CLI Run](../../commands/built-in/run.md)
