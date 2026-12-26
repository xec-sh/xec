---
title: "docker"
description: "從 Xec CLI 管理 Docker 容器、映像檔、網路與磁碟區"
slug: "/zh-tw/docs/commands/built-in/docker"
locale: "zh-tw"
canonicalId: "commands/built-in/docker"
canonicalSha256: "d2af537bcfee58bf"
---

# docker {#docker}

管理 Docker 容器、映像檔、網路與磁碟區。

## 語法概要 {#synopsis}

```bash
xec docker [options] <subcommand>
xec d <subcommand>              # alias
```

## 說明 {#description}

`docker` 指令封裝了常見的 Docker 操作：容器生命週期、映像檔建置、網路、磁碟區、Compose、Swarm，以及一組可單行啟動的預先組態開發服務（Redis、PostgreSQL、Kafka 等）。

系統必須已安裝 Docker 且背景守護程序（daemon）正在執行。

## 全域選項 {#global-options}

- `-o, --output <format>` - 輸出格式：`text`（預設）、`json`、`yaml`、`csv`
- `-c, --config <path>` - 組態檔案路徑
- `--dry-run` - 預覽操作而不實際執行

## 子指令 {#subcommands}

### 容器 {#containers}

```bash
xec docker container <cmd>      # alias: c
```

- `run [options] <image>` - 執行新容器
  - `-n, --name <name>`、`-p, --ports <ports...>`、`-v, --volumes <volumes...>`、`-e, --env <env...>`
  - `--network <network>`、`--workdir <dir>`、`--user <user>`、`--entrypoint <cmd>`
  - `-d, --detached`、`--rm`、`-i, --interactive`、`-t, --tty`
  - `--restart <policy>`、`--label <labels...>`、`--privileged`
- `exec [options] <container> <command...>` - 在執行中的容器內執行指令
  - `-i, --interactive`、`-t, --tty`、`--user <user>`、`--workdir <dir>`
- `stop [options] <containers...>` - 停止容器（`-t, --time <seconds>`，預設 10）
- `remove [options] <containers...>` - 移除容器（`-f, --force`）；別名 `rm`
- `logs [options] <container>` - 檢視日誌（`-f, --follow`、`--tail <lines>`、`--since <time>`、`--timestamps`）

### 映像檔 {#images}

```bash
xec docker image <cmd>          # alias: i
```

- `build [options] <context>` - 從 Dockerfile 建置映像檔
  - `-t, --tag <tag>`、`-f, --file <dockerfile>`、`--no-cache`、`--pull`
  - `--platform <platform>`、`--build-arg <args...>`、`--target <stage>`、`--quiet`
- `pull <image>` - 從登錄庫（registry）拉取映像檔
- `remove [options] <images...>` - 移除映像檔（`-f, --force`）；別名 `rmi`
- `list` - 列出映像檔；別名 `ls`

### 預先組態的服務 {#pre-configured-services}

```bash
xec docker service <cmd>        # alias: s
```

單行啟動的開發服務。每個服務都接受 `-p, --port`、`-n, --name`、`--version <tag>`、`--persistent` 與 `--data-path <path>`；各服務專用的旗標如下。

單獨使用 `--persistent` 即足夠：若未指定 `--data-path`，資料將會存放在依容器名稱衍生的具名 Docker 磁碟區中，該磁碟區在容器移除後仍會保留。移除服務時會保留使用者提供的資料路徑與磁碟區。Redis 叢集僅會移除由該執行個體建立的網路；現有的共用網路則會保留。失敗的停止或移除操作會回報為失敗，包含因不完整啟動而遺留的節點。

Redis 叢集啟動時會在傳回前檢查每個節點與預期的成員資格。重新啟動已儲存的節點時，會保留其叢集組態，而不會再次發出建立叢集的指令。

SSH 預設組態（preset）使用核心 SSH/SFTP 傳輸來執行指令與傳送檔案。其程式化的 `connection` 選項採用與一般 SSH 目標相同的主機金鑰原則，包含 `knownHostsPath` 與 `hostKeyChecking`；此預設組態不會停用驗證，也不會呼叫額外的密碼輔助程式。


- `redis` - Redis（`--password`、`--config-path`）
- `postgres` - PostgreSQL（`--password`、`--user`、`--database`）
- `mysql` - MySQL（`--password`、`--database`）
- `mongodb` - MongoDB（`--root-user`、`--root-password`、`--database`、`--replica-set`）
- `redis-cluster` - Redis 叢集（`-m, --masters`、`-r, --replicas`、`-p, --base-port`、`--password`、`--network`）
- `kafka` - 搭配 Zookeeper 的 Kafka（`--zookeeper <connection>`、`--broker-id <id>`、`--network`）
- `rabbitmq` - RabbitMQ（`-m, --management-port`、`--user`、`--password`、`--vhost`）
- `elasticsearch` - Elasticsearch（`--single-node`）。單一容器只能以單節點模式執行，因此 `--no-single-node` 會被拒絕而非靜默忽略；若要建立真正的叢集，請在 compose 檔案中描述各節點或將其設為獨立目標。
- `ssh` - 用於測試的 SSH 伺服器容器（`--user`、`--password`、`--pubkey <path>`、`--authorized-keys <path>`）
- `list` - 列出可用的服務；別名 `ls`

### Compose {#compose}

```bash
xec docker compose <cmd>        # alias: dc
```

- `up [options]` - 建立並啟動服務（`-f, --file`、`-p, --project`、`-d, --detached`、`--build`、`--profile <profiles...>`）
- `down [options]` - 停止並移除服務（`-f, --file`、`-p, --project`、`-v, --volumes`、`--rmi`）

### 網路 {#networks}

```bash
xec docker network <cmd>        # alias: n
```

- `create [options] <name>` - 建立網路（`-d, --driver`、`--subnet`、`--gateway`、`--ip-range`、`--attachable`、`--internal`、`--label <labels...>`）
- `remove <name>` - 移除網路；別名 `rm`

### 磁碟區 {#volumes}

```bash
xec docker volume <cmd>         # alias: v
```

- `create [options] <name>` - 建立磁碟區（`-d, --driver`、`--label <labels...>`、`--opt <options...>`）
- `remove [options] <name>` - 移除磁碟區（`-f, --force`）；別名 `rm`

### Swarm {#swarm}

- `swarm init [options]` - 初始化 Swarm（`--advertise-addr`、`--listen-addr`、`--data-path-addr`）
- `swarm leave [options]` - 離開 Swarm（`-f, --force`）

### 快捷指令 {#shortcuts}

- `ps [options]` - 列出容器（`-a, --all`）
- `images` - 列出映像檔
- `prune [options]` - 移除未使用的資料（`-a, --all` 一併移除映像檔，`-v, --volumes`）
- `quick-start` - 互動式服務啟動器

## 範例 {#examples}

### 容器與映像檔 {#containers-and-images}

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

### 開發服務 {#development-services}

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

### 清理維護 {#housekeeping}

```bash
xec docker ps -a
xec docker prune --all --volumes
```

## 相關指令 {#related-commands}

- [in](./in.md) - 在宣告為目標的容器中執行指令
- [logs](./logs.md) - 從任何目標串流輸出日誌
- [copy](./copy.md) - 在本機與容器之間複製檔案

## 延伸閱讀 {#see-also}

- [Docker 目標](../../configuration/targets/docker-targets.md) - 在 `.xec/config.yaml` 中宣告容器
- [Docker 執行](../../targets/docker/overview.md) - Docker 配接器與流暢介面 API
