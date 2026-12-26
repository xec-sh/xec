---
title: "Повторне використання з'єднань"
description: "Уникнення повторних SSH-рукостискань без спільного часу життя операцій"
slug: "/uk/docs/core/execution-engine/performance/connection-reuse"
locale: "uk"
canonicalId: "core/execution-engine/performance/connection-reuse"
canonicalSha256: "8c7a48b1eb5a822a"
---

# Повторне використання з'єднань {#connection-reuse}

Повторно використовуйте автентифіковані SSH-з'єднання для пов'язаних операцій. Зберігайте скасування, вивід і підтвердження завершення окремо для кожної команди.

## Огляд {#overview}

Повторне використання з'єднань залежить від конкретного адаптера:

- **SSH** об'єднує активні з'єднання в пул за повною ідентичністю автентифікації та довіри.
- **Docker** і **Kubernetes** викликають власний CLI для кожної команди. Будь-яке повторне використання з'єднань із демоном належить цим інструментам, а не пулу Xec.
- **Локальне** виконання запускає процес і не має транспортного з'єднання для повторного використання.

Майбутня реалізація 0.13 переносить SSH-пулінг у `@xec-sh/ssh`. Core використовує цього єдиного власника замість утримання власного дубліката пулу. Див. [Пулінг з'єднань](/uk/docs/core/execution-engine/features/connection-pooling), щоб дізнатися про межі версій, значення за замовчуванням і поведінку в разі збоїв.

## Пулінг SSH-з'єднань {#ssh-connection-pooling}

### Автоматичне повторне використання {#automatic-reuse}

```typescript
import { $ } from '@xec-sh/core';

const target = {
  host: 'server.example.com', username: 'deploy',
  agent: process.env.SSH_AUTH_SOCK,
  hostKeyChecking: 'strict' as const,
};
if (!target.agent) throw new Error('Start an SSH agent and load the deployment key');

try {
  await $.ssh(target)`uptime`;
  await $.ssh(target)`df -h`;
} finally {
  await $.dispose();
}
```

Обидва контексти використовують той самий рушій і фактичну ідентичність з'єднання. Створення контексту не встановлює підключення; перша команда відкриває та автентифікує транспорт. Інший пароль, ключ, агент чи політика довіри створюють інше з'єднання.

### Конфігурація пулу {#pool-configuration}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        maxConnections: 10,
        idleTimeout: 60_000,
        maxLifetime: 3_600_000,
        keepAliveInterval: 30_000,
      },
    },
  },
}));

try {
  // A bounded operation owns run and any target contexts derived from it.
} finally {
  await run.dispose();
}
```

Місткість враховує очікувані автентифікації та тривалі оренди тунелів. Зайнятий пул відхиляє нову ідентичність замість витіснення активної операції. Обмеження максимального віку та очищення неактивних з'єднань застосовуються, коли з'єднання більше не використовується. Старі налаштування `multiplexing` не реалізовували керівні сокети OpenSSH і відхиляються у версії 0.13.

### Спостереження за пулом {#observing-the-pool}

```typescript
import { $ } from '@xec-sh/core';

$.on('ssh:pool-metrics', ({ metrics }) => {
  console.log({ active: metrics.activeConnections, idle: metrics.idleConnections,
    reused: metrics.reuseCount });
});
$.on('ssh:reconnect', ({ host, attempts }) => {
  console.log('retrying handshake', host, attempts);
});
```

`activeConnections` підраховує з'єднання, а не команди. Подія повторного підключення повідомляє про спробу, а не про її успіх. Жодна з подій не є доказом того, що віддалена мутація завершилася; використовуйте результат команди та узгоджуйте невідомі результати.

## Docker та Kubernetes {#docker-and-kubernetes}

Кожна команда — це окремий виклик `docker exec`/`docker run` або `kubectl exec`. Зберігайте контексти цілей для читабельності та спільної конфігурації; не очікуйте постійного транспорту у стилі SSH і не налаштовуйте неіснуючий пул для цих адаптерів.

## Найкращі практики {#best-practices}

Повторно використовуйте рушій у межах пов'язаної роботи, звільняйте його після завершення цієї роботи та обмежуйте паралельність відповідно до реальної пропускної здатності сервера. Відстежуйте невдалі рукостискання окремо від затримки команд. Не вимірюйте прогріте з'єднання як холодний вхід і не вимикайте перевірку хоста задля зменшення затримки. У версії 0.13 кожне взяття з пулу повторно перевіряє збережений ключ хоста на відповідність поточній політиці довіри.

## Реалізація {#implementation}

- `packages/ssh/src/connection-pool.ts`: володіння з'єднаннями та слухачами.
- `packages/core/src/adapters/ssh/index.ts`: адаптація команд, потоків і результатів у Core.

## Див. також {#see-also}

- [Пулінг з'єднань](/uk/docs/core/execution-engine/features/connection-pooling)
- [Оптимізація продуктивності](/uk/docs/core/execution-engine/performance/optimization)
- [Адаптер SSH](/uk/docs/core/execution-engine/adapters/ssh-adapter)
- [Паралельне виконання](/uk/docs/core/execution-engine/performance/parallel-execution)
