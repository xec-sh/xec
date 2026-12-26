---
title: "Тестирование команд"
description: "Проверка динамических команд с помощью Vitest, публичных API Xec и реального CLI"
slug: "/ru/docs/commands/custom/command-testing"
locale: "ru"
canonicalId: "commands/custom/command-testing"
canonicalSha256: "2109ad49e2d9b2d1"
source_files:
  - apps/xec/test/globals-parity.test.ts
  - packages/testing/src/index.ts
  - packages/testing/src/helpers/ssh-test-helpers.ts
---

# Тестирование команд {#command-testing}

Тестируйте логику приложения с помощью Vitest, затем вызывайте установленный CLI для проверки обнаружения команд, разбора аргументов, вывода и кода возврата. Пакет `@xec-sh/testing` предоставляет одноразовые фикстуры SSH и Kubernetes, а также средства определения бинарных файлов. Он не экспортирует моки команд, `createTestConfig`, `captureOutput` или альтернативный раннер тестов.

## Ссылка на реализацию {#implementation-reference}

Публичные экспорты находятся в `packages/testing/src/index.ts`. Собственный тест CLI `apps/xec/test/globals-parity.test.ts` демонстрирует тестирование собранной точки входа. Приложения должны тестировать свой публичный контракт `.xec/commands` без импорта внутренних классов команд CLI.

## Архитектура тестирования {#testing-architecture}

### Структура тестов {#test-structure}

Настройте [реестр проекта](../../introduction/installation.md#project-installation) и установите вспомогательный пакет вместе с требуемым раннером Vitest.

```bash
npm install --save-exact --save-dev @xec-sh/testing@0.13.10 vitest@^5.1.0
npx vitest run
```

Раннер требует Node `^22.12.0 || ^24.0.0 || >=26.0.0`; для запуска Xec CLI также требуется Node 22.18 или новее. Размещайте примеры в обычных файлах `*.test.ts`.

```typescript
import { describe, expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

describe('fixture names', () => {
  it('rejects shell syntax in a container name', () => {
    expect(() => validateShellName('fixture; exit 0', 'container')).toThrow();
  });
});
```

## Модульное тестирование {#unit-testing}

### Тестирование логики команд {#testing-command-logic}

Держите разбор аргументов и бизнес-правила в функциях приложения. Проверяйте их наблюдаемый результат или ошибку; избегайте копирования реализации в само утверждение (assertion).

### Мокирование зависимостей {#mocking-dependencies}

Внедряйте зависимость приложения, когда требуется изоляция. Мокируйте реальный вызываемый контракт, а не придумывайте методы на `$` или фиктивной цели Xec.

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

## Интеграционное тестирование {#integration-testing}

### Тестирование с реальным выполнением {#testing-with-real-execution}

`describeSSH` выбирает именованную фикстуру, при необходимости запускает её и регистрирует хуки жизненного цикла Vitest. Приведённый ниже пример — это интеграционный тест: он требует Docker и использует фикстуру `alpine-apk` из вспомогательного пакета.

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

### Тестирование с Docker {#testing-with-docker}

`dockerManager` управляет именованными SSH-контейнерными фикстурами пакета; это не универсальный конструктор `DockerTestContainer`. Для контейнеров приложения вызывайте обычный Docker API Xec и управляйте конкретными ресурсами, созданными вашим тестом.

Отключённый набор тестов или недоступный Docker могут быть пропущены через `describeSSH`. Проверяйте счётчики пропущенных тестов раннера: пропущенный интеграционный тест не является доказательством работоспособности транспорта. `SKIP_SSH_DOCKER_TESTS=true` явно отключает эти фикстуры. По умолчанию они сохраняются для повторного использования; `STOP_CONTAINERS_AFTER_TESTS=true` запрашивает очистку фикстур, запущенных этим менеджером.

## Утилиты для тестирования {#test-utilities}

### Вспомогательные средства конфигурации {#configuration-helpers}

Используйте публичный тип `Configuration` для фикстур приложения. Записывайте изолированный `.xec/config.yaml` при проверке реального CLI и указывайте его рабочую директорию на этот изолированный проект. Не направляйте очистку фикстур на активный проект разработчика.

```typescript
import type { Configuration } from '@xec-sh/ops';

const fixture: Configuration = {
  version: '1.0',
  tasks: { inspect: { command: 'printf fixture-ready' } },
};
```

### Мок-цели {#mock-targets}

Предпочитайте публичный мок-адаптер Core для тестов политик выполнения и реальные изолированные цели для проверки поведения транспорта. Мок не может подтвердить проверку ключей хоста SSH, удалённую отмену или сохранность реальных файлов.

### Перехват вывода {#output-capture}

Перехватывайте stdout/stderr дочернего процесса на границе CLI. Этот пример находит CLI, установленный в тестовом проекте, и выполняет только локальное выражение:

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

## Тестирование ошибок {#error-testing}

### Проверка условий ошибок {#testing-error-conditions}

Проверяйте как само отклонение (rejection), так и его причину. Для сбоев, которые намеренно возвращают `ExecutionResult`, проверяйте `exitCode`, `stderr` и `cause`. `.nothrow()` не означает, что команда завершилась успешно.

### Проверка кодов возврата {#exit-code-verification}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('retains a failed command status', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
  expect(result.ok).toBe(false);
});
```

## Тестирование флагов {#flag-testing}

### Проверка флагов команд {#testing-command-flags}

Проверяйте публичную команду с допустимыми, отсутствующими и некорректными аргументами. Убедитесь, что `--help` описывает зарегистрированные параметры. Для `--dry-run` проверяйте, что ожидаемый побочный эффект приложения не произошёл; одного только вывода плана недостаточно для доказательства холостого прогона.

## Тестирование производительности {#performance-testing}

### Проверка производительности команд {#testing-command-performance}

Измеряйте многократные запуски с помощью `performance.now()` в изолированном бенчмарке. Избегайте жёстких порогов настенного времени (wall-clock) в параллельно выполняемом наборе модульных тестов.

### Проверка потребления памяти {#memory-usage-testing}

Отслеживайте память при длительной нагрузке и дожидайтесь завершения очистки перед сравнением удержанных ресурсов. Единичная разница `process.memoryUsage()` не доказывает утечку памяти.

## Покрытие тестами {#test-coverage}

### Требования к покрытию {#coverage-requirements}

Покрывайте успешное выполнение, отклонённый ввод, сбой команды и отмену. Тестам транспорта также необходимы точный выбор цели, завершение потоков и очистка принадлежащих тесту ресурсов.

### Отчёты о покрытии {#coverage-reports}

```bash
npm install --save-dev @vitest/coverage-v8
npx vitest run --coverage
```

### Настройка покрытия {#coverage-configuration}

Используйте версию провайдера покрытия, совместимую с установленной у вас версией Vitest. Отделяйте покрытие модульных тестов от подтверждений реального поведения SSH, Docker или Kubernetes.

## Лучшие практики {#best-practices}

### Организация тестов {#test-organization}

Держите фикстуры изолированными в рамках тестового запуска и заставляйте всех владельцев процессов дожидаться завершения. Проверяйте стандартный публичный путь хотя бы один раз вместо вызова только внутреннего кода.

### Тестовые данные {#test-data}

Используйте синтетические учётные данные и небольшие фикстуры. Никогда не переиспользуйте рабочие базы данных, секреты или имена контейнеров в тесте с очисткой.

### Асинхронное тестирование {#async-testing}

Дожидайтесь каждого промиса операции и очистки (`await`). Подключайте обработку отклонений к потокам и длительным процессам немедленно, а не после завершения несвязанной операции.

## Распространённые паттерны тестирования {#common-testing-patterns}

### Параметризованные тесты {#parameterized-tests}

```typescript
import { expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

it.each(['fixture-one', 'fixture_two'])('accepts fixture %s', name => {
  expect(() => validateShellName(name, 'container')).not.toThrow();
});
```

### Снэпшот-тестирование {#snapshot-testing}

Снимайте снэпшоты со стабильных видимых пользователю планов или текста справки. Исключайте случайные идентификаторы, временные метки и секреты; важные поля статуса и цели проверяйте напрямую.

### Паттерны шпионов и моков {#spy-and-mock-patterns}

Восстанавливайте шпионы (spies) Vitest после каждого теста. Используйте моки для проверки границы интеграции, сохраняя при этом реальный тест CLI или транспорта для стоящего за ней поведения.

## Устранение неполадок {#troubleshooting}

### Частые проблемы {#common-issues}

- Не определены `describe` или `it`: импортируйте их из `vitest` в файле теста.
- Отсутствует фикстура: проверьте доступность Docker и причину пропуска у раннера.
- Зависание набора тестов: проверьте потоки, дочерние процессы и промисы очистки, для которых не выполнен `await`.
- Импорт `@xec-sh/testing` вне раннера: запускайте файл через Vitest.

### Стратегии отладки {#debug-strategies}

```bash
npx vitest run test/command.test.ts --reporter=verbose
```

## Связанные темы {#related-topics}

- [Создание команд](./creating-commands.md)
- [Структура команд](./command-structure.md)
- [Справочник CLI](../cli-reference.md)
