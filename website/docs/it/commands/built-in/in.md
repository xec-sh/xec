---
title: "in"
description: "Eseguire comandi in container Docker o pod Kubernetes"
slug: "/it/docs/commands/built-in/in"
locale: "it"
canonicalId: "commands/built-in/in"
canonicalSha256: "d24a224d44294ded"
---

# in {#in}

Esegui comandi all'interno di container Docker o pod Kubernetes.

## Sintassi {#synopsis}

```bash
xec in [options] <target> [command...]
```

## Descrizione {#description}

Il comando `in` esegue comandi, script o task all'interno di container Docker e pod Kubernetes. Offre un'interfaccia unificata per l'esecuzione nei container tra diversi runtime.

## Argomenti {#arguments}

- `<target>` - Container o pod di destinazione (supporta i pattern)
- `[command...]` - Comando da eseguire (opzionale, per impostazione predefinita avvia una shell interattiva)

### Pattern dei target {#target-patterns}

- `containers.name` - Container Docker specifico
- `pods.name` - Pod Kubernetes specifico
- `containers.*` - Tutti i container Docker
- `pods.*` - Tutti i pod Kubernetes
- `{containers.web,containers.api}` - Più target specifici

## Opzioni {#options}

### Opzioni comuni {#common-options}

- `-o, --output <format>` - Formato di output: `text` (predefinito), `json`, `yaml`, `csv`
- `-c, --config <path>` - Percorso del file di configurazione

### Opzioni generali {#general-options}

- `-p, --profile <profile>` - Profilo di configurazione da utilizzare
- `-i, --interactive` - Modalità interattiva (collega il terminale al container)
- `--task <task>` - Esegue un task configurato nel target
- `--repl` - Avvia una sessione REPL con $target disponibile
- `-t, --timeout <duration>` - Timeout del comando (ad es. 30s, 5m)
- `-e, --env <key=value>` - Variabili d'ambiente (utilizzabile più volte)
- `-d, --cwd <path>` - Directory di lavoro nel container
- `-u, --user <user>` - Utente con cui eseguire il comando
- `--parallel` - Esegue su più target in parallelo
- `--max-concurrent <n>` - Numero massimo di esecuzioni simultanee (predefinito: 10)
- `--fail-fast` - Interrompe al primo errore in modalità parallela
- `--max-failures <n>` - Interrompe dopo `n` errori o una percentuale della flotta (`20%`)
- `-v, --verbose` - Abilita l'output dettagliato
- `-q, --quiet` - Sopprime l'output
- `--dry-run` - Mostra un'anteprima dell'esecuzione senza avviarla

## Esempi {#examples}

### Esecuzione base di comandi {#basic-command-execution}

Esegui comandi semplici nei container:

```bash
# Execute in Docker container
xec in containers.app "ls -la"

# Execute in Kubernetes pod
xec in pods.webapp "date"

# Check running processes
xec in containers.db "ps aux"

# Run package manager commands
xec in containers.node "npm test"
```

### Shell interattiva {#interactive-shell}

Avvia sessioni di shell interattiva:

```bash
# Interactive shell in container (default)
xec in containers.app

# Interactive shell with specific user
xec in -u root containers.web

# Interactive shell with custom working directory
xec in -d /app containers.api
```

### Esecuzione di script {#script-execution}

Esegui script con il contesto del container:

```bash
# Execute TypeScript script
xec in containers.app ./scripts/deploy.ts

# Execute JavaScript file
xec in pods.worker ./migrate.js

# Script with $target context available
xec in containers.test ./test-runner.js
```

### Esecuzione di task {#task-execution}

Esegui task configurati nei container:

```bash
# Run test task
xec in containers.app --task test

# Run build task
xec in pods.builder --task build

# Run custom task
xec in containers.* --task migrate --parallel
```

### Modalità REPL {#repl-mode}

Avvia una REPL con il contesto del container:

```bash
# Start REPL with $target available
xec in containers.app --repl

# REPL for debugging
xec in pods.api --repl

# Access container filesystem in REPL
# > await $target`ls -la`
# > const config = await $target`cat /app/config.json`
```

### Esecuzione su più target {#multiple-target-execution}

Esegui su più target:

```bash
# Run on all containers
xec in containers.* "date"

# Parallel execution
xec in containers.* "npm test" --parallel

# Specific containers
xec in {containers.web,containers.api} "health-check"
```

### Variabili d'ambiente {#environment-variables}

Imposta le variabili d'ambiente per l'esecuzione:

```bash
# Single environment variable
xec in containers.app -e NODE_ENV=production "npm start"

# Multiple environment variables
xec in pods.worker -e DB_HOST=localhost -e DB_PORT=5432 "./run.sh"

# Override container defaults
xec in containers.test -e DEBUG=true "pytest"

# Forward a variable from this environment, the way `docker run -e` does
xec in containers.app -e AWS_REGION "aws s3 ls"
```

#### Valori dall'archivio dei segreti {#values-from-the-secret-store}

`secret://name` legge il valore dall'archivio di questa macchina e lo passa tramite l'ambiente del processo remoto:

```bash
xec secrets set pgpw            # prompts, or reads stdin when piped
xec in containers.app -e PGPASSWORD=secret://pgpw "psql -c '\\dt'"
```

Il valore non entra mai a far parte della riga di comando — né nella cronologia della shell, né in un log che ripete l'invocazione, né nell'output di `ps` su entrambe le macchine — e viene registrato nel sistema di mascheramento prima di essere trasmesso, così da venire oscurato nell'output, negli eventi e nei messaggi di errore anche se il comando dovesse stamparlo.

Un riferimento a una chiave inesistente fallisce prima che venga eseguito qualsiasi comando, indicando il nome della chiave mancante, anziché interrompere un deploy a metà.

### Directory di lavoro {#working-directory}

Imposta la directory di lavoro per il comando:

```bash
# Change to specific directory
xec in containers.app -d /app/src "npm test"

# Run from project root
xec in pods.builder -d /workspace "make build"

# Temporary directory
xec in containers.temp -d /tmp "./cleanup.sh"
```

### Controllo del timeout {#timeout-control}

Imposta i timeout di esecuzione:

```bash
# 30 second timeout
xec in containers.app -t 30s "npm test"

# 5 minute timeout
xec in pods.migration -t 5m "./migrate.js"

# 1 hour timeout for long tasks
xec in containers.backup -t 1h "./backup.sh"
```

### Contesto utente {#user-context}

Esegui comandi come un utente specifico:

```bash
# Run as root
xec in -u root containers.app "apt-get update"

# Run as application user
xec in -u app containers.web "npm install"

# Run as numeric UID
xec in -u 1000 pods.worker "./script.sh"
```

## Tipi di target {#target-types}

### Container Docker {#docker-containers}

Esegui in container Docker:

```bash
# Named container
xec in containers.myapp "ls"

# Container by ID
xec in containers.abc123 "date"

# All running containers
xec in containers.* "health-check" --parallel
```

### Pod Kubernetes {#kubernetes-pods}

Esegui in pod Kubernetes:

```bash
# Pod in default namespace
xec in pods.webapp "kubectl version"

# Pod with specific container
xec in pods.multi-container "date"
# (uses container from config)

# All pods matching pattern
xec in pods.worker-* "./process.sh" --parallel
```

## Utilizzo avanzato {#advanced-usage}

### Esecuzione parallela {#parallel-execution}

Esegui comandi su più target contemporaneamente:

```bash
# Test all services
xec in containers.* --task test --parallel

# Deploy to multiple pods
xec in pods.app-* "./deploy.sh" --parallel

# Collect logs from all containers
xec in containers.* "tail -n 100 /var/log/app.log" --parallel
```

### Concatenamento di comandi {#command-chaining}

Concatena più comandi:

```bash
# Multiple commands
xec in containers.app "cd /app && npm test && npm build"

# Pipe commands
xec in pods.processor "cat data.json | jq '.items[]' | wc -l"

# Conditional execution
xec in containers.db "pg_isready && psql -c 'SELECT 1'"
```

### Contesto dello script {#script-context}

Gli script hanno accesso al contesto del container:

```javascript
// deploy.js
const output = await $target`npm run build`.text();
console.log(output);

await $target`cp -r dist/* /var/www/`;
```

### Test interattivo {#interactive-testing}

Usa la modalità interattiva per il debug:

```bash
# Debug container issues
xec in -i containers.broken

# Inspect pod filesystem
xec in -i pods.debug

# Test connectivity
xec in -i containers.network
```

## Configurazione {#configuration}

Configura i valori predefiniti in `.xec/config.yaml`:

```yaml
targets:
  containers:
    app:
      type: docker
      container: my-app
      workdir: /app
      user: node
      shell: /bin/bash
    
  pods:
    worker:
      type: k8s
      namespace: production
      pod: worker-deployment-abc123
      container: worker  # For multi-container pods

commands:
  in:
    timeout: "1m"
    parallel: false
    env:
      - NODE_ENV=production
```

## Funzionalità specifiche per Docker {#docker-specific-features}

### Opzioni di Docker Exec {#docker-exec-options}

Il comando si traduce in `docker exec` con opzioni:

```bash
# Basic execution
xec in containers.app "ls"
# → docker exec app ls

# With user and workdir
xec in -u root -d /tmp containers.app "pwd"
# → docker exec -u root -w /tmp app pwd

# Interactive
xec in -i containers.app
# → docker exec -it app /bin/sh
```

### Stati del container {#container-states}

- Il container deve essere in esecuzione
- Usa il nome o l'ID del container
- Supporta la corrispondenza tramite pattern sui nomi

## Funzionalità specifiche per Kubernetes {#kubernetes-specific-features}

### Opzioni di Kubectl Exec {#kubectl-exec-options}

Il comando si traduce in `kubectl exec` con opzioni:

```bash
# Basic execution
xec in pods.webapp "ls"
# → kubectl exec webapp -- ls

# With namespace (from config)
xec in pods.webapp "date"
# → kubectl exec -n production webapp -- date

# Specific container in pod
xec in pods.multi "ps"
# → kubectl exec multi -c app -- ps
```

### Selezione del pod {#pod-selection}

- Il pod deve essere nello stato Running
- Namespace preso dalla configurazione
- Selezione del container per i pod multi-container

## Gestione degli errori {#error-handling}

Il comando gestisce gli errori comuni:

- Container/pod non trovato
- Container non in esecuzione
- Comando non trovato nel container
- Permesso negato
- Timeout superato

Usa `-v, --verbose` per informazioni dettagliate sugli errori.

## Considerazioni sulle prestazioni {#performance-considerations}

- I comandi vengono eseguiti direttamente nei container (nessun overhead SSH)
- Esecuzione parallela per più target
- Elaborazione in streaming per output di grandi dimensioni
- Efficiente per operazioni in batch

## Note sulla sicurezza {#security-notes}

- Rispetta i permessi dell'utente nel container
- Le variabili d'ambiente non vengono registrate nei log
- I comandi sensibili dovrebbero usare `--quiet`
- Modalità interattiva per input sicuri

## Risoluzione dei problemi {#troubleshooting}

### Container non trovato {#container-not-found}

```bash
# List available containers
docker ps

# Check configuration
xec inspect containers
```

### Pod non pronto {#pod-not-ready}

```bash
# Check pod status
kubectl get pods

# Wait for pod ready
kubectl wait --for=condition=ready pod/webapp
```

### Permesso negato {#permission-denied}

```bash
# Run as root
xec in -u root containers.app "chmod +x script.sh"

# Check container user
xec in containers.app "whoami"
```

## Comandi correlati {#related-commands}

- [on](on.md) - Esegui comandi su host SSH
- [run](run.md) - Esegui script e task
- [logs](logs.md) - Visualizza i log di container/pod

## Output {#output}

stdout trasporta la risposta; stderr trasporta tutto ciò che riguarda la sua produzione. Con un singolo target, il relativo stdout viene passato byte per byte, quindi `xec in app "cat /etc/hosts" > hosts` scrive il file e nient'altro. Con più target, gli output identici vengono raggruppati in modo che sia visibile quello che differisce. Lo stderr proprio di un comando raggiunge sempre stderr, senza bisogno di `--verbose`.

`-o json` sostituisce tutto ciò con un singolo documento — con la stessa struttura prodotta da [on](on.md), così uno script che legge l'uno legge anche l'altro.

## Codici di uscita {#exit-codes}

- `0` - Tutti i target sono riusciti
- Il codice di uscita proprio del comando, quando è stato eseguito un solo target ed è terminato con codice diverso da zero — così `xec in app "test -f /etc/passwd"` può essere usato in un `if`
- `1` - Qualsiasi altro caso: un target non raggiungibile, un pattern che non ha corrisposto a nulla, più target falliti senza un singolo codice da riportare
