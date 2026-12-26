---
title: "Domyślne ustawienia poleceń"
description: "Konfigurowanie domyślnych opcji dla wbudowanych poleceń Xec"
slug: "/pl/docs/configuration/commands/defaults"
locale: "pl"
canonicalId: "configuration/commands/defaults"
canonicalSha256: "6fb16e829e95a7de"
---

# Domyślne ustawienia poleceń {#command-defaults}

Xec umożliwia konfigurowanie domyślnych opcji dla wbudowanych poleceń w sekcji `commands` pliku konfiguracyjnego. Pozwala to zachować spójne zachowanie w całym projekcie bez wielokrotnego podawania tych samych flag.

## Przegląd {#overview}

Domyślne ustawienia poleceń dotyczą wbudowanych poleceń Xec:
- `xec in` - Wykonanie na pojedynczym celu
- `xec on` - Wykonanie na wielu celach
- `xec copy` - Kopiowanie plików do/z celów
- `xec forward` - Przekierowanie portów
- `xec watch` - Obserwowanie zmian i wykonywanie
- `xec logs` - Przeglądanie logów
- `xec run` - Uruchamianie zadań

## Struktura konfiguracji {#configuration-structure}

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

## Ustawienia domyślne konkretnych poleceń {#command-specific-defaults}

### Ustawienia domyślne polecenia `in` {#in-command-defaults}

Wykonywanie poleceń na pojedynczym celu:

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

Użycie:
```bash
# Uses configured defaults
xec in hosts.production "npm run build"

# Override specific default
xec in hosts.production --timeout 60000 "long-task"
```

### Ustawienia domyślne polecenia `on` {#on-command-defaults}

Wykonywanie na wielu celach:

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

Użycie:
```bash
# Uses parallel execution by default
xec on "hosts.*" "uptime"

# Override to sequential
xec on --no-parallel "hosts.*" "deploy"
```

### Ustawienia domyślne polecenia `copy` {#copy-command-defaults}

Ustawienia transferu plików:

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

Użycie:
```bash
# Uses compression and progress by default
xec copy ./dist hosts.production:/var/www

# Override compression
xec copy --no-compress large-file.zip hosts.backup:/backup/
```

### Ustawienia domyślne polecenia `forward` {#forward-command-defaults}

Konfiguracja przekierowania portów:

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

Użycie:
```bash
# Uses dynamic port allocation
xec forward hosts.database 5432

# Override bind address
xec forward --bind 0.0.0.0 hosts.web 8080
```

### Ustawienia domyślne polecenia `watch` {#watch-command-defaults}

Ustawienia obserwowania plików:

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

Użycie:
```bash
# Uses configured watch settings
xec watch "src/**/*.js" "npm test"

# Override interval
xec watch --interval 5 "**/*.py" "python test.py"
```

### Ustawienia domyślne polecenia `logs` {#logs-command-defaults}

Konfiguracja przeglądania logów:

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

Użycie:
```bash
# Shows last 100 lines with timestamps
xec logs hosts.production

# Override to follow logs
xec logs --follow containers.app
```

### Ustawienia domyślne polecenia `run` {#run-command-defaults}

Domyślne ustawienia wykonywania zadań:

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

Użycie:
```bash
# Uses configured defaults
xec run deploy

# Override timeout
xec run --timeout 7200000 long-task
```

## Globalne opcje poleceń {#global-command-options}

Niektóre opcje dotyczą wszystkich poleceń:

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

## Ustawienia domyślne dla profili {#profile-specific-defaults}

Nadpisywanie domyślnych ustawień poleceń w ramach profilu:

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

## Ustawienia domyślne dla środowisk {#environment-specific-defaults}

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

## Aliasy poleceń {#command-aliases}

Tworzenie skrótów dla poleceń:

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

Użycie:
```bash
# Use alias
xec deploy  # Expands to: xec run deploy --profile production
```

## Warunkowe ustawienia domyślne {#conditional-defaults}

Ustawianie wartości domyślnych na podstawie warunków:

```yaml
commands:
  copy:
    # Conditional compression
    compress: ${vars.environment === 'production'}
    
    # Dynamic concurrency
    concurrency: ${vars.environment === 'production' ? 10 : 3}
```

## Haki poleceń {#command-hooks}

Wykonywanie poleceń przed lub po poleceniach wbudowanych:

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

## Walidacja {#validation}

Xec waliduje konfiguracje poleceń:

```yaml
commands:
  in:
    defaultTimeout: 30000  # Valid: number
    # defaultTimeout: "30s"  # Invalid: must be number
    
  logs:
    tail: 100  # Valid: positive number
    # tail: -1  # Invalid: must be positive
```

## Najlepsze praktyki {#best-practices}

### 1. Ustawiaj rozsądne wartości domyślne {#1-set-sensible-defaults}

```yaml
commands:
  in:
    defaultTimeout: 30000  # 30 seconds is reasonable
    throwOnNonZeroExit: true  # Fail fast
  
  copy:
    compress: true  # Save bandwidth
    progress: true  # User feedback
```

### 2. Domyślne ustawienia zależne od środowiska {#2-environment-aware-defaults}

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

### 3. Dokumentuj niestandardowe ustawienia domyślne {#3-document-custom-defaults}

```yaml
commands:
  in:
    # Extended timeout for slow network
    defaultTimeout: 60000  # Note: Increased due to VPN latency
    
  copy:
    # Large chunk size for fast network
    chunkSize: 131072  # 128KB chunks
```

### 4. Używaj profili dla różnych wariantów {#4-use-profiles-for-variations}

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

### 5. Ograniczaj domyślne ustawienia do minimum {#5-keep-defaults-minimal}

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

## Przykłady {#examples}

### Konfiguracja deweloperska {#development-configuration}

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

### Konfiguracja produkcyjna {#production-configuration}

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

### Konfiguracja CI/CD {#cicd-configuration}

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

## Rozwiązywanie problemów {#troubleshooting}

### Ustawienia domyślne nie są stosowane {#defaults-not-applied}

```bash
# Check loaded configuration
xec config show --commands

# Verify specific command defaults
xec config get commands.in

# Test with debug output
xec --debug in hosts.production "echo test"
```

### Nadpisanie nie działa {#override-not-working}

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

### Nieprawidłowa konfiguracja {#invalid-configuration}

```yaml
# Check for type errors
commands:
  in:
    defaultTimeout: "30s"  # Error: must be number
    # Fix:
    defaultTimeout: 30000
```

## Następne kroki {#next-steps}

- [Dokumentacja poleceń](../../commands/overview.md) - Dokumentacja poszczególnych poleceń
- [Przegląd konfiguracji](../overview.md) - Podstawy konfiguracji
- [Najlepsze praktyki](../advanced/best-practices.md) - Wzorce konfiguracyjne

## Zobacz także {#see-also}

- [Polecenie in](../../commands/built-in/in.md) - Wykonywanie na pojedynczym celu
- [Polecenie on](../../commands/built-in/on.md) - Wykonywanie na wielu celach
- [Polecenie copy](../../commands/built-in/copy.md) - Transfery plików
- [Polecenie logs](../../commands/built-in/logs.md) - Przeglądanie logów
