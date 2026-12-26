---
sidebar_position: 1
title: "Огляд цілі SSH"
description: "Віддалене виконання команд через SSH із пулом з'єднань, sudo та тунелюванням"
slug: "/uk/docs/targets/ssh/overview"
locale: "uk"
canonicalId: "targets/ssh/overview"
canonicalSha256: "cb68d800bb592637"
---

# Огляд цілі SSH {#ssh-target-overview}

## Огляд {#overview}

Цілі SSH виконують команди на віддалених хостах через пул з'єднань Xec, перевірку хоста, життєвий цикл команд, SFTP та API перенаправлення портів. Опублікований адаптер 0.13.0 делегує з'єднання та життєвий цикл протоколу [бібліотеці SSH](../../ssh/overview.md). Збій з'єднання перед відправленням можна повторити; втрачену відповідь команди неможливо безпечно відтворити повторно. Див. [надійність і володіння SSH](./reliability.md).

```typescript
import { $ } from '@xec-sh/core';
import path from 'node:path';
import os from 'node:os';

// Shorthand: user@host[:port] — omitted user defaults to the local OS user
await $.ssh('deploy@web-1')`systemctl status nginx`;

// Object form — username is required here
await $.ssh({ host: 'web-1', username: 'deploy', privateKeyPath: path.join(os.homedir(), '.ssh/id_ed25519') })`uptime`;
```

## Конфігурація цілі {#target-configuration}

Цілі, визначені у `.xec/config.yaml`, розв'язуються CLI (`xec on`, `xec in`, `$target` у скриптах) саме в ці поля — усе інше в YAML цілі не передається до з'єднання:

```yaml
# .xec/config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      port: 22                    # optional, default 22
      privateKey: ~/.ssh/id_ed25519
      passphrase: ${SSH_KEY_PASSPHRASE}
      hostKeyChecking: strict     # strict (default) | accept-new | off
      knownHostsPath: ~/.ssh/known_hosts
      env:
        NODE_ENV: production
```

```bash
xec on hosts.production "systemctl status nginx"
xec on "hosts.web-*" "uptime" --parallel
```

Пул з'єднань, sudo та конкурентність SFTP не є налаштуваннями YAML для окремої цілі — це конфігурація адаптера в межах усього процесу. Див. [Конфігурація з'єднання](./connection-config.md).

## Виконання команд {#command-execution}

`$.ssh(target)` повертає контекст, який можна викликати як функцію. Виклик із шаблонним літералом виконує команду через SSH; додавайте методи в ланцюжок перед викликом, щоб налаштувати команду:

```typescript
const web = $.ssh('deploy@web-1');

await web`ls -la`;
await web.env({ NODE_ENV: 'production' })`npm run build`;
await web.cd('/app')`git pull`;
await web.timeout(60_000)`./long-script.sh`;

// sudo prepends `sudo` to the command — do not write `sudo` yourself
await web`sudo systemctl restart nginx`.nothrow(); // fails without NOPASSWD; see sudo-security.md
```

Кожен із цих методів повертає новий контекст, тому вони легко комбінуються: `$.ssh(target).cd('/app').timeout('30s')`. Тайм-аут приймає мілісекунди або рядок тривалості.

Контексти цілей спільно використовують теговане виконання команд і плинно-ланцюжкову конфігурацію команд. Приймайте функцію команди, коли кроку потрібно лише виконати команду:

```typescript
import type { CallableExecutionEngine } from '@xec-sh/core';

const restart = (target: CallableExecutionEngine['run'], service: string) =>
  target`systemctl restart ${service}`;

await restart($.ssh('deploy@web-1'), 'api');
await restart($.docker('api'), 'nginx');
```

Крім того, SSH-контекст додає те, що може запропонувати лише SSH: `.tunnel()`, `.reverseTunnel()`, `.uploadFile()`, `.downloadFile()`, `.uploadDirectory()` та `.downloadDirectory()`. Вони зберігаються після `.with()`, тому налаштування цілі не позбавляє вас того, заради чого ви її обрали.

### Потокове передавання {#streaming}

Об'єкт, що повертається при виклику контексту, є звичайним `ProcessPromise`:

```typescript
await $.ssh('deploy@web-1')`tail -f /var/log/app.log`.stdout(process.stdout);

for await (const line of $.ssh('deploy@web-1')`cat large-file.txt`) {
  console.log(line);
}

// Pipe between two hosts
await $.ssh('deploy@host1')`cat data.csv`
  .pipe($.ssh('deploy@host2')`import-data`);
```

## Передавання файлів {#file-transfer}

Операції SFTP є методами контексту SSH, а не окремим клієнтом:

```typescript
const web = $.ssh('deploy@web-1');

await web.uploadFile('./dist/app.js', '/var/www/app.js');
await web.downloadFile('/var/log/app.log', './app.log');
await web.uploadDirectory('./dist', '/var/www/html');
await web.downloadDirectory('/var/log/app', './logs');
```

Передавання каталогів зберігає порожні каталоги та включає приховані файли, якщо зворотний виклик `validate` не виключає їх. Символічні посилання та спеціальні файли не обходяться й не копіюються. SFTP можна вимкнути на рівні всього адаптера (`sftp: { enabled: false }`); див. [Конфігурація з'єднання](./connection-config.md).

## Sudo {#sudo}

```typescript
await $.ssh({
  host: 'web-1',
  username: 'deploy',
  sudo: { enabled: true, password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' }
})`apt-get update`;
```

Встановлення `sudo.enabled` обгортає всю команду в `sudo` (або `sudo -u <user>`) — команда, яку ви пишете, сама не повинна починатися з `sudo`. Див. [Безпечна обробка пароля sudo](./sudo-security.md) щодо методів передавання пароля та їхніх реальних властивостей безпеки.

## Перенаправлення портів {#port-forwarding}

```typescript
const tunnel = await $.ssh('deploy@bastion').tunnel({
  localPort: 5432,
  remoteHost: 'db.internal',
  remotePort: 5432,
});
// localhost:5432 now reaches db.internal:5432 through bastion
await tunnel.close();
```

Динамічного перенаправлення (SOCKS) та ланцюжків через jump-хости немає — див. [Тунелювання](./tunneling.md), щоб дізнатися, що саме роблять два підтримувані типи тунелів.

## Обробка помилок {#error-handling}

```typescript
import { ConnectionError, TimeoutError, CommandError } from '@xec-sh/core';

try {
  await $.ssh('deploy@web-1')`command`;
} catch (error) {
  if (error instanceof ConnectionError) {
    console.error(`Could not reach ${error.host}:`, error.originalError.message);
  } else if (error instanceof TimeoutError) {
    console.error(`Timed out after ${error.timeout}ms`);
  } else if (error instanceof CommandError) {
    console.error(`Exit ${error.exitCode}:`, error.stderr);
  }
}
```

Кожна помилка, викинута адаптером, розширює `ExecutionError`, що містить стабільне поле `.kind` (`'connection-lost' | 'connection-refused' | 'timeout' | 'authentication' | 'host-key-mismatch' | 'command-failed' | ...`) та геттер `.recoverable` — розгалужуйте логіку за `.kind`, а не за `.message`, яке змінюється між версіями. `error.code` є фіксованим рядком на кшталт `'CONNECTION_FAILED'`, а не кодом errno ОС; значення errno (`ECONNREFUSED` тощо) міститься в `error.originalError` для `ConnectionError`.

Команда, завершення якої не вдається підтвердити, зазнає збою з `kind: 'outcome-unknown'` та `recoverable: false`. Xec не повторює її автоматично, зокрема через `.retry()`. Перевірте віддалений ефект перед явною повторною спробою. Скасування та закриття каналу не доводять завершення від'єднаних віддалених процесів.

## Події {#events}

```typescript
$.on('ssh:connect', ({ host, port }) => console.log(`connected to ${host}:${port}`));
$.on('ssh:reconnect', ({ host, attempts }) => console.log(`reconnecting to ${host}, attempt ${attempts}`));
$.on('ssh:pool-metrics', ({ metrics }) => console.log(metrics));
```

Інші реальні події: `ssh:disconnect`, `ssh:execute`, `ssh:key-validated`, `ssh:pool-cleanup`, `ssh:tunnel-created`, `ssh:tunnel-closed`, а також незалежні від адаптера `connection:open` / `connection:close`.

## Інтерактивні термінали {#interactive-terminals}

Використовуйте наявний клас `SSHClient` через `@xec-sh/ssh` для [інтерактивних PTY-оболонок](./interactive-shell.md), незалежно перевірених відбитків хоста (host pins), скасовуваного налаштування та обмежених запитів оболонки.

## Пов'язана документація {#related-documentation}

- [Автентифікація](./authentication.md) — автентифікація за паролем і приватним ключем, перевірка ключа хоста
- [Конфігурація з'єднання](./connection-config.md) — пул, тайм-аути та налаштування рівня адаптера
- [Тунелювання](./tunneling.md) — локальне та зворотне перенаправлення портів
- [Пакетні операції](./batch-operations.md) — виконання команд на кількох хостах одночасно
- [Безпечна обробка пароля sudo](./sudo-security.md) — способи передавання пароля sudo
- [SSH Adapter API](../../core/execution-engine/adapters/ssh-adapter.md) — довідник API
