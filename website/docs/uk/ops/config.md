---
sidebar_position: 8
sidebar_label: "Конфігурація"
title: "Керування конфігурацією"
description: "Завантаження, валідація та інтерполяція конфігурації .xec"
slug: "/uk/docs/ops/config"
locale: "uk"
canonicalId: "ops/config"
canonicalSha256: "66eab373b9a2425d"
---

# Керування конфігурацією {#configuration-management}

Повністю налаштовувана багатоджерельна конфігурація з профілями, інтерполяцією змінних і розв'язанням секретів.

## Базове використання {#basic-usage}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  projectRoot: process.cwd(),
});

const config = await manager.load();
console.log(config.targets);
console.log(config.tasks);
```

## Повне налаштування {#full-customization}

Кожен аспект завантаження конфігурації можна налаштувати:

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  // Where to look
  projectRoot: '/my/project',
  globalHomeDir: '/etc/myapp',

  // Config directory and file names
  configDirName: '.myapp',                         // Default: '.xec'
  configFileNames: ['config.yaml', 'config.yml'], // Default: ['config.yaml', 'config.yml']
  rootConfigFileNames: ['myapp.yaml'],              // Default: ['xec.yaml', 'xec.yml']

  // Profiles
  profile: 'staging',
  profilesDirName: 'environments',                  // Default: 'profiles'

  // Storage paths
  secretsDir: '/var/secrets/myapp',
  moduleCacheDir: '/tmp/myapp-cache',

  // Additional config search paths
  extraConfigPaths: ['/etc/myapp/global.yaml'],

  // Custom defaults
  defaults: {
    version: '1.0',
    commands: { run: { defaultTimeout: '60s' } },
  },

  // Environment variable prefix
  envPrefix: 'MYAPP_',                              // Default: 'XEC_'

  // Secrets
  secretProvider: {
    type: 'env',
  },
});
```

## Джерела конфігурації (порядок пріоритету) {#config-sources-priority-order}

1. **Активний профіль** (наприклад, `.myapp/environments/staging.yaml`)
2. **Перевизначення зі змінних середовища** (`MYAPP_*` або `XEC_*`)
3. **Файл, обраний через префіксовану змінну середовища `CONFIG`**
4. **Конфігурація проєкту** (наприклад, `.myapp/config.yaml`)
5. **Глобальна конфігурація** (наприклад, `/etc/myapp/config.yaml`)
6. **Вбудовані та передані викликачем типові значення**

Джерела з вищим пріоритетом перевизначають джерела з нижчим. Вкладені об'єкти об'єднуються глибоким злиттям. Пошук у проєкті завантажує перший відповідний файл конфігурації, включно з кореневими назвами файлів, якщо ранішого кандидата не знайдено.

## Інтерполяція змінних {#variable-interpolation}

```yaml
# config.yaml
vars:
  app_name: myapp
  version: "1.0.0"

targets:
  hosts:
    production:
      host: "${env.PROD_HOST}"
      user: "${env.PROD_USER}"

tasks:
  deploy:
    command: "docker image inspect ${vars.app_name}:${vars.version}"
```

## Розв'язання секретів {#secret-resolution}

```yaml
# config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      password: "${secrets.ssh_password}"   # Resolved from the configured provider
```

Реалізовані провайдери секретів — `local`, `env` і `git`. Назва провайдера в об'єднанні типів не є реалізацією: Vault, AWS Secrets Manager та 1Password недоступні через цей менеджер. Не підмінюйте відсутній секрет порожнім значенням. Дивіться [зберігання секретів](./secrets.md).

Для перевірок допуску використовуйте `strict: true` із явно вказаним `configFilePath`. Несуворий завантажувач версії 0.13.0 може пропускати пошкоджений YAML і продовжувати роботу з типовими значеннями; дивіться [валідацію](../configuration/advanced/validation.md).

## Збереження конфігурації {#saving-configuration}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({ projectRoot: process.cwd() });
await manager.load();
manager.set('vars.app_name', 'myapp');
await manager.save();
await manager.save('/custom/path/config.yaml');
```
