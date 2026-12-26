---
title: "logs"
description: "Visualizza e trasmetti in streaming i log da qualsiasi target"
slug: "/it/docs/commands/built-in/logs"
locale: "it"
canonicalId: "commands/built-in/logs"
canonicalSha256: "4ccb14bc843ee153"
---

# logs {#logs}

Visualizza e trasmetti in streaming i log dai target su macchine locali, host SSH, container Docker e pod Kubernetes con funzionalità avanzate di filtro e analisi.

## Sinossi {#synopsis}

```bash
xec logs [options] [target] [path]
xec l [options] [target] [path]  # Alias
```

## Descrizione {#description}

Il comando `logs` offre visualizzazione e streaming unificati dei log su tutti i tipi di target nel tuo ambiente Xec. Supporta lo streaming dei log in tempo reale, il filtro tramite pattern, le query basate sul tempo e i task di analisi dei log. Quando non viene specificato alcun target, avvia una modalità interattiva per aiutarti a selezionare i target e configurare le opzioni di visualizzazione.

## Argomenti {#arguments}

- `[target]` - Specifica del target (opzionale per la modalità interattiva)
- `[path]` - Percorso del file di log (obbligatorio per target SSH/locali, opzionale per container/pod)

### Formato dei target {#target-format}

- `local` - Filesystem locale
- `hosts.name` - Host SSH
- `containers.name` - Container Docker
- `pods.name` - Pod Kubernetes
- `containers.*` - Tutti i container (supporto wildcard)
- `hosts.web-*` - Corrispondenza tramite pattern

## Opzioni {#options}

### Opzioni comuni {#common-options}

- `-o, --output <format>` - Formato di output: `text` (predefinito), `json`, `yaml`, `csv`
- `-c, --config <path>` - Percorso del file di configurazione

### Opzioni generali {#general-options}

- `-p, --profile <profile>` - Profilo di configurazione da utilizzare
- `-v, --verbose` - Abilita l'output dettagliato con informazioni di debug
- `-q, --quiet` - Sopprime l'output di avanzamento e metadati
- `--dry-run` - Anteprima delle operazioni sui log senza eseguirle

### Opzioni di visualizzazione dei log {#log-viewing-options}

- `-f, --follow` - Segue l'output dei log (trasmette in streaming i nuovi log in tempo reale)
- `-n, --tail <lines>` - Numero di righe da mostrare dalla fine (predefinito: 50)
- `--since <time>` - Mostra i log a partire dal timestamp (es. 10m, 1h, 2d)
- `--until <time>` - Mostra i log fino al timestamp
- `-t, --timestamps` - Mostra i timestamp insieme alle righe di log
- `--previous` - Mostra i log del container precedente (solo Kubernetes)

### Opzioni specifiche per container/pod {#containerpod-specific-options}

- `--container <name>` - Nome del container (per pod con più container)

### Opzioni di filtro {#filtering-options}

- `-g, --grep <pattern>` - Filtra i log tramite pattern regex
- `-v, --invert` - Inverte la corrispondenza grep (esclude le righe corrispondenti)
- `-A, --after <lines>` - Mostra N righe dopo la corrispondenza grep
- `-B, --before <lines>` - Mostra N righe prima della corrispondenza grep
- `-C, --context <lines>` - Mostra N righe prima e dopo la corrispondenza grep

### Opzioni di formato dell'output {#output-format-options}

- `--no-color` - Disabilita l'output colorato per i livelli di log
- `--json` - Emette i log come JSON con metadati
- `--prefix` - Antepone a ogni riga il nome del target
- `--timestamps` - Aggiunge i timestamp alle righe di log

### Opzioni multi-target {#multi-target-options}

- `--parallel` - Visualizza i log da più target in parallelo
- `--aggregate` - Aggrega i log da più sorgenti (ordinati per tempo)

### Integrazione dei task {#task-integration}

- `--task <task>` - Esegue un task di analisi dei log sui log

## Esempi {#examples}

### Visualizzazione di base dei log {#basic-log-viewing}

Visualizza i log recenti da diversi tipi di target:

```bash
# View container logs
xec logs containers.app

# View SSH host logs
xec logs hosts.web-1 /var/log/nginx/access.log

# View Kubernetes pod logs
xec logs pods.api --tail 100

# View local log file
xec logs local /var/log/system.log
```

### Streaming dei log in tempo reale {#real-time-log-streaming}

Trasmetti i log in diretta con il flag `--follow`:

```bash
# Stream container logs
xec logs containers.app -f

# Stream with limited initial lines
xec logs hosts.web-1 /var/log/app.log -f --tail 20

# Stream from specific container in pod
xec logs pods.worker --container sidecar -f
```

### Filtro basato sul tempo {#time-based-filtering}

Filtra i log per intervallo temporale:

```bash
# Logs from last hour
xec logs containers.db --since 1h

# Logs from specific time range
xec logs hosts.api /var/log/app.log --since "2h ago" --until "1h ago"

# Recent logs with timestamps
xec logs pods.frontend --since 30m --timestamps
```

### Filtro per pattern e ricerca {#pattern-filtering-and-search}

Usa il filtro in stile grep per l'analisi dei log:

```bash
# Find error logs
xec logs containers.app --grep "ERROR|FATAL"

# Exclude debug logs
xec logs hosts.web-1 /var/log/app.log --grep "DEBUG" --invert

# Search with context lines
xec logs pods.api --grep "exception" --context 5

# Complex regex patterns
xec logs containers.* --grep "user.*login.*failed" --before 2 --after 3
```

### Visualizzazione log multi-target {#multi-target-log-viewing}

Visualizza i log da più target simultaneamente:

```bash
# Parallel viewing with prefixes
xec logs containers.* --parallel --prefix

# Sequential viewing from pattern
xec logs hosts.web-* /var/log/nginx/error.log

# Mixed target types
xec logs "containers.app,hosts.backup" --parallel
```

Le letture finite parallele e aggregate attendono ogni sorgente ammessa. Una sorgente fallita fa fallire il comando pur preservando l'output delle sorgenti riuscite. Seguire più sorgenti con `--parallel --follow` annulla e attende la chiusura degli altri stream se uno fallisce.

`--aggregate` ordina un risultato finito. Combinarlo con `--follow` viene rifiutato prima della connessione. Usa `--parallel --follow --prefix` per un output multi-sorgente in diretta. `--dry-run` mostra le operazioni selezionate senza aprire alcuno stream di log.

### Funzionalità specifiche per container e pod {#container-and-pod-specific-features}

Sfrutta le funzionalità specifiche di container e pod:

```bash
# Kubernetes pod logs with timestamps
xec logs pods.database --timestamps --since 10m

# Previous container instance (after restart)
xec logs pods.api --previous

# Specific container in multi-container pod
xec logs pods.worker --container init --tail 50

# Docker logs with since parameter
xec logs containers.web --since 5m --timestamps
```

### Formattazione dell'output {#output-formatting}

Controlla il formato e l'aspetto dell'output:

```bash
# JSON output for parsing
xec logs containers.app --json --tail 10

# Disable colors for pipelines
xec logs hosts.web-1 /var/log/app.log --no-color

# Add prefixes for multi-target clarity
xec logs containers.* --prefix --tail 20

# Combined formatting options
xec logs pods.api --json --timestamps --since 1h
```

### Task di analisi dei log {#log-analysis-tasks}

Esegui task di analisi sui dati di log:

```bash
# Run custom analysis task
xec logs hosts.web-* /var/log/access.log --task analyze-traffic

# Error analysis across containers
xec logs containers.* --task find-errors --since 1d

# Performance analysis with custom task
xec logs pods.database --task performance-check
```

### Modalità interattiva {#interactive-mode}

Usa la modalità interattiva per una visualizzazione guidata dei log:

```bash
# Start interactive mode
xec logs

# The interactive mode will guide you through:
# - Selecting log source type (container, pod, file, syslog)
# - Choosing specific targets
# - Configuring viewing options (tail, follow, search)
# - Setting time ranges and filters
# - Choosing output formats
```

### Casi d'uso avanzati {#advanced-use-cases}

Operazioni e flussi di lavoro complessi sui log:

```bash
# Follow logs with filtering and context
xec logs containers.app -f --grep "ERROR|WARN" --context 2

# Multi-target error hunting
xec logs "containers.*,pods.*" --grep "exception" --parallel --prefix

# Time-windowed analysis
xec logs hosts.api-* /var/log/app.log --since "1h ago" --grep "slow.*query" --context 3

# JSON output for log aggregation
xec logs containers.microservice-* --json --since 30m | jq '.[] | select(.level == "ERROR")'

# Continuous monitoring setup
xec logs pods.critical-service -f --grep "CRITICAL|FATAL" --timestamps
```

## Configurazione dei target {#target-configuration}

I target vengono risolti dal tuo `.xec/config.yaml`:

```yaml
targets:
  hosts:
    web-1:
      type: ssh
      host: 192.168.1.100
      username: deploy
      logPath: /var/log/nginx/access.log  # Default log path
    api-server:
      type: ssh
      host: api.example.com
      username: app
      
  containers:
    app:
      type: docker
      container: my-app-container
    database:
      type: docker
      container: postgres-db
      
  pods:
    frontend:
      type: k8s
      namespace: production
      pod: frontend-abc123
    worker:
      type: k8s
      namespace: default
      pod: worker-def456
      container: main  # Default container for multi-container pods
```

## Specifiche temporali {#time-specifications}

I valori temporali supportano più formati:

### Tempo relativo {#relative-time}
- `5s`, `30s` - Secondi
- `10m`, `45m` - Minuti
- `2h`, `12h` - Ore
- `1d`, `7d` - Giorni

### Tempo assoluto {#absolute-time}
- `2024-01-01T10:00:00Z` - Formato ISO 8601
- `2024-01-01 10:00:00` - Formato standard
- `Jan 1 10:00` - Formato Syslog

### Formato leggibile {#human-friendly}
- `1h ago`, `30m ago` - Descrizioni relative
- `yesterday`, `today` - Riferimenti ai giorni

## Filtro dei pattern nei log {#log-pattern-filtering}

L'opzione `--grep` supporta pattern regex completi:

```bash
# Basic patterns
--grep "ERROR"                    # Simple string match
--grep "ERROR|WARN|FATAL"        # Multiple levels
--grep "user.*login.*failed"     # Complex patterns
--grep "^\d{4}-\d{2}-\d{2}"      # Timestamp patterns
--grep "exception.*stack"        # Multi-word patterns

# With context
--grep "ERROR" --context 3        # 3 lines before and after
--grep "ERROR" --before 2 --after 5  # Asymmetric context

# Inverted matching
--grep "DEBUG|TRACE" --invert     # Exclude debug logs
```

## Formati di output {#output-formats}

Quando stdout non è un terminale (una pipe, CI, `NO_COLOR`), l'output è costituito dalle sole righe di log: nessun colore, nessuno spinner, nessun banner e le corrispondenze grep non vengono racchiuse in sequenze ANSI. `--no-color` forza lo stesso comportamento su un terminale. La modalità follow trasmette le righe nella pipe man mano che arrivano.

### Output standard {#standard-output}
Formato predefinito leggibile con colorazione opzionale:

```
2024-01-01 10:00:00 [INFO] Application started
2024-01-01 10:00:01 [ERROR] Database connection failed
2024-01-01 10:00:02 [WARN] Retrying connection
```

### Output JSON {#json-output}
Output strutturato per l'elaborazione programmatica:

```json
{
  "target": "containers.app",
  "timestamp": "2024-01-01T10:00:00Z",
  "message": "Application started"
}
```

### Output con prefisso {#prefixed-output}
Output multi-target con identificazione del target:

```
[app [docker]] 2024-01-01 10:00:00 Application started
[web-1 [ssh]] 2024-01-01 10:00:01 HTTP request processed
[api [k8s]] 2024-01-01 10:00:02 API call completed
```

## Task di analisi dei log {#log-analysis-tasks-1}

Crea task di analisi personalizzati nella tua configurazione:

```yaml
tasks:
  analyze-errors:
    description: Analyze error patterns in logs
    steps:
      - name: Count errors
        command: |
          grep -c "ERROR" "$LOG_PATH" || echo "0"
      - name: Find common errors
        command: |
          grep "ERROR" "$LOG_PATH" | sort | uniq -c | sort -nr | head -10
          
  performance-check:
    description: Check for performance issues
    steps:
      - name: Slow queries
        command: |
          grep -i "slow.*query" "$LOG_PATH" | wc -l
      - name: High memory usage
        command: |
          grep -i "memory.*high" "$LOG_PATH" | tail -5
```

## Considerazioni sulle prestazioni {#performance-considerations}

### Prestazioni dello streaming {#streaming-performance}
- Usa `--tail` per limitare il volume iniziale dei log
- Applica filtri `--grep` per ridurre l'output
- Valuta `--since` per query delimitate nel tempo

### Operazioni multi-target {#multi-target-operations}
- `--parallel` migliora le prestazioni per più target
- La latenza di rete influisce sulle prestazioni dei target SSH

### File di log di grandi dimensioni {#large-log-files}
- Lo streaming (`-f`) è più efficiente rispetto a grandi letture batch
- Il filtro basato sul tempo (`--since`, `--until`) riduce l'elaborazione
- Il filtro grep viene eseguito alla sorgente quando possibile

## Gestione degli errori {#error-handling}

Scenari di errore comuni e relative soluzioni:

### Target non trovato {#target-not-found}
```bash
Error: Target 'containers.missing' not found
Solution: Check target configuration in .xec/config.yaml
```

### File di log non trovato {#log-file-not-found}
```bash
Error: No such file: /var/log/missing.log
Solution: Verify log file path exists on target
```

### Permesso negato {#permission-denied}
```bash
Error: Permission denied: /var/log/secure
Solution: Ensure SSH user has read access to log files
```

### Container non in esecuzione {#container-not-running}
```bash
Error: Container 'app' is not running
Solution: Start container or check container name
```

## Considerazioni sulla sicurezza {#security-considerations}

### Autenticazione SSH {#ssh-authentication}
- Usa l'autenticazione con chiave SSH quando possibile
- Evita l'autenticazione con password nelle automazioni
- Configura correttamente la verifica delle chiavi host SSH

### Contenuto dei log {#log-content}
- I dati sensibili nei log vengono visualizzati così come sono
- Usa `--grep` per filtrare le informazioni sensibili se necessario
- Valuta politiche di rotazione e conservazione dei log

### Accesso ai file {#file-access}
- Gli utenti SSH necessitano dei permessi di lettura sui file di log
- I log dei container sono accessibili tramite il demone Docker
- I log di Kubernetes richiedono permessi RBAC adeguati

## Comandi correlati {#related-commands}

- [on](on.md) - Esegui comandi su host SSH
- [in](in.md) - Esegui comandi in container/pod
- [copy](copy.md) - Copia file tra target
- [forward](forward.md) - Inoltro delle porte

## Configurazione {#configuration}

Imposta i valori predefiniti del comando in `.xec/config.yaml`:

```yaml
commands:
  logs:
    tail: 100              # Default number of lines
    timestamps: true       # Always show timestamps
    color: true           # Enable colors by default
    follow: false         # Default to batch mode
    prefix: false         # Disable prefixes by default
    since: null           # No default time filter
    grep: null            # No default pattern filter
```

## Codici di uscita {#exit-codes}

- `0` - Successo
- `1` - Errore generico (target non trovato, file non accessibile)
- `2` - Argomenti o opzioni non validi
- `3` - Errore di configurazione
- `4` - Errore di rete/connessione
- `5` - Errore di elaborazione dei log

## Suggerimenti e best practice {#tips-and-best-practices}

### Monitoraggio efficiente dei log {#efficient-log-monitoring}
```bash
# Monitor critical services
xec logs containers.critical -f --grep "ERROR|FATAL" --timestamps

# Track deployment progress
xec logs pods.app -f --since 5m --grep "deploy|start|ready"

# Debug application issues
xec logs hosts.api /var/log/app.log --grep "exception" --context 5
```

### Flussi di lavoro per l'analisi dei log {#log-analysis-workflows}
```bash
# Error trend analysis
xec logs containers.* --since 1d --grep "ERROR" --json | jq -r '.timestamp' | sort | uniq -c

# Performance monitoring
xec logs pods.database --grep "slow.*query" --context 2 --since 1h

# Security monitoring
xec logs hosts.* /var/log/auth.log --grep "failed.*login" --timestamps
```

### Integrazione nell'automazione {#automation-integration}
```bash
# CI/CD log monitoring
xec logs pods.deployment -f --grep "DEPLOY" --json > deployment.log

# Health check automation
xec logs containers.healthcheck --tail 1 --grep "healthy" > /dev/null && echo "OK"

# Alert on errors
xec logs pods.critical --since 5m --grep "FATAL" && ./send-alert.sh
```
