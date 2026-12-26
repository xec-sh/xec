---
title: "copy"
description: "Копирование файлов и каталогов между целевыми системами"
slug: "/ru/docs/commands/built-in/copy"
locale: "ru"
canonicalId: "commands/built-in/copy"
canonicalSha256: "5b38083cf450e5d7"
---
# copy {#copy}

Копирование файлов и каталогов между целевыми системами (локальной файловой системой, SSH-хостами, контейнерами Docker, подами Kubernetes).

## Синтаксис {#synopsis}

```bash
xec copy [options] <source> <destination>
xec cp [options] <source> <destination>  # Alias
```

## Описание {#description}

Команда `copy` передаёт файлы и каталоги между различными целевыми системами в вашей среде Xec. Поддерживается копирование в любой комбинации между локальной файловой системой, SSH-хостами, контейнерами Docker и подами Kubernetes.

## Аргументы {#arguments}

- `<source>` — исходный путь в формате `[target:]path`
- `<destination>` — путь назначения в формате `[target:]path`

### Формат пути {#path-format}

Пути могут быть указаны следующим образом:
- `path` — локальный путь (относительный или абсолютный)
- `local:path` — явно указанный локальный путь
- `hosts.name:path` — путь на SSH-хосте
- `containers.name:path` — путь в контейнере Docker
- `pods.name:path` — путь в поде Kubernetes

## Параметры {#options}

### Общие параметры {#common-options}

- `-o, --output <format>` — формат вывода: `text` (по умолчанию), `json`, `yaml`, `csv`
- `-c, --config <path>` — путь к файлу конфигурации

### Основные параметры {#general-options}

- `-p, --profile <profile>` — используемый профиль конфигурации
- `-i, --interactive` — интерактивный режим для выбора файлов и параметров
- `-r, --recursive` — рекурсивное копирование каталогов
- `--preserve` — сохранение атрибутов файлов (временных меток, прав доступа)
- `-f, --force` — принудительная перезапись существующих файлов
- `--parallel` — параллельное копирование нескольких файлов
- `--max-concurrent <n>` — максимальное количество одновременных операций копирования (по умолчанию: 4)
- `-v, --verbose` — включение подробного вывода
- `-q, --quiet` — подавление вывода
- `--dry-run` — предварительный просмотр операций копирования без их выполнения

## Примеры {#examples}

### Базовое копирование файлов {#basic-file-copy}

Копирование одного файла с локальной машины на удалённый хост:

```bash
# Copy file to SSH host
xec copy ./config.json hosts.web-server:/etc/app/config.json

# Copy file from Docker container
xec copy containers.app:/app/data.csv ./backup/data.csv

# Copy file from Kubernetes pod
xec copy pods.database:/var/lib/mysql/backup.sql ./backups/
```

### Копирование каталогов {#directory-copy}

Копирование целых каталогов с помощью флага `-r`:

```bash
# Copy directory to Docker container
xec copy -r ./src containers.app:/app/src

# Copy directory from SSH host
xec copy -r hosts.backup:/var/backups/ ./local-backups/

# Copy with attribute preservation
xec copy -r --preserve ./build/ hosts.prod:/var/www/html/
```

### Несколько целевых систем {#multiple-targets}

Копирование из нескольких целевых систем или в них с использованием подстановочных знаков:

```bash
# Copy from all containers
xec copy containers.*:/app/config.json ./configs/{name}.json

# Copy to multiple SSH hosts
xec copy ./deploy.sh hosts.web-*:/tmp/deploy.sh

# Copy between multiple targets
xec copy containers.app:/data/* hosts.backup:/backup/app/
```

### Копирование между разными целевыми системами {#cross-target-copy}

Прямое копирование между различными типами целевых систем:

```bash
# From Docker to SSH
xec copy containers.db:/backup.sql hosts.backup:/var/backups/

# From SSH to Kubernetes
xec copy hosts.source:/data/* pods.processor:/input/

# From Kubernetes to Docker
xec copy pods.app:/logs/* containers.logstash:/data/
```

### Расширенное использование {#advanced-usage}

```bash
# Interactive mode - prompts for options
xec copy -i

# Parallel copy with concurrency limit
xec copy --parallel --max-concurrent 8 ./files/* hosts.storage:/data/

# Force overwrite existing files
xec copy -f ./config.new hosts.*:/etc/app/config.json

# Dry run to preview operations
xec copy --dry-run -r ./dist/ containers.app:/app/
```

## Шаблоны и подстановочные знаки {#patterns-and-wildcards}

Команда `copy` поддерживает различные шаблоны сопоставления:

- `*` — соответствие любым символам
- `?` — соответствие одному символу
- `{a,b,c}` — раскрытие фигурных скобок
- `**` — рекурсивное сопоставление (при использовании в путях)

```bash
# Copy all log files
xec copy hosts.server:/var/log/*.log ./logs/

# Copy specific file types
xec copy ./src/**/*.js containers.app:/app/src/

# Copy from multiple specific targets
xec copy {hosts.web1,hosts.web2}:/etc/nginx/nginx.conf ./configs/
```

## Определение целевых систем {#target-resolution}

Целевые системы определяются из вашего файла `.xec/config.yaml`:

```yaml
targets:
  hosts:
    web-server:
      type: ssh
      host: 192.168.1.100
      username: deploy
  containers:
    app:
      type: docker
      container: my-app
  pods:
    database:
      type: k8s
      namespace: default
      pod: mysql-abc123
```

## Производительность {#performance-considerations}

- Используйте `--parallel` при операциях с большим количеством файлов
- Настраивайте `--max-concurrent` в соответствии с пропускной способностью сети
- Крупные файлы передаются потоково, не загружаясь в память целиком
- Для длительных операций отображается индикатор прогресса

## Обработка ошибок {#error-handling}

Команда корректно обрабатывает распространённые ошибки:

- Исходный файл не найден
- Отказано в доступе к месту назначения
- Проблемы с сетевым подключением
- Целевая система недоступна
- Недостаточно места на диске

Используйте `-v, --verbose` для получения подробной информации об ошибках.

## Безопасность {#security-notes}

- Предпочтительнее использовать аутентификацию по SSH-ключу вместо паролей
- Права доступа к файлам сохраняются при использовании `--preserve`
- Временные файлы удаляются при сбое
- Конфиденциальные данные не записываются в журнал в режиме подробного вывода

## Связанные команды {#related-commands}

- [on](on.md) — выполнение команд на SSH-хостах
- [in](in.md) — выполнение команд в контейнерах/подах
- [watch](watch.md) — отслеживание изменений файлов

## Конфигурация {#configuration}

Параметры команды по умолчанию можно задать в файле `.xec/config.yaml`:

```yaml
commands:
  copy:
    recursive: true
    preserve: true
    maxConcurrent: 8
```

## Коды завершения {#exit-codes}

- `0` — успешно
- `1` — общая ошибка
- `2` — неверные аргументы
- `3` — источник не найден
- `4` — ошибка назначения
- `5` — ошибка сети
