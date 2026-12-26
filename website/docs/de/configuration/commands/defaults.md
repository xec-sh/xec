---
title: "Befehlsstandards"
description: "Standardoptionen für integrierte Xec-Befehle konfigurieren"
slug: "/de/docs/configuration/commands/defaults"
locale: "de"
canonicalId: "configuration/commands/defaults"
canonicalSha256: "6fb16e829e95a7de"
---

# Befehlsstandards {#command-defaults}

Xec ermöglicht es Ihnen, Standardoptionen für integrierte Befehle über den Abschnitt `commands` Ihrer Konfiguration festzulegen. Dadurch erreichen Sie ein einheitliches Verhalten im gesamten Projekt, ohne dieselben Optionen wiederholt angeben zu müssen.

## Übersicht {#overview}

Befehlsstandards gelten für die integrierten Befehle von Xec:
- `xec in` – In einem einzelnen Ziel ausführen
- `xec on` – Auf mehreren Zielen ausführen
- `xec copy` – Dateien zu/von Zielen kopieren
- `xec forward` – Portweiterleitung
- `xec watch` – Überwachen und ausführen
- `xec logs` – Protokolle anzeigen
- `xec run` – Tasks ausführen

## Konfigurationsstruktur {#configuration-structure}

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

## Befehlsspezifische Standards {#command-specific-defaults}

### Standards für den Befehl `in` {#in-command-defaults}

Befehle in einem einzelnen Ziel ausführen:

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

Verwendung:
```bash
# Uses configured defaults
xec in hosts.production "npm run build"

# Override specific default
xec in hosts.production --timeout 60000 "long-task"
```

### Standards für den Befehl `on` {#on-command-defaults}

Auf mehreren Zielen ausführen:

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

Verwendung:
```bash
# Uses parallel execution by default
xec on "hosts.*" "uptime"

# Override to sequential
xec on --no-parallel "hosts.*" "deploy"
```

### Standards für den Befehl `copy` {#copy-command-defaults}

Einstellungen für die Dateiübertragung:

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

Verwendung:
```bash
# Uses compression and progress by default
xec copy ./dist hosts.production:/var/www

# Override compression
xec copy --no-compress large-file.zip hosts.backup:/backup/
```

### Standards für den Befehl `forward` {#forward-command-defaults}

Konfiguration der Portweiterleitung:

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

Verwendung:
```bash
# Uses dynamic port allocation
xec forward hosts.database 5432

# Override bind address
xec forward --bind 0.0.0.0 hosts.web 8080
```

### Standards für den Befehl `watch` {#watch-command-defaults}

Einstellungen für die Dateiüberwachung:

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

Verwendung:
```bash
# Uses configured watch settings
xec watch "src/**/*.js" "npm test"

# Override interval
xec watch --interval 5 "**/*.py" "python test.py"
```

### Standards für den Befehl `logs` {#logs-command-defaults}

Konfiguration der Protokollanzeige:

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

Verwendung:
```bash
# Shows last 100 lines with timestamps
xec logs hosts.production

# Override to follow logs
xec logs --follow containers.app
```

### Standards für den Befehl `run` {#run-command-defaults}

Standards für die Task-Ausführung:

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

Verwendung:
```bash
# Uses configured defaults
xec run deploy

# Override timeout
xec run --timeout 7200000 long-task
```

## Globale Befehlsoptionen {#global-command-options}

Einige Optionen gelten für alle Befehle:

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

## Profilspezifische Standards {#profile-specific-defaults}

Befehlsstandards pro Profil überschreiben:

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

## Umgebungsspezifische Standards {#environment-specific-defaults}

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

## Befehlsaliase {#command-aliases}

Befehlskürzel erstellen:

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

Verwendung:
```bash
# Use alias
xec deploy  # Expands to: xec run deploy --profile production
```

## Bedingte Standards {#conditional-defaults}

Standards anhand von Bedingungen festlegen:

```yaml
commands:
  copy:
    # Conditional compression
    compress: ${vars.environment === 'production'}
    
    # Dynamic concurrency
    concurrency: ${vars.environment === 'production' ? 10 : 3}
```

## Befehls-Hooks {#command-hooks}

Befehle vor/nach integrierten Befehlen ausführen:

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

## Validierung {#validation}

Xec validiert Befehlskonfigurationen:

```yaml
commands:
  in:
    defaultTimeout: 30000  # Valid: number
    # defaultTimeout: "30s"  # Invalid: must be number
    
  logs:
    tail: 100  # Valid: positive number
    # tail: -1  # Invalid: must be positive
```

## Bewährte Praktiken {#best-practices}

### 1. Sinnvolle Standards festlegen {#1-set-sensible-defaults}

```yaml
commands:
  in:
    defaultTimeout: 30000  # 30 seconds is reasonable
    throwOnNonZeroExit: true  # Fail fast
  
  copy:
    compress: true  # Save bandwidth
    progress: true  # User feedback
```

### 2. Umgebungsbewusste Standards {#2-environment-aware-defaults}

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

### 3. Benutzerdefinierte Standards dokumentieren {#3-document-custom-defaults}

```yaml
commands:
  in:
    # Extended timeout for slow network
    defaultTimeout: 60000  # Note: Increased due to VPN latency
    
  copy:
    # Large chunk size for fast network
    chunkSize: 131072  # 128KB chunks
```

### 4. Profile für Varianten nutzen {#4-use-profiles-for-variations}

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

### 5. Standards minimal halten {#5-keep-defaults-minimal}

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

## Beispiele {#examples}

### Entwicklungskonfiguration {#development-configuration}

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

### Produktionskonfiguration {#production-configuration}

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

### CI/CD-Konfiguration {#cicd-configuration}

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

## Fehlerbehebung {#troubleshooting}

### Standards werden nicht angewendet {#defaults-not-applied}

```bash
# Check loaded configuration
xec config show --commands

# Verify specific command defaults
xec config get commands.in

# Test with debug output
xec --debug in hosts.production "echo test"
```

### Überschreibung funktioniert nicht {#override-not-working}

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

### Ungültige Konfiguration {#invalid-configuration}

```yaml
# Check for type errors
commands:
  in:
    defaultTimeout: "30s"  # Error: must be number
    # Fix:
    defaultTimeout: 30000
```

## Nächste Schritte {#next-steps}

- [Befehlsreferenz](../../commands/overview.md) – Dokumentation einzelner Befehle
- [Konfigurationsübersicht](../overview.md) – Grundlagen der Konfiguration
- [Bewährte Praktiken](../advanced/best-practices.md) – Konfigurationsmuster

## Siehe auch {#see-also}

- [in-Befehl](../../commands/built-in/in.md) – Ausführung auf einem einzelnen Ziel
- [on-Befehl](../../commands/built-in/on.md) – Ausführung auf mehreren Zielen
- [copy-Befehl](../../commands/built-in/copy.md) – Dateiübertragungen
- [logs-Befehl](../../commands/built-in/logs.md) – Protokollanzeige
