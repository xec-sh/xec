---
title: "Настройка TypeScript"
description: "Конфигурация TypeScript, публичные типы и валидация для скриптов Xec"
slug: "/ru/docs/scripting/basics/typescript-setup"
locale: "ru"
canonicalId: "scripting/basics/typescript-setup"
canonicalSha256: "a52807b6e2a2a272"
---

# Конфигурация TypeScript для скриптов Xec {#typescript-configuration-for-xec-scripts}

Xec загружает скрипты на TypeScript напрямую. Транспиляция делает скрипт исполняемым; команда `tsc --noEmit` отдельно проверяет типы перед выполнением.

## TypeScript без дополнительной настройки {#zero-configuration-typescript}

```bash
xec run script.js
xec run script.ts
```

Загрузчик скриптов поддерживает расширения `.ts`, `.mts` и JavaScript. Скрипты не являются средой рендеринга JSX.

## Встроенные определения типов {#built-in-type-definitions}

Используйте публичные типы пакета вместо воспроизведения интерфейсов локально:

```typescript
import { $, type ProcessPromise, type ExecutionResult } from '@xec-sh/core';

const pending: ProcessPromise = $`node --version`;
const result: ExecutionResult = await pending;
console.log(result.stdout);
```

## Создание проекта TypeScript {#creating-a-typescript-project}

### Базовая настройка {#basic-setup}

Объявляйте напрямую импортируемые пакеты в проекте скрипта. Глобально установленный CLI не делает свои объявления TypeScript доступными для стороннего проекта.

```bash
npm init -y
npm pkg set type=module
npm config set registry=https://registry.omnitron.dev/ --location=project
npm install --save-exact @xec-sh/core@0.13.10 @xec-sh/ops@0.13.10
npm install --save-exact --save-dev @xec-sh/cli@0.13.10 typescript @types/node
```

Используйте разрешение модулей с поддержкой ESM в `tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "types": ["node"]
  },
  "include": ["scripts/**/*.ts", "xec-env.d.ts"],
  "exclude": ["node_modules", "dist"]
}
```

Создайте `xec-env.d.ts` с импортом из следующего раздела, затем выполните проверку и запуск:

```bash
npx tsc --noEmit
npx xec run scripts/inspect.ts
```

## Определения типов для глобального контекста {#type-definitions-for-global-context}

```typescript
import '@xec-sh/cli/globals';
```

Это подключает те же объявления, которые проверяются относительно реального CLI в тестах Xec:

- `$`: локальный вызываемый движок Core.
- `$target`: выбранный движок для `xec run`, `xec on` или `xec in`.
- `$targetInfo`: метаданные `TargetInfo` из Loader; поля `name` и `type` обязательны.
- `args` и `argv`: аргументы скрипта и контекст вызова.
- `use` и `x`: вспомогательные функции динамической загрузки модулей.
- Утилиты Ops, включая `fs`, `path`, `glob`, `which`, `sleep`, `retry`, `within`, `parseArgs`, `log`, `prism` и `kit`.
- Пространство имён типов `Xec` и его публичные типы Core и конфигурации.

`__filename` и `__dirname` внедряются во время выполнения и объявлены в типах Node. `fetch` предоставляется средой выполнения. `$config`, `chalk`, `_` и `dayjs` не являются глобальными переменными Xec. Импортируйте зависимости приложения явно. Не поддерживайте второй список `declare global` параллельно с объявлениями пакета.

```typescript
import '@xec-sh/cli/globals';
import type { TargetInfo } from '@xec-sh/loader';

const target: TargetInfo = $targetInfo;
console.log(target.type, target.name);
await $target`node --version`;
```

Эти объявления описывают скрипты, выполняемые через Xec. Импорт файла объявлений не внедряет глобальные переменные при обычном запуске через `node`.

## Продвинутые паттерны типизации {#advanced-type-patterns}

### Пользовательские построители команд {#custom-command-builders}

Используйте существующий настроенный движок вместо создания ещё одного класса-построителя команд. Каждый вызов конфигурации возвращает контекст выполнения:

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

const build: CallableExecutionEngine = $.cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30_000);
await build`npm run build`;
```

### Защитники типов для результатов {#result-type-guards}

Фактический результат уже содержит свой статус. Для `ok` требуется как успешный код завершения, так и отсутствие прерывающего сигнала:

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

function report(result: ExecutionResult): void {
  if (result.ok) console.log(result.stdout);
  else console.error(result.exitCode, result.signal, result.cause, result.stderr);
}
report(await $`npm test`.nothrow());
```

### Обобщённые обёртки команд {#generic-command-wrappers}

Общая вспомогательная функция `retry` принимает фабрику и сохраняет выведенный тип её результата. Повторный `await` существующего `ProcessPromise` не запускает выполнение заново.

```typescript
import { $ } from '@xec-sh/core';
import { retry } from '@xec-sh/ops';

const result = await retry(
  () => $`curl --fail https://api.example.com/health`,
  { maxAttempts: 3, initialDelay: 1000 },
);
console.log(result.stdout);
```

Повторяйте только те операции, повторный эффект которых допустим. Неизвестный исход удалённого изменения требует сверки (reconciliation), а не автоматического повторного запуска.

## Импорт модулей и пакеты NPM {#module-imports-and-npm-packages}

### Динамический импорт с типами {#dynamic-imports-with-types}

Обычный динамический импорт сохраняет экспортируемые типы пакета:

```typescript
const { join } = await import('node:path');
const output = join(process.cwd(), 'dist');
console.log(output);
```

`use()` может разрешать локальные или удалённые модули во время выполнения. Она не может сгенерировать объявления времени компиляции для необъявленного удалённого пакета. Установите и зафиксируйте пакет, когда скрипту нужна статическая проверка типов; избегайте вымышленных ambient-интерфейсов, которые лишь предполагают удалённый API.

В опубликованной версии 0.13.0 отсутствующий «голый» импорт (bare import) завершается ошибкой локально. Загрузчик не раскрывает имя внутреннего пакета CDN-сервису и не загружает публичный пакет с таким именем. Удалённое разрешение требует явного URL или удалённого префикса, например `npm:`. Такие модули выбираются приложением и не являются собственными зависимостями времени выполнения Xec.

### Целостность удалённых модулей {#remote-module-integrity}

Загруженные модули выполняются с привилегиями текущего процесса. Загрузчик проверяет удалённые байты перед выполнением и записывает их дайджесты в свой lockfile модулей. Эта проверка целостности не изолирует поведение модуля в песочнице.

| Режим | Поведение |
| --- | --- |
| `lockfile` | Записывает дайджест при первой загрузке и требует совпадения байтов при последующих. |
| `strict` | Требует ранее записанный URL/дайджест. |
| `off` | Отключает только проверку дайджестов; политика протоколов и хостов продолжает действовать. Не подходит для доверенных входных данных сборки или развёртывания. |

```typescript
import { ModuleLoader } from '@xec-sh/loader';

const options: ConstructorParameters<typeof ModuleLoader>[0] = {
  cacheDir: '.xec/module-cache',
  integrity: {
    mode: 'strict',
    allowedHosts: ['esm.sh'],
    lockfilePath: './module-lock.json',
  },
};
const loader = new ModuleLoader(options);
```

Храните как `module-lock.json`, так и соседнюю с ним директорию `module-lock.json.pins/` вместе с проверенными входными данными релиза. В опубликованной версии 0.13.0 JSON-файл является дескриптором хранилища v2; каждый файл в директории привязывает один канонический URL к точным байтам UTF-8, включая начальный BOM. Конкурентные процессы записи могут добавлять новые привязки (pins), но не могут заменить существующий дайджест. Идентификатор URL включает строку запроса; сохранённые диагностические URL не содержат учётных данных и параметров запроса.

При несовпадении проверьте целевой вышестоящий источник перед изменением доверенных входных данных. Удаление привязки ради подавления ошибки приведёт к принятию нового кода при следующем использовании. Устаревшие блокировки преобразованного исходного кода и изменяемые снимки v2 отклоняются без изменений; проверьте их источники, прежде чем явно создавать неизменяемое хранилище.

HTTP-загрузка имеет единый дедлайн на все повторные попытки, перенаправления и тела ответов. Каждый переход должен соответствовать политике хостов; пользовательские заголовки остаются только на исходном origin и обходят общий кэш ответов. Размер каждого исходного файла ограничен 8 МиБ, включая ответы без заголовка длины содержимого. Подготовка нативного графа по умолчанию ограничена 30 секундами, 128 URL, 32 МиБ общего объёма исходников и четырьмя одновременными загрузками. Чтобы задать другие ограничения, настройте параметры `graph` загрузчика.

### Нативные графы модулей {#native-module-graphs}

Загрузчик в опубликованной версии 0.13.0 подготавливает каждую литеральную удалённую зависимость до вычисления точки входа. Нативный ESM сохраняет циклы, живые привязки (live bindings), экспорты по умолчанию и top-level `await`. Некорректная зависимость вызывает ошибку до побочных эффектов модуля. Обычный JavaScript не собирается в бандл и не переписывается; TypeScript/JSX использует общий трансформер.

Удалённые графы требуют HTTP(S) ESM-зависимостей или явных встроенных модулей `node:`. Голые имена пакетов, CommonJS, атрибуты импорта и ассеты отклоняются. Префиксы провайдеров выбирают URL; они не преобразуют произвольные пакеты в поддерживаемый ESM. Используйте проверенную конечную точку ESM. Разрешение метаданных и карт экспорта пакетов JSR не реализовано.

Используйте `ModuleLoader.prepare(specifier, { signal })`, чтобы проверить удалённую цель без её вычисления. Для вычисляемого динамического импорта подготовьте возможные цели до вызова экспортированной функции. Неподготовленная цель завершается с кодом `MODULE_NOT_PREPARED` без сетевого запроса. Обёртка ошибок времени выполнения может сохранять сообщение без пользовательского кода ошибки.

`ModuleGraph` также владеет локальными графами команд. Он требует синхронного нативного `module.registerHooks` (Node 22.15 или новее с этой возможностью). Нативные тесты охватывают Node 22/24 и Deno 2.9.8. Node 20 и Bun отклоняют создание графа ещё до загрузки; существующие API скриптов сохраняют заявленную поддержку сред выполнения.

Сохраняйте загрузчик или граф активным до завершения всех экспортированных обратных вызовов, затем вызовите `dispose()`. Вызов `dispose()` отклоняется, если идёт активная подготовка или вычисление. `AbortSignal` отменяет подготовку и завершает запросы; он не может прервать уже выполняющийся JavaScript или top-level `await`. Используйте изоляцию на уровне процесса, когда для самого выполнения требуется жёсткий дедлайн.

Повторные импорты на одном владельце разделяют общее пространство имён и побочные эффекты. `clearCache()` очищает HTTP-ответы, сохраняя привязки, файлы вызывающих сторон и живые идентификаторы модулей; метод отклоняется во время активных операций с модулями. `cache: false` отключает сохранение ответов, но сохраняет нативную идентичность модуля. `dispose()` не выгружает реестр ESM среды выполнения; для неограниченных перезагрузок используйте новый процесс.

Отдельный `ModuleExecutor` по умолчанию использует ESM и требует явного выбора CommonJS/UMD. Ошибки выполнения никогда не повторяются в другом формате. Для встроенного вычисления (inline evaluation) требуется доступная для записи рабочая директория, чтобы импорты сохраняли относительную привязку к проекту.

### Типы пакетов NPM {#npm-package-types}

Используйте встроенный в платформу `fetch` и проверяйте внешние данные во время выполнения. Одно только приведение типа не валидирует JSON:

```typescript
interface ApiResponse { id: number; name: string }

function isApiResponse(value: unknown): value is ApiResponse {
  if (typeof value !== 'object' || value === null) return false;
  return 'id' in value && typeof value.id === 'number'
    && 'name' in value && typeof value.name === 'string';
}

async function fetchData(): Promise<ApiResponse> {
  const response = await fetch('https://api.example.com/data');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const value: unknown = await response.json();
  if (!isApiResponse(value)) throw new Error('Invalid API response');
  return value;
}
```

## Типы конфигурации {#configuration-types}

### Типизированный доступ к конфигурации {#typed-configuration-access}

Загружайте публичный API конфигурации явно и используйте его фактический тип конфигурации:

```typescript
import { config, type Configuration } from '@xec-sh/ops';

await config.load();
const targets = config.get<Configuration['targets']>('targets');
const production = targets?.hosts?.production;
if (production) console.log(production.host);
```

Именованные цели сгруппированы в полях `hosts`, `containers` и `pods`. Они не образуют плоский словарь, а `$targetInfo.config` содержит конфигурацию только выбранной цели.

## Обработка ошибок с типами {#error-handling-with-types}

### Пользовательские типы ошибок {#custom-error-types}

Сохраняйте исходную причину (`cause`) при добавлении контекста приложения:

```typescript
import { $, CommandError } from '@xec-sh/core';

class DeploymentError extends Error {
  constructor(readonly stage: string, cause: unknown) {
    super(`Deployment failed during ${stage}`, { cause });
    this.name = 'DeploymentError';
  }
}

async function build(): Promise<void> {
  try { await $`npm run build`; }
  catch (error) { throw new DeploymentError('build', error); }
}

try { await build(); }
catch (error) {
  if (error instanceof DeploymentError && error.cause instanceof CommandError) {
    console.error(error.stage, error.cause.exitCode);
  }
  throw error;
}
```

## Интеграция с IDE {#ide-integration}

### Настройка VS Code {#vs-code-setup}

Используйте установленный в проекте TypeScript и тот же `tsconfig.json`, что и в CI. Для стандартного пакета TypeScript SDK рабочей области находится по пути `node_modules/typescript/lib`. При использовании псевдонима компилятора или нативного компилятора настройте SDK, поддерживаемый вашим редактором, не полагаясь на обязательное наличие этого пути.

Локально установленный CLI можно отлаживать без промежуточной обёртки оболочки:

```json
{
  "version": "0.2.0",
  "configurations": [{
    "type": "node",
    "request": "launch",
    "name": "Debug Xec Script",
    "program": "${workspaceFolder}/node_modules/@xec-sh/cli/bin/xec",
    "args": ["run", "${file}"],
    "skipFiles": ["<node_internals>/**"],
    "console": "integratedTerminal"
  }]
}
```

## Тестирование скриптов на TypeScript {#testing-typescript-scripts}

### Модульное тестирование {#unit-testing-with-jest}

Те же функции приложения можно тестировать в выбранном тест-раннере. Опубликованные вспомогательные фикстуры Xec требуют **Vitest**, поэтому в примерах здесь используется именно он:

```typescript
import { expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

it('rejects unsafe fixture names', () => {
  expect(() => validateShellName('fixture; exit 0', 'container')).toThrow();
});
```

### Интеграционное тестирование {#integration-testing}

Тестируйте реальный API выполнения без имитации `ProcessPromise`:

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('reports a real child exit code', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
  expect(result.ok).toBe(false);
});
```

См. [Тестирование команд](../../commands/custom/command-testing.md) для тестов на границе CLI и изолированных SSH-тестов. Оставляйте причины пропуска интеграционных тестов видимыми.

## Лучшие практики {#best-practices}

1. Проверяйте типы перед выполнением скриптов с побочными эффектами.
2. Импортируйте публичные типы вместо поддержания их копий или широких объявлений `any`.
3. Валидируйте пользовательский ввод и внешний JSON перед сужением их типов.
4. Ожидайте завершения операций (`await`) и очистки ресурсов; сохраняйте отмену и причины ошибок.
5. Держите логику развёртывания, релизов и повторных попыток в существующих общих API.

## Полный пример на TypeScript {#complete-typescript-example}

Используйте `pnpm exec xec release VERSION --prepare --dry-run` вместе с [командой релиза рабочей области](../../ops/release.md#use-the-library-in-another-workspace), чтобы проверить релиз. Полезным расширением на TypeScript будет специфичная для проекта проверка фактического архива. Предположим, что пакет каталога должен поставлять схему, даже если она отсутствует в `exports`.

Сохраните этот файл как `.xec/lib/verify-catalog.ts`. В этом примере используется проверенный список файлов относительно пакета, доступный в Xec 0.13.10. Зафиксируйте `@xec-sh/ops` рядом с CLI как точную dev-зависимость рабочей области.

```typescript
import type { PrepareReleaseOptions } from '@xec-sh/ops/release';

export const verifyCatalog: NonNullable<PrepareReleaseOptions['verifyArtifact']> =
  async ({ artifact, files }) => {
    if (artifact.name === '@example/catalog' && !files.has('schema.json')) {
      throw new Error('Missing schema.json in ' + artifact.name);
    }
  };
```

Импортируйте `verifyCatalog` из `../lib/verify-catalog.ts` в команде и задайте `verifyArtifact: verifyCatalog` в `workspaceRelease`. Xec к этому моменту уже проверил манифест и получил список содержимого архива. Пути не содержат префикс `package/`.

Проверьте это, исключив `schema.json` из списка `files` пакета во временной изолированной рабочей области. Подготовка должна отклонить архив, даже если исходный файл существует.
