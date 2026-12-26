---
sidebar_position: 1
sidebar_label: "Огляд"
title: "@xec-sh/ops — бібліотека DevOps-операцій"
description: "Розгортання, конвеєри, робочі процеси, перевірки працездатності та виявлення у вигляді бібліотеки"
slug: "/uk/docs/ops"
locale: "uk"
canonicalId: "ops/index"
canonicalSha256: "2e91a933f5aad7e8"
---

# @xec-sh/ops {#xec-shops}

Використовуйте Ops безпосередньо в програмі Node.js або імпортуйте ті самі функції в [команді проєкту Xec](../guides/automation/workflow-design.md). Тримайте вхідні дані проєкту на стороні викликача та перевикористовуйте реалізацію між репозиторіями.

## Встановлення {#installation}

Налаштуйте [реєстр проєкту](../introduction/installation.md#project-installation) для pnpm 12.

```bash
pnpm add --save-exact @xec-sh/ops@0.13.10
```

## Модулі {#modules}

| Модуль | Призначення | Точка входу |
|--------|---------|-----------|
| [Deploy](./deploy) | Розгортання зі стратегіями та відкотом | `Deployer` |
| [Pipeline](./pipeline) | CI/CD-конвеєр із матричними збірками | `Pipeline` |
| [Workflow](./workflow) | Оркестрація завдань на основі DAG | `Workflow` |
| [Health](./health) | Перевірки працездатності HTTP/TCP/команд | `HealthChecker` |
| [Discovery](./discovery) | Виявлення інфраструктури Docker/K8s/SSH | `Discovery` |
| [Release](./release) | Підготовка незмінних пакетів і узгодження публікації | `@xec-sh/ops/release` |
| [Site](../guides/automation/workflow-design.md) | Перевірка зібраного сайту за контрактом маршрутів | `@xec-sh/ops/site` |
| [Аудит залежностей](#design-principles) | Перевірка кожного документа pnpm lockfile в OSV | `@xec-sh/ops/audit` |
| [Retry](./retry) | Політики повторних спроб із відстрочкою (backoff) | `RetryPolicy` |
| [Config](./config) | Керування конфігурацією | `ConfigurationManager` |
| [Secrets](./secrets) | Зашифроване сховище секретів | `SecretManager` |

## Швидкий приклад {#quick-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

// Read-only checks on the current machine; each step owns its executable.
const result = await Pipeline.create('toolchain')
  .step('node', { run: 'node --version' })
  .step('git', { run: 'git --version' })
  .run();

if (!result.success) throw new Error('Toolchain check failed');
console.log(result.summary);
```

Для віддалених операцій явно прив'яжіть виконавця SSH, Docker або Kubernetes. Імена цілей розгортання є мітками; вони не перетворюють локального виконавця на віддалене з'єднання. Див. [прив'язку цілей розгортання](./deploy.md).

## Повторне використання операцій проєкту {#design-principles}

Використовуйте [завдання](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline) для фіксованої послідовності. Коли кільком репозиторіям потрібна однакова перевірка, викликайте її публічний API з команди проєкту. Наприклад, ця онлайн-перевірка зчитує закомічений pnpm lockfile із робочого каталогу.

```typescript
import { readFile } from 'node:fs/promises';
import { auditPnpmLock } from '@xec-sh/ops/audit';

const lock = await readFile('pnpm-lock.yaml', 'utf8');
const count = await auditPnpmLock(lock);
console.log('Checked ' + count + ' locked package versions');
```

Аудит охоплює менеджер пакетів і платформні пакети, навіть якщо поточна машина їх не встановлювала. Він надсилає назви та версії пакетів до OSV. Переконайтеся, що це дозволено для приватних назв пакетів. Виявлені вразливості, неповна відповідь або мережева помилка відхиляють операцію. У робочій копії Xec цю перевірку запускає `pnpm exec xec verify --audit`.

[Приклад із сайтом](../guides/automation/workflow-design.md) перевіряє згенерований HTML в офлайн-режимі. Для релізу робочого простору pnpm оголосіть робочий процес і політику архівів один раз за допомогою [`workspaceRelease`](./release.md#use-the-library-in-another-workspace) із `@xec-sh/cli/release`. Його реалізація використовує ті самі API релізу Ops.

## Спільні локальні кеші збірки {#shared-local-build-caches}

`withKernelFileLock` серіалізує процеси за допомогою одного й того самого локального файлу блокування. Він підтримує macOS через `lockf` і Linux через `flock`. Інші платформи отримують явну помилку.

```typescript
import { mkdir } from 'node:fs/promises';
import { $ } from '@xec-sh/core';
import { withKernelFileLock } from '@xec-sh/ops/utils/file-lock';

await mkdir('.build-cache', { recursive: true, mode: 0o700 });
await withKernelFileLock('.build-cache/runtime.lock', async () => {
  await $`pnpm run build`;
}, 30);
```

Батьківський каталог повинен належати поточному користувачеві та мати приватні права доступу. Символічні посилання, файли блокування з жорсткими посиланнями та файли, доступні для запису іншим користувачам, відхиляються. Тайм-аут очікування блокування задається в секундах. Нуль запитує негайну спробу.

Відкритий файловий дескриптор утримує блокування до завершення зворотного виклику. Завершення процесу звільняє його в ядрі. Зберігайте файл блокування між операціями, щоб кожен учасник отримував той самий inode. Результат і помилка зворотного виклику передаються викликачу.


## Утиліти скриптів {#script-utilities}

Скрипти Xec отримують ті самі утиліти, які надає `@xec-sh/ops`.

```typescript
import { which, ps, parseArgs } from '@xec-sh/ops';

const executable = await which('node');
const processes = await ps();
const args = parseArgs(['--format=json', '--verbose', '--', '-literal']);
console.log({ executable, count: processes.length, args });
```

Починаючи з 0.12.0, `which` є асинхронною. Вона використовує спільний рушій виконання та повертає `null` лише для підтвердженої відсутності. Помилки виконання та транспорту передаються далі. `ps` також повідомляє викликача про помилки команди та розбору.

`parseArgs` зберігає позиційні аргументи в `_`, значення, що містять `=`, від'ємні числові значення та аргументи після `--`. Його словник не має прототипу об'єкта. Ім'я параметра `_` зарезервоване для позиційних аргументів. Для оголошеної схеми параметрів і груп коротких прапорців використовуйте `util.parseArgs` із Node.
