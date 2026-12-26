---
title: "Сборник рецептов Xec"
description: "Практические рецепты и реальные примеры для распространённых сценариев использования Xec"
slug: "/ru/docs/recipes"
locale: "ru"
canonicalId: "recipes/index"
canonicalSha256: "e3304012b7dd5207"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/pipeline/index.ts
---

# Сборник рецептов Xec {#xec-recipes-cookbook}

Добро пожаловать в сборник рецептов Xec — коллекцию адаптируемых решений для типичных задач автоматизации на базе универсальной системы выполнения команд Xec.

## 📚 Категории рецептов {#-recipe-categories}

### 🚀 [Развёртывание](deployment/node-app-deploy.md) {#-deployment}
Стратегии развёртывания и явные приёмочные проверки

- **[Развёртывание приложений Node.js](deployment/node-app-deploy.md)** — развёртывание приложений Node.js с контролируемым переходом
- **[Развёртывание статических сайтов](deployment/static-site-deploy.md)** — развёртывание в CDN, S3, Nginx и другие цели
- **[Развёртывание Docker-контейнеров](deployment/docker-deploy.md)** — оркестрация и управление контейнерами
- **[Развёртывание в Kubernetes](deployment/k8s-deploy.md)** — развёртывание в кластеры Kubernetes с помощью Helm

### 🔧 [Обслуживание](maintenance/backup-restore.md) {#-maintenance}
Обслуживание систем и операционная надёжность

- **[Сбор журналов](maintenance/log-aggregation.md)** — проверка источников и контроль централизованной доставки
- **[Резервное копирование и восстановление](maintenance/backup-restore.md)** — комплексные стратегии резервного копирования
- **[Проверки работоспособности](maintenance/health-checks.md)** — мониторинг сервисов и оповещения
- **[Продление сертификатов](maintenance/certificate-renewal.md)** — управление SSL/TLS-сертификатами

### 💻 [Разработка](development/database-setup.md) {#-development}
Рабочие процессы разработки и настройка окружения

- **[Настройка баз данных](development/database-setup.md)** — локальная настройка баз данных
- **[Мокирование API](development/api-mocking.md)** — мок-серверы для разработки
- **[Генерация тестовых данных](development/test-data.md)** — создание детерминированных тестовых фикстур
- **[Рабочие процессы с горячей перезагрузкой](development/hot-reload.md)** — локальная разработка с hot reload

### 🔌 [Интеграция](integration/github-actions.md) {#-integration}
Интеграции со сторонними сервисами и инструментами

- **[GitHub Actions](integration/github-actions.md)** — CI/CD на базе GitHub Actions
- **[GitLab CI](integration/gitlab-ci.md)** — конвейеры GitLab CI/CD
- **[Jenkins](integration/jenkins.md)** — автоматизация в Jenkins
- **[Сервисы AWS](integration/aws-integration.md)** — интеграция с сервисами AWS

## 🎯 Как пользоваться этим сборником {#-how-to-use-this-cookbook}

### Структура рецепта {#recipe-structure}

Каждый рецепт следует единой структуре:

1. **Проблема** — решаемая задача
2. **Решение** — как её решает Xec
3. **Краткий пример** — минимальный рабочий пример
4. **Полный рецепт** — полноценная реализация со всеми деталями
5. **Примеры использования** — распространённые сценарии применения
6. **Рекомендации** — рекомендуемые подходы
7. **Устранение неполадок** — частые проблемы и их решения
8. **Связанные темы** — ссылки на смежные рецепты

### Проверка кода {#code-verification}

Примеры на JavaScript и TypeScript проверяются на соответствие публичным типам Xec. Командам, которые обращаются к удалённым сервисам, базам данных или облачным провайдерам, также требуются перечисленные инструменты, учётные данные и принадлежащие приложению скрипты. Проверка типов сама по себе не гарантирует успешного развёртывания в продакшене или восстановления: выполняйте приёмочные проверки каждого рецепта в целевом окружении.

### Начало работы {#getting-started}

1. **Выберите рецепт**, соответствующий вашему сценарию
2. **Скопируйте конфигурацию** в ваш файл `.xec/config.yaml`
3. **Адаптируйте скрипты** под ваши требования
4. **Запустите команды**, как показано в примерах использования

## 🔍 Поиск нужного рецепта {#-finding-the-right-recipe}

### По сценариям использования {#by-use-case}

**Развёртывание приложений:**
- Веб-приложения → [Развёртывание Node.js](deployment/node-app-deploy.md)
- Статические сайты → [Развёртывание статических сайтов](deployment/static-site-deploy.md)
- Контейнеризованные приложения → [Развёртывание в Docker](deployment/docker-deploy.md)
- Микросервисы → [Развёртывание в Kubernetes](deployment/k8s-deploy.md)

**Управление инфраструктурой:**
- Управление журналами → [Сбор журналов](maintenance/log-aggregation.md)
- Защита данных → [Резервное копирование и восстановление](maintenance/backup-restore.md)
- Мониторинг → [Проверки работоспособности](maintenance/health-checks.md)
- SSL-сертификаты → [Продление сертификатов](maintenance/certificate-renewal.md)

**Рабочие процессы разработки:**
- Локальная разработка → [Горячая перезагрузка](development/hot-reload.md)
- Настройка БД → [Настройка баз данных](development/database-setup.md)
- Разработка API → [Мокирование API](development/api-mocking.md)
- Тестирование → [Генерация тестовых данных](development/test-data.md)

**Автоматизация CI/CD:**
- GitHub → [GitHub Actions](integration/github-actions.md)
- GitLab → [GitLab CI](integration/gitlab-ci.md)
- Jenkins → [Интеграция с Jenkins](integration/jenkins.md)
- AWS → [Интеграция с AWS](integration/aws-integration.md)

### По технологиям {#by-technology}

**Контейнерные технологии:**
- Docker → [Развёртывание в Docker](deployment/docker-deploy.md)
- Kubernetes → [Развёртывание в Kubernetes](deployment/k8s-deploy.md)
- Docker Compose → смотрите рецепты развёртывания в Docker

**Облачные платформы:**
- AWS → [Интеграция с AWS](integration/aws-integration.md), [Развёртывание статических сайтов](deployment/static-site-deploy.md)
- Google Cloud → смотрите рецепты для Kubernetes и Docker
- Azure → адаптируется из паттернов для AWS

**Базы данных:**
- PostgreSQL → [Резервное копирование и восстановление](maintenance/backup-restore.md)
- MySQL → [Настройка баз данных](development/database-setup.md)
- MongoDB → [Настройка баз данных](development/database-setup.md)
- Redis → [Настройка баз данных](development/database-setup.md)

## 💡 Общие паттерны {#-common-patterns}

### Параллельное выполнение {#parallel-execution}
```typescript
const hosts = ['web-1.example.com', 'web-2.example.com'];
const results = await $.parallel.map(hosts,
  host => $.ssh({ host, username: 'observer' })`hostname`,
  { maxConcurrency: 2 });
for (const result of results.results) {
  if (result instanceof Error) throw result;
  console.log(result.stdout.trim());
}
```

### Обработка ошибок {#error-handling}
```typescript
const result = await $`node --version`.nothrow();
if (!result.ok) throw new Error(`Runtime probe failed: ${result.cause}`);
console.log(result.stdout.trim());
```

### Отслеживание прогресса {#progress-tracking}
```typescript
import { Pipeline } from '@xec-sh/ops';
const result = await Pipeline.create('validate')
  .step('runtime', { run: 'node --version' })
  .step('package-manager', { run: 'npm --version', dependsOn: ['runtime'] })
  .run({}, { onEvent: event => { console.log(event); } });
if (result.status !== 'success') throw new Error(`Validation ${result.status}`);
```

### Повторное использование соединений {#connection-reuse}
```typescript
const server = $.ssh({ host: 'staging.example.com', username: 'observer' });
await server`hostname`;
await server`uptime`;
```

## 📝 Участие в наполнении сборника {#-contributing-recipes}

Мы рады вкладу сообщества! Чтобы добавить новый рецепт:

1. **Следуйте структуре** — используйте существующие рецепты как шаблон
2. **Проверьте код** — убедитесь, что все примеры работают
3. **Подробно документируйте** — укажите все необходимые детали
4. **Ссылайтесь на реализации** — приводите ссылки на реальные файлы исходного кода Xec
5. **Отправьте PR** — добавьте описание сценария использования

## 🔗 Быстрые ссылки {#-quick-links}

- [Документация Xec Core](../core/execution-engine/overview.md)
- [Справочник команд](../commands/overview.md)
- [Руководство по конфигурации](../configuration/overview.md)
- [Основные концепции](../introduction/core-concepts.md)

## 📊 Статистика рецептов {#-recipe-statistics}

Сборник группирует рецепты по категориям развёртывания, обслуживания, разработки и интеграции. Примеры используют общие API Xec для выполнения, конфигурации и управления жизненным циклом; схемы данных и политики сервисов конкретного приложения остаются явными входными параметрами.

## 🚦 Зрелость рецептов {#-recipe-maturity}

Выбирайте критерии приёмки под фактическую цель: успешный код выхода процесса, работоспособный контейнер, доступная конечная точка HTTP и провалидированные данные приложения — это разные гарантии. Адаптируйте и протестируйте выбранный рецепт перед включением автоматических изменений в продакшене. Сохраняйте путь восстановления, соответствующий изменяемым данным и сервису.

## 🎓 Траектория обучения {#-learning-path}

### Начальный уровень {#beginner}
1. Начните с [горячей перезагрузки](development/hot-reload.md) для локальной разработки
2. Изучите [развёртывание статических сайтов](deployment/static-site-deploy.md)
3. Познакомьтесь с интеграцией [GitHub Actions](integration/github-actions.md)

### Средний уровень {#intermediate}
1. Освойте [развёртывание Node.js](deployment/node-app-deploy.md)
2. Внедрите [сбор журналов](maintenance/log-aggregation.md)
3. Настройте [резервное копирование и восстановление](maintenance/backup-restore.md)

### Продвинутый уровень {#advanced}
1. Развёртывайте приложения с помощью [Docker](deployment/docker-deploy.md)
2. Оркестрируйте кластеры с [Kubernetes](deployment/k8s-deploy.md)
3. Стройте полноценные конвейеры CI/CD

## 🆘 Получение помощи {#-getting-help}

- **Документация**: изучите подробную документацию по каждому рецепту
- **Примеры**: посмотрите полные примеры внутри каждого рецепта
- **Устранение неполадок**: каждый рецепт содержит раздел по диагностике и решению проблем
- **Поддержка**: создайте issue для вопросов по конкретным рецептам

---

*Этот сборник постоянно дополняется новыми рецептами и улучшениями. Все рецепты проверяются на соответствие текущей реализации Xec и следуют требованию высокой точности документации.*
