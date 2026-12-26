---
sidebar_position: 9
sidebar_label: "Секреты"
title: "Управление секретами"
description: "Зашифрованное хранилище секретов и API SecretManager"
slug: "/ru/docs/ops/secrets"
locale: "ru"
canonicalId: "ops/secrets"
canonicalSha256: "f8bbb6b5d9a98f8c"
---

# Управление секретами {#secret-management}

Зашифрованное хранилище секретов с поддержкой нескольких бэкендов-провайдеров.

## Использование {#usage}

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({
  type: 'local',
  config: { dir: '/path/to/secrets' },
});

// Store a secret
await secrets.set('db_password', 'my-secret-value');

// Retrieve a secret
const password = await secrets.get('db_password');

// Delete a secret
await secrets.delete('db_password');
```

## Провайдеры {#providers}

| Провайдер | Описание |
|----------|-------------|
| `local` | Зашифрованное файловое хранилище (AES-256-GCM) |
| `env` | Переменные окружения |
| `dotenv` | Файл `.env` |
| `vault` | HashiCorp Vault |
| `aws-secrets` | AWS Secrets Manager |
| `1password` | 1Password |

## Конфигурация {#configuration}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const config = new ConfigurationManager({
  secretProvider: {
    type: 'local',
    config: { dir: '/var/secrets/myapp' },
  },
  secretsDir: '/var/secrets/myapp',
});
```

## В файлах конфигурации {#in-config-files}

Ссылайтесь на секреты в YAML-конфигурации:

```yaml
targets:
  production:
    type: ssh
    host: prod.example.com
    password: "${secret:ssh_password}"
```

Синтаксис `${secret:name}` разрешается классом `VariableInterpolator` при загрузке конфигурации.

## Шифрование {#encryption}

Провайдер `local` шифрует данные с помощью **AES-256-GCM**, выводя ключ через
**scrypt** со случайной солью для каждого секрета. Файлы записываются с правами
только для владельца (`0600`) в каталог с правами только для владельца (`0700`).

### Из чего состоит ключ и от чего он защищает {#what-the-key-is-made-of-and-what-that-protects}

По умолчанию материалом ключа служит идентификатор машины — аппаратный UUID
в macOS и `/etc/machine-id` в Linux. Этого достаточно, чтобы сохранённый файл
оказался бесполезен в любом другом месте: в резервной копии, синхронизируемой
папке, репозитории, куда он не должен был попасть, или на украденном диске.

Это **не** защита от злоумышленника, который уже может читать файлы на этой же
машине. Идентификатор не является секретом — файл `/etc/machine-id` открыт для
чтения всем пользователям — поэтому любой, у кого есть зашифрованный текст *и*
локальный доступ, владеет обеими половинами. Останавливают его права доступа к
файлу, а шифрование служит вторым рубежом за ними.

Добавьте парольную фразу, если нужно, чтобы ключ зависел от данных, которых
нет на самой машине:

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({
  type: 'local',
  config: { dir: '/var/secrets/myapp', passphrase: process.env.XEC_SECRETS_PASSPHRASE },
});
```

Парольная фраза комбинируется с идентификатором машины, поэтому для расшифровки
нужны оба компонента. Метод `changePassphrase()` перешифровывает каждый секрет;
он записывает либо все секреты, либо ни одного, поэтому неверная парольная
фраза в середине процесса не оставит хранилище разделённым между двумя ключами.

Для секретов, которые должны пережить потерю машины или использоваться
несколькими людьми, выберите предназначенный для этого провайдер — `vault`,
`aws-secrets` или `1password`.
