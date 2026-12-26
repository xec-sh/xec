---
title: "docker"
description: "Zarządzaj kontenerami, obrazami, sieciami i woluminami Dockera z poziomu Xec CLI"
slug: "/pl/docs/commands/built-in/docker"
locale: "pl"
canonicalId: "commands/built-in/docker"
canonicalSha256: "d2af537bcfee58bf"
---

# docker {#docker}

Zarządzaj kontenerami, obrazami, sieciami i woluminami Dockera.

## Składnia {#synopsis}

```bash
xec docker [options] <subcommand>
xec d <subcommand>              # alias
```

## Opis {#description}

Polecenie `docker` opakowuje typowe operacje Dockera: cykl życia kontenerów, budowanie obrazów, sieci, woluminy, Compose, Swarm oraz zestaw wstępnie skonfigurowanych usług deweloperskich (Redis, PostgreSQL, Kafka i inne), które uruchamia się jednym wierszem.

Docker musi być zainstalowany, a jego demon musi działać.

## Opcje globalne {#global-options}

- `-o, --output <format>` - Format wyjścia: `text` (domyślnie), `json`, `yaml`, `csv`
- `-c, --config <path>` - Ścieżka do pliku konfiguracyjnego
- `--dry-run` - Podgląd operacji bez ich wykonywania

## Podpolecenia {#subcommands}

### Kontenery {#containers}

```bash
xec docker container <cmd>      # alias: c
```

- `run [options] <image>` - Uruchom nowy kontener
  - `-n, --name <name>`, `-p, --ports <ports...>`, `-v, --volumes <volumes...>`, `-e, --env <env...>`
  - `--network <network>`, `--workdir <dir>`, `--user <user>`, `--entrypoint <cmd>`
  - `-d, --detached`, `--rm`, `-i, --interactive`, `-t, --tty`
  - `--restart <policy>`, `--label <labels...>`, `--privileged`
- `exec [options] <container> <command...>` - Wykonaj polecenie w uruchomionym kontenerze
  - `-i, --interactive`, `-t, --tty`, `--user <user>`, `--workdir <dir>`
- `stop [options] <containers...>` - Zatrzymaj kontenery (`-t, --time <seconds>`, domyślnie 10)
- `remove [options] <containers...>` - Usuń kontenery (`-f, --force`); alias `rm`
- `logs [options] <container>` - Wyświetl logi (`-f, --follow`, `--tail <lines>`, `--since <time>`, `--timestamps`)

### Obrazy {#images}

```bash
xec docker image <cmd>          # alias: i
```

- `build [options] <context>` - Zbuduj obraz na podstawie pliku Dockerfile
  - `-t, --tag <tag>`, `-f, --file <dockerfile>`, `--no-cache`, `--pull`
  - `--platform <platform>`, `--build-arg <args...>`, `--target <stage>`, `--quiet`
- `pull <image>` - Pobierz obraz z rejestru
- `remove [options] <images...>` - Usuń obrazy (`-f, --force`); alias `rmi`
- `list` - Wyświetl listę obrazów; alias `ls`

### Wstępnie skonfigurowane usługi {#pre-configured-services}

```bash
xec docker service <cmd>        # alias: s
```

Jednowierszowe usługi deweloperskie. Każda przyjmuje flagi `-p, --port`, `-n, --name`, `--version <tag>`, `--persistent` oraz `--data-path <path>`; flagi specyficzne dla poszczególnych usług znajdują się poniżej.

Sama flaga `--persistent` wystarcza: bez `--data-path` dane trafiają do nazwanego woluminu Dockera wyprowadzonego z nazwy kontenera, który przetrwa usunięcie kontenera. Usunięcie usługi zachowuje ścieżki danych i woluminy podane przez użytkownika. Klaster Redis usuwa wyłącznie sieć utworzoną przez tę instancję; istniejąca sieć współdzielona zostaje zachowana. Nieudane operacje zatrzymania lub usunięcia są zgłaszane jako błędy, w tym dla węzłów pozostawionych po niekompletnym uruchomieniu.

Uruchamianie klastra Redis sprawdza każdy węzeł oraz oczekiwane członkostwo przed zakończeniem. Ponowne uruchomienie zapisanych węzłów zachowuje ich konfigurację klastra zamiast wysyłać kolejne polecenie utworzenia klastra.

Preset SSH używa podstawowego transportu Core SSH/SFTP do poleceń i transferu plików. Jego programowe opcje `connection` stosują tę samą politykę kluczy hosta co zwykłe cele SSH, w tym `knownHostsPath` i `hostKeyChecking`; preset nie wyłącza weryfikacji ani nie wywołuje osobnego narzędzia pomocniczego do haseł.

- `redis` - Redis (`--password`, `--config-path`)
- `postgres` - PostgreSQL (`--password`, `--user`, `--database`)
- `mysql` - MySQL (`--password`, `--database`)
- `mongodb` - MongoDB (`--root-user`, `--root-password`, `--database`, `--replica-set`)
- `redis-cluster` - Klaster Redis (`-m, --masters`, `-r, --replicas`, `-p, --base-port`, `--password`, `--network`)
- `kafka` - Kafka z Zookeeperem (`--zookeeper <connection>`, `--broker-id <id>`, `--network`)
- `rabbitmq` - RabbitMQ (`-m, --management-port`, `--user`, `--password`, `--vhost`)
- `elasticsearch` - Elasticsearch (`--single-node`). Pojedynczy kontener może działać wyłącznie jako pojedynczy węzeł, więc opcja `--no-single-node` jest odrzucana zamiast być po cichu ignorowana; w przypadku prawdziwego klastra opisz węzły w pliku compose lub jako osobne cele.
- `ssh` - Kontener serwera SSH do testów (`--user`, `--password`, `--pubkey <path>`, `--authorized-keys <path>`)
- `list` - Wyświetl listę dostępnych usług; alias `ls`

### Compose {#compose}

```bash
xec docker compose <cmd>        # alias: dc
```

- `up [options]` - Utwórz i uruchom usługi (`-f, --file`, `-p, --project`, `-d, --detached`, `--build`, `--profile <profiles...>`)
- `down [options]` - Zatrzymaj i usuń usługi (`-f, --file`, `-p, --project`, `-v, --volumes`, `--rmi`)

### Sieci {#networks}

```bash
xec docker network <cmd>        # alias: n
```

- `create [options] <name>` - Utwórz sieć (`-d, --driver`, `--subnet`, `--gateway`, `--ip-range`, `--attachable`, `--internal`, `--label <labels...>`)
- `remove <name>` - Usuń sieć; alias `rm`

### Woluminy {#volumes}

```bash
xec docker volume <cmd>         # alias: v
```

- `create [options] <name>` - Utwórz wolumin (`-d, --driver`, `--label <labels...>`, `--opt <options...>`)
- `remove [options] <name>` - Usuń wolumin (`-f, --force`); alias `rm`

### Swarm {#swarm}

- `swarm init [options]` - Zainicjuj klaster Swarm (`--advertise-addr`, `--listen-addr`, `--data-path-addr`)
- `swarm leave [options]` - Opuść klaster Swarm (`-f, --force`)

### Skróty {#shortcuts}

- `ps [options]` - Wyświetl listę kontenerów (`-a, --all`)
- `images` - Wyświetl listę obrazów
- `prune [options]` - Usuń nieużywane dane (`-a, --all` również obrazy, `-v, --volumes`)
- `quick-start` - Interaktywny kreator uruchamiania usług

## Przykłady {#examples}

### Kontenery i obrazy {#containers-and-images}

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

### Usługi deweloperskie {#development-services}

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

### Prace porządkowe {#housekeeping}

```bash
xec docker ps -a
xec docker prune --all --volumes
```

## Powiązane polecenia {#related-commands}

- [in](./in.md) - Wykonywanie poleceń w kontenerach zadeklarowanych jako cele
- [logs](./logs.md) - Strumieniowanie logów z dowolnego celu
- [copy](./copy.md) - Kopiowanie plików do i z kontenerów

## Zobacz także {#see-also}

- [Cele Docker](../../configuration/targets/docker-targets.md) - Deklarowanie kontenerów w pliku `.xec/config.yaml`
- [Wykonanie Docker](../../targets/docker/overview.md) - Adapter Docker i płynne (fluent) API
