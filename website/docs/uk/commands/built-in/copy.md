---
title: "copy"
description: "Копіювання файлів і каталогів між цілями"
slug: "/uk/docs/commands/built-in/copy"
locale: "uk"
canonicalId: "commands/built-in/copy"
canonicalSha256: "5b38083cf450e5d7"
---

# copy {#copy}

Копіює файли та каталоги між цілями (локальна файлова система, SSH-хости, контейнери Docker, поди Kubernetes).

## Синтаксис {#synopsis}

```bash
xec copy [options] <source> <destination>
xec cp [options] <source> <destination>  # Alias
```

## Опис {#description}

Команда `copy` передає файли й каталоги між різними цілями у вашому середовищі Xec. Вона підтримує копіювання між будь-якою комбінацією локальної файлової системи, SSH-хостів, контейнерів Docker і подів Kubernetes.

## Аргументи {#arguments}

- `<source>` — шлях джерела у форматі `[target:]path`
- `<destination>` — шлях призначення у форматі `[target:]path`

### Формат шляхів {#path-format}

Шляхи можна вказувати так:
- `path` — локальний шлях (відносний або абсолютний)
- `local:path` — явний локальний шлях
- `hosts.name:path` — шлях на SSH-хості
- `containers.name:path` — шлях у контейнері Docker
- `pods.name:path` — шлях у поді Kubernetes

## Параметри {#options}

### Спільні параметри {#common-options}

- `-o, --output <format>` — формат виводу: `text` (за замовчуванням), `json`, `yaml`, `csv`
- `-c, --config <path>` — шлях до файлу конфігурації

### Загальні параметри {#general-options}

- `-p, --profile <profile>` — профіль конфігурації для використання
- `-i, --interactive` — інтерактивний режим вибору файлів і параметрів
- `-r, --recursive` — рекурсивне копіювання каталогів
- `--preserve` — збереження атрибутів файлів (часових міток, прав доступу)
- `-f, --force` — примусовий перезапис наявних файлів
- `--parallel` — паралельне копіювання кількох файлів
- `--max-concurrent <n>` — максимальна кількість одночасних операцій копіювання (за замовчуванням: 4)
- `-v, --verbose` — увімкнути докладний вивід
- `-q, --quiet` — приховати вивід
- `--dry-run` — попередній перегляд операцій копіювання без виконання

## Приклади {#examples}

### Базове копіювання файлу {#basic-file-copy}

Копіювання одного файлу з локальної машини на віддалену:

```bash
# Copy file to SSH host
xec copy ./config.json hosts.web-server:/etc/app/config.json

# Copy file from Docker container
xec copy containers.app:/app/data.csv ./backup/data.csv

# Copy file from Kubernetes pod
xec copy pods.database:/var/lib/mysql/backup.sql ./backups/
```

### Копіювання каталогів {#directory-copy}

Копіювання цілих каталогів із прапорцем `-r`:

```bash
# Copy directory to Docker container
xec copy -r ./src containers.app:/app/src

# Copy directory from SSH host
xec copy -r hosts.backup:/var/backups/ ./local-backups/

# Copy with attribute preservation
xec copy -r --preserve ./build/ hosts.prod:/var/www/html/
```

### Кілька цілей {#multiple-targets}

Копіювання з кількох або на кілька цілей за допомогою шаблонів підстановки:

```bash
# Copy from all containers
xec copy containers.*:/app/config.json ./configs/{name}.json

# Copy to multiple SSH hosts
xec copy ./deploy.sh hosts.web-*:/tmp/deploy.sh

# Copy between multiple targets
xec copy containers.app:/data/* hosts.backup:/backup/app/
```

### Копіювання між різними цілями {#cross-target-copy}

Пряме копіювання між різними типами цілей:

```bash
# From Docker to SSH
xec copy containers.db:/backup.sql hosts.backup:/var/backups/

# From SSH to Kubernetes
xec copy hosts.source:/data/* pods.processor:/input/

# From Kubernetes to Docker
xec copy pods.app:/logs/* containers.logstash:/data/
```

### Розширене використання {#advanced-usage}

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

## Шаблони та підстановки {#patterns-and-wildcards}

Команда `copy` підтримує різні шаблони зіставлення:

- `*` — будь-яка послідовність символів
- `?` — один будь-який символ
- `{a,b,c}` — розкриття фігурних дужок
- `**` — рекурсивне зіставлення (при використанні у шляхах)

```bash
# Copy all log files
xec copy hosts.server:/var/log/*.log ./logs/

# Copy specific file types
xec copy ./src/**/*.js containers.app:/app/src/

# Copy from multiple specific targets
xec copy {hosts.web1,hosts.web2}:/etc/nginx/nginx.conf ./configs/
```

## Визначення цілей {#target-resolution}

Цілі визначаються з вашого файлу `.xec/config.yaml`:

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

## Міркування щодо продуктивності {#performance-considerations}

- Використовуйте `--parallel` для операцій із кількома файлами
- Налаштовуйте `--max-concurrent` відповідно до пропускної здатності мережі
- Великі файли передаються потоково, а не завантажуються в пам'ять повністю
- Для тривалих операцій відображається індикатор прогресу

## Обробка помилок {#error-handling}

Команда коректно обробляє поширені помилки:

- Вихідний файл не знайдено
- Відмовлено в доступі до місця призначення
- Проблеми з мережевим підключенням
- Ціль недоступна
- Брак місця на диску

Використовуйте `-v, --verbose` для отримання докладної інформації про помилки.

## Примітки щодо безпеки {#security-notes}

- Перевага надається автентифікації за SSH-ключами замість паролів
- Права доступу до файлів зберігаються за допомогою `--preserve`
- Тимчасові файли видаляються у разі збою
- Чутливі дані не записуються до журналу в докладному режимі

## Пов'язані команди {#related-commands}

- [on](on.md) — виконання команд на SSH-хостах
- [in](in.md) — виконання команд у контейнерах і подах
- [watch](watch.md) — відстеження змін у файлах

## Конфігурація {#configuration}

Параметри команди за замовчуванням можна задати в `.xec/config.yaml`:

```yaml
commands:
  copy:
    recursive: true
    preserve: true
    maxConcurrent: 8
```

## Коди виходу {#exit-codes}

- `0` — успішне виконання
- `1` — загальна помилка
- `2` — некоректні аргументи
- `3` — джерело не знайдено
- `4` — помилка призначення
- `5` — помилка мережі
