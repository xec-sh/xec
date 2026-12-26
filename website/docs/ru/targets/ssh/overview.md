---
sidebar_position: 1
title: "Обзор цели SSH"
description: "Удалённое выполнение команд по SSH с пулингом соединений, sudo и туннелированием"
slug: "/ru/docs/targets/ssh/overview"
locale: "ru"
canonicalId: "targets/ssh/overview"
canonicalSha256: "cb68d800bb592637"
---

# Обзор цели SSH {#ssh-target-overview}

## Обзор {#overview}

Цели SSH выполняют команды на удалённых хостах через пул соединений Xec, проверку хоста, жизненный цикл команд, SFTP и API перенаправления портов. Опубликованный адаптер 0.13.0 делегирует соединения и время жизни протокола [библиотеке SSH](../../ssh/overview.md). Ошибку соединения до отправки команды можно повторить; потерянный ответ команды безопасно воспроизвести нельзя. См. [надёжность и владение SSH](./reliability.md).

```typescript
import { $ } from '@xec-sh/core';
import path from 'node:path';
import os from 'node:os';

// Shorthand: user@host[:port] — omitted user defaults to the local OS user
await $.ssh('deploy@web-1')`systemctl status nginx`;

// Object form — username is required here
await $.ssh({ host: 'web-1', username: 'deploy', privateKeyPath: path.join(os.homedir(), '.ssh/id_ed25519') })`uptime`;
```

## Конфигурация цели {#target-configuration}

Цели, заданные в `.xec/config.yaml`, разрешаются CLI (`xec on`, `xec in`, `$target` в скриптах) строго в эти поля — всё остальное в YAML цели не передаётся в соединение:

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

Пулинг соединений, sudo и параллелизм SFTP не являются настройками отдельной цели в YAML — это конфигурация адаптера уровня всего процесса. См. [Конфигурация соединения](./connection-config.md).

## Выполнение команд {#command-execution}

`$.ssh(target)` возвращает вызываемый контекст. Вызов с шаблонным литералом выполняет команду по SSH; вызывайте методы цепочкой до вызова команды для её настройки:

```typescript
const web = $.ssh('deploy@web-1');

await web`ls -la`;
await web.env({ NODE_ENV: 'production' })`npm run build`;
await web.cd('/app')`git pull`;
await web.timeout(60_000)`./long-script.sh`;

// sudo prepends `sudo` to the command — do not write `sudo` yourself
await web`sudo systemctl restart nginx`.nothrow(); // fails without NOPASSWD; see sudo-security.md
```

Каждый из этих методов возвращает новый контекст, поэтому они компонуются: `$.ssh(target).cd('/app').timeout('30s')`. Тайм-аут принимает миллисекунды или строку длительности.

Контексты целей разделяют тегированное выполнение команд и текучую настройку команд. Принимайте функцию команды, когда шагу нужно только выполнить команду:

```typescript
import type { CallableExecutionEngine } from '@xec-sh/core';

const restart = (target: CallableExecutionEngine['run'], service: string) =>
  target`systemctl restart ${service}`;

await restart($.ssh('deploy@web-1'), 'api');
await restart($.docker('api'), 'nginx');
```

Поверх этого контекст SSH добавляет то, что может предложить только SSH: `.tunnel()`, `.reverseTunnel()`, `.uploadFile()`, `.downloadFile()`, `.uploadDirectory()` и `.downloadDirectory()`. Они сохраняются после вызова `.with()`, поэтому настройка цели не лишает вас причины, по которой вы её выбрали.

### Потоковая передача {#streaming}

Объект, возвращаемый при вызове контекста, — это обычный `ProcessPromise`:

```typescript
await $.ssh('deploy@web-1')`tail -f /var/log/app.log`.stdout(process.stdout);

for await (const line of $.ssh('deploy@web-1')`cat large-file.txt`) {
  console.log(line);
}

// Pipe between two hosts
await $.ssh('deploy@host1')`cat data.csv`
  .pipe($.ssh('deploy@host2')`import-data`);
```

## Передача файлов {#file-transfer}

Операции SFTP являются методами контекста SSH, а не отдельным клиентом:

```typescript
const web = $.ssh('deploy@web-1');

await web.uploadFile('./dist/app.js', '/var/www/app.js');
await web.downloadFile('/var/log/app.log', './app.log');
await web.uploadDirectory('./dist', '/var/www/html');
await web.downloadDirectory('/var/log/app', './logs');
```

Передача директорий сохраняет пустые директории и включает скрытые файлы, если колбэк `validate` не исключает их. Символические ссылки и специальные файлы не обходятся и не копируются. SFTP можно отключить на уровне всего адаптера (`sftp: { enabled: false }`); см. [Конфигурация соединения](./connection-config.md).

## Sudo {#sudo}

```typescript
await $.ssh({
  host: 'web-1',
  username: 'deploy',
  sudo: { enabled: true, password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' }
})`apt-get update`;
```

Установка `sudo.enabled` оборачивает всю команду в `sudo` (или `sudo -u <user>`) — сама записываемая вами команда не должна начинаться с `sudo`. См. [Безопасная обработка пароля sudo](./sudo-security.md) для описания способов передачи пароля и их реальных свойств безопасности.

## Перенаправление портов {#port-forwarding}

```typescript
const tunnel = await $.ssh('deploy@bastion').tunnel({
  localPort: 5432,
  remoteHost: 'db.internal',
  remotePort: 5432,
});
// localhost:5432 now reaches db.internal:5432 through bastion
await tunnel.close();
```

Динамическое перенаправление (SOCKS) и цепочки jump-хостов не поддерживаются — см. [Туннелирование](./tunneling.md), чтобы узнать, что на самом деле делают два поддерживаемых типа туннелей.

## Обработка ошибок {#error-handling}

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

Каждая ошибка, выбрасываемая адаптером, наследуется от `ExecutionError`, который содержит стабильное поле `.kind` (`'connection-lost' | 'connection-refused' | 'timeout' | 'authentication' | 'host-key-mismatch' | 'command-failed' | ...`) и геттер `.recoverable` — ветвитесь по `.kind`, а не по `.message`, которое меняется между версиями. `error.code` — это фиксированная строка вроде `'CONNECTION_FAILED'`, а не errno ОС; системный errno (`ECONNREFUSED` и т.д.) находится в `error.originalError` у `ConnectionError`.

Команда, завершение которой нельзя подтвердить, падает с `kind: 'outcome-unknown'` и `recoverable: false`. Xec не повторяет её автоматически, в том числе через `.retry()`. Проверьте удалённый эффект перед явной повторной попыткой. Отмена и закрытие канала не доказывают завершение отсоединённых (detached) удалённых процессов.

## События {#events}

```typescript
$.on('ssh:connect', ({ host, port }) => console.log(`connected to ${host}:${port}`));
$.on('ssh:reconnect', ({ host, attempts }) => console.log(`reconnecting to ${host}, attempt ${attempts}`));
$.on('ssh:pool-metrics', ({ metrics }) => console.log(metrics));
```

Другие реальные события: `ssh:disconnect`, `ssh:execute`, `ssh:key-validated`, `ssh:pool-cleanup`, `ssh:tunnel-created`, `ssh:tunnel-closed`, а также независимые от адаптера `connection:open` / `connection:close`.

## Интерактивные терминалы {#interactive-terminals}

Используйте существующий класс `SSHClient` из `@xec-sh/ssh` для [интерактивных PTY-оболочек](./interactive-shell.md), независимо проверяемых отпечатков хоста (host pins), отменяемой установки соединения и ограниченных запросов оболочки.

## Связанная документация {#related-documentation}

- [Аутентификация](./authentication.md) — аутентификация по паролю и приватному ключу, проверка ключей хоста
- [Конфигурация соединения](./connection-config.md) — пулинг, тайм-ауты и настройки уровня адаптера
- [Туннелирование](./tunneling.md) — локальное и обратное перенаправление портов
- [Пакетные операции](./batch-operations.md) — запуск команд на нескольких хостах
- [Безопасная обработка пароля sudo](./sudo-security.md) — способы передачи пароля sudo
- [API адаптера SSH](../../core/execution-engine/adapters/ssh-adapter.md) — справочник API
