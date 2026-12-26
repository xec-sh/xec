---
sidebar_position: 1
sidebar_label: "Обзор"
title: "@xec-sh/ops — библиотека DevOps-операций"
description: "Развёртывание, конвейеры, рабочие процессы, проверки состояния и обнаружение в виде библиотеки"
slug: "/ru/docs/ops"
locale: "ru"
canonicalId: "ops/index"
canonicalSha256: "2e91a933f5aad7e8"
---

# @xec-sh/ops {#xec-shops}

Используйте Ops напрямую в программе на Node.js или импортируйте те же функции в [проектной команде Xec](../guides/automation/workflow-design.md). Передавайте входные данные проекта из вызывающего кода и переиспользуйте реализацию между репозиториями.

## Установка {#installation}

Настройте [реестр проекта](../introduction/installation.md#project-installation) для pnpm 12.

```bash
pnpm add --save-exact @xec-sh/ops@0.13.10
```

## Модули {#modules}

| Модуль | Назначение | Точка входа |
|--------|---------|-----------|
| [Deploy](./deploy) | Развёртывание со стратегиями и откатом | `Deployer` |
| [Pipeline](./pipeline) | Конвейер CI/CD с матричными сборками | `Pipeline` |
| [Workflow](./workflow) | Оркестрация задач на основе DAG | `Workflow` |
| [Health](./health) | Проверки состояния HTTP/TCP/команд | `HealthChecker` |
| [Discovery](./discovery) | Обнаружение инфраструктуры Docker/K8s/SSH | `Discovery` |
| [Release](./release) | Подготовка неизменяемых пакетов и согласование публикации | `@xec-sh/ops/release` |
| [Site](../guides/automation/workflow-design.md) | Проверка собранного сайта по контракту маршрутов | `@xec-sh/ops/site` |
| [Аудит зависимостей](#design-principles) | Проверка каждого документа lockfile pnpm по базе OSV | `@xec-sh/ops/audit` |
| [Retry](./retry) | Политики повторных попыток с задержкой (backoff) | `RetryPolicy` |
| [Config](./config) | Управление конфигурацией | `ConfigurationManager` |
| [Secrets](./secrets) | Шифрованное хранилище секретов | `SecretManager` |

## Быстрый пример {#quick-example}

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

Для удалённых операций явно привязывайте исполнитель SSH, Docker или Kubernetes. Имена целей развёртывания являются метками; они не превращают локальный исполнитель в удалённое подключение. См. [привязку целей развёртывания](./deploy.md).

## Повторное использование проектных операций {#design-principles}

Используйте [задачу](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline) для фиксированной последовательности действий. Когда нескольким репозиториям требуется одна и та же валидация, вызывайте её публичный API из проектной команды. Например, эта онлайн-проверка считывает зафиксированный lockfile pnpm из рабочего каталога.

```typescript
import { readFile } from 'node:fs/promises';
import { auditPnpmLock } from '@xec-sh/ops/audit';

const lock = await readFile('pnpm-lock.yaml', 'utf8');
const count = await auditPnpmLock(lock);
console.log('Checked ' + count + ' locked package versions');
```

Аудит включает сам менеджер пакетов и платформенные пакеты, даже если они не были установлены на текущей машине. Он отправляет имена и версии пакетов в OSV. Убедитесь, что это допустимо для имён приватных пакетов. Обнаруженные уязвимости, неполный ответ или сетевая ошибка отклоняют операцию. В рабочем дереве Xec эту проверку запускает команда `pnpm exec xec verify --audit`.

[Пример с сайтом](../guides/automation/workflow-design.md) проверяет сгенерированный HTML в автономном режиме. Для релиза рабочего пространства pnpm опишите рабочий процесс и политику архивов один раз с помощью [`workspaceRelease`](./release.md#use-the-library-in-another-workspace) из `@xec-sh/cli/release`. Его реализация использует те же API релиза из Ops.

## Общие локальные кэши сборки {#shared-local-build-caches}

`withKernelFileLock` сериализует процессы, использующие один и тот же локальный файл блокировки. Поддерживаются macOS через `lockf` и Linux через `flock`. На других платформах возвращается явная ошибка.

```typescript
import { mkdir } from 'node:fs/promises';
import { $ } from '@xec-sh/core';
import { withKernelFileLock } from '@xec-sh/ops/utils/file-lock';

await mkdir('.build-cache', { recursive: true, mode: 0o700 });
await withKernelFileLock('.build-cache/runtime.lock', async () => {
  await $`pnpm run build`;
}, 30);
```

Родительский каталог должен принадлежать текущему пользователю и иметь закрытые права доступа. Символические ссылки, файлы блокировки с жёсткими ссылками и файлы, доступные для записи другим пользователям, отклоняются. Тайм-аут захвата задаётся в секундах. Ноль запрашивает немедленную попытку без ожидания.

Открытый файловый дескриптор удерживает блокировку до завершения функции обратного вызова. При завершении процесса блокировка снимается на уровне ядра. Оставляйте файл блокировки на месте между операциями, чтобы каждый участник захватывал один и тот же inode. Результат и ошибка обратного вызова передаются вызывающему коду.

## Утилиты для скриптов {#script-utilities}

Скрипты Xec получают те же утилиты, которые предоставляет `@xec-sh/ops`.

```typescript
import { which, ps, parseArgs } from '@xec-sh/ops';

const executable = await which('node');
const processes = await ps();
const args = parseArgs(['--format=json', '--verbose', '--', '-literal']);
console.log({ executable, count: processes.length, args });
```

Начиная с версии 0.12.0, `which` работает асинхронно. Он использует общий движок выполнения и возвращает `null` только при подтверждённом отсутствии бинарного файла. Ошибки выполнения и транспорта пробрасываются дальше. `ps` также сообщает вызывающему коду об ошибках команды и разбора вывода.

`parseArgs` сохраняет позиционные аргументы в `_`, значения со знаком `=`, отрицательные числовые значения и аргументы после `--`. Его словарь не имеет прототипа объекта. Имя опции `_` зарезервировано для позиционных аргументов. Для объявленной схемы опций и групп коротких опций используйте встроенную функцию Node `util.parseArgs`.
