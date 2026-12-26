---
title: "docker"
description: "Xec CLI から Docker コンテナ、イメージ、ネットワーク、ボリュームを管理する"
slug: "/ja/docs/commands/built-in/docker"
locale: "ja"
canonicalId: "commands/built-in/docker"
canonicalSha256: "d2af537bcfee58bf"
---

# docker {#docker}

Docker コンテナ、イメージ、ネットワーク、ボリュームを管理します。

## 概要 {#synopsis}

```bash
xec docker [options] <subcommand>
xec d <subcommand>              # alias
```

## 説明 {#description}

`docker` コマンドは、コンテナのライフサイクル、イメージのビルド、ネットワーク、ボリューム、Compose、Swarm、および 1 行で起動できる事前構成済みの開発用サービス群（Redis、PostgreSQL、Kafka など）といった一般的な Docker 操作をラップします。

Docker がインストールされ、デーモンが起動している必要があります。

## グローバルオプション {#global-options}

- `-o, --output <format>` - 出力形式: `text`（デフォルト）、`json`、`yaml`、`csv`
- `-c, --config <path>` - 設定ファイルのパス
- `--dry-run` - 実行せずに操作をプレビューする

## サブコマンド {#subcommands}

### コンテナ {#containers}

```bash
xec docker container <cmd>      # alias: c
```

- `run [options] <image>` - 新しいコンテナを実行する
  - `-n, --name <name>`、`-p, --ports <ports...>`、`-v, --volumes <volumes...>`、`-e, --env <env...>`
  - `--network <network>`、`--workdir <dir>`、`--user <user>`、`--entrypoint <cmd>`
  - `-d, --detached`、`--rm`、`--interactive` (`-i`)、`--tty` (`-t`)
  - `--restart <policy>`、`--label <labels...>`、`--privileged`
- `exec [options] <container> <command...>` - 実行中のコンテナ内でコマンドを実行する
  - `-i, --interactive`、`-t, --tty`、`--user <user>`、`--workdir <dir>`
- `stop [options] <containers...>` - コンテナを停止する（`-t, --time <seconds>`、デフォルトは 10）
- `remove [options] <containers...>` - コンテナを削除する（`-f, --force`）。エイリアス: `rm`
- `logs [options] <container>` - ログを表示する（`-f, --follow`、`--tail <lines>`、`--since <time>`、`--timestamps`）

### イメージ {#images}

```bash
xec docker image <cmd>          # alias: i
```

- `build [options] <context>` - Dockerfile からビルドする
  - `-t, --tag <tag>`、`-f, --file <dockerfile>`、`--no-cache`、`--pull`
  - `--platform <platform>`、`--build-arg <args...>`、`--target <stage>`、`--quiet`
- `pull <image>` - レジストリからイメージをプルする
- `remove [options] <images...>` - イメージを削除する（`-f, --force`）。エイリアス: `rmi`
- `list` - イメージを一覧表示する。エイリアス: `ls`

### 事前構成済みサービス {#pre-configured-services}

```bash
xec docker service <cmd>        # alias: s
```

1 行で起動できる開発用サービスです。各サービスは `-p, --port`、`-n, --name`、`--version <tag>`、`--persistent`、`--data-path <path>` を受け付けます。サービス固有のフラグは以下のとおりです。

`--persistent` だけでも十分です。`--data-path` を指定しない場合、データはコンテナ名から派生した名前付き Docker ボリュームに保存され、コンテナが削除された後も存続します。サービスを削除しても、ユーザーが指定したデータパスやボリュームは保持されます。Redis クラスターは、そのインスタンスによって作成されたネットワークのみを削除し、既存の共有ネットワークは保持されます。不完全な起動によって残されたノードを含め、停止または削除操作の失敗はすべてエラーとして報告されます。

Redis クラスターの起動時は、処理を返す前にすべてのノードと期待されるメンバーシップを検証します。保存されたノードを再起動する場合は、クラスター作成コマンドを再発行するのではなく、既存のクラスター構成を維持します。

SSH プリセットは、コマンド実行とファイル転送に Core の SSH/SFTP トランスポートを使用します。プログラム上の `connection` オプションでは、`knownHostsPath` や `hostKeyChecking` を含め、通常の SSH ターゲットと同じホスト鍵ポリシーが使用されます。このプリセットが検証を無効化したり、別のパスワードヘルパーを呼び出したりすることはありません。

- `redis` - Redis（`--password`、`--config-path`）
- `postgres` - PostgreSQL（`--password`、`--user`、`--database`）
- `mysql` - MySQL（`--password`、`--database`）
- `mongodb` - MongoDB（`--root-user`、`--root-password`、`--database`、`--replica-set`）
- `redis-cluster` - Redis クラスター（`-m, --masters`、`-r, --replicas`、`-p, --base-port`、`--password`、`--network`）
- `kafka` - Zookeeper 付き Kafka（`--zookeeper <connection>`、`--broker-id <id>`、`--network`）
- `rabbitmq` - RabbitMQ（`-m, --management-port`、`--user`、`--password`、`--vhost`）
- `elasticsearch` - Elasticsearch（`--single-node`）。1 つのコンテナは単一ノードとしてのみ実行できるため、`--no-single-node` は黙って無視されるのではなく拒否されます。実際のクラスターを構築する場合は、Compose ファイルまたは個別のターゲットとしてノードを記述してください。
- `ssh` - テスト用 SSH サーバーコンテナ（`--user`、`--password`、`--pubkey <path>`、`--authorized-keys <path>`）
- `list` - 利用可能なサービスを一覧表示する。エイリアス: `ls`

### Compose {#compose}

```bash
xec docker compose <cmd>        # alias: dc
```

- `up [options]` - サービスを作成して起動する（`-f, --file`、`-p, --project`、`-d, --detached`、`--build`、`--profile <profiles...>`）
- `down [options]` - サービスを停止して削除する（`-f, --file`、`-p, --project`、`-v, --volumes`、`--rmi`）

### ネットワーク {#networks}

```bash
xec docker network <cmd>        # alias: n
```

- `create [options] <name>` - ネットワークを作成する（`-d, --driver`、`--subnet`、`--gateway`、`--ip-range`、`--attachable`、`--internal`、`--label <labels...>`）
- `remove <name>` - ネットワークを削除する。エイリアス: `rm`

### ボリューム {#volumes}

```bash
xec docker volume <cmd>         # alias: v
```

- `create [options] <name>` - ボリュームを作成する（`-d, --driver`、`--label <labels...>`、`--opt <options...>`）
- `remove [options] <name>` - ボリュームを削除する（`-f, --force`）。エイリアス: `rm`

### Swarm {#swarm}

- `swarm init [options]` - Swarm を初期化する（`--advertise-addr`、`--listen-addr`、`--data-path-addr`）
- `swarm leave [options]` - Swarm から脱退する（`-f, --force`）

### ショートカット {#shortcuts}

- `ps [options]` - コンテナを一覧表示する（`-a, --all`）
- `images` - イメージを一覧表示する
- `prune [options]` - 未使用データを削除する（`-a, --all` でイメージも対象、`-v, --volumes`）
- `quick-start` - 対話型のサービス起動ツール

## 使用例 {#examples}

### コンテナとイメージ {#containers-and-images}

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

### 開発用サービス {#development-services}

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

### メンテナンス {#housekeeping}

```bash
xec docker ps -a
xec docker prune --all --volumes
```

## 関連コマンド {#related-commands}

- [in](./in.md) - ターゲットとして宣言されたコンテナ内でコマンドを実行する
- [logs](./logs.md) - 任意のターゲットからログをストリーミングする
- [copy](./copy.md) - コンテナとの間でファイルをコピーする

## 関連項目 {#see-also}

- [Docker ターゲット](../../configuration/targets/docker-targets.md) - `.xec/config.yaml` でのコンテナ宣言
- [Docker 実行](../../targets/docker/overview.md) - Docker アダプターと流暢な API
