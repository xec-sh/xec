---
sidebar_position: 5
title: "Пакетные операции по SSH"
description: "Выполнение команд на нескольких SSH-хостах"
slug: "/ru/docs/targets/ssh/batch-operations"
locale: "ru"
canonicalId: "targets/ssh/batch-operations"
canonicalSha256: "5a3da9f5184f7339"
---

# Пакетные операции по SSH {#ssh-batch-operations}

## Обзор {#overview}

Специального API вида «выполнить это на N хостах» нет. Выполнение на нескольких хостах строится через обычные `Promise.all`/`Promise.allSettled` по списку контекстов `$.ssh(host)` или через команду CLI `xec on` с шаблоном целей. (`$.batch()` существует, но к этому не относится: она распараллеливает массив строковых команд или объектов `Command` для одной цели и возвращает `Promise` напрямую, а не вызывается как теговый шаблон — `$.batch(hosts)\`cmd\`` не работает.)

## Выполнение на каждом хосте {#running-on-every-host}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com', 'web3.example.com'];

// Fails fast: rejects as soon as any host fails
const uptimes = await Promise.all(
  hosts.map(host => $.ssh(`deploy@${host}`)`uptime`.text())
);
uptimes.forEach((up, i) => console.log(`${hosts[i]}: ${up}`));
```

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

// Resilient: every host runs regardless of others failing
const settled = await Promise.allSettled(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl status nginx`.text())
);

for (const [i, result] of settled.entries()) {
  if (result.status === 'fulfilled') {
    console.log(`${hosts[i]}: ${result.value}`);
  } else {
    console.error(`${hosts[i]} failed:`, result.reason.message);
  }
}
```

`.nothrow()` обычно подходит лучше, чем `Promise.allSettled`, когда нужно просто получить результат с каждого хоста без разбора отклонённого промиса:

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

const results = await Promise.all(hosts.map(host => $.ssh(`deploy@${host}`)`uptime`.nothrow()));
const failed = results.filter(r => !r.ok);
```

## Ограничение параллелизма {#limiting-concurrency}

Вызов `Promise.all` для сотен хостов открывает столько же SSH-соединений одновременно. Вместо этого разбивайте работу на порции:

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

async function runWithConcurrency<T>(items: string[], limit: number, fn: (item: string) => Promise<T>): Promise<T[]> {
  const results: T[] = [];
  for (let i = 0; i < items.length; i += limit) {
    const chunk = items.slice(i, i + limit);
    results.push(...await Promise.all(chunk.map(fn)));
  }
  return results;
}

await runWithConcurrency(hosts, 5, host => $.ssh(`deploy@${host}`)`apt-get update`);
```

## Повторные попытки для неудачных хостов {#retrying-failed-hosts}

`$.ssh(target).retry({ maxRetries, initialDelay, maxDelay })` повторяет команду на одном хосте при сбое (см. [Обзор SSH](./overview.md)). Используйте повторы для операций, эффект которых можно безопасно воспроизвести повторно. Здесь `command` — это shell-скрипт, принадлежащий приложению. Чтобы повторить выполнение только на тех хостах, которые завершились сбоем в пакете, проверьте каждый завершённый результат.

```typescript
async function withHostRetry(hosts: string[], command: string, maxAttempts = 3) {
  let remaining = hosts;
  const succeeded: string[] = [];

  for (let attempt = 1; attempt <= maxAttempts && remaining.length > 0; attempt++) {
    const results = await Promise.allSettled(
      remaining.map(host => $.ssh(`deploy@${host}`)`sh -c ${command}`)
    );

    const stillFailing: string[] = [];
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') succeeded.push(remaining[i]!);
      else stillFailing.push(remaining[i]!);
    });

    remaining = stillFailing;
    if (remaining.length > 0 && attempt < maxAttempts) {
      await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
    }
  }

  return { succeeded, failed: remaining };
}
```

## Последовательное / поэтапное выполнение {#rolling--sequential-execution}

Для изменений, которые не должны затрагивать все хосты сразу, выполняйте их по порядку и останавливайтесь при первом сбое:

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

for (const host of hosts) {
  console.log(`Deploying to ${host}...`);
  await $.ssh(`deploy@${host}`)`
    cd /app &&
    git pull &&
    npm ci &&
    npm run build &&
    pm2 reload app
  `;
}
```

Оберните тело цикла в `try`/`catch`, если последующие хосты должны продолжать выполнение даже после сбоя на одном из них.

## Из CLI {#from-the-cli}

`xec on` выполняет команду на одном или нескольких настроенных хостах. Шаблон цели, содержащий `*` или `{...}`, раскрывается по разделу `targets.hosts` файла `.xec/config.yaml`:

```bash
xec on hosts.web-1 "uptime"
xec on "hosts.web-*" "systemctl status nginx" --parallel
xec on "hosts.*" --task deploy --parallel --max-concurrent 5 --fail-fast
```

`--parallel` запускает выполнение на совпавших хостах параллельно (по умолчанию не более 10 одновременно, настраивается через `--max-concurrent`); без этого флага хосты обрабатываются по одному. `--fail-fast` прекращает запуск на новых хостах после первого сбоя (уже запущенные хосты не отменяются). Шаблоны целей сопоставляются с именами хостов — выборки по тегам нет.

## Связанная документация {#related-documentation}

- [Обзор SSH](./overview.md) — `.retry()` и другие методы цепочки для отдельной команды
- [Настройка соединений](./connection-config.md) — размер пула при рассылке на множество хостов
- [Аутентификация](./authentication.md) — учётные данные для отдельных хостов
