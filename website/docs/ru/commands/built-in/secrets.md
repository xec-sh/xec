---
title: "secrets"
description: "Безопасное управление секретами из CLI"
slug: "/ru/docs/commands/built-in/secrets"
locale: "ru"
canonicalId: "commands/built-in/secrets"
canonicalSha256: "4e70e4c993dbedab"
---

# secrets {#secrets}

Безопасное управление секретами и конфиденциальными данными конфигурации.

## Синтаксис {#synopsis}

```bash
xec secrets [subcommand] [args...] [options]
xec secret [subcommand] [args...] [options]  # Alias
xec s [subcommand] [args...] [options]       # Short alias
```

## Описание {#description}

Команда `secrets` обеспечивает безопасное хранение и управление конфиденциальными данными, такими как пароли, API-ключи, токены и сертификаты. Секреты хранятся в зашифрованном виде и могут использоваться в файлах конфигурации и скриптах.

## Подкоманды {#subcommands}

### set {#set}

Устанавливает значение секрета. В терминале значение запрашивается через скрытый ввод; если данные переданы в stdin, они становятся значением секрета (за вычетом одного завершающего перевода строки).

```bash
xec secrets set <key> [options]
```

**Параметры:**
- `--value <value>` — значение секрета. Пока команда выполняется, оно видно в списке процессов — предпочтительнее использовать интерактивный ввод или stdin.

**Примеры:**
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

Получает значение секрета.

```bash
xec secrets get <key>
```

**Примеры:**
```bash
# Get secret value (outputs to stdout)
xec secrets get DATABASE_PASSWORD

# Use in scripts
DB_PASS=$(xec secrets get DATABASE_PASSWORD)

# Use in other commands
curl -H "Authorization: Bearer $(xec secrets get API_TOKEN)" https://api.example.com
```

### list {#list}

Выводит список всех ключей секретов (значения никогда не отображаются).

```bash
xec secrets list
xec secrets ls  # Alias
```

Флаг `-o json` возвращает `{ "secrets": [...], "total": n }` и работает независимо от того, указан ли он у подкоманды или у группы: `secrets list -o json` и `secrets -o json list` выполняют один и тот же запрос. (До версии 0.10.2 здесь отсутствовали все стандартные флаги: эта команда использовала собственный парсер и отвечала «unknown option» на `-o`.)

**Примеры:**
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

Удаляет секрет.

```bash
xec secrets delete <key> [options]
xec secrets rm <key> [options]  # Alias
```

**Параметры:**
- `-f, --force` — пропустить запрос подтверждения

**Примеры:**
```bash
# Delete with confirmation
xec secrets delete OLD_API_KEY

# Force delete without confirmation
xec secrets delete OLD_API_KEY --force
```

### generate {#generate}

Генерирует случайный секрет.

```bash
xec secrets generate <key> [options]
```

**Параметры:**
- `-l, --length <length>` — длина секрета (по умолчанию: 32)
- `-f, --force` — перезаписать существующий секрет без подтверждения

**Примеры:**
```bash
# Generate 32-character secret
xec secrets generate SESSION_SECRET

# Generate custom length
xec secrets generate API_SECRET -l 64

# Force overwrite existing
xec secrets generate TEMP_TOKEN -l 16 --force
```

### export {#export}

Экспортирует секреты (ВНИМАНИЕ: выводит открытый текст).

```bash
xec secrets export [options]
```

**Параметры:**
- `-f, --format <format>` — формат вывода: json, env (по умолчанию: json)
- `--force` — пропустить предупреждение с запросом подтверждения

**Примеры:**
```bash
# Export as JSON (with warning prompt)
xec secrets export

# Export as environment variables
xec secrets export -f env

# Skip confirmation (dangerous!)
xec secrets export --force
```

### import {#import}

Импортирует секреты из файла или stdin.

```bash
xec secrets import [options]
```

**Параметры:**
- `-f, --file <file>` — входной файл (если не указан, используется stdin)
- `--format <format>` — формат входных данных: json, env (по умолчанию: json)

**Примеры:**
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

## Интерактивный режим {#interactive-mode}

При вызове без аргументов команда secrets переходит в интерактивный режим:

```bash
xec secrets
```

Интерактивный режим предоставляет интерфейс на основе меню для всех операций с секретами с усиленными запросами безопасности и проверкой ввода. Ему требуется терминал; в конвейере или CI он завершается с ошибкой и перечисляет подкоманды, которые следует использовать вместо него.

## Неинтерактивное использование {#non-interactive-use}

Когда stdout не является терминалом (конвейер, CI, `NO_COLOR`), вывод представляет собой только обычные строки — без спиннеров, рамок и цвета, — поэтому подстановка команд захватывает чистые значения:

```bash
VAL=$(xec secrets get API_KEY)       # the value, nothing else
xec secrets list | xargs -n1 echo    # bare keys, one per line
TOKEN=$(xec secrets generate token)  # generated value alone on stdout
```

Служебные сообщения направляются в stderr. Любая операция, требующая подтверждения — подтверждение для `delete` и `export`, а также `generate` поверх существующего ключа — завершается отказом без `--force`, вместо того чтобы зависнуть в ожидании ввода.

## Хранение секретов {#secret-storage}

### Шифрование {#encryption}

Секреты шифруются с использованием отраслевых стандартов криптографии:

- **Алгоритм**: AES-256-GCM
- **Формирование ключа**: scrypt, который требует больших объёмов памяти и поэтому устойчив к атакам на GPU, в отличие от PBKDF2
- **Соль (Salt)**: уникальная для каждого секрета
- **Вектор инициализации (IV)**: уникальный для каждого секрета

### Расположение хранилища {#storage-location}

Секреты привязаны к проекту, из которого они используются. Хранилище располагается рядом с конфигурацией:

:::filetree{title="<project>/.xec/secrets/"}
- `.gitignore` — создаётся при первом использовании; исключает весь каталог
- `.index.json` — список существующих ключей без их значений
- `<sha256>.secret` — по одной зашифрованной записи на ключ с правами доступа 0600
:::
Файл `.gitignore` намеренно размещён внутри хранилища. Секреты находятся в рабочем дереве на расстоянии одного `git add -A` от публикации, а учётные данные, попавшие в историю репозитория, не удаляются простым удалением файла впоследствии — поэтому хранилище исключает само себя, не полагаясь на то, что кто-то подумал об этом до первого коммита. Если вы отредактируете этот файл, ваши изменения сохранятся.

Хранилище в `~/.xec/secrets/` из более ранней версии не считывается и не переносится автоматически. `xec secrets` сообщает об этом один раз и подсказывает команду для копирования нужных данных:

```bash
cp -R ~/.xec/secrets/. .xec/secrets/
```

### Поддерживаемые провайдеры {#provider-support}

Реализованы три провайдера:

- **local** (по умолчанию): зашифрованные файлы, как описано выше
- **env**: считывает значения из окружения процесса; удобно в CI, где платформа уже хранит секреты
- **git**: зашифрованные записи, коммитящиеся вместе с кодом, для команд, которые делятся ими таким образом

Имена `vault`, `1password`, `aws-secrets` и `dotenv` распознаются, но не реализованы. Указание одного из них приводит к ошибке, а не к молчаливому откату на `local` — иначе у вас сложилось бы ложное впечатление, что значения хранятся не там, где на самом деле.

## Использование секретов {#using-secrets}

### В командной строке {#on-the-command-line}

`secret://name` в `--env` считывает значение локально и передаёт его в окружение удалённого процесса:

```bash
xec secrets set pgpw
xec on hosts.db "psql -c '\\dt'" -e PGPASSWORD=secret://pgpw
xec in containers.app "./migrate.sh" -e PGPASSWORD=secret://pgpw
```

Если написать буквально — `-e PGPASSWORD=hunter2` — значение попадёт в историю вашей оболочки, в любой журнал, выводящий команду вызова, и в `ps` на удалённой стороне. Ссылка же вообще не становится частью командной строки: SSH, docker и kubectl передают окружение по отдельному каналу.

Значение также регистрируется в маскировщике до передачи, поэтому оно скрывается при дублировании команд, в потоковом выводе, событиях и сообщениях об ошибках, даже если сама команда выводит его на экран:

```console
$ xec in app 'echo "connecting with $PGPASSWORD"' -e PGPASSWORD=secret://pgpw
connecting with [REDACTED]
```

Ссылка на ключ, которого нет ни в одном хранилище, приводит к ошибке ещё до запуска чего-либо, с указанием имени ключа.

## Использование секретов в конфигурации {#using-secrets-in-configuration}

### Интерполяция переменных {#variable-interpolation}

Ссылайтесь на секреты в файлах конфигурации:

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

### Параметры задач {#task-parameters}

Используйте секреты в определениях задач:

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

### Доступ из скриптов {#script-access}

Обращайтесь к секретам в скриптах:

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

## Валидация секретов {#secret-validation}

### Формат ключей {#key-format}

Ключи секретов должны соответствовать определённым правилам:

- Начинаться с латинской буквы (A-Z, a-z)
- Содержать только латинские буквы, цифры, дефисы, точки и символы подчёркивания
- Примеры: `API_KEY`, `database.password`, `jwt-secret`

### Ограничения на значения {#value-constraints}

- Минимальная длина: 1 символ
- Максимальная длина: 64 КБ
- Поддержка бинарных данных (в кодировке base64)
- Текстовая кодировка UTF-8

## Форматы экспорта {#export-formats}

### Формат JSON {#json-format}

```json
{
  "DATABASE_PASSWORD": "secret123",
  "API_KEY": "sk-1234567890abcdef",
  "JWT_PRIVATE_KEY": "-----BEGIN PRIVATE KEY-----\n..."
}
```

### Формат окружения {#environment-format}

```bash
export SECRET_DATABASE_PASSWORD="secret123"
export SECRET_API_KEY="sk-1234567890abcdef"
export SECRET_JWT_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----
..."
```

Примечание: формат окружения добавляет к ключам префикс `SECRET_` и преобразует их в верхний регистр с подчёркиваниями.

## Форматы импорта {#import-formats}

### Импорт из JSON {#json-import}

```bash
# Create secrets.json
{
  "database-password": "secret123",
  "api.key": "sk-1234567890abcdef"
}

# Import
xec secrets import -f secrets.json
```

### Импорт из переменных окружения {#environment-import}

```bash
# Create .env file
SECRET_DATABASE_PASSWORD=secret123
SECRET_API_KEY=sk-1234567890abcdef

# Import (strips SECRET_ prefix)
xec secrets import -f .env --format env
```

## Лучшие практики безопасности {#security-best-practices}

### Создание секретов {#secret-creation}

1. **Используйте интерактивный режим** для ввода секретов (позволяет избежать сохранения в истории оболочки)
2. **Генерируйте случайные секреты**, когда это возможно
3. **Используйте осмысленные имена**, отражающие назначение секрета
4. **Регулярно выполняйте ротацию секретов**

```bash
# Good: Interactive input
xec secrets set DATABASE_PASSWORD

# Good: Piped stdin in scripts
printf '%s' "$GENERATED" | xec secrets set DATABASE_PASSWORD

# Bad: Visible in shell history and the process list
xec secrets set DATABASE_PASSWORD --value "secret123"
```

### Использование секретов {#secret-usage}

1. **Никогда не логируйте значения секретов**
2. **Используйте переменные окружения** в процессах
3. **Ограничивайте область видимости секретов** только необходимыми компонентами
4. **Проводите аудит доступа к секретам**

### Безопасность хранилища {#storage-security}

1. **Регулярно делайте резервные копии** зашифрованного хранилища секретов
2. **Обеспечивайте надёжное хранение резервных копий**
3. **Выполняйте ротацию ключей** для долгоживущих секретов
4. **Отслеживайте доступ**

## Резервное копирование и восстановление {#backup-and-recovery}

### Ручное резервное копирование {#manual-backup}

```bash
# Backup encrypted secrets
cp -r ~/.xec/secrets/ ~/backups/xec-secrets-$(date +%Y%m%d)

# Export for migration (WARNING: plain text)
xec secrets export > secrets-backup.json
```

### Восстановление {#recovery}

```bash
# Restore from backup
cp -r ~/backups/xec-secrets-20231201/ ~/.xec/secrets/

# Import from export
xec secrets import -f secrets-backup.json
```

## Миграция между системами {#migration-between-systems}

### Экспорт из исходной системы {#export-from-source}

```bash
# On source system
xec secrets export -f json > secrets.json
```

### Импорт в целевую систему {#import-to-target}

```bash
# On target system
xec secrets import -f secrets.json

# Or via stdin
cat secrets.json | xec secrets import
```

## Устранение неполадок {#troubleshooting}

### Частые проблемы {#common-issues}

**Ошибки «Permission denied»:**
```bash
# Fix permissions
chmod 700 ~/.xec/secrets/
chmod 600 ~/.xec/secrets/*
```

**Ошибки «Secret not found»:**
```bash
# List available secrets
xec secrets list

# Check secret name spelling
xec secrets list | grep -i "partial_name"
```

**Ошибки «Decryption failed»:**
- Указывает на повреждённое хранилище секретов или неверный ключ шифрования
- Восстановите данные из резервной копии, если она доступна
- При необходимости пересоздайте секреты

### Режим отладки {#debug-mode}

```bash
# Enable debug logging
export XEC_DEBUG=secrets
xec secrets list
```

## Соображения производительности {#performance-considerations}

- **Кэширование**: по соображениям безопасности секреты по умолчанию не кэшируются
- **Пакетные операции**: используйте импорт/экспорт для нескольких секретов сразу
- **Сетевые хранилища**: избегайте хранения секретов на сетевых файловых системах
- **Формирование ключа**: первый доступ может быть медленнее из-за PBKDF2

## Связанные команды {#related-commands}

- [config](config.md) — управление конфигурацией со ссылками на секреты
- [run](run.md) — выполнение скриптов с доступом к секретам
- [inspect](inspect.md) — инспектирование конфигурации (секреты маскируются)

## Конфигурация {#configuration}

Поведение секретов можно настроить в `.xec/config.yaml`:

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

## Коды возврата {#exit-codes}

- `0` — успешное выполнение
- `1` — общая ошибка
- `2` — неверные аргументы
- `3` — секрет не найден
- `4` — ошибка шифрования/дешифрования
- `5` — ошибка прав доступа
