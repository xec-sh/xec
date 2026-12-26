---
title: "Збірка рецептів Xec"
description: "Практичні рецепти та реальні приклади для типових сценаріїв використання Xec"
slug: "/uk/docs/recipes"
locale: "uk"
canonicalId: "recipes/index"
canonicalSha256: "e3304012b7dd5207"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/pipeline/index.ts
---

# Збірка рецептів Xec {#xec-recipes-cookbook}

Ласкаво просимо до Збірки рецептів Xec — добірки готових до адаптації рецептів для типових завдань автоматизації з використанням універсальної системи виконання команд Xec.

## 📚 Категорії рецептів {#-recipe-categories}

### 🚀 [Розгортання](deployment/node-app-deploy.md) {#-deployment}
Стратегії розгортання та явні приймальні перевірки

- **[Розгортання Node.js-застосунків](deployment/node-app-deploy.md)** — розгортання Node.js-застосунків із контрольованим переходом
- **[Розгортання статичних сайтів](deployment/static-site-deploy.md)** — розгортання на CDN, S3, Nginx тощо
- **[Розгортання Docker-контейнерів](deployment/docker-deploy.md)** — оркестрація та керування контейнерами
- **[Розгортання в Kubernetes](deployment/k8s-deploy.md)** — розгортання в кластерах Kubernetes із Helm

### 🔧 [Обслуговування](maintenance/backup-restore.md) {#-maintenance}
Обслуговування систем та операційна надійність

- **[Агрегація журналів](maintenance/log-aggregation.md)** — інспектування джерел і перевірка централізованої доставки
- **[Резервне копіювання та відновлення](maintenance/backup-restore.md)** — комплексні стратегії резервного копіювання
- **[Перевірки стану](maintenance/health-checks.md)** — моніторинг сервісів і сповіщення
- **[Оновлення сертифікатів](maintenance/certificate-renewal.md)** — керування SSL/TLS-сертифікатами

### 💻 [Розробка](development/database-setup.md) {#-development}
Робочі процеси розробки та налаштування середовища

- **[Налаштування баз даних](development/database-setup.md)** — локальна конфігурація баз даних
- **[Імітація API](development/api-mocking.md)** — мок-сервери для розробки
- **[Генерація тестових даних](development/test-data.md)** — генерація детермінованих тестових фікстур
- **[Робочі процеси з гарячим перезавантаженням](development/hot-reload.md)** — жива розробка з hot reload

### 🔌 [Інтеграції](integration/github-actions.md) {#-integration}
Інтеграції зі сторонніми сервісами та інструментами

- **[GitHub Actions](integration/github-actions.md)** — CI/CD із GitHub Actions
- **[GitLab CI](integration/gitlab-ci.md)** — конвеєри GitLab CI/CD
- **[Jenkins](integration/jenkins.md)** — автоматизація в Jenkins
- **[Сервіси AWS](integration/aws-integration.md)** — інтеграція із сервісами AWS

## 🎯 Як користуватися цією збіркою рецептів {#-how-to-use-this-cookbook}

### Структура рецепту {#recipe-structure}

Кожен рецепт дотримується єдиної структури:

1. **Проблема** — виклик, який вирішується
2. **Рішення** — як Xec розв'язує цю задачу
3. **Швидкий приклад** — мінімальний робочий приклад
4. **Повний рецепт** — повна реалізація з усіма деталями
5. **Приклади використання** — типові сценарії застосування
6. **Найкращі практики** — рекомендовані підходи
7. **Усунення несправностей** — поширені проблеми та їх вирішення
8. **Пов'язані теми** — посилання на суміжні рецепти

### Перевірка коду {#code-verification}

Приклади на JavaScript та TypeScript перевіряються за публічними типами Xec. Команди, які використовують віддалені сервіси, бази даних або хмарних провайдерів, також потребують зазначених інструментів, облікових даних і скриптів, що належать застосунку. Перевірка типів не гарантує успішності розгортання чи відновлення у продакшені: запускайте приймальні перевірки кожного рецепту в цільовому середовищі.

### Початок роботи {#getting-started}

1. **Оберіть рецепт**, що відповідає вашому сценарію
2. **Скопіюйте конфігурацію** до вашого `.xec/config.yaml`
3. **Адаптуйте скрипти** під ваші конкретні потреби
4. **Запустіть команди**, як показано в прикладах використання

## 🔍 Пошук потрібного рецепту {#-finding-the-right-recipe}

### За сценарієм використання {#by-use-case}

**Розгортання застосунків:**
- Вебзастосунки → [Розгортання Node.js](deployment/node-app-deploy.md)
- Статичні вебсайти → [Розгортання статичних сайтів](deployment/static-site-deploy.md)
- Контейнеризовані застосунки → [Розгортання в Docker](deployment/docker-deploy.md)
- Мікросервіси → [Розгортання в Kubernetes](deployment/k8s-deploy.md)

**Керування інфраструктурою:**
- Керування журналами → [Агрегація журналів](maintenance/log-aggregation.md)
- Захист даних → [Резервне копіювання та відновлення](maintenance/backup-restore.md)
- Моніторинг → [Перевірки стану](maintenance/health-checks.md)
- SSL-сертифікати → [Оновлення сертифікатів](maintenance/certificate-renewal.md)

**Робочі процеси розробки:**
- Локальна розробка → [Гаряче перезавантаження](development/hot-reload.md)
- Налаштування баз даних → [Налаштування баз даних](development/database-setup.md)
- Розробка API → [Імітація API](development/api-mocking.md)
- Тестування → [Генерація тестових даних](development/test-data.md)

**Автоматизація CI/CD:**
- GitHub → [GitHub Actions](integration/github-actions.md)
- GitLab → [GitLab CI](integration/gitlab-ci.md)
- Jenkins → [Інтеграція з Jenkins](integration/jenkins.md)
- AWS → [Інтеграція з AWS](integration/aws-integration.md)

### За технологією {#by-technology}

**Контейнерні технології:**
- Docker → [Розгортання в Docker](deployment/docker-deploy.md)
- Kubernetes → [Розгортання в Kubernetes](deployment/k8s-deploy.md)
- Docker Compose → див. рецепти розгортання в Docker

**Хмарні платформи:**
- AWS → [Інтеграція з AWS](integration/aws-integration.md), [Розгортання статичних сайтів](deployment/static-site-deploy.md)
- Google Cloud → див. рецепти Kubernetes та Docker
- Azure → можна адаптувати з патернів AWS

**Бази даних:**
- PostgreSQL → [Резервне копіювання та відновлення](maintenance/backup-restore.md)
- MySQL → [Налаштування баз даних](development/database-setup.md)
- MongoDB → [Налаштування баз даних](development/database-setup.md)
- Redis → [Налаштування баз даних](development/database-setup.md)

## 💡 Типові патерни {#-common-patterns}

### Паралельне виконання {#parallel-execution}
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

### Обробка помилок {#error-handling}
```typescript
const result = await $`node --version`.nothrow();
if (!result.ok) throw new Error(`Runtime probe failed: ${result.cause}`);
console.log(result.stdout.trim());
```

### Відстеження прогресу {#progress-tracking}
```typescript
import { Pipeline } from '@xec-sh/ops';
const result = await Pipeline.create('validate')
  .step('runtime', { run: 'node --version' })
  .step('package-manager', { run: 'npm --version', dependsOn: ['runtime'] })
  .run({}, { onEvent: event => { console.log(event); } });
if (result.status !== 'success') throw new Error(`Validation ${result.status}`);
```

### Повторне використання з'єднань {#connection-reuse}
```typescript
const server = $.ssh({ host: 'staging.example.com', username: 'observer' });
await server`hostname`;
await server`uptime`;
```

## 📝 Додавання рецептів {#-contributing-recipes}

Ми вітаємо внески спільноти! Щоб додати новий рецепт:

1. **Дотримуйтеся структури** — використовуйте наявні рецепти як шаблони
2. **Протестуйте код** — переконайтеся, що всі приклади працюють
3. **Детально задокументуйте** — додайте всі необхідні подробиці
4. **Посилайтеся на реалізації** — додавайте посилання на реальні вихідні файли Xec
5. **Надішліть PR** — опишіть сценарій використання

## 🔗 Швидкі посилання {#-quick-links}

- [Документація Xec Core](../core/execution-engine/overview.md)
- [Довідник команд](../commands/overview.md)
- [Посібник із конфігурації](../configuration/overview.md)
- [Основні концепції](../introduction/core-concepts.md)

## 📊 Статистика рецептів {#-recipe-statistics}

Збірка групує рецепти на розгортання, обслуговування, розробку та інтеграції. Приклади використовують спільні API виконання, конфігурації та життєвого циклу Xec; специфічні для застосунку схеми та політики сервісів залишаються явними вхідними даними.

## 🚦 Зрілість рецептів {#-recipe-maturity}

Обирайте приймальні критерії для реальної цілі: успішний вихід процесу, справний контейнер, доступний HTTP-ендпоінт і перевірені дані застосунку — це окремі гарантії. Адаптуйте та протестуйте обраний рецепт перед увімкненням автоматизованих змін у продакшені. Зберігайте шлях відновлення, відповідний даним і сервісу, які змінюються.

## 🎓 Навчальний шлях {#-learning-path}

### Початківець {#beginner}
1. Почніть із [Гарячого перезавантаження](development/hot-reload.md) для локальної розробки
2. Ознайомтеся з [Розгортанням статичних сайтів](deployment/static-site-deploy.md)
3. Дослідіть інтеграцію з [GitHub Actions](integration/github-actions.md)

### Середній рівень {#intermediate}
1. Опануйте [Розгортання Node.js](deployment/node-app-deploy.md)
2. Налаштуйте [Агрегацію журналів](maintenance/log-aggregation.md)
3. Реалізуйте [Резервне копіювання та відновлення](maintenance/backup-restore.md)

### Просунутий рівень {#advanced}
1. Розгортайте з [Docker](deployment/docker-deploy.md)
2. Оркеструйте з [Kubernetes](deployment/k8s-deploy.md)
3. Будуйте повні конвеєри CI/CD

## 🆘 Отримання допомоги {#-getting-help}

- **Документація**: перегляньте детальну документацію кожного рецепту
- **Приклади**: вивчіть повні приклади в кожному рецепті
- **Усунення несправностей**: кожен рецепт містить розділ із вирішенням проблем
- **Підтримка**: створіть issue для проблем, пов'язаних із конкретним рецептом

---

*Ця збірка рецептів постійно оновлюється новими рецептами та покращеннями. Усі рецепти перевірені на поточній реалізації Xec і дотримуються вимоги хірургічної точності документації.*
