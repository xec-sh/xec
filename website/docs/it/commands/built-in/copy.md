---
title: "copy"
description: "Copiare file e directory tra target diversi"
slug: "/it/docs/commands/built-in/copy"
locale: "it"
canonicalId: "commands/built-in/copy"
canonicalSha256: "5b38083cf450e5d7"
---

# copy {#copy}

Copia file e directory tra target diversi (macchina locale, host SSH, container Docker, pod Kubernetes).

## Sintassi {#synopsis}

```bash
xec copy [options] <source> <destination>
xec cp [options] <source> <destination>  # Alias
```

## Descrizione {#description}

Il comando `copy` trasferisce file e directory tra i diversi target dell'ambiente Xec. Supporta la copia tra qualsiasi combinazione di filesystem locale, host SSH, container Docker e pod Kubernetes.

## Argomenti {#arguments}

- `<source>` - Percorso di origine nel formato `[target:]path`
- `<destination>` - Percorso di destinazione nel formato `[target:]path`

### Formato dei percorsi {#path-format}

I percorsi possono essere specificati come:
- `path` - Percorso locale (relativo o assoluto)
- `local:path` - Percorso locale esplicito
- `hosts.name:path` - Percorso su host SSH
- `containers.name:path` - Percorso in container Docker
- `pods.name:path` - Percorso in pod Kubernetes

## Opzioni {#options}

### Opzioni comuni {#common-options}

- `-o, --output <format>` - Formato di output: `text` (predefinito), `json`, `yaml`, `csv`
- `-c, --config <path>` - Percorso del file di configurazione

### Opzioni generali {#general-options}

- `-p, --profile <profile>` - Profilo di configurazione da utilizzare
- `-i, --interactive` - Modalità interattiva per selezionare file e opzioni
- `-r, --recursive` - Copia le directory ricorsivamente
- `--preserve` - Preserva gli attributi dei file (timestamp, permessi)
- `-f, --force` - Forza la sovrascrittura dei file esistenti
- `--parallel` - Copia più file in parallelo
- `--max-concurrent <n>` - Numero massimo di operazioni di copia simultanee (predefinito: 4)
- `-v, --verbose` - Abilita l'output dettagliato
- `-q, --quiet` - Sopprime l'output
- `--dry-run` - Mostra un'anteprima delle operazioni di copia senza eseguirle

## Esempi {#examples}

### Copia base di file {#basic-file-copy}

Copia un singolo file dal sistema locale a un host remoto:

```bash
# Copy file to SSH host
xec copy ./config.json hosts.web-server:/etc/app/config.json

# Copy file from Docker container
xec copy containers.app:/app/data.csv ./backup/data.csv

# Copy file from Kubernetes pod
xec copy pods.database:/var/lib/mysql/backup.sql ./backups/
```

### Copia di directory {#directory-copy}

Copia intere directory con il flag `-r`:

```bash
# Copy directory to Docker container
xec copy -r ./src containers.app:/app/src

# Copy directory from SSH host
xec copy -r hosts.backup:/var/backups/ ./local-backups/

# Copy with attribute preservation
xec copy -r --preserve ./build/ hosts.prod:/var/www/html/
```

### Target multipli {#multiple-targets}

Copia da/verso più target usando caratteri jolly:

```bash
# Copy from all containers
xec copy containers.*:/app/config.json ./configs/{name}.json

# Copy to multiple SSH hosts
xec copy ./deploy.sh hosts.web-*:/tmp/deploy.sh

# Copy between multiple targets
xec copy containers.app:/data/* hosts.backup:/backup/app/
```

### Copia tra target diversi {#cross-target-copy}

Copia direttamente tra diversi tipi di target:

```bash
# From Docker to SSH
xec copy containers.db:/backup.sql hosts.backup:/var/backups/

# From SSH to Kubernetes
xec copy hosts.source:/data/* pods.processor:/input/

# From Kubernetes to Docker
xec copy pods.app:/logs/* containers.logstash:/data/
```

### Utilizzo avanzato {#advanced-usage}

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

## Pattern e caratteri jolly {#patterns-and-wildcards}

Il comando `copy` supporta diverse modalità di corrispondenza dei pattern:

- `*` - Corrisponde a qualsiasi carattere
- `?` - Corrisponde a un singolo carattere
- `{a,b,c}` - Espansione tra parentesi graffe
- `**` - Corrispondenza ricorsiva (se usata nei percorsi)

```bash
# Copy all log files
xec copy hosts.server:/var/log/*.log ./logs/

# Copy specific file types
xec copy ./src/**/*.js containers.app:/app/src/

# Copy from multiple specific targets
xec copy {hosts.web1,hosts.web2}:/etc/nginx/nginx.conf ./configs/
```

## Risoluzione dei target {#target-resolution}

I target vengono risolti dal file `.xec/config.yaml`:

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

## Considerazioni sulle prestazioni {#performance-considerations}

- Usa `--parallel` per operazioni su più file
- Regola `--max-concurrent` in base alla capacità della rete
- I file di grandi dimensioni vengono trasferiti in streaming, senza essere caricati interamente in memoria
- Per le operazioni lunghe viene mostrato un indicatore di avanzamento

## Gestione degli errori {#error-handling}

Il comando gestisce in modo ordinato gli errori più comuni:

- File di origine non trovato
- Permesso negato nella destinazione
- Problemi di connettività di rete
- Target non accessibile
- Spazio su disco insufficiente

Usa `-v, --verbose` per informazioni dettagliate sugli errori.

## Note sulla sicurezza {#security-notes}

- L'autenticazione con chiave SSH è preferibile alle password
- I permessi dei file vengono preservati con `--preserve`
- I file temporanei vengono rimossi in caso di errore
- I dati sensibili non vengono registrati nei log in modalità dettagliata

## Comandi correlati {#related-commands}

- [on](on.md) - Esegui comandi su host SSH
- [in](in.md) - Esegui comandi in container/pod
- [watch](watch.md) - Monitora le modifiche ai file

## Configurazione {#configuration}

I valori predefiniti del comando possono essere impostati in `.xec/config.yaml`:

```yaml
commands:
  copy:
    recursive: true
    preserve: true
    maxConcurrent: 8
```

## Codici di uscita {#exit-codes}

- `0` - Operazione riuscita
- `1` - Errore generico
- `2` - Argomenti non validi
- `3` - Origine non trovata
- `4` - Errore di destinazione
- `5` - Errore di rete
