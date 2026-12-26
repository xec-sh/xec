---
title: "on"
description: "Esegui comandi su host SSH"
slug: "/it/docs/commands/built-in/on"
locale: "it"
canonicalId: "commands/built-in/on"
canonicalSha256: "aaf4263dad12af43"
---

# on {#on}

Esegue comandi su host SSH.

## Sinossi {#synopsis}

```bash
xec on [options] <hosts> [command...]
```

## Descrizione {#description}

Il comando `on` esegue comandi, script o task su host SSH remoti. Offre un'esecuzione SSH unificata con supporto per operazioni parallele, corrispondenza tramite pattern e connessioni SSH dirette.

## Argomenti {#arguments}

- `<hosts>` - Specifica dell'host SSH (supporta i pattern)
- `[command...]` - Comando da eseguire (opzionale per le modalità REPL/interattiva)

### Specifica degli host {#host-specification}

Gli host possono essere specificati come:
- `hosts.name` - Host SSH configurato
- `hosts.*` - Tutti gli host SSH configurati
- `hosts.web-*` - Corrispondenza tramite pattern
- `{hosts.web1,hosts.web2}` - Più host specifici
- `user@hostname` - Connessione SSH diretta
- `hostname` - Connessione diretta (utilizza l'utente corrente)

## Opzioni {#options}

### Opzioni comuni {#common-options}

- `-o, --output <format>` - Formato di output: `text` (predefinito), `json`, `yaml`, `csv`
- `-c, --config <path>` - Percorso del file di configurazione

### Opzioni generali {#general-options}

- `-p, --profile <profile>` - Profilo di configurazione da utilizzare
- `-i, --interactive` - Modalità interattiva per selezionare host e opzioni
- `--task <task>` - Esegue un task configurato sugli host
- `--repl` - Avvia una sessione REPL con $target disponibile
- `-t, --timeout <duration>` - Timeout del comando (es. 30s, 5m)
- `-e, --env <key=value>` - Variabili d'ambiente (può essere usato più volte)
- `-d, --cwd <path>` - Directory di lavoro sull'host remoto
- `-u, --user <user>` - Utente con cui eseguire il comando (sovrascrive la configurazione)
- `--parallel` - Esegue su più host in parallelo
- `--max-concurrent <n>` - Numero massimo di esecuzioni simultanee (predefinito: 10)
- `--fail-fast` - Si arresta al primo errore in modalità parallela
- `--max-failures <n>` - Si arresta dopo `n` errori o una percentuale della flotta (`20%`)
- `-v, --verbose` - Abilita l'output dettagliato
- `-q, --quiet` - Sopprime l'output
- `--dry-run` - Mostra un'anteprima dell'esecuzione senza eseguirla

## Esempi {#examples}

### Esecuzione di comandi di base {#basic-command-execution}

Esegue comandi semplici su host SSH:

```bash
# Single host
xec on hosts.web-1 "uptime"

# Multiple hosts with pattern
xec on hosts.web-* "df -h"

# All SSH hosts
xec on hosts.* "date"

# Direct SSH connection
xec on deploy@server.com "ls -la"
```

### Esecuzione parallela {#parallel-execution}

Esegue comandi su più host simultaneamente:

```bash
# Check service status on all web servers
xec on hosts.web-* "systemctl status nginx" --parallel

# Deploy to multiple servers
xec on hosts.app-* "./deploy.sh" --parallel --max-concurrent 5

# Stop on first failure
xec on hosts.* "npm test" --parallel --fail-fast

# Or tolerate a few: stop once a fifth of the fleet has failed
xec on hosts.* "./deploy.sh" --parallel --max-failures 20%
```

Gli output identici vengono raggruppati, in modo che la macchina che differisce sia quella che vedi subito anziché doverla cercare:

```console
$ xec on hosts.web-* "cat /etc/os-release | head -1" --parallel
web-1, web-2, web-4, web-5
  PRETTY_NAME="Ubuntu 24.04.1 LTS"
web-3
  PRETTY_NAME="Ubuntu 22.04.5 LTS"
✓ 5/5 in 1.2s
```

Entrambi i limiti impediscono a nuovi host di *avviarsi*. Gli host già in esecuzione possono completare, così i loro risultati vengono segnalati anziché scartati, e ogni host che non è mai stato avviato viene indicato per nome.

### Esecuzione di script {#script-execution}

Esegue script con contesto SSH:

```bash
# Execute TypeScript script
xec on hosts.db-master ./scripts/backup.ts

# Execute JavaScript file
xec on hosts.worker ./migrate.js

# Script with $target context
xec on hosts.app ./deploy-script.js
```

### Esecuzione di task {#task-execution}

Esegue task configurati sugli host:

```bash
# Run deploy task
xec on hosts.production --task deploy

# Run backup task on all databases
xec on hosts.db-* --task backup --parallel

# Run health check task
xec on hosts.* --task health-check
```

### Modalità REPL {#repl-mode}

Avvia il REPL con contesto SSH:

```bash
# Start REPL for single host
xec on hosts.dev --repl

# Access host in REPL
# > await $target`ls -la`
# > const mem = await $target`free -m`
```

### Modalità interattiva {#interactive-mode}

Usa i prompt interattivi per la configurazione:

```bash
# Interactive host selection and execution
xec on --interactive

# Prompts for:
# - Host selection (single/multiple)
# - Execution type (command/script/task/REPL)
# - Execution options (parallel, timeout, etc.)
```

### Variabili d'ambiente {#environment-variables}

Imposta variabili d'ambiente per l'esecuzione remota:

```bash
# Single variable
xec on hosts.app -e NODE_ENV=production "node server.js"

# Multiple variables
xec on hosts.worker -e DB_HOST=localhost -e DB_PORT=5432 "./process.sh"

# Override PATH
xec on hosts.build -e PATH=/custom/bin:$PATH "which node"
```

### Directory di lavoro {#working-directory}

Imposta la directory di lavoro remota:

```bash
# Change to specific directory
xec on hosts.app -d /var/www/html "git pull"

# Run from user home
xec on hosts.backup -d ~ "./backup.sh"

# Temporary directory
xec on hosts.temp -d /tmp "rm -rf old-files-*"
```

### Controllo del timeout {#timeout-control}

Imposta i timeout di esecuzione:

```bash
# 30 second timeout
xec on hosts.test -t 30s "npm test"

# 5 minute timeout for longer operations
xec on hosts.build -t 5m "make all"

# 1 hour for backup operations
xec on hosts.backup -t 1h "./full-backup.sh"
```

### Sovrascrittura dell'utente {#user-override}

Esegue come un utente diverso:

```bash
# Run as root
xec on hosts.app -u root "apt-get update"

# Run as deploy user
xec on hosts.production -u deploy "./deploy.sh"

# Override configured user
xec on hosts.db -u postgres "psql -c 'SELECT version()'"
```

## Utilizzo avanzato {#advanced-usage}

### Corrispondenza tramite pattern {#pattern-matching}

Usa i pattern per selezionare più host:

```bash
# Wildcard matching
xec on hosts.web-* "nginx -t"

# Brace expansion
xec on {hosts.web1,hosts.web2,hosts.db1} "uptime"

# All hosts
xec on hosts.* "uname -a"

# Complex patterns
xec on "hosts.{prod,staging}-web-*" "systemctl status"
```

### Connessioni SSH dirette {#direct-ssh-connections}

Connettiti a host non presenti nella configurazione:

```bash
# User@host format
xec on admin@192.168.1.100 "ls -la"

# Hostname only (uses current user)
xec on example.com "date"

# Multiple direct connections
xec on user@host1,user@host2 "uptime" --parallel
```

### Controllo dell'esecuzione parallela {#parallel-execution-control}

Regola con precisione l'esecuzione parallela:

```bash
# Limited concurrency
xec on hosts.* "heavy-task.sh" --parallel --max-concurrent 3

# Fail fast on error
xec on hosts.prod-* "test.sh" --parallel --fail-fast

# Progress reporting
xec on hosts.* "backup.sh" --parallel -v
```

### Concatenazione di comandi {#command-chaining}

Esegue più comandi:

```bash
# Sequential commands
xec on hosts.app "cd /app && git pull && npm install && npm run build"

# Conditional execution
xec on hosts.db "pg_isready && pg_dump mydb > backup.sql"

# Pipe operations
xec on hosts.log "tail -f /var/log/app.log | grep ERROR"
```

### Contesto dello script {#script-context}

Gli script hanno accesso al contesto SSH:

```javascript
// deploy.js
const hostname = await $target`hostname`.text();
console.log(`Deploying to ${hostname}`);

await $target`cd /app && git pull`;
await $target`npm install`;
await $target`npm run build`;
```

## Configurazione {#configuration}

Configura gli host SSH in `.xec/config.yaml`:

```yaml
targets:
  hosts:
    web-1:
      type: ssh
      host: 192.168.1.10
      username: deploy
      port: 22
      privateKey: ~/.ssh/id_rsa
    
    db-master:
      type: ssh
      host: db.example.com
      username: admin
      password: $SSH_PASSWORD  # From environment
      
    bastion:
      type: ssh
      host: bastion.example.com
      username: jump
      # SSH config for ProxyJump handled

commands:
  on:
    parallel: true
    maxConcurrent: 10
    timeout: "1m"
```

## Funzionalità SSH {#ssh-features}

### Opzioni di connessione {#connection-options}

Il comando rispetta la configurazione SSH:

```bash
# Uses SSH config file
xec on hosts.configured "date"

# Direct connection with defaults
xec on new-host.com "uptime"

# Connection pooling for efficiency
xec on hosts.* "quick-check" --parallel
```

### Autenticazione {#authentication}

Supporta più metodi di autenticazione:
- Chiavi SSH (preferite)
- SSH agent
- Autenticazione tramite password
- ProxyJump della configurazione SSH

### Pool di connessioni {#connection-pooling}

Le connessioni vengono raggruppate in pool per maggiore efficienza:
- Riutilizza le connessioni esistenti
- I comandi paralleli condividono le connessioni
- Pulizia automatica all'uscita

## Gestione degli errori {#error-handling}

Il comando gestisce gli errori SSH in modo controllato:

- Connessione rifiutata
- Autenticazione non riuscita
- Host irraggiungibile
- Comando non trovato
- Permesso negato
- Timeout superato

Usa `-v, --verbose` per informazioni dettagliate sugli errori.

## Considerazioni sulle prestazioni {#performance-considerations}

- Il pooling delle connessioni riduce l'overhead
- Esecuzione parallela per più host
- Streaming per output di grandi dimensioni
- Efficiente per operazioni in batch

## Note sulla sicurezza {#security-notes}

- Chiavi SSH preferite rispetto alle password
- Password lette dalle variabili d'ambiente
- Dati sensibili non registrati nei log
- Rispetta `known_hosts` di SSH

## Risoluzione dei problemi {#troubleshooting}

### Problemi di connessione {#connection-issues}

```bash
# Test SSH connection
ssh -v user@host

# Check SSH config
cat ~/.ssh/config

# Verify host key
ssh-keyscan hostname
```

### Problemi di autenticazione {#authentication-problems}

```bash
# Check SSH agent
ssh-add -l

# Test with specific key
xec on hosts.server "date"
# Check config for correct key path
```

### Problemi di timeout {#timeout-issues}

```bash
# Increase timeout for slow connections
xec on hosts.remote -t 5m "long-running-task"

# Check network latency
ping hostname
```

## Comandi correlati {#related-commands}

- [in](in.md) - Esegue nei container/pod
- [run](run.md) - Esegue script e task
- [forward](forward.md) - Port forwarding SSH

## Output {#output}

stdout trasporta la risposta; stderr trasporta tutto ciò che riguarda la sua produzione. Avanzamento, avvisi, errori per singolo host e il riepilogo finale sono tutti messaggi diagnostici, quindi `xec on web-1 "cat /etc/hosts" > hosts` scrive il file e nient'altro.

Con un solo host, il suo stdout viene inoltrato byte per byte — nessuna rimozione di spazi, nessun prefisso. Con più host, l'output viene raggruppato come mostrato sopra e il report raggruppato è esso stesso la risposta, quindi viene inviato su stdout.

Lo stderr di un comando raggiunge sempre stderr. Non richiede `--verbose`.

`-o json` sostituisce tutto ciò con un singolo documento:

```json
{
  "command": "uptime",
  "ok": false,
  "total": 3,
  "succeeded": 2,
  "failed": 1,
  "durationMs": 812,
  "targets": [
    { "target": "web-1", "ok": true, "exitCode": 0, "stdout": "…", "stderr": "", "durationMs": 210 }
  ],
  "skipped": []
}
```

Ogni campo è sempre presente, inclusi quelli vuoti.

## Codici di uscita {#exit-codes}

- `0` - Ogni host è riuscito
- Il codice di uscita proprio del comando, quando è stato eseguito un solo host ed è uscito con valore diverso da zero — così `xec on web-1 "test -f /etc/nginx.conf"` può essere usato in un `if`
- `1` - Qualsiasi altro caso: un host irraggiungibile, un pattern che non ha trovato corrispondenze, più host falliti senza un singolo codice da segnalare
