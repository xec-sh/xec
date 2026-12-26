---
title: "Налаштування TypeScript"
description: "Конфігурація TypeScript, публічні типи та валідація для скриптів Xec"
slug: "/uk/docs/scripting/basics/typescript-setup"
locale: "uk"
canonicalId: "scripting/basics/typescript-setup"
canonicalSha256: "a52807b6e2a2a272"
---

# Налаштування TypeScript для скриптів Xec {#typescript-configuration-for-xec-scripts}

Xec завантажує скрипти TypeScript напряму. Транспіляція робить скрипт виконуваним; `tsc --noEmit` окремо перевіряє типи перед виконанням.

## TypeScript без додаткового налаштування {#zero-configuration-typescript}

```bash
xec run script.js
xec run script.ts
```

Завантажувач скриптів підтримує розширення `.ts`, `.mts` і JavaScript. Скрипти не є середовищем рендерингу JSX.

## Вбудовані визначення типів {#built-in-type-definitions}

Використовуйте публічні типи пакета замість того, щоб відтворювати інтерфейси локально:

```typescript
import { $, type ProcessPromise, type ExecutionResult } from '@xec-sh/core';

const pending: ProcessPromise = $`node --version`;
const result: ExecutionResult = await pending;
console.log(result.stdout);
```

## Створення проєкту TypeScript {#creating-a-typescript-project}

### Базове налаштування {#basic-setup}

Оголошуйте безпосередньо імпортовані пакети в проєкті зі скриптами. Глобально встановлений CLI не робить свої оголошення TypeScript доступними для непов'язаного проєкту.

```bash
npm init -y
npm pkg set type=module
npm config set registry=https://registry.omnitron.dev/ --location=project
npm install --save-exact @xec-sh/core@0.13.10 @xec-sh/ops@0.13.10
npm install --save-exact --save-dev @xec-sh/cli@0.13.10 typescript @types/node
```

Використовуйте ESM-сумісне розв'язання модулів у `tsconfig.json`:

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

Створіть `xec-env.d.ts` з імпортом із наступного розділу, а потім перевірте та запустіть:

```bash
npx tsc --noEmit
npx xec run scripts/inspect.ts
```

## Визначення типів для глобального контексту {#type-definitions-for-global-context}

```typescript
import '@xec-sh/cli/globals';
```

Це завантажує ті самі оголошення, які перевіряються в тестах Xec проти реального CLI:

- `$`: локальний рушій Core, який можна викликати напряму.
- `$target`: вибраний рушій для `xec run`, `xec on` або `xec in`.
- `$targetInfo`: метадані `TargetInfo` з Loader; поля `name` і `type` є обов'язковими.
- `args` та `argv`: аргументи скрипту й контекст виклику.
- `use` та `x`: допоміжні функції динамічного завантаження модулів.
- Утиліти Ops, зокрема `fs`, `path`, `glob`, `which`, `sleep`, `retry`, `within`, `parseArgs`, `log`, `prism` і `kit`.
- Простір імен типів `Xec` та його публічні типи Core і конфігурації.

`__filename` і `__dirname` впроваджуються під час виконання й оголошуються типами Node. `fetch` надається середовищем виконання. `$config`, `chalk`, `_` та `dayjs` не є глобальними змінними Xec. Імпортуйте залежності застосунку явно. Не підтримуйте другий список `declare global` поруч із оголошеннями пакета.

```typescript
import '@xec-sh/cli/globals';
import type { TargetInfo } from '@xec-sh/loader';

const target: TargetInfo = $targetInfo;
console.log(target.type, target.name);
await $target`node --version`;
```

Ці оголошення описують скрипти, що виконуються засобами Xec. Імпорт файлу оголошень не впроваджує глобальні змінні у звичайний запуск через `node`.

## Розширені шаблони типізації {#advanced-type-patterns}

### Користувацькі конструктори команд {#custom-command-builders}

Використовуйте наявний налаштований рушій замість створення ще одного класу конструктора команд. Кожен виклик конфігурації повертає контекст виконання:

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

const build: CallableExecutionEngine = $.cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30_000);
await build`npm run build`;
```

### Захисники типів результату {#result-type-guards}

Реальний результат уже містить свій статус. `ok` вимагає одночасно успішного коду виходу та відсутності сигналу завершення:

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

function report(result: ExecutionResult): void {
  if (result.ok) console.log(result.stdout);
  else console.error(result.exitCode, result.signal, result.cause, result.stderr);
}
report(await $`npm test`.nothrow());
```

### Узагальнені обгортки команд {#generic-command-wrappers}

Спільний помічник `retry` приймає фабрику та зберігає її виведений тип результату. Повторний `await` для вже створеного `ProcessPromise` не повторює виконання.

```typescript
import { $ } from '@xec-sh/core';
import { retry } from '@xec-sh/ops';

const result = await retry(
  () => $`curl --fail https://api.example.com/health`,
  { maxAttempts: 3, initialDelay: 1000 },
);
console.log(result.stdout);
```

Повторюйте лише ті операції, повторний ефект яких є прийнятним. Невідомий статус завершення віддаленої мутації потребує звірки стану, а не автоматичного повторного запуску.

## Імпорт модулів і пакети NPM {#module-imports-and-npm-packages}

### Динамічний імпорт із типами {#dynamic-imports-with-types}

Звичайний динамічний імпорт зберігає експортовані типи пакета:

```typescript
const { join } = await import('node:path');
const output = join(process.cwd(), 'dist');
console.log(output);
```

`use()` може розв'язувати локальні або віддалені модулі під час виконання. Він не здатен створити оголошення часу компіляції для неоголошеного віддаленого пакета. Встановіть і зафіксуйте версію пакета, якщо скрипту потрібна статична перевірка типів; уникайте вигаданих ambient-інтерфейсів, які лише припускають структуру віддаленого API.

У вихідному коді версії 0.13.0 відсутній «голий» імпорт (bare import) завершується локальною помилкою. Завантажувач не розкриває внутрішню назву пакета CDN і не завантажує публічний пакет із такою назвою. Для віддаленого розв'язання потрібен явний URL або віддалений префікс, наприклад `npm:`. Такі модулі обирає застосунок, і вони не є власними залежностями часу виконання Xec.

### Цілісність віддалених модулів {#remote-module-integrity}

Завантажені модулі виконуються з привілеями поточного процесу. Завантажувач перевіряє віддалені байти перед виконанням і записує їхні дайджести у свій файл блокування модулів. Ця перевірка цілісності не ізолює поведінку модуля в пісочниці.

| Режим | Поведінка |
| --- | --- |
| `lockfile` | Записати дайджест під час першого завантаження та вимагати збігу наступних байтів. |
| `strict` | Вимагати попередньо записані URL і дайджест. |
| `off` | Вимкнути лише перевірку дайджесту; політика протоколу та хостів усе одно застосовується. Непридатний для довірених вхідних даних збірки або розгортання. |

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

Зберігайте як `module-lock.json`, так і сусідній каталог `module-lock.json.pins/` разом із перевіреними вхідними даними релізу. У випущеній версії 0.13.0 JSON-файл є дескриптором сховища v2; кожен файл у каталозі прив'язує один канонічний URL до точних байтів UTF-8, включно з початковим BOM. Паралельні процеси запису можуть додавати різні фіксації (pins), але не можуть замінювати наявний дайджест. Ідентичність URL включає рядок запиту (`query`); збережені діагностичні URL не містять облікових даних і значень запиту.

Після невідповідності дайджесту перевірте цільове джерело, перш ніж змінювати вхідні дані довіри. Видалення фіксації (pin), щоб заглушити помилку, призведе до прийняття нового коду під час наступного використання. Старіші блокування трансформованого вихідного коду та змінні знімки v2 відхиляються без змін; перевірте їхні джерела перед явним створенням незмінного сховища.

HTTP-завантаження має єдиний дедлайн на всі повторні спроби, перенаправлення та тіла відповідей. Кожен перехід має відповідати політиці хостів; користувацькі заголовки залишаються лише на вихідному origin і не потрапляють до спільного кешу відповідей. Кожен файл вихідного коду обмежений 8 MiB, включно з відповідями без заголовка `Content-Length`. Нативна підготовка графу за замовчуванням обмежена 30 секундами, 128 URL, 32 MiB загального обсягу коду та чотирма одночасними завантаженнями. Налаштуйте параметри `graph` завантажувача, щоб задати інші межі.

### Нативні графи модулів {#native-module-graphs}

Завантажувач опублікованої версії 0.13.0 готує кожну літеральну віддалену залежність перед обчисленням точки входу. Нативний ESM зберігає цикли, живі прив'язки, експорти за замовчуванням і `top-level await`. Некоректна залежність призводить до збою ще до побічних ефектів модуля. Звичайний JavaScript не бандлиться й не переписується; TypeScript/JSX використовує спільний трансформер.

Віддалені графи потребують ESM-залежностей через HTTP(S) або явних вбудованих модулів `node:`. «Голі» пакети, CommonJS, атрибути імпорту та ресурси (assets) відхиляються. Префікси провайдерів обирають URL; вони не перетворюють довільні пакети на підтримуваний ESM. Використовуйте перевірену кінцеву точку ESM. Розв'язання метаданих/export-map для пакетів JSR не реалізовано.

Використовуйте `ModuleLoader.prepare(specifier, { signal })`, щоб перевірити віддалену ціль без її обчислення. Для обчисленого динамічного імпорту підготуйте можливі цілі перед викликом експортованої функції. Непідготовлена ціль завершується помилкою `MODULE_NOT_PREPARED` без мережевого запиту. Обгортка помилок під час виконання може зберігати повідомлення без користувацького коду помилки.

`ModuleGraph` також керує локальними графами команд. Для цього потрібен нативний синхронний `module.registerHooks` (Node 22.15 або новіший із такою можливістю). Нативні тести охоплюють Node 22/24 і Deno 2.9.8. Node 20 і Bun відхиляють створення графу ще до завантаження; наявні API скриптів зберігають оголошену підтримку середовищ виконання.

Утримуйте завантажувач або граф активним, доки не завершаться його експортовані зворотні виклики, а потім викличте `dispose()`. Завершення відхиляється, якщо триває активна підготовка або обчислення. `AbortSignal` скасовує підготовку та завершує запити; він не може перервати JavaScript або `top-level await`, які вже виконуються. Використовуйте ізоляцію процесів, коли саме виконання потребує жорсткого дедлайну.

Повторні імпорти в одного власника поділяють той самий простір імен і побічні ефекти. `clearCache()` очищує HTTP-відповіді, зберігаючи фіксації, файли виклику та живі ідентичності модулів; він відхиляється під час активних операцій із модулями. `cache: false` вимикає збереження відповідей, але зберігає цю нативну ідентичність. `dispose()` не вивантажує реєстр ESM середовища виконання; використовуйте новий процес для необмежених перезавантажень.

Окремий `ModuleExecutor` за замовчуванням використовує ESM і вимагає явного вибору CommonJS/UMD. Помилки виконання ніколи не повторюються в іншому форматі. Вбудоване обчислення (inline evaluation) потребує придатного для запису робочого каталогу, щоб імпорти зберігали своє значення відносно проєкту.

### Типи пакетів NPM {#npm-package-types}

Використовуйте платформений `fetch` і перевіряйте зовнішні дані під час виконання. Саме лише твердження типу (type assertion) не валідує JSON:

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

## Типи конфігурації {#configuration-types}

### Типізований доступ до конфігурації {#typed-configuration-access}

Завантажуйте публічний API конфігурації явно та використовуйте його фактичний тип конфігурації:

```typescript
import { config, type Configuration } from '@xec-sh/ops';

await config.load();
const targets = config.get<Configuration['targets']>('targets');
const production = targets?.hosts?.production;
if (production) console.log(production.host);
```

Іменовані цілі згруповані під ключами `hosts`, `containers` та `pods`. Це не пласка карта (flat map), і `$targetInfo.config` містить конфігурацію лише вибраної цілі.

## Обробка помилок із типами {#error-handling-with-types}

### Користувацькі типи помилок {#custom-error-types}

Зберігайте першопричину (`cause`), додаючи контекст застосунку:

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

## Інтеграція з IDE {#ide-integration}

### Налаштування VS Code {#vs-code-setup}

Використовуйте встановлений у проєкті TypeScript і той самий `tsconfig.json`, що й у CI. Для стандартного пакета TypeScript шлях до SDK робочого простору — `node_modules/typescript/lib`. Якщо використовується псевдонім компілятора або нативний компілятор, налаштуйте SDK, який підтримує ваш редактор, замість припускати існування цього шляху.

Локальне встановлення CLI можна налагоджувати без зайвої проміжної оболонки:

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

## Тестування скриптів TypeScript {#testing-typescript-scripts}

### Модульне тестування {#unit-testing-with-jest}

Ті самі функції застосунку можна тестувати в обраному тест-раннері. Опубліковані допоміжні фікстури Xec вимагають **Vitest**, тому приклади тут використовують саме його:

```typescript
import { expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

it('rejects unsafe fixture names', () => {
  expect(() => validateShellName('fixture; exit 0', 'container')).toThrow();
});
```

### Інтеграційне тестування {#integration-testing}

Тестуйте реальний API виконання без імітації `ProcessPromise`:

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('reports a real child exit code', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
  expect(result.ok).toBe(false);
});
```

Див. [Тестування команд](../../commands/custom/command-testing.md) щодо тестів на межі CLI та ізольованих SSH-тестів. Зберігайте причини пропуску інтеграційних тестів видимими.

## Найкращі практики {#best-practices}

1. Перевіряйте типи перед запуском скриптів із побічними ефектами.
2. Імпортуйте публічні типи замість підтримки копій або широких оголошень з `any`.
3. Перевіряйте введення користувача та зовнішній JSON перед звуженням їхніх типів.
4. Очікуйте завершення операцій та очищення ресурсів; зберігайте скасування та першопричини помилок.
5. Тримайте логіку розгортання, релізу та повторних спроб у наявних спільних API.

## Повний приклад на TypeScript {#complete-typescript-example}

Використовуйте `pnpm exec xec release VERSION --prepare --dry-run` разом із [командою релізу робочого простору](../../ops/release.md#use-the-library-in-another-workspace), щоб перевірити реліз. Корисним розширенням на TypeScript є специфічна для проєкту перевірка фактичного архіву. Припустімо, пакет каталогу має постачати схему, хоча вона відсутня в `exports`.

Збережіть це як `.xec/lib/verify-catalog.ts`. У цьому прикладі використовується перевірений список файлів відносно пакета, доступний у Xec 0.13.10. Зафіксуйте `@xec-sh/ops` поруч із CLI як точну залежність розробки робочого простору.

```typescript
import type { PrepareReleaseOptions } from '@xec-sh/ops/release';

export const verifyCatalog: NonNullable<PrepareReleaseOptions['verifyArtifact']> =
  async ({ artifact, files }) => {
    if (artifact.name === '@example/catalog' && !files.has('schema.json')) {
      throw new Error('Missing schema.json in ' + artifact.name);
    }
  };
```

Імпортуйте `verifyCatalog` із `../lib/verify-catalog.ts` у команді та встановіть `verifyArtifact: verifyCatalog` у `workspaceRelease`. Xec уже перевірив маніфест і склав перелік вмісту архіву. Шляхи не містять префікса `package/`.

Перевірте роботу, виключивши `schema.json` зі списку `files` пакета в одноразовому робочому просторі. Підготовка має відхилити архів, навіть якщо вихідний файл існує.
