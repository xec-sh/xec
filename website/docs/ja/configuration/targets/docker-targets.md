---
title: "Docker ターゲット"
description: "コンテナ化された実行のための Docker コンテナターゲットの設定"
slug: "/ja/docs/configuration/targets/docker-targets"
locale: "ja"
canonicalId: "configuration/targets/docker-targets"
canonicalSha256: "4a2f834f61fc9851"
---

# Docker ターゲット {#docker-targets}

Docker ターゲットはコンテナ内でコマンドを実行します。`.xec/config.yaml` の `targets.containers` 配下で宣言し、`containers.<name>` として参照します。

ターゲットには既存のコンテナ（`container:`）またはイメージ（`image:`）のいずれかを指定します。この 2 つは異なる動作をします。

## 既存のコンテナ {#existing-container}

`container:` を指定すると、すべてのコマンドがその実行中コンテナ内での `docker exec` として実行されます:

```yaml
targets:
  containers:
    app:
      container: my-app-container
      user: node
      workdir: /app
      env:
        NODE_ENV: production
```

```bash
xec in containers.app "ps aux"
```

コンテナはすでに実行中である必要があります。Xec はコンテナを起動しません。

## エフェメラルコンテナ {#ephemeral-container}

`image:` を指定すると、すべてのコマンドはそのイメージから作成された新しいコンテナで実行され、コマンドの終了後に削除されます:

```yaml
targets:
  containers:
    build:
      image: node:22-alpine
      workdir: /src
      volumes:
        - ./src:/src
      env:
        CI: "true"
```

```bash
xec in containers.build "npm test"
```

連続する 2 つのコマンドは 2 つの異なるコンテナで実行されるため、状態はコマンド間で保持されません。状態を保持する必要がある場合は `container:` を使用してください。

## リファレンス {#reference}

CLI が Docker アダプターへ転送するフィールド:

```yaml
targets:
  containers:
    example:
      # Identification (exactly one)
      container: existing-container  # exec in a running container
      image: ubuntu:24.04            # or: fresh container per command

      # Both modes
      user: "1000:1000"              # user ID or name
      workdir: /workspace            # working directory inside the container
      env:                           # environment for every command
        DEBUG: "1"

      # Ephemeral mode only
      volumes:
        - ./src:/app                 # host:container
        - ./config:/config:ro        # read-only mount
```

`container` と `image` の両方が設定されている場合は `image` が優先され、コマンドは新しいコンテナで実行されます。

コンテナエントリ配下のその他のキー（`ports`、`network`、`restart`、`privileged`、`labels`、`healthcheck`、`tty`、`runMode`、リソース制限）はパーサーによって受け付けられますが、接続には転送されません。作成、起動、ネットワーキング、ポート公開などのコンテナのライフサイクル管理は、ターゲット YAML ではなく、スクリプト内の [Docker fluent API](../../targets/docker/overview.md) または [docker コマンド](../../commands/built-in/docker.md) が担います。

## 環境変数 {#environment-variables}

`env` は、そのターゲット上で実行されるすべてのコマンドに適用されます:

```yaml
targets:
  containers:
    ci:
      image: node:22
      env:
        CI: "true"
        NODE_ENV: test
```

## 例 {#examples}

### データベースコンテナに対するテスト {#tests-against-a-database-container}

```yaml
targets:
  containers:
    postgres:
      container: dev-postgres
      user: postgres
```

```bash
xec in containers.postgres "psql -c 'select 1'"
```

### 再現可能なビルド環境 {#reproducible-build-environment}

```yaml
targets:
  containers:
    builder:
      image: golang:1.23
      workdir: /build
      volumes:
        - .:/build
```

```bash
xec in containers.builder "go build ./..."
```

## トラブルシューティング {#troubleshooting}

```bash
# Test the target
xec in containers.app "echo ok"

# Verbose output
xec --verbose in containers.app "echo ok"

# Show the resolved target configuration
xec config get targets.containers.app
```

よくある失敗:

- **No such container** — `container:` の名前が実行中のコンテナと一致していません。`docker ps` を確認してください。
- **Image pull failures** — `image:` がローカルに存在せず、プルもできません。事前にイメージをプルしてください。
- **Permission denied on mounted files** — コンテナユーザーがマウントされたパスを所有していません。ホストの UID と一致するように `user:` を設定してください。

## 次のステップ {#next-steps}

- [Kubernetes ターゲット](./kubernetes-targets.md) - Pod の設定
- [SSH ターゲット](./ssh-targets.md) - リモートホストの設定

## 関連項目 {#see-also}

- [Docker 実行](../../targets/docker/overview.md) - Docker アダプターと fluent API
- [in コマンド](../../commands/built-in/in.md) - コンテナ内でのコマンド実行
- [docker コマンド](../../commands/built-in/docker.md) - コンテナ、イメージ、ネットワークの管理
