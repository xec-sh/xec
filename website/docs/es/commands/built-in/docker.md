---
title: "docker"
description: "Gestiona contenedores, imágenes, redes y volúmenes de Docker desde la CLI de Xec"
slug: "/es/docs/commands/built-in/docker"
locale: "es"
canonicalId: "commands/built-in/docker"
canonicalSha256: "d2af537bcfee58bf"
---

# docker {#docker}

Gestiona contenedores, imágenes, redes y volúmenes de Docker.

## Sinopsis {#synopsis}

```bash
xec docker [options] <subcommand>
xec d <subcommand>              # alias
```

## Descripción {#description}

El comando `docker` envuelve operaciones comunes de Docker: ciclo de vida de contenedores, compilación de imágenes, redes, volúmenes, Compose, Swarm y un conjunto de servicios de desarrollo preconfigurados (Redis, PostgreSQL, Kafka y otros) que se inician en una sola línea.

Docker debe estar instalado y el daemon en ejecución.

## Opciones globales {#global-options}

- `-o, --output <format>` - Formato de salida: `text` (predeterminado), `json`, `yaml`, `csv`
- `-c, --config <path>` - Ruta al archivo de configuración
- `--dry-run` - Previsualiza las operaciones sin ejecutarlas

## Subcomandos {#subcommands}

### Contenedores {#containers}

```bash
xec docker container <cmd>      # alias: c
```

- `run [options] <image>` - Ejecuta un nuevo contenedor
  - `-n, --name <name>`, `-p, --ports <ports...>`, `-v, --volumes <volumes...>`, `-e, --env <env...>`
  - `--network <network>`, `--workdir <dir>`, `--user <user>`, `--entrypoint <cmd>`
  - `-d, --detached`, `--rm`, `-i, --interactive`, `-t, --tty`
  - `--restart <policy>`, `--label <labels...>`, `--privileged`
- `exec [options] <container> <command...>` - Ejecuta un comando en un contenedor en ejecución
  - `-i, --interactive`, `-t, --tty`, `--user <user>`, `--workdir <dir>`
- `stop [options] <containers...>` - Detiene contenedores (`-t, --time <seconds>`, predeterminado 10)
- `remove [options] <containers...>` - Elimina contenedores (`-f, --force`); alias `rm`
- `logs [options] <container>` - Visualiza registros (`-f, --follow`, `--tail <lines>`, `--since <time>`, `--timestamps`)

### Imágenes {#images}

```bash
xec docker image <cmd>          # alias: i
```

- `build [options] <context>` - Compila a partir de un Dockerfile
  - `-t, --tag <tag>`, `-f, --file <dockerfile>`, `--no-cache`, `--pull`
  - `--platform <platform>`, `--build-arg <args...>`, `--target <stage>`, `--quiet`
- `pull <image>` - Descarga una imagen de un registro
- `remove [options] <images...>` - Elimina imágenes (`-f, --force`); alias `rmi`
- `list` - Lista imágenes; alias `ls`

### Servicios preconfigurados {#pre-configured-services}

```bash
xec docker service <cmd>        # alias: s
```

Servicios de desarrollo en una línea. Cada uno acepta `-p, --port`, `-n, --name`,
`--version <tag>`, `--persistent` y `--data-path <path>`; las opciones específicas
de cada servicio se detallan a continuación.

`--persistent` por sí solo es suficiente: sin `--data-path`, los datos van a un
volumen de Docker con nombre derivado del nombre del contenedor, que sobrevive al
contenedor. Al eliminar un servicio se conservan las rutas de datos y los volúmenes proporcionados por el usuario.
Un clúster de Redis elimina únicamente la red creada por esa instancia; una
red compartida existente se conserva. Las operaciones fallidas de detención o eliminación se
reportan como fallos, incluidos los nodos dejados por un inicio incompleto.

El inicio del clúster de Redis verifica cada nodo y la pertenencia esperada antes de
retornar. Al reiniciar nodos guardados se conserva su configuración de clúster en lugar de
emitir otro comando de creación de clúster.

El ajuste preestablecido SSH usa el transporte Core SSH/SFTP para comandos y transferencia de archivos.
Sus opciones programáticas de `connection` usan la misma política de claves de host que los
destinos SSH ordinarios, incluidos `knownHostsPath` y `hostKeyChecking`; el ajuste preestablecido
no deshabilita la verificación ni invoca un asistente de contraseñas separado.


- `redis` - Redis (`--password`, `--config-path`)
- `postgres` - PostgreSQL (`--password`, `--user`, `--database`)
- `mysql` - MySQL (`--password`, `--database`)
- `mongodb` - MongoDB (`--root-user`, `--root-password`, `--database`, `--replica-set`)
- `redis-cluster` - Clúster de Redis (`-m, --masters`, `-r, --replicas`, `-p, --base-port`, `--password`, `--network`)
- `kafka` - Kafka con Zookeeper (`--zookeeper <connection>`, `--broker-id <id>`, `--network`)
- `rabbitmq` - RabbitMQ (`-m, --management-port`, `--user`, `--password`, `--vhost`)
- `elasticsearch` - Elasticsearch (`--single-node`). Un contenedor solo puede
  ejecutarse como un nodo único, por lo que `--no-single-node` se rechaza en lugar de
  ignorarse silenciosamente; para un clúster real, describe los nodos en un archivo
  compose o como destinos separados.
- `ssh` - Servidor SSH en contenedor para pruebas (`--user`, `--password`, `--pubkey <path>`, `--authorized-keys <path>`)
- `list` - Lista los servicios disponibles; alias `ls`

### Compose {#compose}

```bash
xec docker compose <cmd>        # alias: dc
```

- `up [options]` - Crea e inicia servicios (`-f, --file`, `-p, --project`, `-d, --detached`, `--build`, `--profile <profiles...>`)
- `down [options]` - Detiene y elimina servicios (`-f, --file`, `-p, --project`, `-v, --volumes`, `--rmi`)

### Redes {#networks}

```bash
xec docker network <cmd>        # alias: n
```

- `create [options] <name>` - Crea una red (`-d, --driver`, `--subnet`, `--gateway`, `--ip-range`, `--attachable`, `--internal`, `--label <labels...>`)
- `remove <name>` - Elimina una red; alias `rm`

### Volúmenes {#volumes}

```bash
xec docker volume <cmd>         # alias: v
```

- `create [options] <name>` - Crea un volumen (`-d, --driver`, `--label <labels...>`, `--opt <options...>`)
- `remove [options] <name>` - Elimina un volumen (`-f, --force`); alias `rm`

### Swarm {#swarm}

- `swarm init [options]` - Inicializa un swarm (`--advertise-addr`, `--listen-addr`, `--data-path-addr`)
- `swarm leave [options]` - Abandona el swarm (`-f, --force`)

### Atajos {#shortcuts}

- `ps [options]` - Lista contenedores (`-a, --all`)
- `images` - Lista imágenes
- `prune [options]` - Elimina datos no utilizados (`-a, --all` también imágenes, `-v, --volumes`)
- `quick-start` - Iniciador interactivo de servicios

## Ejemplos {#examples}

### Contenedores e imágenes {#containers-and-images}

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

### Servicios de desarrollo {#development-services}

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

### Mantenimiento {#housekeeping}

```bash
xec docker ps -a
xec docker prune --all --volumes
```

## Comandos relacionados {#related-commands}

- [in](./in.md) - Ejecuta comandos en contenedores declarados como destinos
- [logs](./logs.md) - Transmite registros desde cualquier destino
- [copy](./copy.md) - Copia archivos hacia y desde contenedores

## Ver también {#see-also}

- [Destinos de Docker](../../configuration/targets/docker-targets.md) - Declaración de contenedores en `.xec/config.yaml`
- [Ejecución en Docker](../../targets/docker/overview.md) - El adaptador de Docker y la API fluida
