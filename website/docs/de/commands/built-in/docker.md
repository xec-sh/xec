---
title: "docker"
description: "Docker-Container, -Images, -Netzwerke und -Volumes über die Xec-CLI verwalten"
slug: "/de/docs/commands/built-in/docker"
locale: "de"
canonicalId: "commands/built-in/docker"
canonicalSha256: "d2af537bcfee58bf"
---

# docker {#docker}

Docker-Container, -Images, -Netzwerke und -Volumes verwalten.

## Syntax {#synopsis}

```bash
xec docker [options] <subcommand>
xec d <subcommand>              # alias
```

## Beschreibung {#description}

Der Befehl `docker` kapselt gängige Docker-Operationen: Container-Lebenszyklus, Image-Builds, Netzwerke, Volumes, Compose, Swarm sowie eine Reihe vorkonfigurierter Entwicklungsdienste (Redis, PostgreSQL, Kafka und weitere), die sich mit einer einzigen Zeile starten lassen.

Docker muss installiert sein und der Daemon muss laufen.

## Globale Optionen {#global-options}

- `-o, --output <format>` - Ausgabeformat: `text` (Standard), `json`, `yaml`, `csv`
- `-c, --config <path>` - Pfad zur Konfigurationsdatei
- `--dry-run` - Vorschau der Operationen ohne Ausführung

## Unterbefehle {#subcommands}

### Container {#containers}

```bash
xec docker container <cmd>      # alias: c
```

- `run [options] <image>` - Einen neuen Container starten
  - `-n, --name <name>`, `-p, --ports <ports...>`, `-v, --volumes <volumes...>`, `-e, --env <env...>`
  - `--network <network>`, `--workdir <dir>`, `--user <user>`, `--entrypoint <cmd>`
  - `-d, --detached`, `--rm`, `-i, --interactive`, `-t, --tty`
  - `--restart <policy>`, `--label <labels...>`, `--privileged`
- `exec [options] <container> <command...>` - Einen Befehl in einem laufenden Container ausführen
  - `-i, --interactive`, `-t, --tty`, `--user <user>`, `--workdir <dir>`
- `stop [options] <containers...>` - Container stoppen (`-t, --time <seconds>`, Standard: 10)
- `remove [options] <containers...>` - Container entfernen (`-f, --force`); Alias `rm`
- `logs [options] <container>` - Logs anzeigen (`-f, --follow`, `--tail <lines>`, `--since <time>`, `--timestamps`)

### Images {#images}

```bash
xec docker image <cmd>          # alias: i
```

- `build [options] <context>` - Aus einem Dockerfile bauen
  - `-t, --tag <tag>`, `-f, --file <dockerfile>`, `--no-cache`, `--pull`
  - `--platform <platform>`, `--build-arg <args...>`, `--target <stage>`, `--quiet`
- `pull <image>` - Ein Image aus einer Registry herunterladen
- `remove [options] <images...>` - Images entfernen (`-f, --force`); Alias `rmi`
- `list` - Images auflisten; Alias `ls`

### Vorkonfigurierte Dienste {#pre-configured-services}

```bash
xec docker service <cmd>        # alias: s
```

Einzeilige Entwicklungsdienste. Jeder akzeptiert `-p, --port`, `-n, --name`,
`--version <tag>`, `--persistent` und `--data-path <path>`; dienstspezifische
Flags sind unten aufgeführt.

`--persistent` allein genügt: Ohne `--data-path` landen die Daten in einem
benannten Docker-Volume, das vom Containernamen abgeleitet wird und den
Container überdauert. Beim Entfernen eines Dienstes bleiben vom Benutzer
angegebene Datenpfade und Volumes erhalten. Ein Redis-Cluster entfernt nur das
von dieser Instanz erstellte Netzwerk; ein vorhandenes geteiltes Netzwerk bleibt
bestehen. Fehlgeschlagene Stopp- oder Entfernungsoperationen werden als Fehler
gemeldet, einschließlich Knoten, die nach einem unvollständigen Start übrig
geblieben sind.

Der Start des Redis-Clusters prüft vor der Rückkehr jeden Knoten und die
erwartete Cluster-Mitgliedschaft. Beim Neustart gespeicherter Knoten bleibt
deren Cluster-Konfiguration erhalten, anstatt einen weiteren Befehl zur
Cluster-Erstellung abzusetzen.

Die SSH-Voreinstellung nutzt den Core-SSH/SFTP-Transport für Befehle und
Dateiübertragungen. Seine programmatischen `connection`-Optionen verwenden
dieselbe Host-Key-Richtlinie wie gewöhnliche SSH-Ziele, einschließlich
`knownHostsPath` und `hostKeyChecking`; die Voreinstellung deaktiviert die
Überprüfung nicht und ruft keinen separaten Passwort-Helfer auf.


- `redis` - Redis (`--password`, `--config-path`)
- `postgres` - PostgreSQL (`--password`, `--user`, `--database`)
- `mysql` - MySQL (`--password`, `--database`)
- `mongodb` - MongoDB (`--root-user`, `--root-password`, `--database`, `--replica-set`)
- `redis-cluster` - Redis-Cluster (`-m, --masters`, `-r, --replicas`, `-p, --base-port`, `--password`, `--network`)
- `kafka` - Kafka mit Zookeeper (`--zookeeper <connection>`, `--broker-id <id>`, `--network`)
- `rabbitmq` - RabbitMQ (`-m, --management-port`, `--user`, `--password`, `--vhost`)
- `elasticsearch` - Elasticsearch (`--single-node`). Ein einzelner Container kann nur
  als Single-Node laufen, daher wird `--no-single-node` abgelehnt statt
  stillschweigend ignoriert; für einen echten Cluster beschreiben Sie die Knoten
  in einer Compose-Datei oder als separate Ziele.
- `ssh` - SSH-Server-Container für Tests (`--user`, `--password`, `--pubkey <path>`, `--authorized-keys <path>`)
- `list` - Verfügbare Dienste auflisten; Alias `ls`

### Compose {#compose}

```bash
xec docker compose <cmd>        # alias: dc
```

- `up [options]` - Dienste erstellen und starten (`-f, --file`, `-p, --project`, `-d, --detached`, `--build`, `--profile <profiles...>`)
- `down [options]` - Dienste stoppen und entfernen (`-f, --file`, `-p, --project`, `-v, --volumes`, `--rmi`)

### Netzwerke {#networks}

```bash
xec docker network <cmd>        # alias: n
```

- `create [options] <name>` - Ein Netzwerk erstellen (`-d, --driver`, `--subnet`, `--gateway`, `--ip-range`, `--attachable`, `--internal`, `--label <labels...>`)
- `remove <name>` - Ein Netzwerk entfernen; Alias `rm`

### Volumes {#volumes}

```bash
xec docker volume <cmd>         # alias: v
```

- `create [options] <name>` - Ein Volume erstellen (`-d, --driver`, `--label <labels...>`, `--opt <options...>`)
- `remove [options] <name>` - Ein Volume entfernen (`-f, --force`); Alias `rm`

### Swarm {#swarm}

- `swarm init [options]` - Einen Swarm initialisieren (`--advertise-addr`, `--listen-addr`, `--data-path-addr`)
- `swarm leave [options]` - Den Swarm verlassen (`-f, --force`)

### Kurzbefehle {#shortcuts}

- `ps [options]` - Container auflisten (`-a, --all`)
- `images` - Images auflisten
- `prune [options]` - Ungenutzte Daten entfernen (`-a, --all` auch Images, `-v, --volumes`)
- `quick-start` - Interaktiver Dienststarter

## Beispiele {#examples}

### Container und Images {#containers-and-images}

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

### Entwicklungsdienste {#development-services}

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

### Bereinigung und Wartung {#housekeeping}

```bash
xec docker ps -a
xec docker prune --all --volumes
```

## Verwandte Befehle {#related-commands}

- [in](./in.md) - Befehle in als Zielen deklarierten Containern ausführen
- [logs](./logs.md) - Logs von beliebigen Zielen streamen
- [copy](./copy.md) - Dateien in Container und aus Containern kopieren

## Siehe auch {#see-also}

- [Docker-Ziele](../../configuration/targets/docker-targets.md) - Container in `.xec/config.yaml` deklarieren
- [Docker-Ausführung](../../targets/docker/overview.md) - Der Docker-Adapter und die Fluent-API
