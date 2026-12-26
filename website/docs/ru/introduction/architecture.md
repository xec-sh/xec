---
title: "Архитектура"
description: "Техническая архитектура и устройство Xec"
slug: "/ru/docs/introduction/architecture"
locale: "ru"
canonicalId: "introduction/architecture"
canonicalSha256: "e4c6bee7c15e42bc"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/adapters/base-adapter.ts
  - apps/xec/src/main.ts
---

# Архитектура {#architecture}

## Обзор системы {#system-overview}

У Xec есть три точки входа для одной и той же модели выполнения: CLI для прямых операций, TypeScript-скрипты и библиотечные вызовы для программного управления, а также задачи проекта для воспроизводимых рабочих процессов. Core отвечает за выполнение команд; Ops отвечает за композицию операций. CLI добавляет разбор аргументов, конфигурацию и интерактивное взаимодействие, не создавая отдельный движок выполнения.

На этой странице описана архитектура репозитория. Установленные версии предоставляют только опубликованный в них API; ещё не опубликованное изменение в исходном коде не становится доступным только из-за обновления его документации. Страница [Когда использовать Xec](./when-to-use.md) объясняет выбор между точками входа и их границы.

## Структура монорепозитория {#monorepo-structure}

Опубликованные команды Xec управляют рабочим процессом репозитория; Turborepo управляет графом сборки и кешем рабочего пространства:

:::filetree{title="xec/"}
- `apps/`
  - `xec/` — CLI-приложение (@xec-sh/cli) — тонкая обёртка
- `packages/`
  - `core/` — движок выполнения команд оболочки (@xec-sh/core)
  - `ssh/` — протокол SSH, доверие и управление соединениями (@xec-sh/ssh)
  - `ops/` — библиотека DevOps-операций (@xec-sh/ops)
  - `kit/` — TUI/CLI-компоненты (@xec-sh/kit)
  - `loader/` — загрузка скриптов и модулей (@xec-sh/loader)
  - `testing/` — общие утилиты для тестирования (@xec-sh/testing)
- `.xec/`
  - `commands/` — нативные команды проекта и схемы их аргументов
  - `lib/` — общая реализация команд репозитория
  - `config.yaml` — рабочие процессы проекта
- `website/` — сайт документации на Lumen + Prism
- `turbo.json` — граф задач и кеш рабочего пространства
:::
### Зависимости пакетов {#package-dependencies}

Стрелки направлены от каждого пакета к пакетам, которые он импортирует во время выполнения. `@xec-sh/testing` не показан — он не зависит от других пакетов Xec и используется наборами тестов Vitest через объявленную peer-зависимость раннера.

```mermaid
flowchart TD
    CLI["@xec-sh/cli"] --> OPS["@xec-sh/ops"]
    CLI --> CORE["@xec-sh/core"]
    CLI --> KIT["@xec-sh/kit"]
    CLI --> LOADER["@xec-sh/loader"]
    CORE --> SSH["@xec-sh/ssh"]
    OPS --> CORE
    OPS --> KIT
    OPS --> LOADER
    LOADER --> KIT
```

## Основные компоненты {#core-components}

### 1. Движок выполнения {#1-execution-engine}

Движок выполнения (`packages/core/src/core/execution-engine.ts`) — центральный компонент, который:

- разбирает шаблоны команд;
- выбирает подходящие адаптеры;
- управляет жизненным циклом выполнения;
- обрабатывает потоковую передачу и буферизацию;
- обеспечивает обработку ошибок.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  const result = await engine.execute({ command: 'printf ready' });
  console.log(result.stdout);
} finally {
  await engine.dispose();
}
```

### 2. Система адаптеров {#2-adapter-system}

Адаптеры (`packages/core/src/adapters/`) предоставляют реализации для конкретных окружений:

#### Базовый интерфейс адаптера {#base-adapter-interface}

```typescript
import type { LocalAdapter } from '@xec-sh/core';

// Inspect the real adapter contract rather than copying a second interface.
type ExecuteCommand = Parameters<LocalAdapter['execute']>[0];
type ExecuteResult = Awaited<ReturnType<LocalAdapter['execute']>>;
```

#### Реализации адаптеров {#adapter-implementations}

- **LocalAdapter**: нативное выполнение локальных процессов
- **SSHAdapter**: удалённое выполнение по SSH
- **DockerAdapter**: выполнение в контейнерах через Docker API
- **KubernetesAdapter**: выполнение в подах через kubectl

### 3. Конструктор команд {#3-command-builder}

Движок разбирает тегированные шаблоны, экранирует их интерполированные значения и передаёт объект `Command` выбранному адаптеру. Строковый синтаксис оболочки остаётся явным; переданные значения не интерпретируются как программы оболочки:

```typescript
import { $ } from '@xec-sh/core';

const filename = 'report with spaces.txt';
await $`printf '%s\n' ${filename}`;
```

### 4. Управление соединениями {#4-connection-management}

#### Пул соединений {#connection-pool}

```typescript
import { $ } from '@xec-sh/core';

const target = $.ssh('deploy@server.example.com');
try {
  await target`uptime`;
  await target`df -h`;
} finally {
  await $.dispose();
}
```

#### Пул SSH-соединений {#ssh-connection-pool}

В опубликованной архитектуре версии 0.13.0 этим пулом владеет @xec-sh/ssh. Core отвечает за политику выполнения команд и сопоставление результатов без второго реестра соединений. См. [соединения и сбои](../ssh/connections.md).

- Поддерживает постоянные SSH-соединения
- Настраиваемый размер пула и таймаут простоя
- Неисправные соединения отбрасываются; удалённые операции с неопределённым исходом не повторяются автоматически
- Проверки работоспособности соединений

### 5. Слой CLI {#5-cli-layer}

CLI (`apps/xec/src/`) обеспечивает:

- разбор и маршрутизацию команд;
- загрузку конфигурации;
- выполнение скриптов;
- управление задачами;
- интерактивные возможности.

```bash
xec run scripts/inspect.ts
xec on deploy@server.example.com 'uptime'
xec in app 'node --version'
```

## Поток данных {#data-flow}

### Поток выполнения команды {#command-execution-flow}

Команда проходит от CLI через движок к выбранному адаптеру, а результат возвращается тем же путём в обратном направлении:

```mermaid
sequenceDiagram
    participant User
    participant CLI
    participant Engine
    participant Adapter
    participant Target
    
    User->>CLI: xec command
    CLI->>Engine: execute(command)
    Engine->>Adapter: select & prepare
    Adapter->>Target: execute
    Target-->>Adapter: output/result
    Adapter-->>Engine: process result
    Engine-->>CLI: return result
    CLI-->>User: display output
```

### Загрузка конфигурации {#configuration-loading}

Перед началом выполнения конфигурация объединяется из трёх источников:

```mermaid
flowchart LR
    A["CLI args"] --> D["Config resolver"]
    B["Config file"] --> D
    C["Env vars"] --> D
    D --> E["Merged config"]
    E --> F["Execution context"]
```

## Обработка шаблонных литералов {#template-literal-processing}

### Фаза разбора {#parse-phase}

```typescript
import { $ } from '@xec-sh/core';

const value = 'one argument; not another command';
await $`printf '%s\n' ${value}`;
```

### Фаза компиляции {#compilation-phase}

```typescript
import { ExecutionEngine, type Command } from '@xec-sh/core';

const command: Command = {
  command: process.execPath,
  args: ['-e', 'console.log("ready")'],
  shell: false,
};
const engine = new ExecutionEngine();
try { console.log((await engine.execute(command)).stdout); }
finally { await engine.dispose(); }
```

## Архитектура ошибок {#error-architecture}

### Иерархия ошибок {#error-hierarchy}

Сбои выполнения используют экспортируемые классы ошибок из `packages/core/src/core/error.ts`. Ошибки ввода и прикладного уровня также могут быть обычными ошибками JavaScript. Используйте реальные классы и стабильные поля `code`/`kind`:

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try { await $`exit 7`; }
catch (error) {
  if (error instanceof CommandError) console.error(error.exitCode);
  else if (error instanceof ExecutionError) console.error(error.code, error.kind);
  else throw error;
}
```

### Поток ошибок {#error-flow}

Неудачное выполнение проявляется в виде подкласса ошибки, соответствующего тому, что пошло не так:

```mermaid
flowchart TD
    A["Command execution"] --> B{"Succeeded?"}
    B -->|"exit code 0"| C["ExecutionResult"]
    B -->|"non-zero exit"| D["CommandError"]
    B -->|"timeout"| E["TimeoutError"]
    B -->|"connection failure"| F["ConnectionError"]
```

## Оптимизации производительности {#performance-optimizations}

### 1. Пулинг соединений {#1-connection-pooling}

- **SSH**: повторное использование SSH-соединений между командами
- **Docker**: поддержание клиентских соединений с Docker
- **Kubernetes**: сохранение явно выбранных контекста и kubeconfig для каждой операции

### 2. Ленивая загрузка {#2-lazy-loading}

```typescript
// A project can load a library only when the operation needs it.
const { Pipeline } = await import('@xec-sh/ops/pipeline');
const plan = Pipeline.create('inspect').step('version', { run: 'node --version' });
const result = await plan.run();
if (!result.success) throw new Error('Inspection failed');
```

### 3. Потоковая обработка {#3-stream-processing}

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`printf 'one\ntwo\n'`) {
  console.log(line);
}
```

### 4. Параллельное выполнение {#4-parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const results = await $.parallel.all([
  $`node --version`,
  $`git --version`,
], { maxConcurrency: 2 });
console.log(results.map(result => result.exitCode));
```

## Архитектура безопасности {#security-architecture}

### 1. Очистка входных данных {#1-input-sanitization}

```typescript
import { $ } from '@xec-sh/core';

const untrustedFilename = 'file; echo not-a-command';
await $`printf '%s\n' ${untrustedFilename}`;
// $.raw deliberately disables interpolation escaping. Use it only with trusted shell text.
```

### 2. Управление секретами {#2-secret-management}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const project = new ConfigurationManager();
await project.load();
const secrets = project.getSecretManager();

const apiToken = await secrets.get('API_TOKEN');
if (!apiToken) throw new Error('API_TOKEN is not configured');
// Pass it to the intended authenticated operation; do not print it.
```

### 3. Модель разрешений {#3-permission-model}

Xec запускается с привилегиями своего локального процесса и настроенной удалённой учётной записи.
Он не является песочницей операционной системы. Используйте ограниченные сервисные учётные записи и учётные данные целевых систем, а также включайте только те адаптеры и операции, которые действительно нужны вашему приложению.
Экранирование команд и маскирование конфиденциальных данных в диагностике не заменяют авторизацию.

## Точки расширения {#extension-points}

### 1. Пользовательские адаптеры {#1-custom-adapters}

Реализации адаптеров следуют внутреннему контракту `BaseAdapter` и регистрируются в реестре движка. Это вклад в пакет Core, а не отдельный публичный API плагинов. В [руководстве по разработке адаптеров](../core/execution-engine/adapters/concept.md)
описаны валидация, потоковая передача, ошибки и освобождение ресурсов. Не копируйте сокращённый интерфейс из документации в отдельный механизм выполнения.

### 2. Хуки команд {#2-command-hooks}

Используйте объявленные в движке хуки и типы событий для наблюдения за выполнением. Отделяйте телеметрию от исполняемых входных данных и сохраняйте распространение ошибок и отмену.
В [справочнике по execution-engine](../api/execution-engine.md) описан публичный программный интерфейс.

### 3. Система плагинов {#3-plugin-system}

CLI обнаруживает команды проекта из `.xec/commands`; библиотеки компонуются через обычные импорты и функции. Отдельного публичного контракта `Plugin.install(xec)` не существует. См. [создание команд](../commands/custom/creating-commands.md).

## Архитектура тестирования {#testing-architecture}

### Модульное тестирование {#unit-testing}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('retains the command exit code', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
});
```

### Интеграционное тестирование {#integration-testing}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH output', () => {
  it('preserves output from the fixture', async () => {
    const target = $.ssh(getSSHConfig('alpine-apk'));
    expect(await target`printf ready`.text()).toBe('ready');
  });
}, { containers: ['alpine-apk'], skipIfNoDocker: true });
```

### Утилиты тестирования {#test-utilities}

`@xec-sh/testing` предоставляет именованные SSH/Docker-фикстуры, менеджер кластеров Kind, поиск бинарных файлов и валидацию имён оболочек. Он требует объявленный раннер Vitest; пропуск фикстур должен оставаться видимым в результатах тестов.

## Система сборки {#build-system}

### Конвейер Turborepo {#turborepo-pipeline}

Репозиторий использует зафиксированную опубликованную версию Xec CLI для запуска задач проекта из `.xec/config.yaml`. Xec отвечает за рабочий процесс и политику релизов; Turbo отвечает за граф зависимостей рабочего пространства, порядок сборки и кеш задач. Команда `pnpm build` вызывает `xec run build`, которая запускает `turbo run build --filter=@xec-sh/cli`. Это выбирает CLI и сборки всех его предварительных зависимостей. Команда `pnpm build:full` собирает все пакеты рабочего пространства.

Сборки зависят от сборок своих зависимостей в рабочем пространстве. Проверки типов ожидают построения публичных деклараций этих зависимостей, а затем повторно используют кеш задач Turbo. Общая конфигурация TypeScript и запускатели компилятора являются явными глобальными входными параметрами кеша: изменение способа компиляции пакета делает недействительными затронутые закешированные результаты. Команды репозитория имеют отдельную проверку типов в `.xec/tsconfig.json` и проходят линтинг вместе с исходниками пакетов.

Скрипт каждого пакета вызывает опубликованный драйвер из корня репозитория: например, `pnpm --dir ../.. run package:build packages/core`. Корневой скрипт использует Node для прямого запуска зафиксированного Xec CLI, в том числе в изолированном релизном снимке со свежеустановленными зависимостями. Общий конвейер Ops проверяет конфигурацию компилятора, выполняет генерацию в приватный соседний каталог рядом с `dist`, при необходимости собирает бандл Kit с помощью Bun и проверяет результат перед заменой `dist`. Он сохраняет пути в source maps и исключает файлы кеша компилятора из артефакта. Команда `xec package clean` удаляет только сгенерированный каталог `dist` этого пакета. Обе операции захватывают ту же блокировку уровня пакета, что и подготовка релиза.

Ошибки компиляции оставляют предыдущий артефакт нетронутым. Неудачная установка восстанавливает его, если файловая система подтверждает это восстановление; неудачное восстановление сохраняет старый и новый каталоги вместе с блокировкой владения для последующей проверки. Эта публикация через два переименования не является атомарной транзакцией файловой системы при аварийном сбое: завершение процесса между переименованиями требует сверки именно этих путей. Ошибки очистки сохраняют исходный сбой, не маскируя его.

Попадание в кеш Turbo — это переиспользуемый результат задачи, а не приёмка релиза. API релиза перед публикацией отдельно проверяет идентичность исходного кода, байты архива и контракты потребителей. Нативные интеграционные проверки по-прежнему требуют реальной среды выполнения и внешних фикстур. Их нельзя заменить ранее закешированным результатом модульных тестов.

### Конфигурация TypeScript {#typescript-configuration}

Сборка и проверка типов используют **TypeScript 7** через объявленный псевдоним `@typescript/native`. Его исполняемый файл `tsc` выбирается скриптами пакетов и общим запускателем компилятора. Импорт `typescript` отдельно привязан к TypeScript 6 JavaScript Compiler API для инструментов, которые инспектируют AST исходного кода; он не выбирает компилятор сборки.

Корневой `tsconfig.json` задаёт строгую проверку и семантику модулей NodeNext. Конфигурации пакетов объявляют собственные границы исходников и вывода. Генерация JavaScript и файлов деклараций является частью сборки пакета; `typecheck` использует `--noEmit`. Точные установленные версии зафиксированы в зафиксированном lock-файле.

Замена оркестратора не ускоряет сам компилятор. Оценивайте сквозную скорость сборки при тех же исходниках, компиляторе, машине и состоянии кеша, включая сценарии сборки без изменений и изменения в одном пакете. Оставляйте владельца графа и кеша явным, вместо того чтобы добавлять второй планировщик сборок внутрь команды проекта.

## Архитектура развёртывания {#deployment-architecture}

### Публикация пакетов {#package-publishing}

Репозиторий регистрирует `workspaceRelease` из `@xec-sh/cli/release`.
Его политика задаёт область видимости пакетов, репозиторий GitHub, реестр, обязательные проверки CI и проверки архивов для Core, SSH и вспомогательных инструментов Linux.

```mermaid
flowchart LR
    A["--prepare"] --> B["Checked archives, SHA-512 inventory and local tag"]
    B --> C["--push"]
    C --> D["main and tag on origin"]
    D --> E["Required push CI passes on that commit"]
    E --> F["--ship --managed-registry"]
    F --> G["Registry archives verified"]
    G --> H["GitHub release verified"]
```

При повторной попытке используются запечатанные байты и исходный диапазон примечаний к релизу. Если остаётся только восстановление на GitHub, флаг `--github-only` проверяет полный инвентарь реестра перед записью релиза. См. [Верифицированные релизы пакетов](../ops/release.md) для сведений о предварительных требованиях, аутентификации и восстановлении.

### Каналы распространения {#distribution-channels}

Реестр Omnitron распространяет публичные npm-пакеты, включая SSH-клиент. GitHub Releases фиксирует верифицированный тег, примечания к релизу и инвентарь пакетов. Рецепт рабочего пространства не публикует автономных бинарных файлов, Docker-образов или формул Homebrew.

## Архитектура документации {#future-architecture}

### Lumen и Prism {#planned-enhancements}

Сайт собирается с помощью опубликованных пакетов Lumen и Prism, зафиксированных в `website/package.json`. Lumen отвечает за компиляцию Markdown, подсветку синтаксиса, проверку ссылок по всему корпусу, поисковую индексацию и выборочную гидратацию React. Prism предоставляет общую тему, элементы управления и доступные примитивы взаимодействия.

Xec запускает сборку сайта и проверяет публичный контракт маршрутов и якорей. Примеры на главной странице поступают из единого реестра исходников, общего для серверного рендеринга, интерактивных вкладок, действий копирования и проверки компилятором документации. Нативная команда `xec docs check` компилирует примеры против собранных публичных экспортов рабочего пространства; она не исполняет их и не подменяет API заглушками. Браузерные тесты проверяют сгенерированные страницы. В документе [Contributing](https://github.com/xec-sh/xec/blob/main/CONTRIBUTING.md) описаны точечные проверки и различие между опубликованным драйвером и кандидатными объявлениями рабочего пространства.

Зависимости задач, конвейеры и оркестрация рабочих процессов — это существующие возможности [Ops](../ops/index.md); веб-сайт не реализует отдельный движок задач.

## Архитектурные зоны ответственности {#summary}

Сохраняйте каждую гарантию за её владельцем. Core сохраняет идентичность выполнения, семантику результата, потоков и жизненного цикла. Ops объединяет эти возможности в операции с явной политикой отказов и восстановления. CLI предоставляет эти операции людям и агентам со встроенной валидацией аргументов. Документация и тесты должны задействовать один и тот же публичный путь; сообщение об успехе должно описывать наблюдаемый результат, а не пропущенную или нереализованную операцию.


## Смотрите также {#related-documentation}

- [Основные концепции](./core-concepts.md).
- [Движок выполнения](../core/execution-engine/overview.md).
- [Разработка адаптеров](../core/execution-engine/adapters/concept.md).
- [Производительность и оптимизация](../core/execution-engine/performance/optimization.md).
