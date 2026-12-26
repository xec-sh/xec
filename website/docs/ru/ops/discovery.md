---
sidebar_position: 6
sidebar_label: "Обнаружение"
title: "Обнаружение инфраструктуры"
description: "Ограниченное асинхронное обнаружение контейнеров Docker, подов Kubernetes и TCP-целей"
slug: "/ru/docs/ops/discovery"
locale: "ru"
canonicalId: "ops/discovery"
canonicalSha256: "c6dcf5c0891e3233"
---

# Обнаружение инфраструктуры {#infrastructure-discovery}

`Discovery` опрашивает настроенные источники и возвращает типизированные описания целей. Он запускает локальные команды Docker и kubectl через общий движок выполнения Xec, используя буквальные векторы аргументов. Он не развёртывает ресурсы и не выбирает цели для последующих команд автоматически.

## Использование {#usage}

```typescript
import { Discovery } from '@xec-sh/ops';

const targets = await Discovery.create()
  .docker({ label: 'env=prod', status: 'running' })
  .kubernetes({ namespace: 'production', label: 'app=web', context: 'production' })
  .scan({ timeout: 30_000 });
console.log(targets);
```

## Источники {#sources}

### Docker {#docker}

Доступны опции `label`, `name`, `status` (`running`, `exited` или `all`) и `network`. Они преобразуются в отдельные аргументы фильтра Docker. Запрос остановленных (`exited`) или всех (`all`) контейнеров включает в выборку остановленные контейнеры.

```typescript
import { Discovery } from '@xec-sh/ops';

const containers = await Discovery.create()
  .docker({ status: 'exited', label: 'managed-by=xec' })
  .scan();
console.log(containers.map(target => target.container));
```

### Kubernetes {#kubernetes}

Доступны опции `namespace`, `label`, `fieldSelector` и `context`. `Discovery` разбирает ответ со списком подов и сохраняет пространство имён, идентификатор пода, метки, фазу, узел и имена контейнеров. Некорректный ответ считается сбоем, а не пустым кластером.

```typescript
import { Discovery } from '@xec-sh/ops';

const pods = await Discovery.create().kubernetes({
  namespace: 'production', context: 'prod-cluster',
  label: 'app=api', fieldSelector: 'status.phase=Running',
}).scan();
console.log(pods);
```

### SSH {#ssh}

`ssh({ hosts, port, timeout })` проверяет TCP-подключение к каждому явно указанному хосту. Порт по умолчанию — 22, а тайм-аут на хост — две секунды. Метод не раскрывает диапазоны CIDR, не выполняет рукопожатие SSH, не проходит аутентификацию и не проверяет ключ хоста. Поэтому успешное обнаружение не доказывает, что выполнение SSH-команды будет авторизовано.

```typescript
import { Discovery } from '@xec-sh/ops';

const hosts = await Discovery.create()
  .ssh({ hosts: ['10.0.1.1', '10.0.1.2'], port: 22, timeout: 2000 })
  .scan({ timeout: 10_000 });
console.log(hosts);
```

### Пользовательский источник {#custom}

Пользовательский источник получает сигнал отмены операции и возвращает `DiscoveredTarget[]`. Он обязан завершить свою работу и выполнить очистку до возврата управления.

```typescript
import { Discovery, type DiscoveredTarget } from '@xec-sh/ops';

const discovery = Discovery.create().custom('inventory', async signal => {
  const response = await fetch('https://inventory.example.com/targets', { signal });
  if (!response.ok) { await response.body?.cancel(); throw new Error(`Inventory HTTP ${response.status}`); }
  const records = await response.json() as Array<{ id: string; host: string }>;
  return records.map((record): DiscoveredTarget => ({ id: record.id, type: 'custom', host: record.host }));
});
console.log(await discovery.scan());
```

## Сгруппированные результаты {#grouped-results}

```typescript
import { Discovery } from '@xec-sh/ops';

const grouped = await Discovery.create().docker({ status: 'running' }).scanGrouped();
console.log(grouped.docker ?? []);
```

## Отмена и сбои {#cancellation-and-failures}

`scan` и `scanGrouped` принимают `timeout` (по умолчанию 30 секунд), `signal`, `env` и `cwd`. Переменное окружение позволяет выбрать конкретную установленную версию инструмента; параметр Kubernetes `context` явно выбирает кластер. Команды и сокеты завершают работу до того, как операция вернёт управление.

Источники запускаются параллельно. Если любой из источников завершается сбоем, обнаружение дожидается всех запущенных источников и отклоняет промис; причины смотрите в полях ошибки. Пустой успешный результат означает, что опрошенные источники не вернули подходящих целей. Он больше не скрывает отсутствующие бинарные файлы, ошибки прав доступа, ненулевые коды выхода команд или некорректный JSON. Пользовательские источники должны учитывать переданный сигнал отмены.

## Структура цели {#target-structure}

Каждая цель содержит поля `id` и `type` (`docker`, `kubernetes`, `ssh` или `custom`). В зависимости от источника она также может содержать `host`, `port`, `container`, `pod`, `namespace`, `labels` и `meta`. Протокольные значения, включая метки, сохраняются в точности как есть; ошибки и диагностические события очищаются отдельно.
