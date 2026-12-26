---
sidebar_position: 3
title: "Конфігурація SSH-з'єднання"
description: "Пулінг з'єднань, тайм-аути та налаштування SSH на рівні адаптера"
slug: "/uk/docs/targets/ssh/connection-config"
locale: "uk"
canonicalId: "targets/ssh/connection-config"
canonicalSha256: "b7b5df76bd0e91da"
---

# Конфігурація SSH-з'єднання {#ssh-connection-configuration}

## Огляд {#overview}

Існує два різних рівні конфігурації. Параметри окремої команди (`host`, `username`, `privateKey`, `hostKeyChecking`, ...) розглянуто в розділі [Автентифікація](./authentication.md); вони передаються в кожному виклику `$.ssh({...})`. На цій сторінці описано інший рівень: налаштування для всього адаптера — розмір пулу з'єднань, конкурентність SFTP, типові параметри sudo — які застосовуються до кожного SSH-з'єднання, створеного процесом, і задаються один раз, а не для кожного виклику.

## Пулінг з'єднань {#connection-pooling}

Пулінг увімкнено типово. Виклики до одного й того самого хоста через той самий контекст `$.ssh(...)` повторно використовують одне базове з'єднання:

```typescript
const web = $.ssh('deploy@web-1');
await web`uptime`;   // opens a connection
await web`df -h`;    // reuses it
```

З'єднання групуються в пулі за іменем користувача, хостом, портом **та** відбитком облікових даних (ключ/кодова фраза/пароль у хешованому вигляді — вони ніколи не зберігаються й не журналюються у відкритому вигляді). Два виклики з різними обліковими даними для того самого `user@host` отримають окремі з'єднання, а не ділитимуть одне мовчки.

### Типові параметри пулу {#pool-defaults}

| Параметр | Типово | Значення |
|---|---|---|
| `enabled` | `true` | Увімкнення/вимкнення пулінгу |
| `maxConnections` | `10` | Ліміт на один екземпляр адаптера |
| `idleTimeout` | `300000` (5 хв) | Простоюючі з'єднання закриваються після цього часу |
| `maxLifetime` | `3600000` (1 год) | Простоюючі з'єднання стають придатними для перестворення після цього часу; активні оренди зберігаються |
| `keepAlive` | `true` | Надсилати keep-alive через заданий інтервал |
| `keepAliveInterval` | `30000` (30 с) | Як часто надсилати |
| `autoReconnect` | `true` | Повторно підключати з'єднання з пулу, якщо під час видачі воно виявилося неробочим |
| `maxReconnectAttempts` | `3` | Скільки спроб виконати перед відмовою та відкриттям нового з'єднання |
| `reconnectDelay` | `1000` | Базова затримка між спробами перепідключення (множиться на номер спроби) |

Keep-alive використовує транспортні запити SSH. Він не виконує команд оболонки на віддаленому хості.

### Застосування конфігурації на рівні адаптера {#applying-adapter-wide-configuration}

У `.xec/config.yaml` немає налаштувань пулу на рівні окремої цілі — розв'язувач цілей CLI (`apps/xec/src/utils/command-base.ts`) передає з налаштованої цілі в `$.ssh(...)` лише `host`, `username`, `port`, `privateKey`, `password`, `passphrase`, `hostKeyChecking`, `knownHostsPath` та `env`. Параметри пулу, SFTP і sudo налаштовуються в коді один раз для всього процесу:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 20,
        idleTimeout: 600_000,
      },
      sftp: { enabled: true, concurrency: 10 },
      hostKeyChecking: 'strict',
      sudo: { enabled: false, method: 'stdin' },
    },
  },
});
```

`configure()` замінює типовий екземпляр `$`, тому викликайте її один раз на старті перед будь-яким використанням `$.ssh(...)`. Для кількох незалежних конфігурацій в одному процесі натомість створюйте та реєструйте адаптери безпосередньо:

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const highTraffic = new SSHAdapter({
  connectionPool: { enabled: true, maxConnections: 50, idleTimeout: 600_000 },
});
$.registerAdapter('ssh', highTraffic);
```

### Поведінка пулу {#pool-behavior}

1. Взяте з пулу з'єднання перевіряється за допомогою `.isConnected()`; якщо воно неробоче й увімкнено `autoReconnect`, адаптер повторює підключення (до `maxReconnectAttempts` разів зі зростанням затримки на кожній спробі), перш ніж перейти до відкриття нового з'єднання.
2. Помилку з'єднання до відправлення команди можна повторити. Щойно команда могла досягти сервера, перервана відповідь повідомляється викликачу, щоб він міг узгодити наслідки перед повторною спробою.
3. Фонове очищення запускається кожні 60 секунд і закриває з'єднання, що простоюють довше за `idleTimeout`, перевищили `maxLifetime` або виявилися неробочими — з'єднання з командою у процесі виконання ніколи не витісняються посеред роботи.
4. Якщо пул заповнений до `maxConnections`, коли потрібне нове з'єднання, витісняється найдавніше використовуване простоююче з'єднання, щоб звільнити місце.

### Метрики {#metrics}

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const adapter = new SSHAdapter({ connectionPool: { enabled: true } });
$.registerAdapter('ssh', adapter);

await $.ssh('deploy@web-1')`uptime`;

const metrics = adapter.getConnectionPoolMetrics();
// { activeConnections, idleConnections, totalConnections, connectionsCreated,
//   connectionsDestroyed, connectionsFailed, reuseCount, averageIdleTime,
//   averageUseCount, lastCleanup }
```

## Тайм-аути {#timeouts}

Існують два незалежних тайм-аути:

- **Тайм-аут виконання команди** — скільки часу може виконуватися одна команда, перш ніж її буде примусово завершено. Задається для окремого виклику через `.timeout(ms)` у контексті SSH або глобально через `configure({ defaultTimeout: 30_000 })` (30 с — вбудоване типове значення, спільне для всіх адаптерів, не специфічне для SSH).

  ```typescript
  await $.ssh('deploy@web-1').timeout(300_000)`long-running-backup.sh`;
  ```

- **Тайм-аут з'єднання/рукостискання** — скільки часу може тривати встановлення TCP+SSH-рукостискання. Задайте `readyTimeout` на SSH-цілі або використайте `defaultConnectOptions` на адаптері для спільного типового значення.

  ```typescript
  import { SSHAdapter } from '@xec-sh/core';

  const adapter = new SSHAdapter({ defaultConnectOptions: { readyTimeout: 30_000 } });
  $.registerAdapter('ssh', adapter);
  ```

Команда, що перевищила тайм-аут, видаляє своє з'єднання з пулу (воно може перебувати посеред запису в канал, яким викликач більше не володіє), а не повертає його для повторного використання.

## Конкурентність SFTP {#sftp-concurrency}

Передавання файлів (`uploadFile`, `downloadFile`, `uploadDirectory`) використовує SFTP, який можна вимкнути або налаштувати:

```typescript
import { SSHAdapter } from '@xec-sh/core';

const adapter = new SSHAdapter({ sftp: { enabled: true, concurrency: 5 } }); // 5 is the default
$.registerAdapter('ssh', adapter);
```

За `sftp.enabled: false` методи `uploadFile`/`downloadFile`/`uploadDirectory` викидають `AdapterError` замість підключення.

## Усунення несправностей {#troubleshooting}

| Симптом | Імовірна причина | Що змінити |
|---|---|---|
| З'єднання зависає, а потім спрацьовує тайм-аут | Брандмауер або неправильний порт | `defaultConnectOptions.readyTimeout`, перевірте порт |
| `HOST KEY VERIFICATION FAILED` | Хост було перебудовано або хтось перехоплює з'єднання | Перевірте новий відбиток через довірений канал, а потім замініть зафіксований ключ |
| Пул вичерпано / команди стають у чергу | `maxConnections` занадто мале для паралельного розгалуження | Збільште `connectionPool.maxConnections` |
| Кожна команда відкриває нове з'єднання | Пулінг вимкнено, відрізняються параметри з'єднання або з'єднання несправне | Перевірте налаштування пулу та зберігайте параметри автентифікації й кінцевої точки незмінними |

## Пов'язана документація {#related-documentation}

- [Огляд SSH](./overview.md) — основи та виконання команд
- [Автентифікація](./authentication.md) — параметри з'єднання та автентифікації для окремих команд
- [Тунелювання](./tunneling.md) — перенаправлення портів поверх з'єднання з пулу
- [Пакетні операції](./batch-operations.md) — запуск на багатьох хостах одночасно
