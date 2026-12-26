---
sidebar_position: 3
title: "Настройка SSH-подключения"
description: "Пулинг соединений, таймауты и общие настройки адаптера SSH"
slug: "/ru/docs/targets/ssh/connection-config"
locale: "ru"
canonicalId: "targets/ssh/connection-config"
canonicalSha256: "b7b5df76bd0e91da"
---

# Настройка SSH-подключения {#ssh-connection-configuration}

## Обзор {#overview}

Существуют два разных уровня конфигурации. Параметры на уровне отдельной команды (`host`, `username`, `privateKey`, `hostKeyChecking`, ...) рассмотрены в разделе [Аутентификация](./authentication.md) и передаются в каждый вызов `$.ssh({...})`. На этой странице описан другой уровень: настройки уровня адаптера — размер пула соединений, параллелизм SFTP, параметры `sudo` по умолчанию — которые применяются ко всем SSH-соединениям процесса и настраиваются один раз, а не при каждом вызове.

## Пулинг соединений {#connection-pooling}

Пулинг включён по умолчанию. Вызовы к одному и тому же хосту через один и тот же контекст `$.ssh(...)` повторно используют одно базовое соединение:

```typescript
const web = $.ssh('deploy@web-1');
await web`uptime`;   // opens a connection
await web`df -h`;    // reuses it
```

Соединения объединяются в пул по имени пользователя, хосту, порту **и** отпечатку учётных данных (хэшу ключа, парольной фразы или пароля — в открытом виде они никогда не хранятся и не логируются). Два вызова с разными учётными данными для одного и того же `user@host` получат отдельные соединения, а не будут незаметно разделять одно.

### Значения пула по умолчанию {#pool-defaults}

| Параметр | По умолчанию | Значение |
|---|---|---|
| `enabled` | `true` | Включение/отключение пулинга |
| `maxConnections` | `10` | Максимум соединений на экземпляр адаптера |
| `idleTimeout` | `300000` (5 мин) | Время простоя, после которого соединение закрывается |
| `maxLifetime` | `3600000` (1 час) | Простаивающие соединения подлежат пересозданию по истечении этого срока; активные аренды сохраняются |
| `keepAlive` | `true` | Периодическая отправка пакетов keep-alive |
| `keepAliveInterval` | `30000` (30 с) | Интервал отправки |
| `autoReconnect` | `true` | Переподключение соединения из пула, оказавшегося мёртвым при выдаче |
| `maxReconnectAttempts` | `3` | Число попыток перед отказом и открытием нового соединения |
| `reconnectDelay` | `1000` | Базовая задержка между попытками переподключения (умножается на номер попытки) |

Механизм keep-alive использует транспортные запросы SSH. Он не выполняет команды оболочки на удалённом хосте.

### Применение конфигурации уровня адаптера {#applying-adapter-wide-configuration}

Поцелевой настройки пула в `.xec/config.yaml` нет — резолвер целей CLI (`apps/xec/src/utils/command-base.ts`) передаёт в `$.ssh(...)` из настроенной цели только `host`, `username`, `port`, `privateKey`, `password`, `passphrase`, `hostKeyChecking`, `knownHostsPath` и `env`. Настройки пула, SFTP и `sudo` задаются в коде один раз для всего процесса:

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

`configure()` заменяет экземпляр `$` по умолчанию, поэтому вызывайте его один раз при запуске до любого использования `$.ssh(...)`. Для нескольких независимых конфигураций в одном процессе создавайте и регистрируйте адаптеры напрямую:

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const highTraffic = new SSHAdapter({
  connectionPool: { enabled: true, maxConnections: 50, idleTimeout: 600_000 },
});
$.registerAdapter('ssh', highTraffic);
```

### Поведение пула {#pool-behavior}

1. Выданное из пула соединение проверяется через `.isConnected()`; если оно разорвано и включён `autoReconnect`, адаптер повторяет подключение (до `maxReconnectAttempts` раз с растущей на каждой попытке задержкой), прежде чем перейти к открытию нового соединения.
2. Сбой подключения до отправки команды может быть повторён. Если же команда уже могла достичь сервера, прерванный ответ сообщается вызывающей стороне, чтобы она могла сверить состояние и эффекты перед повторным запуском.
3. Каждые 60 секунд запускается фоновая очистка, закрывающая соединения, которые простаивают дольше `idleTimeout`, старше `maxLifetime` или оказались неработоспособными — соединения с выполняющейся в данный момент командой никогда не вытесняются во время работы.
4. Если пул достиг `maxConnections`, когда требуется новое соединение, для освобождения места вытесняется наиболее давно не использовавшееся простаивающее соединение.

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

## Таймауты {#timeouts}

Существуют два независимых таймаута:

- **Таймаут выполнения команды** — максимальное время работы одной команды до её принудительного завершения. Задаётся для отдельного вызова через `.timeout(ms)` в контексте SSH или глобально через `configure({ defaultTimeout: 30_000 })` (30 с — встроенное значение по умолчанию, общее для всех адаптеров, а не специфичное для SSH).

  ```typescript
  await $.ssh('deploy@web-1').timeout(300_000)`long-running-backup.sh`;
  ```

- **Таймаут подключения/рукопожатия** — максимальное время установки TCP+SSH-соединения. Задайте `readyTimeout` на целевом SSH-контексте или используйте `defaultConnectOptions` в адаптере для общего значения по умолчанию.

  ```typescript
  import { SSHAdapter } from '@xec-sh/core';

  const adapter = new SSHAdapter({ defaultConnectOptions: { readyTimeout: 30_000 } });
  $.registerAdapter('ssh', adapter);
  ```

Команда, завершившаяся по таймауту, удаляет своё соединение из пула (оно может находиться в середине записи в канал, которым вызывающий код больше не владеет), а не возвращает его для повторного использования.

## Параллелизм SFTP {#sftp-concurrency}

Передача файлов (`uploadFile`, `downloadFile`, `uploadDirectory`) использует SFTP, который можно отключить или настроить:

```typescript
import { SSHAdapter } from '@xec-sh/core';

const adapter = new SSHAdapter({ sftp: { enabled: true, concurrency: 5 } }); // 5 is the default
$.registerAdapter('ssh', adapter);
```

При `sftp.enabled: false` методы `uploadFile`, `downloadFile` и `uploadDirectory` выбрасывают `AdapterError` вместо установки соединения.

## Устранение неполадок {#troubleshooting}

| Симптом | Вероятная причина | Что изменить |
|---|---|---|
| Соединение зависает, затем завершается по таймауту | Межсетевой экран или неверный порт | `defaultConnectOptions.readyTimeout`, проверьте порт |
| `HOST KEY VERIFICATION FAILED` | Хост был пересобран, либо соединение перехватывается | Проверьте новый отпечаток через доверенный канал, затем замените закреплённый ключ |
| Пул исчерпан / команды выстраиваются в очередь | Значение `maxConnections` слишком мало для числа параллельных операций | Увеличьте `connectionPool.maxConnections` |
| Каждая команда открывает новое соединение | Пулинг отключён, различаются параметры подключения или соединение неисправно | Проверьте настройки пула и сохраняйте стабильными параметры аутентификации и конечной точки |

## Связанная документация {#related-documentation}

- [Обзор SSH](./overview.md) — основы и выполнение команд
- [Аутентификация](./authentication.md) — параметры подключения и аутентификации для отдельных команд
- [Туннелирование](./tunneling.md) — проброс портов поверх соединения из пула
- [Пакетные операции](./batch-operations.md) — одновременный запуск на множестве хостов
