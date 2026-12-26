---
sidebar_position: 3
title: "Найкращі практики безпеки"
description: "Використання облікових даних Xec, меж команд і перевірених віддалених цілей"
slug: "/uk/docs/guides/advanced/security"
locale: "uk"
canonicalId: "guides/advanced/security"
canonicalSha256: "956bb70462a56e66"
---

# Найкращі практики безпеки {#security-best-practices}

## Проблема {#problem}

Автоматизація діє з правами облікового запису, під яким вона запускається. Прив'язуйте кожну
команду до призначеної цілі, перевіряйте вхідні дані застосунку й обмежуйте облікові дані лише
тією операцією, якій вони потрібні.

## Передумови {#prerequisites}

- Xec CLI та його публічні пакети
- Обліковий запис із правами, необхідними для операції
- Незалежно перевірені ідентичності SSH-хостів для віддалених цілей
- Постачальник облікових даних, налаштований для середовища

## Рішення {#solution}

### Діагностика команд {#command-diagnostics}

Xec маскує розпізнані форми облікових даних у помилках команд, захопленому виводі та
подіях. Реєструйте секрети часу виконання до того, як вони можуть з'явитися в команді чи
її виводі. Використовуйте наявний менеджер секретів для отримання значення.

```typescript
import { registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
const password = await secrets.getRequired('service-password');
if (!registerSecret(password)) throw new Error('Secret is too short to register');
```

Постачальник середовища за замовчуванням зчитує `SECRET_SERVICE_PASSWORD` для цього ключа.
Редагування в діагностиці охоплює зареєстроване значення. Обмежуйте доступ до пам'яті процесу,
змінних середовища та зовнішніх програм окремо.

### Крок 1: Безпечне керування обліковими даними {#step-1-secure-credential-management}

`SecretManager` надає спільний контракт постачальника. Реалізовані типи постачальників:
`env`, `local` та `git`. Налаштуйте один із них явно й дозвольте відсутності облікових даних
завершити виконання помилкою до початку операції. Постачальник середовища зберігає значення для
поточного процесу. Його джерелом може бути сховище секретів CI або схвалене оператором
середовище облікових даних.

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
const token = await secrets.getRequired('registry-token');
if (!registerSecret(token)) throw new Error('Registry token is too short to register');

await $.exec('docker', {
  args: ['login', 'registry.example.com', '--username', 'automation', '--password-stdin'],
  shell: false,
  stdin: token,
  timeout: '30s',
});
```

Тут токен потрапляє до Docker через стандартний ввід. Обмежте обліковий запис реєстру лише
потрібними йому репозиторіями та операціями. Локальне сховище та Git-сховище постачальників
мають власні вимоги до ключів і доступу. [Налаштування постачальника секретів](../../ops/secrets.md)

### Крок 2: Валідація та очищення вхідних даних {#step-2-input-validation-and-sanitization}

Обирайте команди з операцій, що належать застосунку. Передавайте вхідні дані як аргументи й
використовуйте роздільник параметрів виконуваного файлу, де це підтримується.
`shell: false` зберігає локальний вектор аргументів.

```typescript
import { $ } from '@xec-sh/core';

const branch = process.argv[2];
if (!branch || !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(branch)) {
  throw new Error('Provide a branch name');
}
await $.exec('git', { args: ['check-ref-format', '--branch', branch], shell: false });
await $.exec('git', { args: ['show', '--stat', '--end-of-options', branch], shell: false });
```

Для команд оболонки тегована інтерполяція екранує значення для цільової оболонки.
Скрипт володіє синтаксисом оболонки та назвою виконуваного файлу.

```typescript
import { $ } from '@xec-sh/core';

const fileName = process.argv[2];
if (!fileName) throw new Error('Provide a file name');
await $`ls -ld -- ${fileName}`;
```

Для доступу до файлів, обмеженого каталогом, розв'яжіть реальний шлях і перевірте входження.
Наступне читання вимагає, щоб каталог і його батьківські каталоги належали довіреному обліковому
запису, аби інший суб'єкт не міг підмінити шляхи після перевірки.

```typescript
import { realpath, readFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';

const root = await realpath('./reports');
const requested = process.argv[2];
if (!requested) throw new Error('Provide a report path');
const file = await realpath(resolve(root, requested));
const inside = relative(root, file);
if (!inside || isAbsolute(inside) || inside === '..' || inside.startsWith(`..${sep}`)) {
  throw new Error('Report must be inside the configured directory');
}
const content = await readFile(file, 'utf8');
console.log(content);
```

Тайм-аути команд і ліміти виводу обмежують споживання ресурсів. Вони діють у межах прав процесу.
Використовуйте ізоляцію ОС, політику контейнера або виділений обліковий запис під час запуску
недовірених програм.

### Крок 3: Безпечний SSH і віддалені з'єднання {#step-3-secure-ssh-and-remote-connections}

Використовуйте файл known-hosts, наповнений із незалежно перевіреної ідентичності. Суворий
режим Xec відхиляє невідомі або змінені ключі.

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $, dispose } from '@xec-sh/core';

const server = $.ssh({
  host: 'deploy.example.com',
  username: 'deploy',
  privateKeyPath: join(homedir(), '.ssh', 'deploy_ed25519'),
  knownHostsPath: join(homedir(), '.ssh', 'known_hosts'),
  hostKeyChecking: 'strict',
});

try {
  console.log(await server`id -un`.timeout('10s').text());
} finally {
  await dispose();
}
```

Зміна ключа хоста потребує перевірки через довірений канал керування сервером. `ssh-keyscan`
може зібрати ключ-кандидат, але прийняття його виводу без незалежної перевірки означало б
довіру до мережевого шляху, що перевіряється. Використовуйте виділений ключ розгортання та
обмежуйте привілеї віддаленого облікового запису.

### Крок 4: Безпечні файлові операції {#step-4-secure-file-operations}

Створюйте тимчасові облікові дані всередині приватного каталогу, використовуйте ексклюзивне
створення й очікуйте на очищення. Цей приклад записує синтетичні облікові дані лише у власний
новий каталог.

```typescript
import { chmod, mkdtemp, open, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = await mkdtemp(join(tmpdir(), 'xec-private-'));
try {
  await chmod(directory, 0o700);
  const file = await open(join(directory, 'credential.txt'), 'wx', 0o600);
  try {
    await file.writeFile('synthetic-example-credential', 'utf8');
    await file.sync();
  } finally {
    await file.close();
  }
} finally {
  await rm(directory, { recursive: true });
}
```

Показані права доступу стосуються файлових систем POSIX. На Windows налаштовуйте еквівалентні
списки ACL. Видалення файлу звільняє його запис у каталозі. Шифрування в стані спокою та
політики життєвого циклу ключів забезпечують захист копій, збережених у знімках, резервних
копіях і пристроях зберігання.

### Крок 5: Журнал аудиту та моніторинг {#step-5-audit-logging-and-monitoring}

Підпишіться на події рушія й записуйте невелику явну схему. Ядро маскує події команд.
Контекст, доданий застосунком, має містити ідентифікатори та результати, а не облікові дані
чи цілі середовища.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ defaultTimeout: '10s' });
engine.on('command:start', event => {
  console.log(JSON.stringify({
    event: 'command:start',
    at: event.timestamp,
    adapter: event.adapter,
    command: event.command,
  }));
});
engine.on('command:complete', event => {
  console.log(JSON.stringify({
    event: 'command:complete',
    at: event.timestamp,
    duration: event.duration,
    exitCode: event.exitCode,
  }));
});
engine.on('command:error', event => {
  console.error(JSON.stringify({ event: 'command:error', at: event.timestamp, error: event.error }));
});

try {
  await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
} finally {
  await engine.dispose();
}
```

Пересилайте ці записи до сервісу логування середовища та налаштуйте його зберігання, контроль
доступу й моніторинг доставки.

## Найкращі практики {#best-practices}

- Фіксуйте віддалену ціль, ідентичність хоста та артефакт розгортання.
- Зберігайте секретні значення у спільному постачальнику та потоці редагування.
- Надавайте автоматизації виділені облікові дані з мінімально необхідною областю дії.
- Використовуйте стандартний ввід для облікових даних, коли цільова програма це підтримує.
- Перевіряйте шляхи та назви операцій до того, як команда зможе змінити стан.
- Очікуйте завершення процесу й перевіряйте результуючий стан застосунку.

## Поширені помилки {#common-pitfalls}

Список заборонених команд залишає доступними альтернативний синтаксис і інші виконувані файли.
Визначайте дозволену операцію й перевіряйте її аргументи. Для довільного коду забезпечуйте
ізоляцію на межі ОС або контейнера.

Транспортний тайм-аут може залишити результат віддаленої мутації невідомим. Перевіряйте
довготривалий стан застосунку, перш ніж ухвалювати рішення про повторну спробу. [Обробка помилок](./error-handling.md)

## Усунення несправностей {#troubleshooting}

### Проблема: Помилки відмови в доступі {#issue-permission-denied-errors}

Перевірте цільовий обліковий запис і права доступу до файлів, перш ніж змінювати їх.

```bash
id
ls -ld ~/.ssh
ls -l ~/.ssh/deploy_ed25519
```

Для власного POSIX-ключа розгортання звичайні права — `0700` на `.ssh` і `0600` на приватний
ключ. Змінюйте права лише для потрібних файлів.

### Проблема: Помилка автентифікації SSH-ключем {#issue-ssh-key-authentication-failing}

Перевірте шлях до ключа, віддалене ім'я користувача та перевірений запис хоста. Використовуйте
той самий обліковий запис і ключ у політиці доступу сервера.

```bash
ssh-keygen -F deploy.example.com -f ~/.ssh/known_hosts
ssh -o StrictHostKeyChecking=yes -i ~/.ssh/deploy_ed25519 deploy@deploy.example.com id -un
```

### Проблема: Секрет не знайдено {#issue-secret-not-found}

Перевіряйте наявність секрету без виведення самого значення.

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
console.log(await secrets.has('registry-token') ? 'Credential configured' : 'Credential missing');
```

Цей постачальник використовує `SECRET_REGISTRY_TOKEN`. Перевірте конфігурацію постачальника,
якщо облікові дані зберігалися з іншим префіксом або в іншому постачальнику.

### Проблема: Журнал аудиту стає надто великим {#issue-audit-log-growing-too-large}

Налаштуйте ротацію та термін зберігання в колекторі логів. Перевірте доставку перед
видаленням локальних записів і зберігайте записи, необхідні для відновлення розгортання.

## Пов'язані посібники {#related-guides}

- [Постачальники секретів](../../ops/secrets.md)
- [Обробка помилок](./error-handling.md)
- [Керування серверами](../infrastructure/server-management.md)
