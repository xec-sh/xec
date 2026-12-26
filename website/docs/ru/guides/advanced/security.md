---
sidebar_position: 3
title: "Рекомендации по безопасности"
description: "Использование учётных данных Xec, границ команд и проверенных удалённых целей"
slug: "/ru/docs/guides/advanced/security"
locale: "ru"
canonicalId: "guides/advanced/security"
canonicalSha256: "956bb70462a56e66"
---

# Рекомендации по безопасности {#security-best-practices}

## Проблема {#problem}

Средства автоматизации наследуют права учётной записи, от имени которой запущены. Привязывайте каждую команду к конкретной цели, проверяйте входные данные приложения и ограничивайте доступ к учётным данным только теми операциями, которым они действительно нужны.

## Предварительные требования {#prerequisites}

- Установленный Xec CLI и его публичные пакеты
- Учётная запись с правами, необходимыми для выполнения операции
- Независимо проверенные идентификаторы SSH-хостов для удалённых целей
- Настроенный для окружения провайдер учётных данных

## Решение {#solution}

### Диагностика команд {#command-diagnostics}

Xec маскирует распознанные форматы учётных данных в ошибках команд, перехваченном выводе и событиях. Регистрируйте секреты времени выполнения до того, как они смогут попасть в команду или её вывод. Используйте для получения значения встроенный менеджер секретов.

```typescript
import { registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
const password = await secrets.getRequired('service-password');
if (!registerSecret(password)) throw new Error('Secret is too short to register');
```

Провайдер окружения по умолчанию считывает переменную `SECRET_SERVICE_PASSWORD` для этого ключа. Редактирование (redaction) в диагностике распространяется на зарегистрированное значение. Доступ к памяти процесса, переменным окружения и внешним программам необходимо ограничивать отдельно.

### Шаг 1: Безопасное управление учётными данными {#step-1-secure-credential-management}

`SecretManager` предоставляет единый контракт провайдеров. Поддерживаются провайдеры типов `env`, `local` и `git`. Настройте провайдер явно и прерывайте операцию до запуска при отсутствии нужных учётных данных. Провайдер окружения хранит значения для текущего процесса; их источником может быть хранилище секретов CI или одобренное оператором окружение учётных данных.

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

Здесь токен передаётся в Docker через стандартный ввод (`stdin`). Ограничьте права учётной записи реестра только нужными репозиториями и операциями. Локальный и Git-провайдеры имеют собственные требования к ключам и доступу. [Настройка провайдеров секретов](../../ops/secrets.md)

### Шаг 2: Валидация и очистка входных данных {#step-2-input-validation-and-sanitization}

Выбирайте команды из перечня операций, контролируемого приложением. Передавайте данные в качестве аргументов и используйте разделитель опций (`--`) исполняемого файла там, где он поддерживается. Флаг `shell: false` сохраняет локальный вектор аргументов.

```typescript
import { $ } from '@xec-sh/core';

const branch = process.argv[2];
if (!branch || !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(branch)) {
  throw new Error('Provide a branch name');
}
await $.exec('git', { args: ['check-ref-format', '--branch', branch], shell: false });
await $.exec('git', { args: ['show', '--stat', '--end-of-options', branch], shell: false });
```

Для команд оболочки теговая интерполяция экранирует значения под целевую оболочку. При этом синтаксис оболочки и имя исполняемого файла задаёт сам скрипт.

```typescript
import { $ } from '@xec-sh/core';

const fileName = process.argv[2];
if (!fileName) throw new Error('Provide a file name');
await $`ls -ld -- ${fileName}`;
```

Чтобы ограничить доступ к файлам определённым каталогом, разрешите реальный путь и проверьте вложенность. Приведённый ниже код чтения требует, чтобы каталог и все его родительские каталоги принадлежали доверенной учётной записи — иначе злоумышленник сможет подменить пути уже после проверки.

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

Таймауты команд и лимиты вывода ограничивают потребление ресурсов, но действуют в рамках прав текущего процесса. Для запуска недоверенных программ используйте песочницу ОС, политики контейнеров или выделенную учётную запись.

### Шаг 3: Защита SSH и удалённых подключений {#step-3-secure-ssh-and-remote-connections}

Используйте файл `known_hosts`, заполненный на основе независимо проверенного идентификатора хоста. В строгом режиме Xec отклоняет неизвестные или изменившиеся ключи.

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

Смена ключа хоста требует проверки через доверенный канал управления сервером. Утилита `ssh-keyscan` позволяет собрать ключ-кандидат, однако принятие её вывода без независимой проверки фактически означает доверие проверяемому сетевому пути. Используйте отдельный ключ развёртывания и ограничивайте привилегии удалённой учётной записи.

### Шаг 4: Безопасные операции с файлами {#step-4-secure-file-operations}

Создавайте временные учётные данные в приватном каталоге с эксклюзивным созданием файла и обязательно дожидайтесь очистки. В этом примере синтетические учётные данные записываются только во вновь созданный собственный каталог.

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

Показанные права доступа применимы к файловым системам POSIX. В Windows настройте эквивалентные списки ACL. Удаление файла освобождает лишь запись в каталоге; от утечек через снимки (snapshots), резервные копии и носители защищают шифрование при хранении (at rest) и политики жизненного цикла ключей.

### Шаг 5: Журнал аудита и мониторинг {#step-5-audit-logging-and-monitoring}

Подпишитесь на события движка и записывайте компактную явную схему. Ядро маскирует события команд, а добавляемый приложением контекст должен содержать идентификаторы и исходы, а не учётные данные или дампы окружения.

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

Пересылайте эти записи в систему логирования вашего окружения и настройте сроки хранения, контроль доступа и мониторинг доставки.

## Лучшие практики {#best-practices}

- Закрепляйте удалённую цель, идентификатор хоста и артефакт развёртывания.
- Храните секретные значения в общем провайдере и пропускайте их через механизм маскирования.
- Выдавайте автоматизации выделенные учётные данные с минимально необходимым набором прав.
- Передавайте учётные данные через стандартный ввод, если целевая программа это поддерживает.
- Валидируйте пути и имена операций до того, как команда сможет изменить состояние.
- Дожидайтесь завершения процесса и проверяйте итоговое состояние приложения.

## Типичные ошибки {#common-pitfalls}

Чёрный список команд оставляет доступными альтернативный синтаксис и другие исполняемые файлы. Явно определяйте разрешённую операцию и проверяйте её аргументы. Для произвольного кода обеспечивайте изоляцию на границе ОС или контейнера.

Таймаут транспорта может оставить результат удалённой мутации неизвестным. Перед тем как принимать решение о повторе, проверьте долговечное состояние приложения. [Обработка ошибок](./error-handling.md)

## Устранение неполадок {#troubleshooting}

### Проблема: ошибки отказа в доступе (Permission Denied) {#issue-permission-denied-errors}

Перед изменением прав проверьте целевую учётную запись и текущие разрешения файлов.

```bash
id
ls -ld ~/.ssh
ls -l ~/.ssh/deploy_ed25519
```

Для принадлежащего вам ключа развёртывания в POSIX стандартными правами являются `0700` для каталога `.ssh` и `0600` для приватного ключа. Меняйте права только у целевых файлов.

### Проблема: сбой аутентификации по SSH-ключу {#issue-ssh-key-authentication-failing}

Проверьте путь к ключу, имя удалённого пользователя и подтверждённую запись хоста. Убедитесь, что те же учётная запись и ключ указаны в политике доступа на сервере.

```bash
ssh-keygen -F deploy.example.com -f ~/.ssh/known_hosts
ssh -o StrictHostKeyChecking=yes -i ~/.ssh/deploy_ed25519 deploy@deploy.example.com id -un
```

### Проблема: секрет не найден {#issue-secret-not-found}

Проверьте наличие секрета, не выводя его значение.

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
console.log(await secrets.has('registry-token') ? 'Credential configured' : 'Credential missing');
```

Этот провайдер использует переменную `SECRET_REGISTRY_TOKEN`. Если учётные данные сохранены с другим префиксом или в другом провайдере, проверьте конфигурацию провайдера.

### Проблема: журнал аудита слишком быстро растёт {#issue-audit-log-growing-too-large}

Настройте ротацию и сроки хранения в сборщике логов. Прежде чем удалять локальные записи, убедитесь, что они доставлены, и сохраняйте записи, необходимые для восстановления после сбоев развёртывания.

## Связанные руководства {#related-guides}

- [Провайдеры секретов](../../ops/secrets.md)
- [Обработка ошибок](./error-handling.md)
- [Управление серверами](../infrastructure/server-management.md)
