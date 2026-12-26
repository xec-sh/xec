---
sidebar_position: 6
sidebar_label: "Виявлення"
title: "Виявлення інфраструктури"
description: "Обмежене асинхронне виявлення контейнерів Docker, подів Kubernetes і TCP-цілей"
slug: "/uk/docs/ops/discovery"
locale: "uk"
canonicalId: "ops/discovery"
canonicalSha256: "c6dcf5c0891e3233"
---

# Виявлення інфраструктури {#infrastructure-discovery}

`Discovery` зчитує налаштовані джерела та повертає типізовані описи цілей. Він запускає локальні команди Docker і kubectl через спільний рушій виконання Xec, використовуючи буквальні вектори аргументів. Він не розгортає ресурси та не вибирає цілі для подальших команд автоматично.

## Використання {#usage}

```typescript
import { Discovery } from '@xec-sh/ops';

const targets = await Discovery.create()
  .docker({ label: 'env=prod', status: 'running' })
  .kubernetes({ namespace: 'production', label: 'app=web', context: 'production' })
  .scan({ timeout: 30_000 });
console.log(targets);
```

## Джерела {#sources}

### Docker {#docker}

Параметри: `label`, `name`, `status` (`running`, `exited` або `all`) і `network`. Вони перетворюються на окремі аргументи фільтрації Docker. Запит зупинених або всіх контейнерів включає зупинені контейнери до вибірки.

```typescript
import { Discovery } from '@xec-sh/ops';

const containers = await Discovery.create()
  .docker({ status: 'exited', label: 'managed-by=xec' })
  .scan();
console.log(containers.map(target => target.container));
```

### Kubernetes {#kubernetes}

Параметри: `namespace`, `label`, `fieldSelector` і `context`. Виявлення розбирає відповідь зі списком подів і зберігає простір імен, ідентичність пода, мітки, фазу, вузол та імена контейнерів. Некоректна відповідь є помилкою, а не порожнім кластером.

```typescript
import { Discovery } from '@xec-sh/ops';

const pods = await Discovery.create().kubernetes({
  namespace: 'production', context: 'prod-cluster',
  label: 'app=api', fieldSelector: 'status.phase=Running',
}).scan();
console.log(pods);
```

### SSH {#ssh}

`ssh({ hosts, port, timeout })` перевіряє TCP-з'єднання з кожним явно вказаним хостом. Типовий порт — 22, а тайм-аут на один хост — дві секунди. Метод не розгортає діапазони CIDR, не виконує SSH-рукостискання, автентифікацію чи перевірку ключа хоста. Таким чином, успішне виявлення не гарантує, що SSH-команда буде авторизована.

```typescript
import { Discovery } from '@xec-sh/ops';

const hosts = await Discovery.create()
  .ssh({ hosts: ['10.0.1.1', '10.0.1.2'], port: 22, timeout: 2000 })
  .scan({ timeout: 10_000 });
console.log(hosts);
```

### Користувацьке джерело {#custom}

Користувацьке джерело отримує сигнал скасування операції та повертає `DiscoveredTarget[]`. Воно повинно завершити свою роботу й очищення ресурсів перед поверненням результату.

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

## Згруповані результати {#grouped-results}

```typescript
import { Discovery } from '@xec-sh/ops';

const grouped = await Discovery.create().docker({ status: 'running' }).scanGrouped();
console.log(grouped.docker ?? []);
```

## Скасування та помилки {#cancellation-and-failures}

`scan` і `scanGrouped` приймають `timeout` (типово 30 секунд), `signal`, `env` і `cwd`. Середовище може вибрати конкретне встановлення інструмента; `context` у Kubernetes явно вибирає кластер. Команди та сокети завершують роботу до повернення з операції.

Джерела виконуються одночасно. Якщо будь-яке джерело завершується з помилкою, виявлення очікує завершення всіх запущених джерел і відхиляє проміс; перевіряйте причини помилки. Порожній успішний результат означає, що опитані джерела не повернули жодної відповідної цілі. Він більше не приховує відсутні бінарні файли, помилки доступу, ненульові коди завершення команд чи пошкоджений JSON. Користувацькі джерела повинні коректно реагувати на переданий сигнал.

## Структура цілі {#target-structure}

Кожна ціль містить `id` і `type` (`docker`, `kubernetes`, `ssh` або `custom`). Залежно від джерела вона також може містити `host`, `port`, `container`, `pod`, `namespace`, `labels` і `meta`. Значення протоколу зберігаються точно, включно з мітками; помилки та діагностичні події очищуються окремо.
