---
title: "Повторное использование соединений"
description: "Исключение повторных SSH-рукопожатий без смешения жизненных циклов операций"
slug: "/ru/docs/core/execution-engine/performance/connection-reuse"
locale: "ru"
canonicalId: "core/execution-engine/performance/connection-reuse"
canonicalSha256: "8c7a48b1eb5a822a"
---

# Повторное использование соединений {#connection-reuse}

Переиспользуйте аутентифицированные SSH-соединения для связанных операций. При этом отмена, вывод и подтверждение завершения для каждой команды остаются изолированными.

## Обзор {#overview}

Повторное использование соединений зависит от конкретного адаптера:

- **SSH** помещает в пул активные соединения с учётом полной идентичности аутентификации и политики доверия.
- **Docker** и **Kubernetes** для каждой команды вызывают собственный CLI. Любое переиспользование соединений с демоном относится к этим инструментам, а не к пулу Xec.
- **Локальное** выполнение запускает отдельный процесс и не использует транспортное соединение.

В готовящейся реализации версии 0.13 пулинг SSH перенесён в `@xec-sh/ssh`. Core использует этот единый владелец вместо собственного дублирующего пула. Подробности о границах версий, значениях по умолчанию и поведении при сбоях см. в разделе [Пулинг соединений](/ru/docs/core/execution-engine/features/connection-pooling).

## Пулинг SSH-соединений {#ssh-connection-pooling}

### Автоматическое переиспользование {#automatic-reuse}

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

Оба контекста используют один и тот же движок и одну фактическую идентичность подключения. Создание контекста не открывает соединение: транспорт устанавливается и проходит аутентификацию при первой команде. Другой пароль, ключ, агент или политика доверия получат отдельное соединение.

### Настройка пула {#pool-configuration}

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

Лимит вместимости учитывает как ожидающие завершения рукопожатия, так и долгосрочную аренду туннелями. Занятый пул отклоняет новую идентичность вместо того, чтобы вытеснять активную операцию. Очистка по максимальному сроку жизни и простою применяется, когда соединение больше не используется. Старые настройки `multiplexing` не реализовывали управляющие сокеты OpenSSH и в версии 0.13 отклоняются.

### Наблюдение за пулом {#observing-the-pool}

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

Счётчик `activeConnections` отражает число соединений, а не команд. Событие повторного подключения сообщает о попытке, а не об её успехе. Ни одно из событий не подтверждает завершение удалённого изменения состояния; опирайтесь на результат команды и проводите сверку при неизвестном исходе.

## Docker и Kubernetes {#docker-and-kubernetes}

Каждая команда — это отдельный запуск `docker exec`/`docker run` или `kubectl exec`. Используйте целевые контексты для читаемости и общей конфигурации, не рассчитывая на постоянный транспорт в стиле SSH и не настраивая несуществующий пул для этих адаптеров.

## Рекомендации {#best-practices}

Переиспользуйте один экземпляр движка для связанной серии работ, освобождайте его по завершении и ограничивайте параллелизм реальной пропускной способностью сервера. Отслеживайте ошибки рукопожатий отдельно от задержки самих команд. Не оценивайте прогретое соединение как холодный вход в систему и не отключайте проверку хоста ради снижения задержки. В версии 0.13 при каждом получении соединения из пула сохранённый ключ хоста повторно проверяется по текущей политике доверия.

## Реализация {#implementation}

- `packages/ssh/src/connection-pool.ts`: владение соединениями и слушателями.
- `packages/core/src/adapters/ssh/index.ts`: адаптация команд, потоков и результатов для Core.

## См. также {#see-also}

- [Пулинг соединений](/ru/docs/core/execution-engine/features/connection-pooling)
- [Оптимизация производительности](/ru/docs/core/execution-engine/performance/optimization)
- [Адаптер SSH](/ru/docs/core/execution-engine/adapters/ssh-adapter)
- [Параллельное выполнение](/ru/docs/core/execution-engine/performance/parallel-execution)
