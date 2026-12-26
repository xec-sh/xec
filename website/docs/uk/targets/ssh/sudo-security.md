---
sidebar_position: 6
title: "Безпечна передача пароля sudo"
description: "Як SSH-адаптер передає паролі sudo та які реальні властивості безпеки має кожен метод"
slug: "/uk/docs/targets/ssh/sudo-security"
locale: "uk"
canonicalId: "targets/ssh/sudo-security"
canonicalSha256: "d11210b407d06d3a"
---

# Безпечна передача пароля sudo {#secure-sudo-password-handling}

## Огляд {#overview}

Встановлення `sudo` для SSH-команди обгортає *всю* команду в `sudo` (або `sudo -u <user>`) — не пишіть `sudo` в рядку команди самостійно й не передавайте команду як окремий аргумент у `$.ssh()`: цільове середовище є єдиним аргументом, який приймає `$.ssh()`, а сама команда надходить із тегованого шаблонного рядка.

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

`sudo` можна задати лише під час початкового виклику `$.ssh({...})` (об'єктна форма) — немає методу ланцюжка `.sudo(...)`, щоб додати його згодом так, як працюють `.env()` або `.timeout()`, а скорочений рядковий запис (`$.ssh('user@host')`) не має місця для цього параметра.

## Методи передачі пароля {#password-methods}

`sudo.passwordMethod` визначає, як пароль потрапляє до `sudo` на віддаленому вузлі. Реальна поведінка, перевірена за `packages/core/src/adapters/ssh/index.ts`:

### `'secure'` (рекомендовано) {#secure-recommended}

Записує одноразовий askpass-скрипт до `/tmp/.xec-askpass-<random>` на **віддаленому** вузлі через heredoc, встановлює права `chmod 700`, виконує команду через `SUDO_ASKPASS=<path> sudo -A`, після чого видаляє скрипт і зберігає реальний код завершення команди — усе за один мережевий цикл. Пароль ніколи не з'являється у виводі `ps`/списку процесів на віддаленому вузлі.

```typescript
await $.ssh({ host: 'server.example.com', username: 'deploy', sudo: { enabled: true, password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' } })`systemctl restart nginx`;
```

### `'stdin'` (за замовчуванням, коли задано пароль) {#stdin-default-when-a-password-is-set}

Передає пароль у `sudo -S` через конвеєр за допомогою `printf`: `printf '%s\n' <password> | sudo -S sh -c '<command>'`. Адаптер виводить `console.warn`, рекомендуючи натомість `'secure'`. Пароль вбудовується у віддалену команду оболонки. Віддавайте перевагу `secure` для передачі пароля.

### `'echo'` {#echo}

У поточній реалізації виконує точно такий самий шлях `printf ... | sudo -S`, як і `'stdin'` — між ними немає жодної поведінкової різниці. Значення існує лише для зворотної сумісності; використовуйте `'stdin'` або, що краще, `'secure'`.

### `'askpass'` {#askpass}

Використовує той самий приватний скрипт askpass із випадковою назвою та тим самим очищенням, що й `'secure'`.

### Без встановленого `password` {#no-password-set}

Якщо `sudo.enabled` має значення `true`, але `password` не передано, команда запускається як звичайна `sudo sh -c '<command>'` без жодної передачі пароля. Це спрацює лише тоді, коли обліковий запис має права `NOPASSWD` для sudo на цільовому вузлі, оскільки на каналі виконання SSH немає інтерактивного термінала, де `sudo` міг би запитати пароль.

## Запуск від імені конкретного користувача {#running-as-a-specific-user}

```typescript
await $.ssh({
  host: 'db.example.com', username: 'deploy',
  sudo: { enabled: true, user: 'postgres', password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' },
})`psql --version`;
```

формує `sudo -u postgres sh -c '<command>'`. Ім'я користувача перевіряється за регулярним виразом `[A-Za-z0-9._][A-Za-z0-9._-]*` (максимум 32 символи) до того, як потрапить у віддалений командний рядок — значення на кшталт `root; rm -rf /` відхиляється одразу, а не екранується з мовчазним збоєм.

## Значення за замовчуванням для кожної команди {#setting-a-default-for-every-command}

Щоб не повторювати `sudo` під час кожного виклику, налаштуйте його один раз на рівні адаптера замість кожної команди:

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

На цьому рівні конфігурації адаптера поле називається `method` (а не `passwordMethod`), і воно додатково приймає `'secure-askpass'` як псевдонім для `'secure'` — обидва варіанти проходять описаним вище шляхом виконання. Покомандний тип `sudo.passwordMethod` відкриває лише `'secure'`.

## `SecurePasswordHandler` {#securepasswordhandler}

`SecurePasswordHandler` (`packages/core/src/adapters/ssh/secure-password.ts`) — це універсальний тримач облікових даних у пам'яті: він шифрує передані йому значення за допомогою AES-256-GCM, може створювати *локальний* скрипт askpass і зануляє свої буфери в `dispose()`. Це **не** той механізм, який формує віддалений скрипт askpass для описаного вище методу SSH sudo `'secure'` — цей метод створює скрипт безпосередньо на віддаленому вузлі через heredoc оболонки. `sudo.secureHandler` приймає екземпляр `SecurePasswordHandler` для сумісності на майбутнє, але його передача наразі не впливає на поведінку SSH sudo.

Його реальний робочий API:

```typescript
import { SecurePasswordHandler } from '@xec-sh/core';

const handler = new SecurePasswordHandler();
handler.storePassword('id', 'secret');
const value = handler.retrievePassword('id'); // 'secret'
await handler.cleanup(); // wipes memory and any local temp files it created
```

Також доступні статичний метод `SecurePasswordHandler.maskPassword(command, password)` для очищення рядка від пароля перед журналюванням і статичні допоміжні методи `generatePassword(length?)` / `validatePassword(password)`. Методів `getPassword(service)`, `promptPassword()` чи інтеграції зі зв'язкою ключів немає — клас не зчитує дані з інтерактивної сесії та не запитує пароль у користувача.

## Міркування безпеки {#security-considerations}

1. Видимість у списку процесів: `'stdin'`/`'echo'` на короткий час роблять пароль видимим для будь-кого, хто може читати таблицю віддалених процесів під час роботи конвеєра; `'secure'` — ні.
2. Історія оболонки: жоден із цих методів не записує пароль до файлу історії віддаленої оболонки, оскільки він передається через конвеєр або зчитується зі скрипту, а не вводиться як аргумент команди.
3. Очищення: `'secure'` безумовно видаляє свій тимчасовий скрипт, зокрема й тоді, коли обгорнута команда завершується з помилкою.
4. Для повністю автоматизованих сценаріїв віддавайте перевагу SSH-ключам у поєднанні із записами `NOPASSWD` у sudoers замість передачі пароля sudo взагалі.

## Усунення несправностей {#troubleshooting}

- **"sudo: no askpass program specified"** — перевірте, чи може віддалений обліковий запис створювати й виконувати свій приватний тимчасовий скрипт askpass.
- **Команда наче виконується успішно, але нічого не робить** — перевірте, чи не починається сама команда із `sudo`; обгортання команди, яка вже має префікс `sudo`, запускає `sudo sh -c 'sudo …'`, що зазвичай усе одно працює, але не відповідає задуму й подвоює шлях запиту пароля.
- **Працює інтерактивно через `ssh`, але не працює через Xec** — команди sudo тут виконуються через неінтерактивний канал exec; усе, що покладається на TTY (інтерактивний запит пароля, політики `sudo`, які вимагають термінала), потребує `passwordMethod: 'secure'` або запису `NOPASSWD`, а не звичайного пароля.

## Див. також {#see-also}

- [Огляд SSH](./overview.md) - поле `sudo` в контексті
- [Автентифікація](./authentication.md) - облікові дані рівня з'єднання (інше завдання, відмінне від пароля sudo)
- [Конфігурація з'єднань](./connection-config.md) - конфігурація на рівні всього адаптера через `configure()`
