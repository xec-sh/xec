---
sidebar_position: 8
title: "Інтерактивні оболонки SSH"
description: "Використовуйте існуюче з'єднання Xec SSHClient для закріплених інтерактивних PTY зі скасуванням та обмеженими запитами оболонки."
slug: "/uk/docs/targets/ssh/interactive-shell"
locale: "uk"
canonicalId: "targets/ssh/interactive-shell"
canonicalSha256: "452cbfc9c8cd3203"
---

# Інтерактивні оболонки SSH {#interactive-ssh-shells}

Імпортуйте наявну реалізацію SSH безпосередньо під час побудови інтерактивного терміналу:

```typescript
import { SSHClient, sshHostFingerprint } from '@xec-sh/ssh';
```

Цей опублікований у 0.13.0 пакет володіє тим самим клієнтом і пулом, які використовує адаптер SSH у Core. Див. [посібник з бібліотеки](../../ssh/overview.md) щодо його публічних меж.

## Закріпіть хост перед надсиланням облікових даних {#pin-the-host-before-sending-credentials}

`SSHClient.probeHostKey({ host, port?, timeoutMs?, signal? })` отримує SHA256-відбиток ключа хоста без автентифікації. Отримане значення є недовіреним, доки його не буде звірено з незалежним джерелом. `sshHostFingerprint(rawPublicKey)` обчислює такий самий відбиток у форматі OpenSSH із бінарного публічного ключа; текстовий рядок ключа з authorized_keys спершу потрібно декодувати з base64.

Передайте попередньо перевірений відбиток у `connect`:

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

Перед використанням цього прикладу вимагайте наявності обох значень конфігурації. Без закріплення (pin) клієнт за замовчуванням застосовує сувору перевірку `known_hosts`. Не підставляйте результат `probeHostKey()` безпосередньо як довірений відбиток без незалежної перевірки.

Невідповідність закріпленого відбитка завершується помилкою `EHOSTKEY` ще до автентифікації. `expectedHostFingerprint` не можна поєднувати з користувацьким `hostVerifier`; він хешує сирий ключ. Застаріла опція `hostHash` відхиляється. Наявні користувачі адаптера можуть зберегти `hostKeyChecking` і `knownHostsPath`: політика довіри входить до ключа пулу та зберігається під час повторного підключення.

## Життєвий цикл та обробка байтів {#lifecycle-and-byte-handling}

`connect` приймає сигнал скасування (`AbortSignal`) для встановлення з'єднання. `requestShell` приймає власні `{ timeoutMs, signal }`; таймаут за замовчуванням становить 15 секунд. Таймаут, скасування або закрите з'єднання відхиляють запит, видаляють його слухачі та знищують канал, якщо він надійде із запізненням. Ці опції обмежують етап налаштування; сторона виклику володіє життєвим циклом уже відкритої оболонки.

`dispose()` запитує коректне роз'єднання та має односекундний резервний таймаут. `dispose(true)` негайно розриває з'єднання. Завжди викликайте `dispose`, коли власник виходить або втрачає авторизацію. Інтерактивні команди не можна автоматично повторювати після збою з'єднання.

Зберігайте виведення терміналу у вигляді байтів, доки воно не дійде до потокового декодера або емулятора терміналу. Використовуйте зворотний тиск (backpressure) каналу під час приймання введення. Застосунки, що відкривають цей API віддалено, також повинні реалізовувати авторизацію, сховище довіри до хостів, обмеження сесій на власника, обмеження виведення, таймаути роз'єднання та аудит. Термінальний сервіс Omnitron є одним із таких споживачів; ці завдання рівня керування не належать реалізації транспорту Xec.
