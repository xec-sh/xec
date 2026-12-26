---
title: "Проброс портов"
description: "Доступ к удалённым сервисам через управляемые туннели SSH и Kubernetes"
slug: "/ru/docs/core/execution-engine/features/port-forwarding"
locale: "ru"
canonicalId: "core/execution-engine/features/port-forwarding"
canonicalSha256: "1cd23a91a5313b68"
---

# Проброс портов {#port-forwarding}

Туннель (forward) открывает доступ к одному удалённому сервису через локальный прослушиватель. Обратный туннель SSH
открывает доступ к локальному сервису через прослушиватель на SSH-сервере. Сохраняйте
дескриптор (handle) на время всей операции и закрывайте его в блоке `finally`.

## Обзор {#overview}

- Локальные туннели SSH перенаправляют трафик на удалённый хост и порт.
- Обратные туннели SSH перенаправляют трафик с удалённого прослушивателя на локальный хост и порт.
- Проброс портов в Kubernetes открывает доступ к конкретному порту пода через kubectl.

Используйте порты, назначаемые ОС, когда вызывающий код может принять возвращённый адрес. Приложение,
использующее туннель, по-прежнему отвечает за аутентификацию и проверку готовности сервиса.

## Проброс портов SSH {#ssh-port-forwarding}

### Локальный проброс портов {#local-port-forwarding}

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.tunnel({
  localHost: '127.0.0.1',
  remoteHost: 'api.internal',
  remotePort: 8080,
});
try {
  const response = await fetch(`http://127.0.0.1:${tunnel.localPort}/health`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await tunnel.close();
  await dispose();
}
```

Возвращённый дескриптор содержит свойства `localPort`, `localHost`, `remoteHost`,
`remotePort`, `isOpen` и `closed`. Метод `open()` повторно открывает закрытый локальный туннель.

### Обратный проброс портов {#reverse-port-forwarding}

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.reverseTunnel({
  remoteHost: '127.0.0.1', remotePort: 8080,
  localHost: '127.0.0.1', localPort: 3000,
});
try {
  await remote`curl --fail --silent --show-error --max-time 5 http://127.0.0.1:${tunnel.remotePort}/health`;
} finally {
  await tunnel.close();
  await dispose();
}
```

Локальный сервис должен быть уже запущен. По умолчанию удалённый прослушиватель привязывается к
loopback-интерфейсу. Привязывайте другой адрес только тогда, когда политика доступа развёртывания
требует такого экспонирования.

## Проброс портов Kubernetes {#kubernetes-port-forwarding}

API пода ожидает, пока kubectl сообщит о готовности, прежде чем вернуть дескриптор.
Используйте возвращённый порт, в том числе при выборе динамического порта.

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ pod: 'api-0', namespace: 'staging', context: 'staging' }).pod('api-0');
const forward = await pod.portForwardDynamic(3000, { timeout: 10_000 });
try {
  const response = await fetch(`http://127.0.0.1:${forward.localPort}/health`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await forward.close();
}
```

Для фиксированного локального порта используйте `pod.portForward(8080, 3000, options)`. Туннель
предоставляет свойства и методы `localPort`, `remotePort`, `isOpen`, `open()` и `close()`.

## Множественные туннели {#multiple-forwards}

При открытии пакета туннелей сохраняйте успешные дескрипторы, даже если открытие другого завершилось ошибкой.
Дождитесь результатов всех попыток открытия перед очисткой, чтобы поздний успешный вызов также был закрыт.

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const opened = await Promise.allSettled([
  remote.tunnel({ remoteHost: 'api.internal', remotePort: 8080 }),
  remote.tunnel({ remoteHost: 'metrics.internal', remotePort: 9090 }),
]);
const handles = opened.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
try {
  const failures = opened.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
  if (failures.length) throw new AggregateError(failures, 'Forward setup failed');
  console.log(handles.map(handle => handle.localPort));
} finally {
  const closed = await Promise.allSettled(handles.map(handle => handle.close()));
  await dispose();
  const failures = closed.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
  if (failures.length) throw new AggregateError(failures, 'Forward cleanup failed');
}
```

То же правило владения применяется и к нескольким туннелям для подов.

## Вопросы безопасности {#security-considerations}

Привязывайте прослушиватели к loopback, проверяйте подлинность ключей хоста SSH и фиксируйте
контекст и пространство имён (namespace) Kubernetes. Проброс портов предоставляет доступ с полномочиями
учётной записи SSH или Kubernetes. Применяйте также собственную политику аутентификации и
авторизации целевого сервиса.

## Сценарии использования {#use-cases}

### Доступ к базе данных {#database-access}

Подключайтесь к базе данных через возвращённый прослушиватель. В этом примере предполагается, что
аутентификация PostgreSQL настроена для `psql` через одобренный файл паролей
или переменные окружения с учётными данными.

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.tunnel({ remoteHost: 'postgres.internal', remotePort: 5432 });
try {
  await $.exec('psql', {
    args: ['--host', '127.0.0.1', '--port', String(tunnel.localPort),
      '--dbname', 'app', '--set', 'ON_ERROR_STOP=1', '--command', 'SELECT 1'],
    shell: false,
    timeout: '10s',
  });
} finally {
  await tunnel.close();
  await dispose();
}
```

### Отладка удалённого пода {#debugging-a-remote-pod}

Откройте инспектор пода на динамическом локальном порту и держите туннель открытым, пока
оператор не завершит работу. Приложение должно предварительно включить инспектор.

```typescript
import { $ } from '@xec-sh/core';
import { confirm } from '@xec-sh/kit';

const pod = $.k8s({ pod: 'api-0', namespace: 'staging', context: 'staging' }).pod('api-0');
const inspector = await pod.portForwardDynamic(9229, { timeout: 10_000 });
try {
  console.log(`Inspector is available at 127.0.0.1:${inspector.localPort}`);
  await confirm({ message: 'Close the inspector forward?' });
} finally {
  await inspector.close();
}
```

## Что не поддерживается {#what-isnt-supported}

Эти API описывают отдельные туннели с фиксированным назначением. SOCKS-проксирование,
выбор сервисов Kubernetes (Service) и автоматическое переподключение требуют дополнительных
контрактов. Переподключение меняет транспорт и может сделать недействительными активные клиентские
сессии, поэтому приложения должны проверять исход выполняющихся запросов перед
возобновлением работы.

## Обработка ошибок {#error-handling}

Сбой настройки отклоняет (reject) вызов открытия. После настройки сбои могут проявляться через
запрос клиента или закрытие транспорта. Держите работу с сервисом и очистку
в одной ожидаемой области видимости (`await`) и сохраняйте их ошибки в диагностике приложения.

### Автоматический выбор порта {#automatic-port-selection}

Не указывайте `localPort` в SSH или вызовите `pod.portForwardDynamic(remotePort)`, чтобы позволить
операционной системе выбрать порт прослушивателя. Прочитайте фактический возвращённый порт после
разрешения промиса открытия. Запрошенный фиксированный порт может вызвать ошибку, если он уже занят.

## Лучшие практики {#best-practices}

### Рекомендуется ✅ {#dos-}

- Сохраняйте каждый дескриптор и ожидайте `close()` в блоке `finally`.
- Проверяйте целевой сервис после открытия прослушивателя.
- Используйте возвращённые порты в конфигурации клиента.
- Ограничивайте настройку и клиентские запросы явными дедлайнами (тайм-аутами).
- Отслеживайте успешные дескрипторы при одновременном открытии нескольких туннелей.

### Не рекомендуется ❌ {#donts-}

- Готовый прослушиватель не доказывает работоспособность базы данных или приложения.
- Сбой транспорта не доказывает, что выполнявшаяся мутация была отклонена.
- Сбой при пакетном открытии не закрывает дескрипторы, которые уже успели открыться.

## Детали реализации {#implementation-details}

Контекст SSH использует общий адаптер SSH. Kubernetes использует стандартный жизненный цикл локального
процесса для kubectl и подтверждает готовность проброса по его выводу.
Каждый дескриптор владеет созданным им прослушивателем или процессом.

## Смотрите также {#see-also}

- [Адаптер SSH](/ru/docs/core/execution-engine/adapters/ssh-adapter)
- [Адаптер Kubernetes](/ru/docs/core/execution-engine/adapters/k8s-adapter)
- [Пул соединений](/ru/docs/core/execution-engine/features/connection-pooling)
