---
title: "Docker 目標"
description: "設定用於容器化執行的 Docker 容器目標"
slug: "/zh-tw/docs/configuration/targets/docker-targets"
locale: "zh-tw"
canonicalId: "configuration/targets/docker-targets"
canonicalSha256: "4a2f834f61fc9851"
---

# Docker 目標 {#docker-targets}

Docker 目標會在容器內部執行命令。請在 `.xec/config.yaml` 的 `targets.containers` 底下宣告它們，並以 `containers.<name>` 進行參考。

目標可指定現有容器（`container:`）或映像檔（`image:`），兩者的行為有所不同。

## 現有容器 {#existing-container}

使用 `container:` 時，每個命令都會以 `docker exec` 在該執行中的容器內執行：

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

該容器必須已在執行中；Xec 不會負責啟動它。

## 臨時容器 {#ephemeral-container}

使用 `image:` 時，每個命令都會在從該映像檔建立的全新容器中執行，並在命令結束後移除該容器：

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

連續執行的兩個命令會在兩個不同的容器中運行——狀態不會在兩者之間保留。若需保留狀態，請改用 `container:`。

## 參考 {#reference}

CLI 會轉發至 Docker 配接器的欄位如下：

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

如果同時設定了 `container` 與 `image`，則以 `image` 優先，命令會在全新容器中執行。

容器項目底下的其他鍵值（`ports`、`network`、`restart`、`privileged`、`labels`、`healthcheck`、`tty`、`runMode`、資源限制）雖可由解析器接受，但不會轉發給連線層。容器生命週期——包含建立、啟動、網路連線、連接埠發佈——屬於腳本中的 [Docker 流式 API](../../targets/docker/overview.md) 或 [docker 命令](../../commands/built-in/docker.md) 的職責，而非目標 YAML 的職責。

## 環境變數 {#environment-variables}

`env` 會套用至在該目標上執行的每一個命令：

```yaml
targets:
  containers:
    ci:
      image: node:22
      env:
        CI: "true"
        NODE_ENV: test
```

## 範例 {#examples}

### 針對資料庫容器進行測試 {#tests-against-a-database-container}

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

### 可重現的建置環境 {#reproducible-build-environment}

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

## 疑難排解 {#troubleshooting}

```bash
# Test the target
xec in containers.app "echo ok"

# Verbose output
xec --verbose in containers.app "echo ok"

# Show the resolved target configuration
xec config get targets.containers.app
```

常見失敗原因：

- **找不到容器（No such container）** — `container:` 名稱與執行中的容器不相符。請檢查 `docker ps`。
- **映像檔拉取失敗（Image pull failures）** — 本機尚未取得 `image:` 且無法拉取。請先手動拉取映像檔。
- **掛載檔案權限遭拒（Permission denied on mounted files）** — 容器使用者並非掛載路徑的擁有者。請設定 `user:` 以符合主機的 UID。

## 後續步驟 {#next-steps}

- [Kubernetes 目標](./kubernetes-targets.md) - Pod 組態設定
- [SSH 目標](./ssh-targets.md) - 遠端主機組態設定

## 另請參閱 {#see-also}

- [Docker 執行](../../targets/docker/overview.md) - Docker 配接器與流式 API
- [in 命令](../../commands/built-in/in.md) - 在容器中執行命令
- [docker 命令](../../commands/built-in/docker.md) - 管理容器、映像檔與網路
