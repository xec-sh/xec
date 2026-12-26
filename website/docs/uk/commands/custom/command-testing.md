---
title: "Тестування команд"
description: "Перевіряйте динамічні команди через Vitest, публічні API Xec та реальний CLI"
slug: "/uk/docs/commands/custom/command-testing"
locale: "uk"
canonicalId: "commands/custom/command-testing"
canonicalSha256: "2109ad49e2d9b2d1"
source_files:
  - apps/xec/test/globals-parity.test.ts
  - packages/testing/src/index.ts
  - packages/testing/src/helpers/ssh-test-helpers.ts
---

# Тестування команд {#command-testing}

Тестуйте логіку застосунку за допомогою Vitest, а потім викликайте встановлений CLI для перевірки виявлення команд, розбору аргументів, виведення та коду завершення. `@xec-sh/testing` надає одноразові фікстури SSH і Kubernetes та виявлення бінарних файлів. Він не експортує моки команд, `createTestConfig`, `captureOutput` чи альтернативний запуск тестів.

## Довідка щодо реалізації {#implementation-reference}

Публічні експорти містяться в `packages/testing/src/index.ts`. Власний тест CLI `apps/xec/test/globals-parity.test.ts` демонструє тестування зібраної точки входу. Застосунки повинні тестувати свій публічний контракт `.xec/commands`, не імпортуючи приватні класи команд CLI.

## Архітектура тестування {#testing-architecture}

### Структура тестів {#test-structure}

Налаштуйте [реєстр проєкту](../../introduction/installation.md#project-installation)
та встановіть допоміжний пакет разом із необхідним для нього виконавцем тестів Vitest.

```bash
npm install --save-exact --save-dev @xec-sh/testing@0.13.10 vitest@^5.1.0
npx vitest run
```

Виконавець тестів вимагає Node `^22.12.0 || ^24.0.0 || >=26.0.0`; запуск Xec CLI також
вимагає Node 22.18 або новішої версії. Розміщуйте приклади у звичайних файлах `*.test.ts`.

```typescript
import { describe, expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

describe('fixture names', () => {
  it('rejects shell syntax in a container name', () => {
    expect(() => validateShellName('fixture; exit 0', 'container')).toThrow();
  });
});
```

## Модульне тестування {#unit-testing}

### Тестування логіки команд {#testing-command-logic}

Зберігайте правила розбору та бізнес-логіку у функціях застосунку. Тестуйте їхній спостережуваний результат або помилку; уникайте копіювання реалізації у твердження (assertions).

### Мокування залежностей {#mocking-dependencies}

Впроваджуйте залежність застосунку, коли потрібна ізоляція. Мокуйте реальний контракт виклику, а не вигадуйте методи на `$` чи підроблену ціль Xec.

```typescript
import { expect, it, vi } from 'vitest';

async function readiness(read: () => Promise<string>) {
  return (await read()).trim() === 'ready';
}

it('reports an unavailable service', async () => {
  const read = vi.fn(async () => 'starting');
  expect(await readiness(read)).toBe(false);
  expect(read).toHaveBeenCalledOnce();
});
```

## Інтеграційне тестування {#integration-testing}

### Тестування з реальним виконанням {#testing-with-real-execution}

`describeSSH` вибирає іменовану фікстуру, запускає її за потреби та реєструє хуки життєвого циклу Vitest. Наведений нижче приклад є інтеграційним тестом: він вимагає Docker і використовує фікстуру `alpine-apk` із допоміжного пакета.

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH command', () => {
  it('preserves the remote command result', async () => {
    const target = $.ssh(getSSHConfig('alpine-apk'));
    const result = await target`printf fixture-ready`;
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe('fixture-ready');
  });
}, { containers: ['alpine-apk'], skipIfNoDocker: true });
```

### Тестування з Docker {#testing-with-docker}

`dockerManager` керує іменованими фікстурами SSH-контейнерів цього пакета; це не загальний конструктор `DockerTestContainer`. Для контейнерів застосунку викликайте звичайний Docker API Xec та керуйте точними ресурсами, створеними вашим тестом.

Вимкнений набір тестів або недоступний Docker можуть бути пропущені функцією `describeSSH`. Перевіряйте лічильники пропусків виконавця тестів: пропущений інтеграційний тест не є доказом працездатності транспорту. `SKIP_SSH_DOCKER_TESTS=true` явно вимикає ці фікстури. За замовчуванням вони зберігаються для повторного використання; `STOP_CONTAINERS_AFTER_TESTS=true` вимагає очищення фікстур, запущених цим менеджером.

## Утиліти тестування {#test-utilities}

### Допоміжні засоби конфігурації {#configuration-helpers}

Використовуйте публічний тип `Configuration` для фікстур застосунку. Запишіть приватний файл `.xec/config.yaml` під час перевірки реального CLI і встановіть його робочий каталог на цей приватний проєкт. Не спрямовуйте очищення фікстур на активний проєкт розробника.

```typescript
import type { Configuration } from '@xec-sh/ops';

const fixture: Configuration = {
  version: '1.0',
  tasks: { inspect: { command: 'printf fixture-ready' } },
};
```

### Мок-цілі {#mock-targets}

Для тестів політик виконання надавайте перевагу публічному мок-адаптеру Core, а для поведінки транспорту — реальним ізольованим цілям. Мок не може підтвердити перевірку ключів хоста SSH, віддалене скасування або збереження реальних файлів.

### Перехоплення виведення {#output-capture}

Перехоплюйте stdout/stderr дочірнього процесу на межі CLI. Цей приклад знаходить CLI, встановлений у тестовому проєкті, та виконує лише локальний вираз:

```typescript
import { expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { dirname, join } from 'node:path';

it('exposes the default local target through the real CLI', async () => {
  const require = createRequire(import.meta.url);
  const cli = join(dirname(require.resolve('@xec-sh/cli/package.json')), 'bin/xec');
  const result = await promisify(execFile)(process.execPath, [
    cli, 'run', '-e', 'console.log($targetInfo.type)',
  ]);
  expect(result.stdout.trim()).toBe('local');
  expect(result.stderr).toBe('');
});
```

## Тестування помилок {#error-testing}

### Тестування умов помилок {#testing-error-conditions}

Перевіряйте як відхилення (rejection), так і його причину. Для збоїв, які навмисно повертають `ExecutionResult`, інспектуйте `exitCode`, `stderr` та `cause`. `.nothrow()` не означає, що команда завершилася успішно.

### Перевірка коду завершення {#exit-code-verification}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('retains a failed command status', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
  expect(result.ok).toBe(false);
});
```

## Тестування прапорців {#flag-testing}

### Тестування прапорців команд {#testing-command-flags}

Перевіряйте публічну команду з допустимими, відсутніми та некоректними аргументами. Переконайтеся, що `--help` описує зареєстровані параметри. Для `--dry-run` переконайтеся, що запланований побічний ефект застосунку не відбувся; саме виведення плану не є доказом пробного запуску.

## Тестування продуктивності {#performance-testing}

### Тестування продуктивності команд {#testing-command-performance}

Вимірюйте повторювані виконання за допомогою `performance.now()` в ізольованому бенчмарку. Уникайте суворих порогів астрономічного часу в наборі модульних тестів, що виконується паралельно.

### Тестування використання пам'яті {#memory-usage-testing}

Відстежуйте пам'ять протягом тривалого навантаження та дочекайтеся завершення очищення, перш ніж порівнювати утримувані ресурси. Одне відхилення `process.memoryUsage()` не доводить витоку пам'яті.

## Покриття тестами {#test-coverage}

### Вимоги до покриття {#coverage-requirements}

Охоплюйте успішне виконання, відхилене введення, збій команди та скасування. Тести транспорту також потребують точного вибору цілі, завершення потоків і очищення власних ресурсів.

### Звіти про покриття {#coverage-reports}

```bash
npm install --save-dev @vitest/coverage-v8
npx vitest run --coverage
```

### Налаштування покриття {#coverage-configuration}

Використовуйте версію провайдера покриття, сумісну з вашим встановленим Vitest. Зберігайте покриття модульних тестів окремо від доказів реальної роботи SSH, Docker або Kubernetes.

## Найкращі практики {#best-practices}

### Організація тестів {#test-organization}

Зберігайте фікстури приватними для кожного запуску тестів і гарантуйте, що всі власники процесів очікують на їх завершення. Тестуйте стандартний публічний шлях принаймні один раз замість виклику лише внутрішнього коду.

### Тестові дані {#test-data}

Використовуйте синтетичні облікові дані та невеликі фікстури. Ніколи не використовуйте продакшн-бази даних, секрети чи імена контейнерів у тесті очищення.

### Асинхронне тестування {#async-testing}

Очікуйте завершення кожної операції та промісу очищення. Прив'язуйте обробники відхилень до потоків і довготривалих процесів негайно, а не після завершення іншої непов'язаної операції.

## Поширені шаблони тестування {#common-testing-patterns}

### Параметризовані тести {#parameterized-tests}

```typescript
import { expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

it.each(['fixture-one', 'fixture_two'])('accepts fixture %s', name => {
  expect(() => validateShellName(name, 'container')).not.toThrow();
});
```

### Тестування знімків {#snapshot-testing}

Зберігайте знімки (snapshots) стабільних видимих користувачу планів або довідкових текстів. Виключайте випадкові ідентифікатори, часові мітки та секрети; перевіряйте важливі поля статусу й цілі напряму.

### Шаблони шпигунів і моків {#spy-and-mock-patterns}

Відновлюйте шпигунів Vitest після кожного тесту. Використовуйте моки для перевірки межі інтеграції, але зберігайте тест із реальним CLI або транспортом для поведінки за нею.

## Усунення несправностей {#troubleshooting}

### Поширені проблеми {#common-issues}

- Невизначені `describe` або `it`: імпортуйте їх із `vitest` у тестовому файлі.
- Відсутня фікстура: перевірте доступність Docker і причину пропуску в запуску тестів.
- Зависання набору тестів: перевірте неочікувані потоки (streams), дочірні процеси та проміси очищення.
- `@xec-sh/testing` імпортовано поза виконавцем тестів: запускайте файл через Vitest.

### Стратегії налагодження {#debug-strategies}

```bash
npx vitest run test/command.test.ts --reporter=verbose
```

## Пов'язані теми {#related-topics}

- [Створення команд](./creating-commands.md)
- [Структура команд](./command-structure.md)
- [Довідник CLI](../cli-reference.md)
