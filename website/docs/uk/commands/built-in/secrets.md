---
title: "Команда secrets"
description: "Безпечне керування секретами з інтерфейсу командного рядка (CLI)"
slug: "/uk/docs/commands/built-in/secrets"
locale: "uk"
canonicalId: "commands/built-in/secrets"
canonicalSha256: "4e70e4c993dbedab"
---

# secrets {#secrets}

Безпечне керування секретами та конфіденційними даними конфігурації.

## Синтаксис {#synopsis}

```bash
xec secrets [subcommand] [args...] [options]
xec secret [subcommand] [args...] [options]  # Alias
xec s [subcommand] [args...] [options]       # Short alias
```

## Опис {#description}

Команда `secrets` забезпечує безпечне зберігання та керування конфіденційними даними, як-от паролями, API-ключами, токенами й сертифікатами. Секрети зберігаються в зашифрованому вигляді, і на них можна посилатися у файлах конфігурації та скриптах.

## Підкоманди {#subcommands}

### set {#set}

Задати значення секрету. У терміналі значення запитується через масковане поле вводу; якщо stdin передано через канал (pipe), вхідні дані зі stdin стають значенням секрету (за винятком одного кінцевого символу нового рядка).

```bash
xec secrets set <key> [options]
```

**Параметри:**
- `--value <value>` - Значення секрету. Видиме у списку процесів під час виконання команди — краще використовувати інтерактивний запит або stdin.

**Приклади:**
```bash
# Interactive mode (recommended - secure prompt)
xec secrets set DATABASE_PASSWORD

# Piped stdin (recommended for scripts and CI)
printf '%s' "$DB_PASS" | xec secrets set DATABASE_PASSWORD
xec secrets set JWT_PRIVATE_KEY < private.key

# --value works, but the value is visible in `ps` and shell history
xec secrets set API_KEY --value "sk-1234567890abcdef"
```

### get {#get}

Отримати значення секрету.

```bash
xec secrets get <key>
```

**Приклади:**
```bash
# Get secret value (outputs to stdout)
xec secrets get DATABASE_PASSWORD

# Use in scripts
DB_PASS=$(xec secrets get DATABASE_PASSWORD)

# Use in other commands
curl -H "Authorization: Bearer $(xec secrets get API_TOKEN)" https://api.example.com
```

### list {#list}

Вивести список усіх ключів секретів (значення ніколи не відображаються).

```bash
xec secrets list
xec secrets ls  # Alias
```

`-o json` повертає `{ "secrets": [...], "total": n }` і працює незалежно від того, чи вказано прапорець для підкоманди, чи для групи — `secrets list -o json` і `secrets -o json list` виконують однаковий запит. (До версії 0.10.2 тут були відсутні всі стандартні прапорці: ця команда використовувала власний парсер і відповідала «unknown option» на `-o`.)

**Приклади:**
```bash
# List all secrets
xec secrets list

# Output:
# Found 3 secrets:
#   • DATABASE_PASSWORD
#   • API_KEY  
#   • JWT_PRIVATE_KEY
```

### delete {#delete}

Видалити секрет.

```bash
xec secrets delete <key> [options]
xec secrets rm <key> [options]  # Alias
```

**Параметри:**
- `-f, --force` - Пропустити запит підтвердження

**Приклади:**
```bash
# Delete with confirmation
xec secrets delete OLD_API_KEY

# Force delete without confirmation
xec secrets delete OLD_API_KEY --force
```

### generate {#generate}

Згенерувати випадковий секрет.

```bash
xec secrets generate <key> [options]
```

**Параметри:**
- `-l, --length <length>` - Довжина секрету (за замовчуванням: 32)
- `-f, --force` - Перезаписати наявний секрет без підтвердження

**Приклади:**
```bash
# Generate 32-character secret
xec secrets generate SESSION_SECRET

# Generate custom length
xec secrets generate API_SECRET -l 64

# Force overwrite existing
xec secrets generate TEMP_TOKEN -l 16 --force
```

### export {#export}

Експортувати секрети (УВАГА: виводить відкритий текст).

```bash
xec secrets export [options]
```

**Параметри:**
- `-f, --format <format>` - Формат виводу: json, env (за замовчуванням: json)
- `--force` - Пропустити попередження з підтвердженням

**Приклади:**
```bash
# Export as JSON (with warning prompt)
xec secrets export

# Export as environment variables
xec secrets export -f env

# Skip confirmation (dangerous!)
xec secrets export --force
```

### import {#import}

Імпортувати секрети з файлу або stdin.

```bash
xec secrets import [options]
```

**Параметри:**
- `-f, --file <file>` - Вхідний файл (використовується stdin, якщо не вказано)
- `--format <format>` - Формат вхідних даних: json, env (за замовчуванням: json)

**Приклади:**
```bash
# Import from JSON file
xec secrets import -f secrets.json

# Import from environment format
xec secrets import -f .env --format env

# Import from stdin
cat secrets.json | xec secrets import

# Import environment variables from stdin
echo "SECRET_API_KEY=value123" | xec secrets import --format env
```

## Інтерактивний режим {#interactive-mode}

При виклику без аргументів команда secrets переходить в інтерактивний режим:

```bash
xec secrets
```

Інтерактивний режим надає інтерфейс на основі меню для всіх операцій із секретами з розширеними запитами безпеки та валідацією. Для роботи потрібен термінал; у каналі (pipe) або CI команда завершується з помилкою, вказуючи підкоманди, які слід використати натомість.

## Неінтерактивне використання {#non-interactive-use}

Коли stdout не є терміналом (канал, CI, `NO_COLOR`), вивід складається лише зі звичайних рядків — без спінерів, рамок чи кольорів — щоб підстановка команд захоплювала чисті значення:

```bash
VAL=$(xec secrets get API_KEY)       # the value, nothing else
xec secrets list | xargs -n1 echo    # bare keys, one per line
TOKEN=$(xec secrets generate token)  # generated value alone on stdout
```

Повідомлення про стан спрямовуються в stderr. Усе, що потребувало б інтерактивного підтвердження — підтвердження для `delete` та `export`, перезапис наявного ключа через `generate` — відхиляється без `--force`, замість того щоб зависнути.

## Зберігання секретів {#secret-storage}

### Шифрування {#encryption}

Секрети шифруються за допомогою галузевих стандартів шифрування:

- **Алгоритм**: AES-256-GCM
- **Формування ключа**: scrypt, який є вимогливим до пам'яті й тому стійкий до атак на GPU, на відміну від PBKDF2
- **Сіль (Salt)**: Унікальна для кожного секрету
- **IV**: Унікальний для кожного секрету

### Розташування сховища {#storage-location}

Секрети належать проєкту, з якого вони використовуються. Сховище розміщується поруч із конфігурацією:

:::filetree{title="<project>/.xec/secrets/"}
- `.gitignore` — Створюється при першому використанні; виключає весь каталог
- `.index.json` — Перелік наявних ключів без їхніх значень
- `<sha256>.secret` — Один зашифрований запис на ключ, права доступу 0600
:::
Файл `.gitignore` навмисно розміщено всередині сховища. Секрети лежать у робочому дереві на відстані одного `git add -A` від публікації, а облікові дані в історії репозиторію не зникають після подальшого видалення файлу — тож сховище виключає саме себе, не покладаючись на те, що хтось згадає про це до першого коміту. Якщо ви відредагуєте цей файл, ваші зміни збережуться.

Сховище в `~/.xec/secrets/` від попередніх версій не зчитується і не переноситься. `xec secrets` повідомляє про це один раз і наводить команду для копіювання потрібних даних:

```bash
cp -R ~/.xec/secrets/. .xec/secrets/
```

### Підтримка провайдерів {#provider-support}

Реалізовано три провайдери:

- **local** (за замовчуванням): зашифровані файли, як описано вище
- **env**: зчитує дані зі змінних оточення процесу; зручно в CI, де платформа вже зберігає секрети
- **git**: зашифровані записи, які комітяться разом із кодом, для команд, що обмінюються ними у такий спосіб

`vault`, `1password`, `aws-secrets` та `dotenv` є розпізнаваними назвами, але не реалізовані. Налаштування одного з них спричиняє помилку замість тихого переходу на `local` — інакше ви б вважали, що ваші дані зберігаються там, де їх насправді немає.

## Використання секретів {#using-secrets}

### У командному рядку {#on-the-command-line}

`secret://name` у `--env` зчитує значення локально та передає його в середовище віддаленого процесу:

```bash
xec secrets set pgpw
xec on hosts.db "psql -c '\\dt'" -e PGPASSWORD=secret://pgpw
xec in containers.app "./migrate.sh" -e PGPASSWORD=secret://pgpw
```

При явному записі — `-e PGPASSWORD=hunter2` — значення потрапляє в історію оболонки, в будь-який журнал, що дублює виклик, і в `ps` на віддаленій стороні. Посилання взагалі ніколи не стає частиною командного рядка: SSH, docker і kubectl передають змінні оточення поза каналом аргументів.

Також значення реєструється в маскувальнику перед відправленням, тому воно приховується у виводі команд, потоковому виводі, подіях і повідомленнях про помилки, навіть якщо сама команда його друкує:

```console
$ xec in app 'echo "connecting with $PGPASSWORD"' -e PGPASSWORD=secret://pgpw
connecting with [REDACTED]
```

Посилання на ключ, якого не існує, завершується помилкою ще до запуску будь-якої команди із зазначенням імені ключа.

## Використання секретів у конфігурації {#using-secrets-in-configuration}

### Інтерполяція змінних {#variable-interpolation}

Посилання на секрети у файлах конфігурації:

```yaml
# .xec/config.yaml
vars:
  DATABASE_URL: "postgresql://user:${secret:DATABASE_PASSWORD}@localhost/myapp"
  API_ENDPOINT: "https://api.example.com"
  
targets:
  hosts:
    production:
      host: prod.example.com
      username: deployer
      privateKey: ~/.ssh/id_rsa
      passphrase: "${secret:SSH_PASSPHRASE}"
```

### Параметри завдань {#task-parameters}

Використання секретів у визначеннях завдань:

```yaml
tasks:
  deploy:
    description: Deploy to production
    steps:
      - name: Deploy
        command: |
          docker run --rm \
            -e DATABASE_PASSWORD="${secret:DATABASE_PASSWORD}" \
            -e API_KEY="${secret:API_KEY}" \
            myapp:latest
```

### Доступ зі скриптів {#script-access}

Доступ до секретів у скриптах:

```javascript
import { ConfigurationManager } from '@xec-sh/ops';

const project = new ConfigurationManager();
await project.load();
const secrets = project.getSecretManager();

const dbPassword = await secrets.get('DATABASE_PASSWORD');
const apiKey = await secrets.get('API_KEY');

// Connection string with secret
const connectionString = `postgresql://user:${encodeURIComponent(dbPassword ?? "")}@localhost/myapp`;

// HTTP request with secret
const response = await fetch('https://api.example.com/data', {
  headers: {
    'Authorization': `Bearer ${apiKey}`
  }
});
```

## Валідація секретів {#secret-validation}

### Формат ключів {#key-format}

Ключі секретів повинні відповідати певним правилам:

- Починатися з літери (A-Z, a-z)
- Містити лише літери, цифри, дефіси, крапки та підкреслення
- Приклади: `API_KEY`, `database.password`, `jwt-secret`

### Обмеження значень {#value-constraints}

- Мінімальна довжина: 1 символ
- Максимальна довжина: 64 КБ
- Підтримка двійкових даних (у кодуванні base64)
- Текстове кодування UTF-8

## Формати експорту {#export-formats}

### Формат JSON {#json-format}

```json
{
  "DATABASE_PASSWORD": "secret123",
  "API_KEY": "sk-1234567890abcdef",
  "JWT_PRIVATE_KEY": "-----BEGIN PRIVATE KEY-----\n..."
}
```

### Формат змінних оточення {#environment-format}

```bash
export SECRET_DATABASE_PASSWORD="secret123"
export SECRET_API_KEY="sk-1234567890abcdef"
export SECRET_JWT_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----
..."
```

Примітка: Формат змінних оточення додає до ключів префікс `SECRET_` та перетворює їх у верхній регістр із підкресленнями.

## Формати імпорту {#import-formats}

### Імпорт JSON {#json-import}

```bash
# Create secrets.json
{
  "database-password": "secret123",
  "api.key": "sk-1234567890abcdef"
}

# Import
xec secrets import -f secrets.json
```

### Імпорт змінних оточення {#environment-import}

```bash
# Create .env file
SECRET_DATABASE_PASSWORD=secret123
SECRET_API_KEY=sk-1234567890abcdef

# Import (strips SECRET_ prefix)
xec secrets import -f .env --format env
```

## Найкращі практики безпеки {#security-best-practices}

### Створення секретів {#secret-creation}

1. **Використовуйте інтерактивний режим** для введення секретів (щоб уникнути запису в історію оболонки)
2. **Генеруйте випадкові секрети** за можливості
3. **Використовуйте змістовні назви**, що вказують на призначення
4. **Регулярно оновлюйте (ротуйте) секрети**

```bash
# Good: Interactive input
xec secrets set DATABASE_PASSWORD

# Good: Piped stdin in scripts
printf '%s' "$GENERATED" | xec secrets set DATABASE_PASSWORD

# Bad: Visible in shell history and the process list
xec secrets set DATABASE_PASSWORD --value "secret123"
```

### Використання секретів {#secret-usage}

1. **Ніколи не записуйте значення секретів у журнали**
2. **Використовуйте змінні оточення** у процесах
3. **Обмежуйте область видимості секретів** лише необхідними компонентами
4. **Проводьте аудит доступу до секретів**

### Безпека зберігання {#storage-security}

1. **Регулярне резервне копіювання** зашифрованого сховища секретів
2. **Безпечне зберігання резервних копій**
3. **Ротація ключів** для довготривалих секретів
4. **Моніторинг доступу**

## Резервне копіювання та відновлення {#backup-and-recovery}

### Ручне резервне копіювання {#manual-backup}

```bash
# Backup encrypted secrets
cp -r ~/.xec/secrets/ ~/backups/xec-secrets-$(date +%Y%m%d)

# Export for migration (WARNING: plain text)
xec secrets export > secrets-backup.json
```

### Відновлення {#recovery}

```bash
# Restore from backup
cp -r ~/backups/xec-secrets-20231201/ ~/.xec/secrets/

# Import from export
xec secrets import -f secrets-backup.json
```

## Міграція між системами {#migration-between-systems}

### Експорт із вихідної системи {#export-from-source}

```bash
# On source system
xec secrets export -f json > secrets.json
```

### Імпорт у цільову систему {#import-to-target}

```bash
# On target system
xec secrets import -f secrets.json

# Or via stdin
cat secrets.json | xec secrets import
```

## Усунення несправностей {#troubleshooting}

### Поширені проблеми {#common-issues}

**Помилки «Permission denied» (Доступ заборонено):**
```bash
# Fix permissions
chmod 700 ~/.xec/secrets/
chmod 600 ~/.xec/secrets/*
```

**Помилки «Secret not found» (Секрет не знайдено):**
```bash
# List available secrets
xec secrets list

# Check secret name spelling
xec secrets list | grep -i "partial_name"
```

**Помилки «Decryption failed» (Помилка розшифрування):**
- Свідчить про пошкоджене сховище секретів або неправильний ключ шифрування
- Відновіть дані з резервної копії, якщо вона доступна
- За потреби створіть секрети повторно

### Режим налагодження {#debug-mode}

```bash
# Enable debug logging
export XEC_DEBUG=secrets
xec secrets list
```

## Зауваження щодо продуктивності {#performance-considerations}

- **Кешування**: За замовчуванням секрети не кешуються з міркувань безпеки
- **Пакетні операції**: Використовуйте імпорт/експорт для роботи з багатьма секретами
- **Мережеві сховища**: Уникайте мережевих файлових систем для зберігання секретів
- **Формування ключа**: Перший доступ може бути повільнішим через формування ключа

## Пов'язані команди {#related-commands}

- [config](config.md) - Керування конфігурацією з посиланнями на секрети
- [run](run.md) - Виконання скриптів із доступом до секретів
- [inspect](inspect.md) - Перевірка конфігурації (секрети маскуються)

## Конфігурація {#configuration}

Поведінку секретів можна налаштувати у файлі `.xec/config.yaml`:

```yaml
secrets:
  provider: file  # file, keyring, vault
  
  # File provider settings
  file:
    directory: ~/.xec/secrets
    
  # Keyring provider settings
  keyring:
    service: xec
    
  # Vault provider settings
  vault:
    address: https://vault.example.com
    path: secret/xec
```

## Коди виходу {#exit-codes}

- `0` - Успіх
- `1` - Загальна помилка
- `2` - Некоректні аргументи
- `3` - Секрет не знайдено
- `4` - Помилка шифрування/розшифрування
- `5` - Помилка прав доступу
