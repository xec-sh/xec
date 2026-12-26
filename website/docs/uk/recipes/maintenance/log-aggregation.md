---
title: "Агрегація журналів"
description: "Перегляд і кореляція журналів через налаштовані цілі Xec"
slug: "/uk/docs/recipes/maintenance/log-aggregation"
locale: "uk"
canonicalId: "recipes/maintenance/log-aggregation"
canonicalSha256: "4000ad360e6f2b9f"
source_files:
  - apps/xec/src/commands/logs.ts
  - packages/ops/src/config/target-resolver.ts
---

# Агрегація журналів {#log-aggregation}

## Проблема {#problem}

Інцидент може охоплювати локальні файли, хости SSH, контейнери Docker і поди Kubernetes. Операторам потрібен явний вибір джерел і придатні часові мітки без повторної реалізації системи журналювання застосунку всередині скрипту розгортання.

## Рішення {#solution}

Використовуйте команду `logs` у Xec для перегляду. За надійну доставку, термін зберігання та сповіщення відповідають окремо налаштований колектор і сервіс зберігання. Перегляд потоку журналів не є доказом того, що кожен запис потрапив до довготривалого сховища.

## Швидкий приклад {#quick-example}

```bash
xec logs hosts.web-1 /var/log/app.log --tail 100 --timestamps
xec logs containers.app --tail 100 --timestamps
xec logs pods.api --tail 100 --timestamps
```

## Повні рецепти агрегації журналів {#complete-log-aggregation-recipes}

### Конфігурація {#configuration}

```yaml
version: '1.0'
targets:
  hosts:
    web-1:
      type: ssh
      host: web-1.example.com
      user: observer
    web-2:
      type: ssh
      host: web-2.example.com
      user: observer
  containers:
    app:
      type: docker
      container: app-container
  pods:
    api:
      type: kubernetes
      pod: api-server
      namespace: production
      context: production-cluster
tasks:
  follow-logs:
    command: xec run scripts/follow-logs.ts
  setup-logging:
    command: xec run scripts/setup-logging.ts
```

Надайте облікові дані цілей і права на читання окремо. Команди журналів Docker і Kubernetes виконуються на контролері, який має відповідний клієнт; вони не виконуються всередині цільового контейнера.

### Агрегація журналів із багатьох джерел {#multi-source-log-aggregation}

Для обмеженого перегляду інциденту використовуйте шаблон цілей у лапках:

```bash
xec logs 'hosts.web-*' /var/log/app.log --tail 100 --aggregate --prefix
```

Агрегація впорядковує розпізнані часові мітки; вона не вигадує синхронізацію годинників. Рядки без розпізнаної часової мітки залишаються прив'язаними до свого джерела. Перегляд кількох цілей зберігає успішний вивід і завершує команду з помилкою, якщо будь-яке з обраних джерел зазнає збою. Переглядайте діагностику кожного джерела, перш ніж заявляти про повне охоплення.

Для суворого скрипту очікуйте одну команду на кожне оголошене джерело. Збій окремої цілі відхиляє команду:

```typescript
// scripts/collect-logs.ts
await $`xec logs hosts.web-1 /var/log/app.log --tail 100 --timestamps`;
await $`xec logs containers.app --tail 100 --timestamps`;
await $`xec logs pods.api --tail 100 --timestamps`;
```

Щоб безперервно стежити за тими самими джерелами, передайте володіння всіма трьома процесами CLI спільному життєвому циклу виконання:

```typescript
// scripts/follow-logs.ts
await $.parallel.all([
  $`xec logs hosts.web-1 /var/log/app.log --follow --prefix`,
  $`xec logs containers.app --follow --prefix`,
  $`xec logs pods.api --follow --prefix`
], { maxConcurrency: 3 });
```

### Розгортання централізованого стека журналювання {#setup-centralized-logging-stack}

Зберігайте перевірену декларацію розгортання в застосунку. Зафіксуйте версії образів колектора та сховища, обмежте адреси прослуховування, налаштуйте автентифікацію та визначте перевірки працездатності й постійні томи там само. Xec запускає та перевіряє цю декларацію:

```typescript
// scripts/setup-logging.ts
await $`docker compose -f observability/compose.yaml config --quiet`;
await $`docker compose -f observability/compose.yaml up -d --wait --wait-timeout 120`;
// This project-owned command sends a unique probe and verifies it in the store.
await $`npm run verify:log-delivery`;
```

`up --wait` перевіряє оголошені перевірки працездатності контейнерів. Лише проба доставки самого застосунку може підтвердити наскрізне приймання журналів; Xec не генерує жодної конфігурації ELK або Loki неявно.

### Аналіз журналів і сповіщення {#log-analysis-and-alerting}

Для вже зібраного NDJSON-файлу застосунку провалідуйте кожен запис перед підрахунком. Цей приклад повертає лише лічильники; він не пересилає потенційно чутливі повідомлення журналів іншому сервісу.

```typescript
// scripts/analyze-logs.ts
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

const file = args[0];
if (!file) throw new Error('Pass an application NDJSON log file');
const input = createReadStream(file, { encoding: 'utf8' });
const lines = createInterface({ input, crlfDelay: Infinity });
const counts = new Map<string, number>();
let records = 0;
try {
  for await (const line of lines) {
    if (!line.trim()) continue;
    const record: unknown = JSON.parse(line);
    if (!record || typeof record !== 'object' || !('level' in record) || typeof record.level !== 'string') {
      throw new Error(`Invalid structured record after ${records} accepted records`);
    }
    counts.set(record.level, (counts.get(record.level) ?? 0) + 1);
    records++;
  }
} finally {
  lines.close();
  input.destroy();
}
console.log(JSON.stringify({ records, counts: Object.fromEntries(counts) }));
```

Пороги сповіщень, облікові дані для повідомлень і дедуплікація належать системі моніторингу. Пошкоджений файл завершує цей аналіз помилкою замість того, щоб мовчки занижувати спостережену кількість помилок.

## Приклади використання {#usage-examples}

```bash
xec logs hosts.web-1 /var/log/app.log --grep ERROR --context 3
xec logs pods.api --previous --tail 100
xec follow-logs
xec run scripts/analyze-logs.ts .observations/app.ndjson
```

## Найкращі практики {#best-practices}

- Використовуйте структуровані записи застосунку з джерелом, часовою міткою та ідентифікатором кореляції.
- Розрізняйте часову мітку події та час приймання й фіксуйте похибку годинників.
- Тримайте політики зберігання та знеособлення в колекторі/сховищі, а не в одноразовому очищенні через оболонку.
- Перевіряйте доставку за допомогою унікальної проби перед прийманням розгортання системи журналювання.
- Обмежуйте запити під час розбору інцидентів і обмежуйте права на читання журналів.

## Усунення несправностей {#troubleshooting}

### Великий обсяг журналів {#high-log-volume}

Перевірте зворотний тиск (backpressure) колектора, затримку приймання та використання диска. Змінюйте рівень журналювання застосунку через його підтримувану конфігурацію. Не стискайте та не видаляйте файли, якими ще володіє активний процес запису.

```bash
docker compose -f observability/compose.yaml ps
docker compose -f observability/compose.yaml logs --tail 100
```

### Відсутні журнали {#missing-logs}

Спершу перевірте одне іменоване джерело, потім колектор і нарешті запит до сховища. Несправне джерело, некоректна часова мітка та порожній успішний запит — це різні спостереження. Зберігайте це розрізнення у звітах про інциденти.

## Пов'язані теми {#related-topics}

- [Перевірки працездатності](health-checks.md)
- [Резервне копіювання та відновлення](backup-restore.md)
- [Інтеграція з GitHub Actions](../integration/github-actions.md)
