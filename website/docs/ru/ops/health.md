---
sidebar_position: 5
sidebar_label: "Проверки работоспособности"
title: "Фреймворк проверок работоспособности"
description: "Асинхронные проверки HTTP, TCP, команд и пользовательские проверки с явной отменой"
slug: "/ru/docs/ops/health"
locale: "ru"
canonicalId: "ops/health"
canonicalSha256: "3c5364b479a33a79"
---

# Фреймворк проверок работоспособности {#health-check-framework}

`HealthChecker` оценивает объявленные наблюдения и возвращает результат для каждой проверки. По умолчанию проверки выполняются конкурентно; `run({ sequential: true })` запускает их в порядке объявления.

## Использование {#usage}

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .http('https://api.example.com/health', { status: 200, timeout: 5000 })
  .tcp('db.example.com', 5432, { timeout: 3000 })
  .command({ command: 'docker', args: ['ps', '--format', '{{.Names}}'], shell: false }, { contains: 'api' })
  .run();
console.log(report.healthy, report.checks);
```

## Типы проверок {#check-types}

### HTTP {#http}

`http(url, options)` сравнивает статус ответа со значением `status` (по умолчанию 200). Необязательный параметр `contains` дополнительно проверяет тело ответа. `method`, `headers` и `body` передаются в `fetch`. Таймаут охватывает получение заголовков ответа и чтение тела; по умолчанию он равен десяти секундам.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .http('https://api.example.com/health', { status: 200, contains: '"ok":true', timeout: 5000 })
  .run();
console.log(report.summary);
```

### TCP {#tcp}

`tcp(host, port, { timeout })` сообщает, удалось ли установить TCP-соединение. Проверка не выполняет аутентификацию и не валидирует протокол сервиса. Сокет закрывается до завершения проверки. Таймаут по умолчанию составляет пять секунд.

### Команда {#command}

`command(source, options)` принимает доверенный исходный текст команды оболочки или базовый объект `Command` с литеральными `args`. Команда использует общий асинхронный движок выполнения Xec. Срок её выполнения (deadline) по умолчанию равен десяти секундам.

Должны совпасть как `exitCode` (по умолчанию ноль), так и необязательный параметр `contains`. Может ожидаться и ненулевой код завершения, однако он никогда не позволяет обойти предикат вывода. Отменённая или прерванная сигналом команда не считается работоспособной. Предикат читает точный вывод протокола; диагностические сообщения остаются очищенными от лишних данных.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .command({ command: 'git', args: ['rev-parse', '--is-inside-work-tree'], shell: false }, {
    exitCode: 0, contains: 'true', timeout: 5000, cwd: process.cwd(),
  }).run();
console.log(report.healthy);
```

Параметры команды также принимают `env`, `cwd` и `signal`. Когда значения поступают из конфигурации или от пользователей, предпочитайте массивы аргументов интерполированным строкам оболочки.

### Пользовательская проверка {#custom}

Пользовательская проверка возвращает логическое значение или строку, означающую успешный результат с этим сообщением. Она получает необязательный сигнал отмены текущего запуска. Пользовательская асинхронная логика должна корректно реагировать на отмену.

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

## Ожидание готовности {#wait-until-healthy}

```typescript
import { HealthChecker } from '@xec-sh/ops';

const checker = HealthChecker.create().tcp('127.0.0.1', 8080);
const report = await checker.waitUntilHealthy({ timeout: 60_000, interval: 1000 });
console.log(report.summary);
```

Опрос использует один общий крайний срок (deadline), включающий активные проверки и задержки между повторами. Он не запускает дополнительную неограниченную проверку после истечения срока. Переданный вызывающей стороной `signal` отменяет опрос и активные команды. Отмена завершает запуск ошибкой вместо того, чтобы маскироваться под обычный результат о неработоспособности.

## Структура отчёта {#report-structure}

Отчёт содержит поля `healthy`, `timestamp`, общую длительность `duration`, упорядоченный список `checks` и сводку по количеству успешных/неуспешных проверок. Каждая проверка содержит `name`, `healthy`, `duration` и необязательные `message` или `error`. Пустой checker не содержит наблюдений; объявите проверки, требуемые вашей политикой готовности, прежде чем рассматривать отчёт как подтверждение готовности.
