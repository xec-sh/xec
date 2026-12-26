---
sidebar_position: 9
sidebar_label: "Секрети"
title: "Керування секретами"
description: "Шифроване сховище секретів і API SecretManager"
slug: "/uk/docs/ops/secrets"
locale: "uk"
canonicalId: "ops/secrets"
canonicalSha256: "f8bbb6b5d9a98f8c"
---

# Керування секретами {#secret-management}

Шифроване сховище секретів із підтримкою кількох бекендів-провайдерів.

## Використання {#usage}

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

## Провайдери {#providers}

| Провайдер | Опис |
|----------|-------------|
| `local` | Шифроване файлове сховище (AES-256-GCM) |
| `env` | Змінні середовища |
| `dotenv` | Файл `.env` |
| `vault` | HashiCorp Vault |
| `aws-secrets` | AWS Secrets Manager |
| `1password` | 1Password |

## Конфігурація {#configuration}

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

## У файлах конфігурації {#in-config-files}

Посилайтеся на секрети в YAML-конфігурації:

```yaml
targets:
  production:
    type: ssh
    host: prod.example.com
    password: "${secret:ssh_password}"
```

Синтаксис `${secret:name}` розв'язується інтерполятором `VariableInterpolator` під час завантаження конфігурації.

## Шифрування {#encryption}

Провайдер `local` шифрує за допомогою **AES-256-GCM**, отримуючи ключ через **scrypt** із випадкової солі для кожного секрету. Файли записуються з правами лише для власника (`0600`) у каталог з правами лише для власника (`0700`).

### З чого складається ключ і від чого він захищає {#what-the-key-is-made-of-and-what-that-protects}

Типово матеріалом ключа є ідентифікатор машини — апаратний UUID у macOS або `/etc/machine-id` у Linux. Цього достатньо, щоб зробити збережений файл непридатним у будь-якому іншому місці: у резервній копії, синхронізованій теці, репозиторії, куди він ніколи не мав потрапити, чи на вкраденому диску.

Це **не** захист від того, хто вже може читати файл на цій машині. Ідентифікатор не є таємницею — `/etc/machine-id` відкритий для читання всім користувачам, — тож кожен, хто має шифротекст *і* локальний доступ, володіє обома половинами. Саме режим доступу до файлу зупиняє його, а шифрування слугує другим шаром захисту за ним.

Додайте парольну фразу (passphrase), коли ключ має залежати від того, чого машина не зберігає:

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({
  type: 'local',
  config: { dir: '/var/secrets/myapp', passphrase: process.env.XEC_SECRETS_PASSPHRASE },
});
```

Парольна фраза поєднується з ідентифікатором машини, тому для розшифрування потрібні обидва елементи. `changePassphrase()` повторно шифрує кожен секрет; метод записує або всі секрети, або жодного, тож неправильна парольна фраза посеред процесу не може залишити сховище розділеним між двома ключами.

Для секретів, що мають пережити втрату машини або використовуватися спільно кількома людьми, застосовуйте провайдер, створений саме для цього — `vault`, `aws-secrets` або `1password`.
