---
sidebar_position: 8
sidebar_label: "Конфигурация"
title: "Управление конфигурацией"
description: "Загрузка, валидация и интерполяция конфигурации .xec"
slug: "/ru/docs/ops/config"
locale: "ru"
canonicalId: "ops/config"
canonicalSha256: "66eab373b9a2425d"
---

# Управление конфигурацией {#configuration-management}

Полностью настраиваемая конфигурация из нескольких источников с поддержкой профилей, интерполяции переменных и разрешения секретов.

## Базовое использование {#basic-usage}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  projectRoot: process.cwd(),
});

const config = await manager.load();
console.log(config.targets);
console.log(config.tasks);
```

## Полная настройка {#full-customization}

Каждый аспект загрузки конфигурации можно настроить:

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

## Источники конфигурации (в порядке приоритета) {#config-sources-priority-order}

1. **Активный профиль** (например, `.myapp/environments/staging.yaml`)
2. **Переопределения из переменных окружения** (`MYAPP_*` или `XEC_*`)
3. **Файл, указанный в переменной окружения с префиксом `CONFIG`**
4. **Конфигурация проекта** (например, `.myapp/config.yaml`)
5. **Глобальная конфигурация** (например, `/etc/myapp/config.yaml`)
6. **Встроенные значения по умолчанию и значения, переданные вызывающим кодом**

Источники с более высоким приоритетом переопределяют источники с более низким. Вложенные объекты объединяются рекурсивно (deep merge). Поиск в проекте загружает первый найденный подходящий файл конфигурации, включая корневые имена файлов, если более ранний кандидат отсутствует.

## Интерполяция переменных {#variable-interpolation}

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

## Разрешение секретов {#secret-resolution}

```yaml
# config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      password: "${secrets.ssh_password}"   # Resolved from the configured provider
```

Реализованы провайдеры секретов `local`, `env` и `git`. Наличие имени провайдера в объединении типов (type union) не означает наличия реализации: Vault, AWS Secrets Manager и 1Password недоступны через этот менеджер. Не подменяйте отсутствующий секрет пустым значением. См. [хранилище секретов](./secrets.md).

Для проверок допуска используйте `strict: true` с явным параметром `configFilePath`. Нестрогий загрузчик в версии 0.13.0 может пропустить некорректный YAML и продолжить работу со значениями по умолчанию; см. [валидацию](../configuration/advanced/validation.md).

## Сохранение конфигурации {#saving-configuration}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({ projectRoot: process.cwd() });
await manager.load();
manager.set('vars.app_name', 'myapp');
await manager.save();
await manager.save('/custom/path/config.yaml');
```
