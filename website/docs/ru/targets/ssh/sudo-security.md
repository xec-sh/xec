---
sidebar_position: 6
title: "Безопасная передача пароля sudo"
description: "Как SSH-адаптер передаёт пароли sudo и каковы реальные свойства безопасности каждого метода"
slug: "/ru/docs/targets/ssh/sudo-security"
locale: "ru"
canonicalId: "targets/ssh/sudo-security"
canonicalSha256: "d11210b407d06d3a"
---

# Безопасная передача пароля sudo {#secure-sudo-password-handling}

## Обзор {#overview}

Указание `sudo` для SSH-команды оборачивает в `sudo` (или `sudo -u <user>`) *всю* команду целиком — не пишите `sudo` в самой строке команды и не передавайте команду отдельным аргументом в `$.ssh()`: цель — это единственный аргумент, который принимает `$.ssh()`, а команда задаётся через шаблонный литерал.

```typescript
await $.ssh({
  host: 'server.example.com',
  username: 'user',
  sudo: {
    enabled: true,
    password: process.env['SUDO_PASSWORD'],
    passwordMethod: 'secure',
  },
})`apt-get update`;
```

`sudo` можно задать только при исходном вызове `$.ssh({...})` (объектная форма) — цепочечного метода `.sudo(...)`, который добавлял бы его позже по аналогии с `.env()` или `.timeout()`, не существует, а строковому сокращению (`$.ssh('user@host')`) некуда его передать.

## Методы передачи пароля {#password-methods}

`sudo.passwordMethod` определяет, как пароль попадает в `sudo` на удалённом хосте. Реальное поведение проверено по `packages/core/src/adapters/ssh/index.ts`:

### `'secure'` (рекомендуется) {#secure-recommended}

Записывает одноразовый скрипт askpass в `/tmp/.xec-askpass-<random>` на **удалённом** хосте через heredoc, устанавливает права `chmod 700`, запускает команду через `SUDO_ASKPASS=<path> sudo -A`, затем удаляет скрипт и сохраняет реальный код выхода команды — всё за один сетевой обмен (round trip). Пароль никогда не попадает в вывод `ps` или список процессов на удалённом хосте.

```typescript
await $.ssh({ host: 'server.example.com', username: 'deploy', sudo: { enabled: true, password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' } })`systemctl restart nginx`;
```

### `'stdin'` (по умолчанию, если задан пароль) {#stdin-default-when-a-password-is-set}

Передаёт пароль в `sudo -S` через конвейер с `printf`: `printf '%s\n' <password> | sudo -S sh -c '<command>'`. Адаптер выводит предупреждение `console.warn` с рекомендацией использовать `'secure'`. Пароль встраивается в удалённую команду оболочки. Для передачи пароля предпочтительнее использовать `secure`.

### `'echo'` {#echo}

В текущей реализации этот вариант выполняет точно такой же путь `printf ... | sudo -S`, как и `'stdin'` — между ними нет никакой поведенческой разницы. Он оставлен только как допустимое значение для обратной совместимости; используйте `'stdin'` или, ещё лучше, `'secure'`.

### `'askpass'` {#askpass}

Использует тот же приватный скрипт askpass со случайным именем и механизм очистки, что и `'secure'`.

### Без указания `password` {#no-password-set}

Если `sudo.enabled` равно `true`, но `password` не задан, команда выполняется просто как `sudo sh -c '<command>'` без какой-либо передачи пароля. Это сработает только в том случае, если у учётной записи на целевом хосте настроены права `NOPASSWD` для sudo, поскольку в канале SSH exec нет интерактивного терминала, на котором `sudo` мог бы запросить пароль.

## Запуск от имени конкретного пользователя {#running-as-a-specific-user}

```typescript
await $.ssh({
  host: 'db.example.com', username: 'deploy',
  sudo: { enabled: true, user: 'postgres', password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' },
})`psql --version`;
```

формирует команду `sudo -u postgres sh -c '<command>'`. Имя пользователя проверяется по шаблону `[A-Za-z0-9._][A-Za-z0-9._-]*` (максимум 32 символа) до того, как оно попадёт в удалённую командную строку — значение вроде `root; rm -rf /` будет сразу отклонено, а не экранировано с тихим сбоем.

## Настройка значения по умолчанию для всех команд {#setting-a-default-for-every-command}

Чтобы не повторять `sudo` при каждом вызове, настройте его один раз на уровне адаптера, а не для каждой команды:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    ssh: {
      sudo: { enabled: false, method: 'secure-askpass' }, // per-command sudo.enabled still overrides this
    },
  },
});
```

На этом уровне конфигурации адаптера поле называется `method` (а не `passwordMethod`), и оно дополнительно принимает `'secure-askpass'` как псевдоним для `'secure'` — оба варианта используют описанный выше путь выполнения. В типе `sudo.passwordMethod` для отдельной команды открыто только значение `'secure'`.

## `SecurePasswordHandler` {#securepasswordhandler}

`SecurePasswordHandler` (`packages/core/src/adapters/ssh/secure-password.ts`) — это универсальный держатель учётных данных в памяти: он шифрует переданные значения алгоритмом AES-256-GCM, умеет записывать *локальный* скрипт askpass и обнуляет свои буферы в `dispose()`. **Не он** формирует удалённый скрипт askpass для метода `'secure'` SSH sudo, описанного выше — тот метод создаёт скрипт непосредственно на удалённом хосте через heredoc оболочки. Поле `sudo.secureHandler` принимает экземпляр `SecurePasswordHandler` для совместимости на будущее, но его передача сейчас не влияет на поведение sudo по SSH.

Его реальный работающий API:

```typescript
import { SecurePasswordHandler } from '@xec-sh/core';

const handler = new SecurePasswordHandler();
handler.storePassword('id', 'secret');
const value = handler.retrievePassword('id'); // 'secret'
await handler.cleanup(); // wipes memory and any local temp files it created
```

Также доступны: статический метод `SecurePasswordHandler.maskPassword(command, password)` для очистки строки от пароля перед логированием и статические вспомогательные функции `generatePassword(length?)` / `validatePassword(password)`. Методов `getPassword(service)`, `promptPassword()` или интеграции со связкой ключей нет — класс не считывает данные из интерактивной сессии и не запрашивает их у пользователя.

## Соображения безопасности {#security-considerations}

1. Видимость в списке процессов: `'stdin'`/`'echo'` на короткое время раскрывают пароль всем, кто может читать таблицу процессов удалённого хоста во время работы конвейера; `'secure'` этого не делает.
2. История оболочки: ни один из этих методов не записывает пароль в файл истории удалённой оболочки, поскольку он передаётся через конвейер или считывается из скрипта, а не вводится как аргумент команды.
3. Очистка: `'secure'` удаляет свой временный скрипт безусловно, в том числе при ошибке обёрнутой команды.
4. Для полностью автоматизированных сценариев предпочтительнее использовать SSH-ключи и записи `NOPASSWD` в sudoers, чтобы вообще не передавать пароль sudo.

## Устранение неполадок {#troubleshooting}

- **"sudo: no askpass program specified"** — убедитесь, что удалённая учётная запись может создавать и выполнять собственный временный скрипт askpass.
- **Команда как будто завершается успешно, но ничего не делает** — проверьте, не начинается ли сама команда с `sudo`; оборачивание уже начинающейся с `sudo` команды запускает `sudo sh -c 'sudo …'`, что обычно всё равно срабатывает, но не соответствует задуманному и удваивает путь запроса пароля.
- **Интерактивно через `ssh` работает, а через Xec падает** — команды sudo здесь выполняются по неинтерактивному каналу exec; всё, что зависит от TTY (интерактивный запрос пароля, политики `sudo`, требующие TTY), требует `passwordMethod: 'secure'` или записи `NOPASSWD`, а не простого пароля.

## См. также {#see-also}

- [Обзор SSH](./overview.md) — поле `sudo` в контексте
- [Аутентификация](./authentication.md) — учётные данные уровня соединения (отдельная задача, не связанная с паролем sudo)
- [Конфигурация подключения](./connection-config.md) — настройка на уровне всего адаптера через `configure()`
