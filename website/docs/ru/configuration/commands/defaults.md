---
title: "Параметры команд по умолчанию"
description: "Настройка параметров по умолчанию для встроенных команд Xec"
slug: "/ru/docs/configuration/commands/defaults"
locale: "ru"
canonicalId: "configuration/commands/defaults"
canonicalSha256: "6fb16e829e95a7de"
---

# Параметры команд по умолчанию {#command-defaults}

Xec позволяет настраивать параметры по умолчанию для встроенных команд через раздел `commands` вашей конфигурации. Это обеспечивает единообразное поведение во всём проекте без необходимости многократно указывать одни и те же флаги.

## Обзор {#overview}

Параметры команд по умолчанию применяются к встроенным командам Xec:
- `xec in` — выполнение на одной цели
- `xec on` — выполнение на нескольких целях
- `xec copy` — копирование файлов на цели и с них
- `xec forward` — проброс портов
- `xec watch` — отслеживание изменений и выполнение
- `xec logs` — просмотр журналов
- `xec run` — запуск задач

## Структура конфигурации {#configuration-structure}

```yaml
commands:
  # Command name
  in:
    # Default options
    timeout: 30000
    shell: /bin/bash
  
  on:
    parallel: true
    failFast: false
  
  copy:
    compress: true
    progress: true
  
  # Add any command
  logs:
    tail: 100
    follow: true
```

## Параметры для конкретных команд {#command-specific-defaults}

### Параметры по умолчанию для `in` {#in-command-defaults}

Выполнение команд на одной цели:

```yaml
commands:
  in:
    # Execution timeout in milliseconds
    defaultTimeout: 30000
    
    # Shell to use
    shell: /bin/bash
    
    # Output encoding
    encoding: utf8
    
    # Working directory
    workdir: /app
    
    # Environment variables
    env:
      NODE_ENV: production
    
    # Throw on non-zero exit
    throwOnNonZeroExit: true
    
    # Max output buffer size
    maxBuffer: 10485760
```

Использование:
```bash
# Uses configured defaults
xec in hosts.production "npm run build"

# Override specific default
xec in hosts.production --timeout 60000 "long-task"
```

### Параметры по умолчанию для `on` {#on-command-defaults}

Выполнение на нескольких целях:

```yaml
commands:
  on:
    # Run in parallel
    parallel: true
    
    # Maximum concurrent executions
    maxConcurrent: 5
    
    # Stop on first failure
    failFast: false
    
    # Default timeout per target
    timeout: 30000
    
    # Output format
    output: prefixed  # prefixed, grouped, raw
    
    # Show progress
    progress: true
```

Использование:
```bash
# Uses parallel execution by default
xec on "hosts.*" "uptime"

# Override to sequential
xec on --no-parallel "hosts.*" "deploy"
```

### Параметры по умолчанию для `copy` {#copy-command-defaults}

Настройки передачи файлов:

```yaml
commands:
  copy:
    # Enable compression
    compress: true
    
    # Show progress bar
    progress: true
    
    # Preserve file modes
    preserveMode: true
    
    # Preserve timestamps
    preserveTimes: true
    
    # Follow symlinks
    followSymlinks: false
    
    # Recursive copy
    recursive: true
    
    # Exclude patterns
    exclude:
      - "*.log"
      - "node_modules"
      - ".git"
    
    # Chunk size for transfers
    chunkSize: 65536
    
    # Concurrent transfers
    concurrency: 3
```

Использование:
```bash
# Uses compression and progress by default
xec copy ./dist hosts.production:/var/www

# Override compression
xec copy --no-compress large-file.zip hosts.backup:/backup/
```

### Параметры по умолчанию для `forward` {#forward-command-defaults}

Конфигурация проброса портов:

```yaml
commands:
  forward:
    # Dynamic port allocation
    dynamic: true
    
    # Privileged port binding (requires root)
    privileged: false
    
    # Bind address
    bindAddress: "127.0.0.1"
    
    # Keep alive interval
    keepAlive: 30000
    
    # Auto-reconnect
    autoReconnect: true
    
    # Reconnect delay
    reconnectDelay: 5000
    
    # Maximum reconnect attempts
    maxReconnectAttempts: 10
```

Использование:
```bash
# Uses dynamic port allocation
xec forward hosts.database 5432

# Override bind address
xec forward --bind 0.0.0.0 hosts.web 8080
```

### Параметры по умолчанию для `watch` {#watch-command-defaults}

Настройки отслеживания файлов:

```yaml
commands:
  watch:
    # Poll interval in seconds
    interval: 2
    
    # Clear screen before each run
    clear: true
    
    # Run command initially
    initialRun: true
    
    # Debounce delay in milliseconds
    debounce: 500
    
    # File patterns to watch
    patterns:
      - "**/*.js"
      - "**/*.ts"
      - "**/*.json"
    
    # Ignore patterns
    ignore:
      - "**/node_modules/**"
      - "**/.git/**"
      - "**/dist/**"
    
    # Use polling (for network drives)
    usePolling: false
```

Использование:
```bash
# Uses configured watch settings
xec watch "src/**/*.js" "npm test"

# Override interval
xec watch --interval 5 "**/*.py" "python test.py"
```

### Параметры по умолчанию для `logs` {#logs-command-defaults}

Конфигурация просмотра журналов:

```yaml
commands:
  logs:
    # Number of lines to show
    tail: 100
    
    # Follow log output
    follow: false
    
    # Show timestamps
    timestamps: true
    
    # Add target prefix
    prefix: true
    
    # Colorize output
    color: true
    
    # Log level filter
    level: info  # debug, info, warn, error
    
    # Pattern matching
    grep: null
    
    # Output format
    format: text  # text, json, csv
```

Использование:
```bash
# Shows last 100 lines with timestamps
xec logs hosts.production

# Override to follow logs
xec logs --follow containers.app
```

### Параметры по умолчанию для `run` {#run-command-defaults}

Параметры выполнения задач по умолчанию:

```yaml
commands:
  run:
    # Dry run mode
    dryRun: false
    
    # Continue on error
    continueOnError: false
    
    # Show task output
    verbose: false
    
    # Task timeout
    timeout: 3600000  # 1 hour
    
    # Parallel task execution
    parallel: false
    
    # Environment
    env:
      TASK_ENV: production
```

Использование:
```bash
# Uses configured defaults
xec run deploy

# Override timeout
xec run --timeout 7200000 long-task
```

## Глобальные параметры команд {#global-command-options}

Некоторые параметры применяются ко всем командам:

```yaml
commands:
  # Global defaults
  $defaults:
    # Output format
    output: auto  # auto, json, yaml, table
    
    # Quiet mode
    quiet: false
    
    # Verbose mode
    verbose: false
    
    # No color output
    noColor: false
    
    # Debug mode
    debug: false
```

## Параметры по умолчанию для профилей {#profile-specific-defaults}

Переопределение параметров команд для конкретного профиля:

```yaml
profiles:
  development:
    commands:
      in:
        defaultTimeout: 60000  # Longer timeout for dev
      logs:
        follow: true  # Always follow in dev
        tail: 500
  
  production:
    commands:
      in:
        defaultTimeout: 30000
        throwOnNonZeroExit: true
      copy:
        compress: true
        progress: false  # No progress in CI
```

## Параметры по умолчанию для окружений {#environment-specific-defaults}

```yaml
commands:
  in:
    # Use environment variable
    defaultTimeout: ${env.COMMAND_TIMEOUT:30000}
    shell: ${env.SHELL:/bin/bash}
  
  logs:
    tail: ${env.LOG_LINES:100}
    follow: ${env.LOG_FOLLOW:false}
```

## Псевдонимы команд {#command-aliases}

Создание сокращений для команд:

```yaml
commands:
  # Define aliases
  $aliases:
    deploy: "run deploy --profile production"
    test: "run test --verbose"
    sync: "copy --compress --progress"
    tunnel: "forward --dynamic"
    monitor: "logs --follow --tail 200"
```

Использование:
```bash
# Use alias
xec deploy  # Expands to: xec run deploy --profile production
```

## Условные параметры по умолчанию {#conditional-defaults}

Задание параметров по умолчанию на основе условий:

```yaml
commands:
  copy:
    # Conditional compression
    compress: ${vars.environment === 'production'}
    
    # Dynamic concurrency
    concurrency: ${vars.environment === 'production' ? 10 : 3}
```

## Хуки команд {#command-hooks}

Выполнение команд до или после встроенных команд:

```yaml
commands:
  in:
    hooks:
      before:
        - command: echo "Executing on ${target}"
      after:
        - command: echo "Completed with exit code $?"
  
  copy:
    hooks:
      before:
        - command: check-disk-space
      after:
        - command: verify-transfer
```

## Валидация {#validation}

Xec проверяет корректность конфигураций команд:

```yaml
commands:
  in:
    defaultTimeout: 30000  # Valid: number
    # defaultTimeout: "30s"  # Invalid: must be number
    
  logs:
    tail: 100  # Valid: positive number
    # tail: -1  # Invalid: must be positive
```

## Лучшие практики {#best-practices}

### 1. Задавайте разумные значения по умолчанию {#1-set-sensible-defaults}

```yaml
commands:
  in:
    defaultTimeout: 30000  # 30 seconds is reasonable
    throwOnNonZeroExit: true  # Fail fast
  
  copy:
    compress: true  # Save bandwidth
    progress: true  # User feedback
```

### 2. Параметры, зависящие от окружения {#2-environment-aware-defaults}

```yaml
profiles:
  ci:
    commands:
      # CI-specific settings
      on:
        progress: false  # No interactive output
        output: raw      # Machine-readable
      logs:
        color: false     # No ANSI colors
```

### 3. Документируйте пользовательские параметры {#3-document-custom-defaults}

```yaml
commands:
  in:
    # Extended timeout for slow network
    defaultTimeout: 60000  # Note: Increased due to VPN latency
    
  copy:
    # Large chunk size for fast network
    chunkSize: 131072  # 128KB chunks
```

### 4. Используйте профили для вариаций {#4-use-profiles-for-variations}

```yaml
# Base defaults
commands:
  logs:
    tail: 100

# Profile overrides
profiles:
  debug:
    commands:
      logs:
        tail: 1000  # More context when debugging
        level: debug
```

### 5. Храните минимум параметров по умолчанию {#5-keep-defaults-minimal}

```yaml
# Good - only essential defaults
commands:
  in:
    defaultTimeout: 30000

# Avoid - too many defaults
commands:
  in:
    defaultTimeout: 30000
    shell: /bin/bash
    encoding: utf8
    maxBuffer: 10485760
    # ... many more
```

## Примеры {#examples}

### Конфигурация для разработки {#development-configuration}

```yaml
commands:
  in:
    defaultTimeout: 60000  # More time for debugging
    shell: /bin/bash
  
  logs:
    follow: true  # Always follow logs
    tail: 500     # More context
    timestamps: true
    color: true
  
  watch:
    interval: 1   # Faster feedback
    clear: true
    initialRun: true
```

### Конфигурация для продакшена {#production-configuration}

```yaml
commands:
  in:
    defaultTimeout: 30000
    throwOnNonZeroExit: true
  
  on:
    parallel: true
    maxConcurrent: 10
    failFast: true
  
  copy:
    compress: true
    preserveMode: true
    preserveTimes: true
  
  logs:
    tail: 100
    format: json  # Structured logging
```

### Конфигурация для CI/CD {#cicd-configuration}

```yaml
commands:
  # CI-optimized defaults
  in:
    defaultTimeout: 120000  # Longer for builds
    throwOnNonZeroExit: true
  
  on:
    output: raw
    progress: false
  
  logs:
    color: false
    format: text
    timestamps: true
  
  run:
    verbose: true  # Full output in CI
```

## Устранение неполадок {#troubleshooting}

### Параметры по умолчанию не применяются {#defaults-not-applied}

```bash
# Check loaded configuration
xec config show --commands

# Verify specific command defaults
xec config get commands.in

# Test with debug output
xec --debug in hosts.production "echo test"
```

### Переопределение не работает {#override-not-working}

```bash
# Command-line overrides always win
xec in --timeout 5000 hosts.production "echo test"

# Check precedence
# 1. Command-line flags
# 2. Environment variables
# 3. Profile commands
# 4. Global commands
# 5. Built-in defaults
```

### Некорректная конфигурация {#invalid-configuration}

```yaml
# Check for type errors
commands:
  in:
    defaultTimeout: "30s"  # Error: must be number
    # Fix:
    defaultTimeout: 30000
```

## Следующие шаги {#next-steps}

- [Справочник по командам](../../commands/overview.md) — документация по отдельным командам
- [Обзор конфигурации](../overview.md) — основы конфигурации
- [Лучшие практики](../advanced/best-practices.md) — шаблоны конфигурации

## Смотрите также {#see-also}

- [Команда in](../../commands/built-in/in.md) — выполнение на одной цели
- [Команда on](../../commands/built-in/on.md) — выполнение на нескольких целях
- [Команда copy](../../commands/built-in/copy.md) — передача файлов
- [Команда logs](../../commands/built-in/logs.md) — просмотр журналов
