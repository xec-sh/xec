---
sidebar_position: 8
title: "Интерактивные оболочки SSH"
description: "Использование существующего подключения Xec SSHClient для закреплённых интерактивных PTY с отменой и ограниченными запросами оболочки."
slug: "/ru/docs/targets/ssh/interactive-shell"
locale: "ru"
canonicalId: "targets/ssh/interactive-shell"
canonicalSha256: "452cbfc9c8cd3203"
---

# Интерактивные оболочки SSH {#interactive-ssh-shells}

Импортируйте существующую реализацию SSH напрямую при создании интерактивного терминала:

```typescript
import { SSHClient, sshHostFingerprint } from '@xec-sh/ssh';
```

Этот опубликованный пакет версии 0.13.0 владеет тем же клиентом и пулом, что и адаптер SSH в Core. Границы его публичного API описаны в [руководстве по библиотеке](../../ssh/overview.md).

## Закрепление хоста перед отправкой учётных данных {#pin-the-host-before-sending-credentials}

`SSHClient.probeHostKey({ host, port?, timeoutMs?, signal? })` получает SHA256-отпечаток хоста без аутентификации. Наблюдаемое значение считается недоверенным до сравнения с независимым источником. `sshHostFingerprint(rawPublicKey)` вычисляет тот же отпечаток формата OpenSSH из бинарного открытого ключа; текстовую строку из `authorized_keys` необходимо предварительно декодировать из base64.

Передайте предварительно проверенный отпечаток в `connect`:

```typescript
import { SSHClient } from '@xec-sh/ssh';

const privateKey = process.env.SSH_PRIVATE_KEY;
const fingerprint = process.env.SSH_HOST_FINGERPRINT;
if (!privateKey || !fingerprint) throw new Error('Provide a private key and independently verified fingerprint');
const ssh = new SSHClient();
try {
  await ssh.connect({
    host: 'edge-1.example.com',
    username: 'operator',
    privateKey,
    expectedHostFingerprint: fingerprint,
    readyTimeout: 20_000,
    signal: AbortSignal.timeout(20_000),
  });
  const shell = await ssh.requestShell(
    { term: 'xterm-256color', cols: 100, rows: 30 },
    { timeoutMs: 15_000 },
  );
  shell.on('data', (bytes: Buffer) => process.stdout.write(bytes));
  shell.stderr.on('data', (bytes: Buffer) => process.stderr.write(bytes));
  shell.setWindow(40, 120, 0, 0); // rows, columns, pixel height, pixel width
  shell.write("printf 'connected\\n'\n");
  await new Promise<void>((resolve, reject) => {
    shell.once('close', () => resolve());
    shell.once('error', reject);
    shell.end('exit\n');
  });
} finally {
  ssh.dispose(true);
}
```

Перед использованием этого примера обеспечьте наличие обоих значений конфигурации. Без закрепления (pin) клиент по умолчанию использует строгую проверку `known_hosts`. Не присваивайте результат `probeHostKey()` напрямую доверенному отпечатку без независимой проверки.

Несовпадение отпечатка приводит к ошибке `EHOSTKEY` до начала аутентификации. `expectedHostFingerprint` нельзя комбинировать с пользовательским `hostVerifier`; он хэширует необработанный ключ. Устаревшая опция `hostHash` отклоняется. Существующие пользователи адаптера могут продолжать использовать `hostKeyChecking` и `knownHostsPath`: политика доверия участвует в ключе пула и сохраняется при переподключении.

## Жизненный цикл и работа с байтами {#lifecycle-and-byte-handling}

`connect` принимает сигнал отмены (`AbortSignal`) для этапа установки соединения. `requestShell` принимает собственный объект `{ timeoutMs, signal }`; его тайм-аут по умолчанию составляет 15 секунд. Тайм-аут, отмена или закрытое соединение отклоняют запрос, удаляют его слушатели и уничтожают канал, если он прибывает с опозданием. Эти опции ограничивают настройку; временем жизни уже установленной оболочки владеет вызывающий код.

`dispose()` запрашивает корректное отключение с резервным тайм-аутом в одну секунду. `dispose(true)` немедленно уничтожает соединение. Всегда вызывайте `dispose`, когда владелец завершает работу или теряет авторизацию. Интерактивные команды не должны автоматически повторяться после сбоя соединения.

Сохраняйте вывод терминала в виде байтов вплоть до потокового декодера или эмулятора терминала. Используйте противодавление (backpressure) канала при приёме ввода. Приложения, предоставляющие этот API удалённо, должны также реализовать авторизацию, хранение доверенных хостов, лимиты сессий на владельца, лимиты вывода, тайм-ауты отключения и аудит. Терминальный сервис Omnitron является одним из таких потребителей; подобные задачи плоскости управления (control-plane) не относятся к транспортной реализации Xec.
