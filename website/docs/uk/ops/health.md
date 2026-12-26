---
sidebar_position: 5
sidebar_label: "Перевірки працездатності"
title: "Фреймворк перевірок працездатності"
description: "Асинхронні HTTP, TCP, командні та власні перевірки з явним скасуванням"
slug: "/uk/docs/ops/health"
locale: "uk"
canonicalId: "ops/health"
canonicalSha256: "3c5364b479a33a79"
---

# Фреймворк перевірок працездатності {#health-check-framework}

`HealthChecker` оцінює оголошені спостереження та повертає результат для кожної перевірки. За замовчуванням перевірки виконуються паралельно; `run({ sequential: true })` запускає їх у порядку оголошення.

## Використання {#usage}

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .http('https://api.example.com/health', { status: 200, timeout: 5000 })
  .tcp('db.example.com', 5432, { timeout: 3000 })
  .command({ command: 'docker', args: ['ps', '--format', '{{.Names}}'], shell: false }, { contains: 'api' })
  .run();
console.log(report.healthy, report.checks);
```

## Типи перевірок {#check-types}

### HTTP {#http}

`http(url, options)` порівнює статус відповіді зі значенням `status` (за замовчуванням 200). Необов'язковий параметр `contains` також перевіряє тіло відповіді. `method`, `headers` та `body` передаються до fetch. Тайм-аут охоплює отримання заголовків відповіді й читання тіла; за замовчуванням він становить десять секунд.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .http('https://api.example.com/health', { status: 200, contains: '"ok":true', timeout: 5000 })
  .run();
console.log(report.summary);
```

### TCP {#tcp}

`tcp(host, port, { timeout })` повідомляє, чи вдається встановити TCP-з'єднання. Він не виконує автентифікацію і не перевіряє протокол сервісу. Сокет закривається до завершення перевірки. Тайм-аут за замовчуванням становить п'ять секунд.

### Команда {#command}

`command(source, options)` приймає довірений рядок оболонки або об'єкт `Command` з ядра з літеральним `args`. Команда використовує спільний асинхронний рушій виконання Xec. Його стандартний граничний час становить десять секунд.

Мають збігтися обидва критерії: `exitCode` (за замовчуванням нуль) і необов'язковий `contains`. Може очікуватися ненульовий статус, але він ніколи не оминає предикат виводу. Скасована команда або команда, перервана сигналом, не вважається працездатною. Предикат читає точний протокольний вивід; діагностичні повідомлення залишаються знеособленими.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .command({ command: 'git', args: ['rev-parse', '--is-inside-work-tree'], shell: false }, {
    exitCode: 0, contains: 'true', timeout: 5000, cwd: process.cwd(),
  }).run();
console.log(report.healthy);
```

Параметри команди також приймають `env`, `cwd` і `signal`. Віддавайте перевагу векторам аргументів замість інтерпольованих рядків оболонки, коли значення надходять із конфігурації або від користувачів.

### Власні перевірки {#custom}

Власна перевірка повертає булеве значення або рядок, що означає працездатний результат із відповідним повідомленням. Вона отримує необов'язковий сигнал скасування поточного запуску. Власна асинхронна робота повинна коректно обробляти скасування.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .custom('version', async signal => {
    const response = await fetch('https://api.example.com/version', { signal });
    if (!response.ok) { await response.body?.cancel(); return false; }
    return (await response.text()).startsWith('1.');
  }).run({ signal: AbortSignal.timeout(5000) });
console.log(report.healthy);
```

## Очікування працездатності {#wait-until-healthy}

```typescript
import { HealthChecker } from '@xec-sh/ops';

const checker = HealthChecker.create().tcp('127.0.0.1', 8080);
const report = await checker.waitUntilHealthy({ timeout: 60_000, interval: 1000 });
console.log(report.summary);
```

Опитування використовує єдиний загальний граничний час, включно з активними перевірками та затримками між спробами. Після вичерпання граничного часу воно не запускає додаткової необмеженої перевірки. Переданий викликачем `signal` скасовує опитування й активні команди. Скасування відхиляє запуск замість того, щоб маскуватися під звичайне спостереження про непрацездатність.

## Структура звіту {#report-structure}

Звіт містить `healthy`, `timestamp`, загальний час `duration`, упорядкований масив `checks` і зведення кількості працездатних/непрацездатних перевірок. Кожна перевірка має поля `name`, `healthy`, `duration` і необов'язкові `message` або `error`. Порожній перевіряльник не має жодних спостережень; оголосіть перевірки, яких вимагає ваша політика готовності, перш ніж вважати звіт доказом готовності.
