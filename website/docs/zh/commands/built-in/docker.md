---
title: "docker"
description: "通过 Xec CLI 管理 Docker 容器、镜像、网络和卷"
slug: "/zh/docs/commands/built-in/docker"
locale: "zh"
canonicalId: "commands/built-in/docker"
canonicalSha256: "d2af537bcfee58bf"
---

# docker {#docker}

管理 Docker 容器、镜像、网络和卷。

## 语法 {#synopsis}

```bash
xec docker [options] <subcommand>
xec d <subcommand>              # alias
```

## 说明 {#description}

`docker` 命令封装了常见的 Docker 操作：容器生命周期、镜像构建、网络、卷、Compose、Swarm，以及一组只需一行命令即可启动的预配置开发服务（Redis、PostgreSQL、Kafka 等）。

必须已安装 Docker 且守护进程正在运行。

## 全局选项 {#global-options}

- `-o, --output <format>` - 输出格式：`text`（默认）、`json`、`yaml`、`csv`
- `-c, --config <path>` - 配置文件路径
- `--dry-run` - 预览操作而不实际执行

## 子命令 {#subcommands}

### 容器 {#containers}

```bash
xec docker container <cmd>      # alias: c
```

- `run [options] <image>` - 运行一个新容器
  - `-n, --name <name>`、`-p, --ports <ports...>`、`-v, --volumes <volumes...>`、`-e, --env <env...>`
  - `--network <network>`、`--workdir <dir>`、`--user <user>`、`--entrypoint <cmd>`
  - `-d, --detached`、`--rm`、`-i, --interactive`、`-t, --tty`
  - `--restart <policy>`、`--label <labels...>`、`--privileged`
- `exec [options] <container> <command...>` - 在运行中的容器内执行命令
  - `-i, --interactive`、`-t, --tty`、`--user <user>`、`--workdir <dir>`
- `stop [options] <containers...>` - 停止容器（`-t, --time <seconds>`，默认 10 秒）
- `remove [options] <containers...>` - 移除容器（`-f, --force`）；别名 `rm`
- `logs [options] <container>` - 查看日志（`-f, --follow`、`--tail <lines>`、`--since <time>`、`--timestamps`）

### 镜像 {#images}

```bash
xec docker image <cmd>          # alias: i
```

- `build [options] <context>` - 从 Dockerfile 构建镜像
  - `-t, --tag <tag>`、`-f, --file <dockerfile>`、`--no-cache`、`--pull`
  - `--platform <platform>`、`--build-arg <args...>`、`--target <stage>`、`--quiet`
- `pull <image>` - 从镜像仓库拉取镜像
- `remove [options] <images...>` - 移除镜像（`-f, --force`）；别名 `rmi`
- `list` - 列出镜像；别名 `ls`

### 预配置服务 {#pre-configured-services}

```bash
xec docker service <cmd>        # alias: s
```

一行命令即可启动的开发服务。每个服务均支持 `-p, --port`、`-n, --name`、`--version <tag>`、`--persistent` 和 `--data-path <path>`；各服务的专属标志如下所列。

单独使用 `--persistent` 即已足够：未指定 `--data-path` 时，数据将存储在以容器名称派生的命名 Docker 卷中，该卷在容器移除后依然保留。移除服务时，用户提供的数据路径和卷都会保留。Redis 集群仅移除由该实例创建的网络；既有的共享网络会被保留。失败的停止或移除操作都会作为失败上报，包括因启动未完成而遗留的节点。

Redis 集群启动时会在返回前检查每个节点和预期的成员关系。重启已保存的节点时，会保留其现有集群配置，而不会再次执行创建集群命令。

SSH 预设使用 Core 的 SSH/SFTP 传输层执行命令和传输文件。其编程接口的 `connection` 选项采用与普通 SSH 目标相同的主机密钥策略，包括 `knownHostsPath` 和 `hostKeyChecking`；该预设不会禁用验证，也不会调用单独的密码辅助程序。

- `redis` - Redis（`--password`、`--config-path`）
- `postgres` - PostgreSQL（`--password`、`--user`、`--database`）
- `mysql` - MySQL（`--password`、`--database`）
- `mongodb` - MongoDB（`--root-user`、`--root-password`、`--database`、`--replica-set`）
- `redis-cluster` - Redis 集群（`-m, --masters`、`-r, --replicas`、`-p, --base-port`、`--password`、`--network`）
- `kafka` - 带 Zookeeper 的 Kafka（`--zookeeper <connection>`、`--broker-id <id>`、`--network`）
- `rabbitmq` - RabbitMQ（`-m, --management-port`、`--user`、`--password`、`--vhost`）
- `elasticsearch` - Elasticsearch（`--single-node`）。单个容器只能以单节点模式运行，因此 `--no-single-node` 会被拒绝而不是静默忽略；如需真正的集群，请在 Compose 文件中定义各个节点或将它们配置为独立目标。
- `ssh` - 用于测试的 SSH 服务器容器（`--user`、`--password`、`--pubkey <path>`、`--authorized-keys <path>`）
- `list` - 列出可用服务；别名 `ls`

### Compose {#compose}

```bash
xec docker compose <cmd>        # alias: dc
```

- `up [options]` - 创建并启动服务（`-f, --file`、`-p, --project`、`-d, --detached`、`--build`、`--profile <profiles...>`）
- `down [options]` - 停止并移除服务（`-f, --file`、`-p, --project`、`-v, --volumes`、`--rmi`）

### 网络 {#networks}

```bash
xec docker network <cmd>        # alias: n
```

- `create [options] <name>` - 创建网络（`-d, --driver`、`--subnet`、`--gateway`、`--ip-range`、`--attachable`、`--internal`、`--label <labels...>`）
- `remove <name>` - 移除网络；别名 `rm`

### 卷 {#volumes}

```bash
xec docker volume <cmd>         # alias: v
```

- `create [options] <name>` - 创建卷（`-d, --driver`、`--label <labels...>`、`--opt <options...>`）
- `remove [options] <name>` - 移除卷（`-f, --force`）；别名 `rm`

### Swarm {#swarm}

- `swarm init [options]` - 初始化 Swarm（`--advertise-addr`、`--listen-addr`、`--data-path-addr`）
- `swarm leave [options]` - 离开 Swarm（`-f, --force`）

### 快捷命令 {#shortcuts}

- `ps [options]` - 列出容器（`-a, --all`）
- `images` - 列出镜像
- `prune [options]` - 移除未使用的数据（`-a, --all` 同时清理镜像，`-v, --volumes`）
- `quick-start` - 交互式服务启动器

## 示例 {#examples}

### 容器与镜像 {#containers-and-images}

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

### 开发服务 {#development-services}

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

### 清理与维护 {#housekeeping}

```bash
xec docker ps -a
xec docker prune --all --volumes
```

## 相关命令 {#related-commands}

- [in](./in.md) - 在声明为目标的容器中执行命令
- [logs](./logs.md) - 从任意目标流式查看日志
- [copy](./copy.md) - 在容器与主机之间复制文件

## 另请参阅 {#see-also}

- [Docker 目标](../../configuration/targets/docker-targets.md) - 在 `.xec/config.yaml` 中声明容器
- [Docker 执行](../../targets/docker/overview.md) - Docker 适配器与流式 API
