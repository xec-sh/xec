---
title: "forward"
description: "Inoltra le porte dai target remoti alla macchina locale"
slug: "/it/docs/commands/built-in/forward"
locale: "it"
canonicalId: "commands/built-in/forward"
canonicalSha256: "89cb639e31cc7713"
---

# forward {#forward}

Inoltra le porte tra il sistema locale e i target remoti (host SSH, container Docker, pod Kubernetes).

## Sintassi {#synopsis}

```bash
xec forward [options] <target> <port-mapping>
xec fwd [options] <target> <port-mapping>  # Alias
```

## Descrizione {#description}

Il comando `forward` stabilisce tunnel di inoltro delle porte (port forwarding) tra la macchina locale e i target remoti. Supporta il port forwarding SSH, la mappatura delle porte dei container Docker e il port forwarding dei pod Kubernetes.

## Argomenti {#arguments}

- `<target>` - Target da cui inoltrare (host SSH, container Docker o pod Kubernetes)
- `<port-mapping>` - Specifica della mappatura delle porte (vedere il Formato della mappatura delle porte qui sotto)

### Formato della mappatura delle porte {#port-mapping-format}

Le mappature delle porte possono essere specificate come:
- `PORT` - Inoltra lo stesso numero di porta (locale:PORT → remoto:PORT)
- `LOCAL:REMOTE` - Inoltra una porta locale verso una porta remota diversa
- `0:REMOTE` - Seleziona automaticamente una porta locale disponibile
- `PORT1,PORT2` - Inoltra più porte (separate da virgola)
- `LOCAL1:REMOTE1,LOCAL2:REMOTE2` - Mappature personalizzate multiple

## Opzioni {#options}

### Opzioni comuni {#common-options}

- `-o, --output <format>` - Formato di output: `text` (predefinito), `json`, `yaml`, `csv`
- `-c, --config <path>` - Percorso del file di configurazione

### Opzioni generali {#general-options}

- `-p, --profile <profile>` - Profilo di configurazione da utilizzare
- `-i, --interactive` - Modalità interattiva per configurare il port forwarding
- `-b, --bind <address>` - Indirizzo di bind locale (predefinito: 127.0.0.1)
- `-r, --reverse` - Port forwarding inverso (da remoto a locale) - solo per target SSH
- `--background` - Esegue il port forwarding in background
- `-v, --verbose` - Abilita l'output dettagliato
- `-q, --quiet` - Sopprime l'output
- `--dry-run` - Mostra un'anteprima del port forwarding senza stabilire la connessione

## Esempi {#examples}

### Port forwarding di base {#basic-port-forwarding}

Inoltra le porte dei servizi più comuni:

```bash
# Forward PostgreSQL from SSH host
xec forward hosts.db 5432

# Forward MySQL from Docker container
xec forward containers.mysql 3306

# Forward Redis from Kubernetes pod
xec forward pods.redis 6379
```

### Mappatura personalizzata delle porte {#custom-port-mapping}

Mappa su porte locali diverse:

```bash
# Forward remote port 80 to local port 8080
xec forward pods.webapp 8080:80

# Forward remote PostgreSQL to local port 15432
xec forward hosts.database 15432:5432

# Forward multiple services
xec forward hosts.server 8080:80,8443:443
```

### Selezione automatica della porta {#auto-port-selection}

Lascia che Xec scelga porte locali disponibili:

```bash
# Auto-select local port for remote service
xec forward hosts.api 0:3000

# Auto-select for multiple ports
xec forward containers.app 0:8080,0:9090
```

### Indirizzi di bind diversi {#different-bind-addresses}

Controlla l'indirizzo di bind locale:

```bash
# Bind to all interfaces (accessible from network)
xec forward --bind 0.0.0.0 hosts.web 8080:80

# Bind to specific interface
xec forward --bind 192.168.1.100 containers.api 3000

# Default: localhost only (127.0.0.1)
xec forward hosts.db 5432
```

### Modalità background {#background-mode}

Esegui il port forwarding in background:

```bash
# Start forwarding in background
xec forward --background pods.service 8080

# Multiple background forwards
xec forward --background hosts.db 5432
xec forward --background hosts.cache 6379
```

### Modalità interattiva {#interactive-mode}

Usa i prompt interattivi per la configurazione:

```bash
# Interactive setup
xec forward -i

# Prompts for:
# - Target type (SSH/Docker/Kubernetes)
# - Specific target selection
# - Remote port
# - Local port configuration
# - Additional options
```

## Tipi di target {#target-types}

### Host SSH {#ssh-hosts}

Inoltra le porte tramite tunnel SSH:

```bash
# Basic SSH forwarding
xec forward hosts.prod 3000

# Multiple SSH forwards
xec forward hosts.gateway 80,443,3306

# Custom SSH host configuration
xec forward hosts.bastion 22222:22
```

### Container Docker {#docker-containers}

Inoltra le porte dai container Docker:

```bash
# Forward from running container
xec forward containers.webapp 8080

# Forward multiple container ports
xec forward containers.stack 3000,3001,3002

# Uses Docker networking internally
xec forward containers.db 27017
```

### Pod Kubernetes {#kubernetes-pods}

Inoltra le porte dai pod Kubernetes:

```bash
# Forward from pod
xec forward pods.frontend 3000

# Forward with namespace (from config)
xec forward pods.backend 8080

# Multiple pod ports
xec forward pods.monitoring 9090,9093,3000
```

## Utilizzo avanzato {#advanced-usage}

### Inoltro multiplo di porte {#multiple-port-forwarding}

Inoltra più porte contemporaneamente:

```bash
# Forward web and API ports
xec forward hosts.server 80,443,3000,8080

# Different local/remote mappings
xec forward containers.stack 8080:80,8443:443,13306:3306

# Mix auto and fixed ports
xec forward pods.services 0:9090,8080:8080,0:3000
```

### Catene di tunnel {#tunnel-chains}

Crea scenari di inoltro complessi:

```bash
# Forward through jump host (configured in SSH)
xec forward hosts.internal-db 5432

# Access container through SSH tunnel
xec forward hosts.docker-host 8080:80

# Kubernetes through bastion
xec forward hosts.k8s-bastion 6443:6443
```

### Service discovery {#service-discovery}

Utilizzo con pattern di service discovery:

```bash
# Forward all database ports
xec forward hosts.db 5432,6379,27017

# Forward monitoring stack
xec forward pods.monitoring 3000,9090,9093,8086

# Forward development services
xec forward containers.dev 3000,3001,4200,8080
```

## Configurazione {#configuration}

Imposta le opzioni predefinite di `forward` in `.xec/config.yaml`:

```yaml
targets:
  hosts:
    database:
      type: ssh
      host: db.internal
      username: deploy
      # SSH config for tunneling
      localForward:
        - 5432:localhost:5432
        - 6379:localhost:6379

commands:
  forward:
    bind: "127.0.0.1"
    background: false
```

## Sicurezza di rete {#network-security}

### Sicurezza dell'indirizzo di bind {#bind-address-security}

- `127.0.0.1` (predefinito) - Solo accesso locale
- `0.0.0.0` - Accessibile dalla rete (usare con cautela)
- IP specifico - Associa a un'interfaccia di rete specifica

### Considerazioni sul firewall {#firewall-considerations}

```bash
# Local-only (safe default)
xec forward hosts.db 5432

# Network accessible (requires firewall rules)
xec forward --bind 0.0.0.0 hosts.api 8080

# Check local port usage
netstat -an | grep LISTEN
```

## Risoluzione dei problemi {#troubleshooting}

### Problemi comuni {#common-issues}

**Porta già in uso:**
```bash
# Use different local port
xec forward hosts.service 18080:8080

# Or auto-select
xec forward hosts.service 0:8080
```

**Permesso negato (porte < 1024):**
```bash
# Use higher local port
xec forward hosts.web 8080:80

# Or use sudo (not recommended)
sudo xec forward hosts.web 80
```

**Connessione rifiutata:**
- Verifica che il servizio di destinazione sia in esecuzione
- Controlla le regole del firewall
- Conferma la configurazione del target

### Debug {#debugging}

```bash
# Verbose output for debugging
xec forward -v hosts.service 3000

# Dry run to test configuration
xec forward --dry-run pods.app 8080:80

# Check active forwards
ps aux | grep "xec forward"
netstat -an | grep LISTEN
```

## Pulizia {#cleanup}

I port forward vengono ripuliti automaticamente quando:
- Il processo viene terminato (Ctrl+C)
- La sessione del terminale termina
- Il sistema viene arrestato

Per gli inoltri in background:
```bash
# Find forward processes
ps aux | grep "xec forward"

# Kill specific forward
kill <pid>

# Kill all forwards
pkill -f "xec forward"
```

## Considerazioni sulle prestazioni {#performance-considerations}

- L'inoltro SSH aggiunge un sovraccarico dovuto alla crittografia
- L'inoltro Docker utilizza socat per garantire efficienza
- L'inoltro Kubernetes utilizza kubectl nativo
- Più porte condividono lo stesso tunnel quando possibile

## Limitazioni {#limitations}

- L'inoltro inverso (`-r`) è disponibile solo per target SSH
- L'inoltro UDP non è supportato
- Il port forwarding dinamico (SOCKS) non è disponibile
- Massimo 65535 porte per target

## Comandi correlati {#related-commands}

- [on](on.md) - Esegui comandi su host SSH
- [in](in.md) - Esegui comandi in container/pod
- [copy](copy.md) - Trasferisci file da/verso i target

## Codici di uscita {#exit-codes}

- `0` - Successo, inoltro stabilito
- `1` - Errore generico
- `2` - Argomenti non validi
- `3` - Target non trovato
- `4` - Binding della porta non riuscito
- `5` - Errore di rete
