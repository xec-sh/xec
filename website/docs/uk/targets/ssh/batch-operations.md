---
sidebar_position: 5
title: "Пакетні операції SSH"
description: "Виконання команд на кількох хостах SSH"
slug: "/uk/docs/targets/ssh/batch-operations"
locale: "uk"
canonicalId: "targets/ssh/batch-operations"
canonicalSha256: "5a3da9f5184f7339"
---

# Пакетні операції SSH {#ssh-batch-operations}

## Огляд {#overview}

Окремого API «виконати це на N хостах» немає. Виконання на кількох хостах — це звичайні `Promise.all`/`Promise.allSettled` над списком контекстів `$.ssh(host)` або CLI-команда `xec on` із шаблоном цілі. (`$.batch()` існує, але не пов’язаний із цим: він розпаралелює масив рядків команд або об’єктів `Command` для однієї цілі й повертає `Promise` безпосередньо, а не викликається як тегований шаблон — `$.batch(hosts)\`cmd\`` не працює.)

## Виконання на кожному хості {#running-on-every-host}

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

`.nothrow()` зазвичай підходить краще, ніж `Promise.allSettled`, коли вам просто потрібен результат кожного хоста без необхідності розпаковувати відхилений проміс:

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

const results = await Promise.all(hosts.map(host => $.ssh(`deploy@${host}`)`uptime`.nothrow()));
const failed = results.filter(r => !r.ok);
```

## Обмеження паралельності {#limiting-concurrency}

Виконання `Promise.all` на сотнях хостів відкриває стільки ж SSH-з’єднань одночасно. Натомість розбивайте роботу на пакети:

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

## Повторні спроби для невдалих хостів {#retrying-failed-hosts}

`$.ssh(target).retry({ maxRetries, initialDelay, maxDelay })` повторює команду на одному хості в разі збою (див. [Огляд SSH](./overview.md)). Використовуйте повторні спроби для операцій, ефекти яких можна безпечно повторювати. Тут `command` — це shell-скрипт, що належить застосунку. Щоб повторити виконання лише для тих хостів, які зазнали збою в пакеті, перевірте кожен завершений результат.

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

## Послідовне / поетапне виконання {#rolling--sequential-execution}

Для змін, які не повинні потрапляти на всі хости одночасно, виконуйте команди по черзі й зупиняйтеся на першому збої:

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

Обгорніть тіло циклу в `try`/`catch`, якщо наступні хости все одно мають виконуватися після збою на одному з них.

## Із CLI {#from-the-cli}

`xec on` виконує команду на одному або кількох налаштованих хостах. Шаблон цілі, що містить `*` або `{...}`, розгортається за розділом `targets.hosts` у `.xec/config.yaml`:

```bash
xec on hosts.web-1 "uptime"
xec on "hosts.web-*" "systemctl status nginx" --parallel
xec on "hosts.*" --task deploy --parallel --max-concurrent 5 --fail-fast
```

`--parallel` запускає виконання на знайдених хостах одночасно (за замовчуванням максимум 10 одночасно, задається через `--max-concurrent`); без цього прапорця хости виконуються по одному. `--fail-fast` зупиняє запуск нових хостів після того, як один із них зазнав збою (уже запущені хости не скасовуються). Шаблони цілей зіставляються з іменами хостів — вибору за тегами немає.

## Пов’язана документація {#related-documentation}

- [Огляд SSH](./overview.md) — `.retry()` та інші методи ланцюжка для окремої команди
- [Конфігурація з’єднання](./connection-config.md) — розмір пулу при розсиланні на багато хостів
- [Автентифікація](./authentication.md) — облікові дані для кожного хоста
