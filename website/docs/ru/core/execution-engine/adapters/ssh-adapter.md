---
title: "SSH-адаптер"
description: "SSH API в Xec, правила владения ресурсами и ссылки на подробные руководства по использованию."
slug: "/ru/docs/core/execution-engine/adapters/ssh-adapter"
locale: "ru"
canonicalId: "core/execution-engine/adapters/ssh-adapter"
canonicalSha256: "ca5af09f43ea8d07"
---

# SSH-адаптер {#ssh-adapter}

Используйте SSH-цель для выполнения команд, передачи файлов и туннелей. Адаптер отвечает за формирование команд, доставку вывода и результаты выполнения; пакет `@xec-sh/ssh` отвечает за доверие хостам, пулы соединений и время жизни каналов. Опубликованная граница версии 0.13.0 удаляет дублирующие низкоуровневые механизмы из Core.

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'app.example.com', username: 'deploy', hostKeyChecking: 'strict' });
await remote.cd('/srv/app').timeout('30s')`./check-health`;
await remote.uploadDirectory('./dist', '/srv/app/candidate', { concurrency: 4 });
await remote.downloadDirectory('/srv/app/reports', './reports', { operationTimeoutMs: 30_000 });
```

| API | Зона ответственности и результат |
| --- | --- |
| `$.ssh(target)` | Вызываемый контекст цели; методы настройки сохраняют цель и вспомогательные методы SSH. |
| `uploadFile`, `downloadFile` | Передача по SFTP с поддержкой отмены, ограничениями неактивности и удержанием аренды соединения в пуле. |
| `uploadDirectory`, `downloadDirectory` | Ограниченное по параллелизму копирование, включая скрытые файлы и пустые каталоги; отклоняет незавершённую передачу. |
| `tunnel`, `reverseTunnel` | Явная цель, подтверждение закрытия, промис `closed` и удержание аренды соединения. |
| `SSHClient` из `@xec-sh/ssh` | Расширенный клиент для работы с каналами, SFTP, пользовательской аутентификацией, подсистемами и перенаправлением портов. |
| `SSHAgent`, `SSHChannel`, `SFTPClient` | Публичные контракты Xec; не требуют дополнительной зависимости типов транспорта. |

Прерванная команда может иметь неизвестный исход. Xec сообщает об этом состоянии и не повторяет команду автоматически. Прерванная передача может оставить частично записанный файл на приёмнике. Перед проектированием логики восстановления ознакомьтесь с разделом [Надёжность и владение ресурсами](../../../targets/ssh/reliability.md).

- [Обзор цели](../../../targets/ssh/overview.md): команды, файловые операции и события.
- [Настройка соединений](../../../targets/ssh/connection-config.md): время жизни в пуле и таймауты.
- [Аутентификация](../../../targets/ssh/authentication.md): ключи, агенты и проверка хостов.
- [Интерактивные оболочки](../../../targets/ssh/interactive-shell.md): PTY, изменение размера и отмена.
- [Туннели](../../../targets/ssh/tunneling.md): локальное и обратное перенаправление портов.
- [Пакетные операции](../../../targets/ssh/batch-operations.md): множественные цели и параллелизм.
- [Безопасность sudo](../../../targets/ssh/sudo-security.md): повышение привилегий и передача учётных данных.
