---
title: "docker"
description: "Gestisci container, immagini, reti e volumi Docker dalla CLI di Xec"
slug: "/it/docs/commands/built-in/docker"
locale: "it"
canonicalId: "commands/built-in/docker"
canonicalSha256: "d2af537bcfee58bf"
---

# docker {#docker}

Gestisci container, immagini, reti e volumi Docker.

## Sinossi {#synopsis}

```bash
xec docker [options] <subcommand>
xec d <subcommand>              # alias
```

## Descrizione {#description}

Il comando `docker` racchiude le operazioni Docker più comuni: ciclo di vita dei container, build delle immagini, reti, volumi, Compose, Swarm e un insieme di servizi di sviluppo preconfigurati (Redis, PostgreSQL, Kafka e altri) che si avviano con una sola riga.

Docker deve essere installato e il demone deve essere in esecuzione.

## Opzioni globali {#global-options}

- `-o, --output <format>` - Formato di output: `text` (predefinito), `json`, `yaml`, `csv`
- `-c, --config <path>` - Percorso del file di configurazione
- `--dry-run` - Anteprima delle operazioni senza eseguirle

## Sottocomandi {#subcommands}

### Container {#containers}

```bash
xec docker container <cmd>      # alias: c
```

- `run [options] <image>` - Avvia un nuovo container
  - `-n, --name <name>`, `-p, --ports <ports...>`, `-v, --volumes <volumes...>`, `-e, --env <env...>`
  - `--network <network>`, `--workdir <dir>`, `--user <user>`, `--entrypoint <cmd>`
  - `-d, --detached`, `--rm`, `-i, --interactive`, `-t, --tty`
  - `--restart <policy>`, `--label <labels...>`, `--privileged`
- `exec [options] <container> <command...>` - Esegue un comando in un container in esecuzione
  - `-i, --interactive`, `-t, --tty`, `--user <user>`, `--workdir <dir>`
- `stop [options] <containers...>` - Arresta i container (`-t, --time <seconds>`, predefinito 10)
- `remove [options] <containers...>` - Rimuove i container (`-f, --force`); alias `rm`
- `logs [options] <container>` - Visualizza i log (`-f, --follow`, `--tail <lines>`, `--since <time>`, `--timestamps`)

### Immagini {#images}

```bash
xec docker image <cmd>          # alias: i
```

- `build [options] <context>` - Esegue la build da un Dockerfile
  - `-t, --tag <tag>`, `-f, --file <dockerfile>`, `--no-cache`, `--pull`
  - `--platform <platform>`, `--build-arg <args...>`, `--target <stage>`, `--quiet`
- `pull <image>` - Scarica un'immagine da un registry
- `remove [options] <images...>` - Rimuove immagini (`-f, --force`); alias `rmi`
- `list` - Elenca le immagini; alias `ls`

### Servizi preconfigurati {#pre-configured-services}

```bash
xec docker service <cmd>        # alias: s
```

Servizi di sviluppo in una riga. Ciascuno accetta `-p, --port`, `-n, --name`, `--version <tag>`, `--persistent` e `--data-path <path>`; i flag specifici del servizio sono elencati di seguito.

`--persistent` da solo è sufficiente: senza `--data-path`, i dati vengono salvati in un volume Docker con nome derivato dal nome del container, che sopravvive al container. La rimozione di un servizio conserva i percorsi dati e i volumi forniti dall'utente. Un cluster Redis rimuove solo la rete creata da quell'istanza; una rete condivisa esistente viene conservata. Le operazioni di arresto o rimozione fallite vengono segnalate come errori, inclusi i nodi lasciati da un avvio incompleto.

L'avvio del cluster Redis verifica ogni nodo e l'appartenenza prevista prima di terminare. Il riavvio dei nodi salvati conserva la configurazione del cluster invece di eseguire un altro comando di creazione del cluster.

Il preset SSH utilizza il trasporto Core SSH/SFTP per comandi e trasferimento file. Le sue opzioni programmatiche `connection` utilizzano la stessa policy per le chiavi host dei normali target SSH, inclusi `knownHostsPath` e `hostKeyChecking`; il preset non disabilita la verifica né invoca un helper per le password separato.

- `redis` - Redis (`--password`, `--config-path`)
- `postgres` - PostgreSQL (`--password`, `--user`, `--database`)
- `mysql` - MySQL (`--password`, `--database`)
- `mongodb` - MongoDB (`--root-user`, `--root-password`, `--database`, `--replica-set`)
- `redis-cluster` - Cluster Redis (`-m, --masters`, `-r, --replicas`, `-p, --base-port`, `--password`, `--network`)
- `kafka` - Kafka con Zookeeper (`--zookeeper <connection>`, `--broker-id <id>`, `--network`)
- `rabbitmq` - RabbitMQ (`-m, --management-port`, `--user`, `--password`, `--vhost`)
- `elasticsearch` - Elasticsearch (`--single-node`). Un singolo container può essere eseguito solo come nodo singolo, quindi `--no-single-node` viene rifiutato invece di essere ignorato silenziosamente; per un vero cluster, descrivi i nodi in un file compose o come target separati.
- `ssh` - Container server SSH per i test (`--user`, `--password`, `--pubkey <path>`, `--authorized-keys <path>`)
- `list` - Elenca i servizi disponibili; alias `ls`

### Compose {#compose}

```bash
xec docker compose <cmd>        # alias: dc
```

- `up [options]` - Crea e avvia i servizi (`-f, --file`, `-p, --project`, `-d, --detached`, `--build`, `--profile <profiles...>`)
- `down [options]` - Arresta e rimuove i servizi (`-f, --file`, `-p, --project`, `-v, --volumes`, `--rmi`)

### Reti {#networks}

```bash
xec docker network <cmd>        # alias: n
```

- `create [options] <name>` - Crea una rete (`-d, --driver`, `--subnet`, `--gateway`, `--ip-range`, `--attachable`, `--internal`, `--label <labels...>`)
- `remove <name>` - Rimuove una rete; alias `rm`

### Volumi {#volumes}

```bash
xec docker volume <cmd>         # alias: v
```

- `create [options] <name>` - Crea un volume (`-d, --driver`, `--label <labels...>`, `--opt <options...>`)
- `remove [options] <name>` - Rimuove un volume (`-f, --force`); alias `rm`

### Swarm {#swarm}

- `swarm init [options]` - Inizializza uno swarm (`--advertise-addr`, `--listen-addr`, `--data-path-addr`)
- `swarm leave [options]` - Esce dallo swarm (`-f, --force`)

### Scorciatoie {#shortcuts}

- `ps [options]` - Elenca i container (`-a, --all`)
- `images` - Elenca le immagini
- `prune [options]` - Rimuove i dati inutilizzati (`-a, --all` include anche le immagini, `-v, --volumes`)
- `quick-start` - Avvio interattivo dei servizi

## Esempi {#examples}

### Container e immagini {#containers-and-images}

```bash
# Run a container with ports and a mounted volume
xec docker container run nginx:alpine -n web -p 8080:80 -v ./html:/usr/share/nginx/html -d

# Execute a command inside it
xec docker container exec web "nginx -t"

# Follow its logs
xec docker container logs web -f

# Build and tag an image
xec docker image build . -t my-app:latest

# Clean up
xec docker container stop web
xec docker container rm web
```

### Servizi di sviluppo {#development-services}

```bash
# Redis on the default port
xec docker service redis

# PostgreSQL with a persistent data directory
xec docker service postgres --password secret --persistent --data-path ./pgdata

# A three-master Redis cluster
xec docker service redis-cluster --masters 3 --replicas 1

# See what is available
xec docker service list
```

### Compose {#compose-1}

```bash
xec docker compose up --build
xec docker compose down -v
```

### Manutenzione {#housekeeping}

```bash
xec docker ps -a
xec docker prune --all --volumes
```

## Comandi correlati {#related-commands}

- [in](./in.md) - Esegui comandi nei container dichiarati come target
- [logs](./logs.md) - Trasmetti i log in streaming da qualsiasi target
- [copy](./copy.md) - Copia file da e verso i container

## Vedi anche {#see-also}

- [Target Docker](../../configuration/targets/docker-targets.md) - Dichiarare i container in `.xec/config.yaml`
- [Esecuzione Docker](../../targets/docker/overview.md) - L'adapter Docker e l'API fluente
