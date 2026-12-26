---
title: "SSH-адаптер"
description: "API SSH у Xec, правила володіння ресурсами та посилання на повні посібники з використання."
slug: "/uk/docs/core/execution-engine/adapters/ssh-adapter"
locale: "uk"
canonicalId: "core/execution-engine/adapters/ssh-adapter"
canonicalSha256: "ca5af09f43ea8d07"
---

# SSH-адаптер {#ssh-adapter}

Використовуйте цільове середовище SSH для виконання команд, передавання файлів і тунелів. Адаптер відповідає за формування команд, доставку виводу та результати виконання; `@xec-sh/ssh` відповідає за довіру до хостів, пул з'єднань і життєвий цикл каналів. Опубліковані межі версії 0.13.0 вилучають дубльовані низькорівневі механізми з Core.

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'app.example.com', username: 'deploy', hostKeyChecking: 'strict' });
await remote.cd('/srv/app').timeout('30s')`./check-health`;
await remote.uploadDirectory('./dist', '/srv/app/candidate', { concurrency: 4 });
await remote.downloadDirectory('/srv/app/reports', './reports', { operationTimeoutMs: 30_000 });
```

| API | Володіння та результат |
| --- | --- |
| `$.ssh(target)` | Викликуваний контекст цільового середовища; методи конфігурації зберігають цільове середовище та SSH-помічники. |
| `uploadFile`, `downloadFile` | Передавання через SFTP зі скасуванням, обмеженням неактивності та утриманням оренди з пулу. |
| `uploadDirectory`, `downloadDirectory` | Обмежене паралельне копіювання, включно з прихованими файлами та порожніми каталогами; відхиляють неповне передавання. |
| `tunnel`, `reverseTunnel` | Явне цільове середовище, підтвердження закриття, проміс `closed` та утримувана оренда з'єднання. |
| `SSHClient` з `@xec-sh/ssh` | Розширений клієнт для каналів, SFTP, власної автентифікації, підсистем і переадресації. |
| `SSHAgent`, `SSHChannel`, `SFTPClient` | Публічні контракти Xec; без додаткової залежності від транспортних типів. |

Перервана команда може мати невідомий результат. Xec повідомляє про такий стан і не повторює її автоматично. Передавання файлів може залишити частково записане призначення. Ознайомтеся з розділом [Надійність та володіння](../../../targets/ssh/reliability.md), перш ніж проєктувати логіку відновлення.

- [Огляд цільового середовища](../../../targets/ssh/overview.md): команди, файлові операції та події.
- [Налаштування з'єднання](../../../targets/ssh/connection-config.md): тривалість життя пулу та таймаути.
- [Автентифікація](../../../targets/ssh/authentication.md): ключі, агенти та перевірка хостів.
- [Інтерактивні оболонки](../../../targets/ssh/interactive-shell.md): PTY, зміна розміру та скасування.
- [Тунелі](../../../targets/ssh/tunneling.md): локальна та зворотна переадресація.
- [Пакетні операції](../../../targets/ssh/batch-operations.md): кілька цільових середовищ і паралелізм.
- [Безпека sudo](../../../targets/ssh/sudo-security.md): підвищення привілеїв і передавання облікових даних.
