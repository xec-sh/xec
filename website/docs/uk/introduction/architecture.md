---
title: "Архітектура"
description: "Технічна архітектура та проєктування Xec"
slug: "/uk/docs/introduction/architecture"
locale: "uk"
canonicalId: "introduction/architecture"
canonicalSha256: "e4c6bee7c15e42bc"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/adapters/base-adapter.ts
  - apps/xec/src/main.ts
---

# Архітектура {#architecture}

## Огляд системи {#system-overview}

Xec має три точки входу до однієї й тієї самої моделі виконання: CLI для прямих операцій, TypeScript-скрипти й бібліотечні виклики для програмного керування та проєктні завдання для відтворюваних робочих процесів. Core відповідає за виконання команд; Ops — за композицію операцій. CLI додає розбір аргументів, конфігурацію та інтерактивність, не створюючи окремого рушія виконання.

На цій сторінці описано архітектуру репозиторію. Встановлені версії надають лише свій опублікований API; неопублікована зміна у вихідному коді не стає доступною лише тому, що оновилася її документація. Вибір між точками входу та межі між ними пояснено в розділі [Коли використовувати Xec](./when-to-use.md).

## Структура монорепозиторію {#monorepo-structure}

Робочий процес репозиторію обслуговують опубліковані команди Xec; Turborepo керує графом збірки та кешем робочого простору:

:::filetree{title="xec/"}
- `apps/`
  - `xec/` — CLI-застосунок (@xec-sh/cli) — тонка обгортка
- `packages/`
  - `core/` — рушій виконання команд оболонки (@xec-sh/core)
  - `ssh/` — протокол SSH, довіра та володіння з'єднаннями (@xec-sh/ssh)
  - `ops/` — бібліотека DevOps-операцій (@xec-sh/ops)
  - `kit/` — TUI/CLI-компоненти (@xec-sh/kit)
  - `loader/` — завантаження скриптів і модулів (@xec-sh/loader)
  - `testing/` — спільні утиліти для тестування (@xec-sh/testing)
- `.xec/`
  - `commands/` — нативні проєктні команди та схеми їхніх аргументів
  - `lib/` — спільна реалізація команд репозиторію
  - `config.yaml` — робочі процеси проєкту
- `website/` — сайт документації на Lumen + Prism
- `turbo.json` — граф завдань і кеш робочого простору
:::
### Залежності пакетів {#package-dependencies}

Стрілки вказують від кожного пакета до пакетів, які він імпортує під час виконання. Пакет `@xec-sh/testing` не показано — він не залежить від інших пакетів Xec і використовується наборами тестів Vitest через оголошену peer-залежність раннера.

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

## Основні компоненти {#core-components}

### 1. Рушій виконання {#1-execution-engine}

Рушій виконання (`packages/core/src/core/execution-engine.ts`) — центральний компонент, який:

- Розбирає шаблони команд
- Обирає відповідні адаптери
- Керує життєвим циклом виконання
- Обробляє потокову передачу та буферизацію
- Забезпечує обробку помилок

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

### 2. Система адаптерів {#2-adapter-system}

Адаптери (`packages/core/src/adapters/`) надають реалізації для конкретних середовищ:

#### Базовий інтерфейс адаптера {#base-adapter-interface}

```typescript
import type { LocalAdapter } from '@xec-sh/core';

// Inspect the real adapter contract rather than copying a second interface.
type ExecuteCommand = Parameters<LocalAdapter['execute']>[0];
type ExecuteResult = Awaited<ReturnType<LocalAdapter['execute']>>;
```

#### Реалізації адаптерів {#adapter-implementations}

- **LocalAdapter**: нативне виконання процесів
- **SSHAdapter**: віддалене виконання через SSH
- **DockerAdapter**: виконання в контейнерах через Docker API
- **KubernetesAdapter**: виконання в подах через `kubectl`

### 3. Конструктор команд {#3-command-builder}

Рушій розбирає теговані шаблони, екранує інтерпольовані значення та передає об'єкт `Command` обраному адаптеру. Синтаксис оболонки в рядках залишається явним; значення не є програмами оболонки:

```typescript
import { $ } from '@xec-sh/core';

const filename = 'report with spaces.txt';
await $`printf '%s\n' ${filename}`;
```

### 4. Керування з'єднаннями {#4-connection-management}

#### Пул з'єднань {#connection-pool}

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

#### Пул SSH-з'єднань {#ssh-connection-pool}

В опублікованій архітектурі 0.13.0 цим пулом володіє `@xec-sh/ssh`. Core відповідає за політику команд і зіставлення результатів без другого реєстру з'єднань. Дивіться [з'єднання та збої](../ssh/connections.md).

- Підтримує постійні SSH-з'єднання
- Налаштовуваний розмір пулу та тайм-аут простою
- Неробочі з'єднання відкидаються; віддалені результати з невизначеним станом не відтворюються повторно мовчки
- Перевірка справності з'єднань

### 5. Шар CLI {#5-cli-layer}

CLI (`apps/xec/src/`) забезпечує:

- Розбір і маршрутизацію команд
- Завантаження конфігурації
- Виконання скриптів
- Керування завданнями
- Інтерактивні можливості

```bash
xec run scripts/inspect.ts
xec on deploy@server.example.com 'uptime'
xec in app 'node --version'
```

## Потік даних {#data-flow}

### Потік виконання команди {#command-execution-flow}

Команда проходить від CLI через рушій до вибраного адаптера, а результат повертається тим самим шляхом назад:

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

### Завантаження конфігурації {#configuration-loading}

Перед початком виконання конфігурація об'єднується з трьох джерел:

```mermaid
flowchart LR
    A["CLI args"] --> D["Config resolver"]
    B["Config file"] --> D
    C["Env vars"] --> D
    D --> E["Merged config"]
    E --> F["Execution context"]
```

## Обробка шаблонних літералів {#template-literal-processing}

### Фаза розбору {#parse-phase}

```typescript
import { $ } from '@xec-sh/core';

const value = 'one argument; not another command';
await $`printf '%s\n' ${value}`;
```

### Фаза компіляції {#compilation-phase}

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

## Архітектура помилок {#error-architecture}

### Ієрархія помилок {#error-hierarchy}

Збої виконання використовують експортовані класи помилок із `packages/core/src/core/error.ts`. Помилки вхідних даних і застосунку також можуть бути звичайними помилками JavaScript. Використовуйте реальні класи та стабільні поля `code`/`kind`:

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try { await $`exit 7`; }
catch (error) {
  if (error instanceof CommandError) console.error(error.exitCode);
  else if (error instanceof ExecutionError) console.error(error.code, error.kind);
  else throw error;
}
```

### Потік помилок {#error-flow}

Невдале виконання проявляється як підклас, що відповідає причині збою:

```mermaid
flowchart TD
    A["Command execution"] --> B{"Succeeded?"}
    B -->|"exit code 0"| C["ExecutionResult"]
    B -->|"non-zero exit"| D["CommandError"]
    B -->|"timeout"| E["TimeoutError"]
    B -->|"connection failure"| F["ConnectionError"]
```

## Оптимізації продуктивності {#performance-optimizations}

### 1. Пулінг з'єднань {#1-connection-pooling}

- **SSH**: повторне використання SSH-з'єднань між командами
- **Docker**: утримання з'єднань із клієнтом Docker
- **Kubernetes**: збереження явно вибраних `context` та `kubeconfig` для кожної операції

### 2. Відкладене завантаження {#2-lazy-loading}

```typescript
// A project can load a library only when the operation needs it.
const { Pipeline } = await import('@xec-sh/ops/pipeline');
const plan = Pipeline.create('inspect').step('version', { run: 'node --version' });
const result = await plan.run();
if (!result.success) throw new Error('Inspection failed');
```

### 3. Потокова обробка {#3-stream-processing}

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`printf 'one\ntwo\n'`) {
  console.log(line);
}
```

### 4. Паралельне виконання {#4-parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const results = await $.parallel.all([
  $`node --version`,
  $`git --version`,
], { maxConcurrency: 2 });
console.log(results.map(result => result.exitCode));
```

## Архітектура безпеки {#security-architecture}

### 1. Очищення вхідних даних {#1-input-sanitization}

```typescript
import { $ } from '@xec-sh/core';

const untrustedFilename = 'file; echo not-a-command';
await $`printf '%s\n' ${untrustedFilename}`;
// $.raw deliberately disables interpolation escaping. Use it only with trusted shell text.
```

### 2. Керування секретами {#2-secret-management}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const project = new ConfigurationManager();
await project.load();
const secrets = project.getSecretManager();

const apiToken = await secrets.get('API_TOKEN');
if (!apiToken) throw new Error('API_TOKEN is not configured');
// Pass it to the intended authenticated operation; do not print it.
```

### 3. Модель дозволів {#3-permission-model}

Xec виконується з привілеями свого локального процесу та налаштованої віддаленої облікової записи. Він не є ізольованою пісочницею операційної системи. Використовуйте обмежені сервісні облікові записи та облікові дані цілей, а також вмикайте лише ті адаптери й операції, які потрібні вашому застосунку. Екранування команд і приховування чутливих даних у діагностиці не замінюють авторизацію.

## Точки розширення {#extension-points}

### 1. Власні адаптери {#1-custom-adapters}

Реалізації адаптерів дотримуються внутрішнього контракту `BaseAdapter` та реєстру рушія. Це внесок у Core, а не окремий публічний API плагінів. [Посібник із розробки адаптерів](../core/execution-engine/adapters/concept.md) описує валідацію, потокову передачу, помилки та звільнення ресурсів. Не копіюйте скорочений інтерфейс із документації в окремий механізм виконання.

### 2. Хуки команд {#2-command-hooks}

Використовуйте оголошені рушієм хуки та типи подій для спостереження. Відокремлюйте телеметрію від виконуваних вхідних даних і зберігайте поширення помилок та скасування. Публічну поверхню описано в [довіднику execution-engine](../api/execution-engine.md).

### 3. Система плагінів {#3-plugin-system}

CLI знаходить проєктні команди в `.xec/commands`; бібліотеки компонуються через звичайні імпорти та функції. Окремого публічного контракту `Plugin.install(xec)` немає. Дивіться [створення команд](../commands/custom/creating-commands.md).

## Архітектура тестування {#testing-architecture}

### Модульне тестування {#unit-testing}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('retains the command exit code', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
});
```

### Інтеграційне тестування {#integration-testing}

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

### Утиліти тестування {#test-utilities}

`@xec-sh/testing` надає іменовані фікстури SSH/Docker, менеджер кластерів Kind, пошук бінарних файлів і валідацію імен оболонок. Він вимагає оголошеного раннера Vitest; пропуски фікстур мають залишатися видимими в результатах тестів.

## Система збірки {#build-system}

### Конвеєр Turborepo {#turborepo-pipeline}

Репозиторій використовує зафіксовану опубліковану версію Xec CLI для запуску проєктних завдань із `.xec/config.yaml`. Xec відповідає за робочий процес і політику релізів; Turbo — за граф залежностей робочого простору, порядок збірки та кеш завдань. `pnpm build` викликає `xec run build`, що запускає `turbo run build --filter=@xec-sh/cli`. Це вибирає CLI та його попередні залежні збірки. `pnpm build:full` збирає всі робочі простори.

Збірки залежать від збірок своїх залежностей у робочому просторі. Перевірки типів очікують на зібрані публічні оголошення, після чого повторно використовують кеш завдань Turbo. Спільна конфігурація TypeScript і пускові скрипти компілятора є явними глобальними входами кешу: зміна способу компіляції пакета інвалідує відповідні кешовані результати. Команди репозиторію мають окрему перевірку типів у `.xec/tsconfig.json` і перевіряються лінтером разом із вихідними файлами пакетів.

Кожен скрипт пакета викликає опублікований драйвер із кореня репозиторію: наприклад, `pnpm --dir ../.. run package:build packages/core`. Кореневий скрипт використовує Node для прямого запуску зафіксованого Xec CLI, зокрема в ізольованому знімку релізу зі щойно встановленими залежностями. Спільний конвеєр Ops перевіряє конфігурацію компілятора, генерує вивід у приватний сусідній для `dist` каталог, за потреби збирає Kit за допомогою Bun і перевіряє результат перед заміною `dist`. Він зберігає шляхи у source maps і виключає файли кешу компілятора з артефакту. `xec package clean` видаляє лише згенерований `dist` відповідного пакета. Обидві операції отримують те саме блокування на рівні пакета, що й підготовка релізу.

Збої компіляції залишають попередній артефакт недоторканим. Невдале встановлення відновлює його, коли файлова система підтверджує це відновлення; невдале відновлення зберігає старий і новий каталоги та блокування власності для аналізу. Така публікація через два перейменування не є атомарною щодо аварійного збою транзакцією файлової системи: загибель процесу між перейменуваннями потребує узгодження саме цих шляхів. Помилки очищення зберігають початкову помилку, не маскуючи її.

Влучання в кеш Turbo — це повторно використаний результат завдання, а не приймання релізу. API релізу окремо перевіряє ідентичність вихідного коду, байти архіву та контракти споживачів перед публікацією. Нативні інтеграційні перевірки все одно потребують реального середовища виконання та зовнішніх фікстур. Їх не можна замінити раніше закешованим результатом модульного тесту.

### Конфігурація TypeScript {#typescript-configuration}

Збірки та перевірки типів використовують **TypeScript 7** через оголошений псевдонім `@typescript/native`. Його виконуваний файл `tsc` обирається скриптами пакетів і спільним запускачем компілятора. Імпорт `typescript` окремо прив'язаний до TypeScript 6 JavaScript Compiler API для інструментів, що аналізують AST вихідного коду; він не визначає компілятор збірки.

Кореневий `tsconfig.json` забезпечує сувору перевірку та модульну семантику NodeNext. Конфігурації пакетів оголошують власні межі вихідного коду й виводу. Генерація JavaScript і файлів оголошень є частиною збірки пакета; `typecheck` використовує `--noEmit`. Точні встановлені версії походять із зафіксованого lock-файлу.

Зміна оркестратора не прискорює компілятор. Оцінюйте наскрізну швидкість збірки за тих самих вихідних файлів, компілятора, машини та стану кешу, включно з випадками незміненої збірки та зміни одного пакета. Залишайте власника графа/кешу явним замість того, щоб додавати другий планувальник збірки всередині проєктної команди.

## Архітектура розгортання {#deployment-architecture}

### Публікація пакетів {#package-publishing}

Репозиторій реєструє `workspaceRelease` із `@xec-sh/cli/release`. Його політика визначає область видимості пакетів, репозиторій GitHub, реєстр, обов'язкові перевірки CI та архівні перевірки для Core, SSH і Linux-помічників.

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

Повторна спроба використовує запечатані байти та початковий діапазон нотаток. Якщо залишилося лише відновлення GitHub, `--github-only` перевіряє повний інвентар реєстру перед записом релізу. Передумови, автентифікацію та відновлення описано у розділі [Верифіковані релізи пакетів](../ops/release.md).

### Канали розповсюдження {#distribution-channels}

Реєстр Omnitron обслуговує публічні пакети npm, включно з SSH-клієнтом. GitHub Releases фіксує верифікований тег, нотатки до релізу та інвентар пакетів. Рецепт робочого простору не публікує окремих бінарних файлів, Docker-образів чи формул Homebrew.

## Архітектура документації {#future-architecture}

### Lumen і Prism {#planned-enhancements}

Вебсайт зібрано за допомогою опублікованих пакетів Lumen і Prism, зафіксованих у `website/package.json`. Lumen відповідає за компіляцію Markdown, підсвічування коду, перевірку посилань у корпусі, індексацію пошуку та вибіркову гідратацію React. Prism надає спільну тему, елементи керування та доступні примітиви взаємодії.

Xec запускає збірку сайту та перевіряє публічний контракт маршрутів і якорів. Приклади на головній сторінці походять із єдиного інвентарю джерел, спільного для серверного рендерингу, інтерактивних вкладок, дій копіювання та перевірки компілятором документації. Нативна команда `xec docs check` компілює приклади проти зібраних публічних експортів робочого простору; вона не виконує їх і не підставляє заглушки API. Браузерні тести перевіряють згенеровані сторінки. [Contributing](https://github.com/xec-sh/xec/blob/main/CONTRIBUTING.md) описує обмежені за областю перевірки та відмінність між опублікованим драйвером і кандидатними оголошеннями робочого простору.

Залежності завдань, конвеєри та оркестрація робочих процесів — це наявні можливості [Ops](../ops/index.md); вебсайт не реалізує окремого рушія завдань.

## Архітектурна відповідальність {#summary}

Зберігайте кожну гарантію за її власником. Core зберігає семантику ідентичності виконання, результату, потоків і життєвого циклу. Ops компонує ці можливості в операції з явною політикою збоїв і відновлення. CLI відкриває ці операції людям та агентам із нативною валідацією аргументів. Документація й тести мають використовувати той самий публічний шлях; повідомлення про успіх має описувати спостережуваний результат, а не пропущену чи нереалізовану операцію.


## Дивіться також {#related-documentation}

- [Основні концепції](./core-concepts.md).
- [Рушій виконання](../core/execution-engine/overview.md).
- [Розробка адаптерів](../core/execution-engine/adapters/concept.md).
- [Продуктивність і оптимізація](../core/execution-engine/performance/optimization.md).
