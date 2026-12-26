---
title: "docker"
description: "Gerencie contêineres, imagens, redes e volumes Docker pela CLI do Xec"
slug: "/pt-br/docs/commands/built-in/docker"
locale: "pt-br"
canonicalId: "commands/built-in/docker"
canonicalSha256: "d2af537bcfee58bf"
---

# docker {#docker}

Gerencie contêineres, imagens, redes e volumes Docker.

## Sinopse {#synopsis}

```bash
xec docker [options] <subcommand>
xec d <subcommand>              # alias
```

## Descrição {#description}

O comando `docker` encapsula operações comuns do Docker: ciclo de vida de contêineres, build de imagens, redes, volumes, Compose, Swarm e um conjunto de serviços de desenvolvimento pré-configurados (Redis, PostgreSQL, Kafka e outros) que iniciam com uma única linha.

O Docker precisa estar instalado e o daemon em execução.

## Opções Globais {#global-options}

- `-o, --output <format>` - Formato de saída: `text` (padrão), `json`, `yaml`, `csv`
- `-c, --config <path>` - Caminho para o arquivo de configuração
- `--dry-run` - Pré-visualiza as operações sem executá-las

## Subcomandos {#subcommands}

### Contêineres {#containers}

```bash
xec docker container <cmd>      # alias: c
```

- `run [options] <image>` - Executa um novo contêiner
  - `-n, --name <name>`, `-p, --ports <ports...>`, `-v, --volumes <volumes...>`, `-e, --env <env...>`
  - `--network <network>`, `--workdir <dir>`, `--user <user>`, `--entrypoint <cmd>`
  - `-d, --detached`, `--rm`, `-i, --interactive`, `-t, --tty`
  - `--restart <policy>`, `--label <labels...>`, `--privileged`
- `exec [options] <container> <command...>` - Executa um comando em um contêiner em execução
  - `-i, --interactive`, `-t, --tty`, `--user <user>`, `--workdir <dir>`
- `stop [options] <containers...>` - Para contêineres (`-t, --time <seconds>`, padrão 10)
- `remove [options] <containers...>` - Remove contêineres (`-f, --force`); alias `rm`
- `logs [options] <container>` - Visualiza logs (`-f, --follow`, `--tail <lines>`, `--since <time>`, `--timestamps`)

### Imagens {#images}

```bash
xec docker image <cmd>          # alias: i
```

- `build [options] <context>` - Constrói a partir de um Dockerfile
  - `-t, --tag <tag>`, `-f, --file <dockerfile>`, `--no-cache`, `--pull`
  - `--platform <platform>`, `--build-arg <args...>`, `--target <stage>`, `--quiet`
- `pull <image>` - Baixa uma imagem de um registro
- `remove [options] <images...>` - Remove imagens (`-f, --force`); alias `rmi`
- `list` - Lista imagens; alias `ls`

### Serviços Pré-configurados {#pre-configured-services}

```bash
xec docker service <cmd>        # alias: s
```

Serviços de desenvolvimento em uma linha. Cada um aceita `-p, --port`, `-n, --name`,
`--version <tag>`, `--persistent` e `--data-path <path>`; as flags específicas de
cada serviço estão listadas abaixo.

`--persistent` por si só já basta: sem `--data-path`, os dados vão para um
volume Docker nomeado derivado do nome do contêiner, que sobrevive ao
contêiner. Remover um serviço mantém caminhos de dados e volumes fornecidos pelo usuário.
Um cluster Redis remove apenas a rede criada por aquela instância; uma
rede compartilhada existente é mantida. Operações de parada ou remoção com falha são
relatadas como falhas, incluindo nós deixados por uma inicialização incompleta.

A inicialização do cluster Redis verifica cada nó e a associação esperada antes de
retornar. Reiniciar nós salvos preserva sua configuração de cluster em vez
de emitir outro comando de criação de cluster.

A predefinição SSH usa o transporte SSH/SFTP do Core para comandos e transferência de arquivos.
Suas opções programáticas de `connection` usam a mesma política de chave de host que os alvos
SSH comuns, incluindo `knownHostsPath` e `hostKeyChecking`; a predefinição não
desabilita a verificação nem invoca um auxiliar de senha separado.


- `redis` - Redis (`--password`, `--config-path`)
- `postgres` - PostgreSQL (`--password`, `--user`, `--database`)
- `mysql` - MySQL (`--password`, `--database`)
- `mongodb` - MongoDB (`--root-user`, `--root-password`, `--database`, `--replica-set`)
- `redis-cluster` - Cluster Redis (`-m, --masters`, `-r, --replicas`, `-p, --base-port`, `--password`, `--network`)
- `kafka` - Kafka com Zookeeper (`--zookeeper <connection>`, `--broker-id <id>`, `--network`)
- `rabbitmq` - RabbitMQ (`-m, --management-port`, `--user`, `--password`, `--vhost`)
- `elasticsearch` - Elasticsearch (`--single-node`). Um único contêiner só pode
  ser executado como nó único, portanto `--no-single-node` é recusado em vez de ser
  ignorado silenciosamente; para um cluster real, descreva os nós em um arquivo
  compose ou como alvos separados.
- `ssh` - Contêiner de servidor SSH para testes (`--user`, `--password`, `--pubkey <path>`, `--authorized-keys <path>`)
- `list` - Lista os serviços disponíveis; alias `ls`

### Compose {#compose}

```bash
xec docker compose <cmd>        # alias: dc
```

- `up [options]` - Cria e inicia serviços (`-f, --file`, `-p, --project`, `-d, --detached`, `--build`, `--profile <profiles...>`)
- `down [options]` - Para e remove serviços (`-f, --file`, `-p, --project`, `-v, --volumes`, `--rmi`)

### Redes {#networks}

```bash
xec docker network <cmd>        # alias: n
```

- `create [options] <name>` - Cria uma rede (`-d, --driver`, `--subnet`, `--gateway`, `--ip-range`, `--attachable`, `--internal`, `--label <labels...>`)
- `remove <name>` - Remove uma rede; alias `rm`

### Volumes {#volumes}

```bash
xec docker volume <cmd>         # alias: v
```

- `create [options] <name>` - Cria um volume (`-d, --driver`, `--label <labels...>`, `--opt <options...>`)
- `remove [options] <name>` - Remove um volume (`-f, --force`); alias `rm`

### Swarm {#swarm}

- `swarm init [options]` - Inicializa um swarm (`--advertise-addr`, `--listen-addr`, `--data-path-addr`)
- `swarm leave [options]` - Sai do swarm (`-f, --force`)

### Atalhos {#shortcuts}

- `ps [options]` - Lista contêineres (`-a, --all`)
- `images` - Lista imagens
- `prune [options]` - Remove dados não utilizados (`-a, --all` também remove imagens, `-v, --volumes`)
- `quick-start` - Inicializador interativo de serviços

## Exemplos {#examples}

### Contêineres e Imagens {#containers-and-images}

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

### Serviços de Desenvolvimento {#development-services}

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

### Limpeza e Manutenção {#housekeeping}

```bash
xec docker ps -a
xec docker prune --all --volumes
```

## Comandos Relacionados {#related-commands}

- [in](./in.md) - Executa comandos em contêineres declarados como alvos
- [logs](./logs.md) - Transmite logs de qualquer alvo
- [copy](./copy.md) - Copia arquivos para e de contêineres

## Veja Também {#see-also}

- [Alvos Docker](../../configuration/targets/docker-targets.md) - Declarando contêineres em `.xec/config.yaml`
- [Execução Docker](../../targets/docker/overview.md) - O adaptador Docker e a API fluente
