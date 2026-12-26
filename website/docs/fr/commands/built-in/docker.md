---
title: "docker"
description: "Gérer les conteneurs, images, réseaux et volumes Docker depuis la CLI Xec"
slug: "/fr/docs/commands/built-in/docker"
locale: "fr"
canonicalId: "commands/built-in/docker"
canonicalSha256: "d2af537bcfee58bf"
---

# docker {#docker}

Gérer les conteneurs, images, réseaux et volumes Docker.

## Synopsis {#synopsis}

```bash
xec docker [options] <subcommand>
xec d <subcommand>              # alias
```

## Description {#description}

La commande `docker` encapsule les opérations Docker courantes : cycle de vie des conteneurs, construction d'images, réseaux, volumes, Compose, Swarm, ainsi qu'un ensemble de services de développement préconfigurés (Redis, PostgreSQL, Kafka, et d'autres) qui démarrent en une seule ligne.

Docker doit être installé et le démon en cours d'exécution.

## Options globales {#global-options}

- `-o, --output <format>` - Format de sortie : `text` (par défaut), `json`, `yaml`, `csv`
- `-c, --config <path>` - Chemin vers le fichier de configuration
- `--dry-run` - Prévisualiser les opérations sans les exécuter

## Sous-commandes {#subcommands}

### Conteneurs {#containers}

```bash
xec docker container <cmd>      # alias: c
```

- `run [options] <image>` - Démarrer un nouveau conteneur
  - `-n, --name <name>`, `-p, --ports <ports...>`, `-v, --volumes <volumes...>`, `-e, --env <env...>`
  - `--network <network>`, `--workdir <dir>`, `--user <user>`, `--entrypoint <cmd>`
  - `-d, --detached`, `--rm`, `-i, --interactive`, `-t, --tty`
  - `--restart <policy>`, `--label <labels...>`, `--privileged`
- `exec [options] <container> <command...>` - Exécuter une commande dans un conteneur en cours d'exécution
  - `-i, --interactive`, `-t, --tty`, `--user <user>`, `--workdir <dir>`
- `stop [options] <containers...>` - Arrêter des conteneurs (`-t, --time <seconds>`, 10 par défaut)
- `remove [options] <containers...>` - Supprimer des conteneurs (`-f, --force`) ; alias `rm`
- `logs [options] <container>` - Consulter les journaux (`-f, --follow`, `--tail <lines>`, `--since <time>`, `--timestamps`)

### Images {#images}

```bash
xec docker image <cmd>          # alias: i
```

- `build [options] <context>` - Construire à partir d'un Dockerfile
  - `-t, --tag <tag>`, `-f, --file <dockerfile>`, `--no-cache`, `--pull`
  - `--platform <platform>`, `--build-arg <args...>`, `--target <stage>`, `--quiet`
- `pull <image>` - Télécharger une image depuis un registre
- `remove [options] <images...>` - Supprimer des images (`-f, --force`) ; alias `rmi`
- `list` - Lister les images ; alias `ls`

### Services préconfigurés {#pre-configured-services}

```bash
xec docker service <cmd>        # alias: s
```

Des services de développement en une ligne. Chacun accepte `-p, --port`, `-n, --name`, `--version <tag>`, `--persistent` et `--data-path <path>` ; les options propres à chaque service sont détaillées ci-dessous.

`--persistent` seul suffit : sans `--data-path`, les données sont stockées dans un volume Docker nommé, dérivé du nom du conteneur, qui survit à la suppression de celui-ci. La suppression d'un service conserve les chemins de données et volumes fournis par l'utilisateur. Un cluster Redis ne supprime que le réseau créé par cette instance ; un réseau partagé existant est conservé. Les échecs d'arrêt ou de suppression sont signalés comme des erreurs, y compris pour les nœuds laissés par un démarrage incomplet.

Le démarrage d'un cluster Redis vérifie chaque nœud et la composition attendue avant de rendre la main. Le redémarrage de nœuds sauvegardés préserve leur configuration de cluster au lieu d'émettre une nouvelle commande de création de cluster.

Le préréglage SSH utilise le transport SSH/SFTP de Core pour les commandes et le transfert de fichiers. Ses options programmatiques `connection` appliquent la même politique de clé d'hôte que les cibles SSH ordinaires, y compris `knownHostsPath` et `hostKeyChecking` ; le préréglage ne désactive pas la vérification et n'invoque pas d'assistant de mot de passe distinct.


- `redis` - Redis (`--password`, `--config-path`)
- `postgres` - PostgreSQL (`--password`, `--user`, `--database`)
- `mysql` - MySQL (`--password`, `--database`)
- `mongodb` - MongoDB (`--root-user`, `--root-password`, `--database`, `--replica-set`)
- `redis-cluster` - Cluster Redis (`-m, --masters`, `-r, --replicas`, `-p, --base-port`, `--password`, `--network`)
- `kafka` - Kafka avec Zookeeper (`--zookeeper <connection>`, `--broker-id <id>`, `--network`)
- `rabbitmq` - RabbitMQ (`-m, --management-port`, `--user`, `--password`, `--vhost`)
- `elasticsearch` - Elasticsearch (`--single-node`). Un seul conteneur ne peut fonctionner qu'en mode nœud unique ; `--no-single-node` est donc refusé plutôt qu'ignoré silencieusement. Pour un véritable cluster, décrivez les nœuds dans un fichier Compose ou comme cibles distinctes.
- `ssh` - Serveur SSH conteneurisé pour les tests (`--user`, `--password`, `--pubkey <path>`, `--authorized-keys <path>`)
- `list` - Lister les services disponibles ; alias `ls`

### Compose {#compose}

```bash
xec docker compose <cmd>        # alias: dc
```

- `up [options]` - Créer et démarrer les services (`-f, --file`, `-p, --project`, `-d, --detached`, `--build`, `--profile <profiles...>`)
- `down [options]` - Arrêter et supprimer les services (`-f, --file`, `-p, --project`, `-v, --volumes`, `--rmi`)

### Réseaux {#networks}

```bash
xec docker network <cmd>        # alias: n
```

- `create [options] <name>` - Créer un réseau (`-d, --driver`, `--subnet`, `--gateway`, `--ip-range`, `--attachable`, `--internal`, `--label <labels...>`)
- `remove <name>` - Supprimer un réseau ; alias `rm`

### Volumes {#volumes}

```bash
xec docker volume <cmd>         # alias: v
```

- `create [options] <name>` - Créer un volume (`-d, --driver`, `--label <labels...>`, `--opt <options...>`)
- `remove [options] <name>` - Supprimer un volume (`-f, --force`) ; alias `rm`

### Swarm {#swarm}

- `swarm init [options]` - Initialiser un swarm (`--advertise-addr`, `--listen-addr`, `--data-path-addr`)
- `swarm leave [options]` - Quitter le swarm (`-f, --force`)

### Raccourcis {#shortcuts}

- `ps [options]` - Lister les conteneurs (`-a, --all`)
- `images` - Lister les images
- `prune [options]` - Supprimer les données inutilisées (`-a, --all` pour inclure les images, `-v, --volumes`)
- `quick-start` - Lanceur interactif de services

## Exemples {#examples}

### Conteneurs et images {#containers-and-images}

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

### Services de développement {#development-services}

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

### Nettoyage {#housekeeping}

```bash
xec docker ps -a
xec docker prune --all --volumes
```

## Commandes associées {#related-commands}

- [in](./in.md) - Exécuter des commandes dans des conteneurs déclarés comme cibles
- [logs](./logs.md) - Diffuser les journaux depuis n'importe quelle cible
- [copy](./copy.md) - Copier des fichiers vers et depuis des conteneurs

## Voir aussi {#see-also}

- [Cibles Docker](../../configuration/targets/docker-targets.md) - Déclaration des conteneurs dans `.xec/config.yaml`
- [Exécution Docker](../../targets/docker/overview.md) - L'adaptateur Docker et l'API fluide
