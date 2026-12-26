---
title: "copy 指令"
description: "在目標之間複製檔案與目錄"
slug: "/zh-tw/docs/commands/built-in/copy"
locale: "zh-tw"
canonicalId: "commands/built-in/copy"
canonicalSha256: "5b38083cf450e5d7"
---

# copy 指令 {#copy}

在目標（本機、SSH 主機、Docker 容器、Kubernetes Pod）之間複製檔案與目錄。

## 語法概要 {#synopsis}

```bash
xec copy [options] <source> <destination>
xec cp [options] <source> <destination>  # Alias
```

## 說明 {#description}

`copy` 指令會在 Xec 環境中的不同目標之間傳輸檔案與目錄。它支援在本機檔案系統、SSH 主機、Docker 容器與 Kubernetes Pod 的任意組合之間進行複製。

## 引數 {#arguments}

- `<source>` - 來源路徑，格式為 `[target:]path`
- `<destination>` - 目的地路徑，格式為 `[target:]path`

### 路徑格式 {#path-format}

路徑可指定為：
- `path` - 本機路徑（相對或絕對路徑）
- `local:path` - 明確的本機路徑
- `hosts.name:path` - SSH 主機路徑
- `containers.name:path` - Docker 容器路徑
- `pods.name:path` - Kubernetes Pod 路徑

## 選項 {#options}

### 通用選項 {#common-options}

- `-o, --output <format>` - 輸出格式：`text`（預設）、`json`、`yaml`、`csv`
- `-c, --config <path>` - 組態檔案路徑

### 一般選項 {#general-options}

- `-p, --profile <profile>` - 要使用的組態設定檔
- `-i, --interactive` - 互動模式，用於選取檔案與選項
- `-r, --recursive` - 遞迴複製目錄
- `--preserve` - 保留檔案屬性（時間戳記、權限）
- `-f, --force` - 強制覆寫現有檔案
- `--parallel` - 平行複製多個檔案
- `--max-concurrent <n>` - 最大並行複製作業數（預設：4）
- `-v, --verbose` - 啟用詳細輸出
- `-q, --quiet` - 抑制輸出
- `--dry-run` - 預覽複製作業而不實際執行

## 範例 {#examples}

### 基本檔案複製 {#basic-file-copy}

將單一檔案從本機複製到遠端：

```bash
# Copy file to SSH host
xec copy ./config.json hosts.web-server:/etc/app/config.json

# Copy file from Docker container
xec copy containers.app:/app/data.csv ./backup/data.csv

# Copy file from Kubernetes pod
xec copy pods.database:/var/lib/mysql/backup.sql ./backups/
```

### 目錄複製 {#directory-copy}

使用 `-r` 旗標複製整個目錄：

```bash
# Copy directory to Docker container
xec copy -r ./src containers.app:/app/src

# Copy directory from SSH host
xec copy -r hosts.backup:/var/backups/ ./local-backups/

# Copy with attribute preservation
xec copy -r --preserve ./build/ hosts.prod:/var/www/html/
```

### 多重目標 {#multiple-targets}

使用萬用字元從多個目標複製或複製到多個目標：

```bash
# Copy from all containers
xec copy containers.*:/app/config.json ./configs/{name}.json

# Copy to multiple SSH hosts
xec copy ./deploy.sh hosts.web-*:/tmp/deploy.sh

# Copy between multiple targets
xec copy containers.app:/data/* hosts.backup:/backup/app/
```

### 跨目標複製 {#cross-target-copy}

直接在不同類型的目標之間複製：

```bash
# From Docker to SSH
xec copy containers.db:/backup.sql hosts.backup:/var/backups/

# From SSH to Kubernetes
xec copy hosts.source:/data/* pods.processor:/input/

# From Kubernetes to Docker
xec copy pods.app:/logs/* containers.logstash:/data/
```

### 進階用法 {#advanced-usage}

```bash
# Interactive mode - prompts for options
xec copy -i

# Parallel copy with concurrency limit
xec copy --parallel --max-concurrent 8 ./files/* hosts.storage:/data/

# Force overwrite existing files
xec copy -f ./config.new hosts.*:/etc/app/config.json

# Dry run to preview operations
xec copy --dry-run -r ./dist/ containers.app:/app/
```

## 模式與萬用字元 {#patterns-and-wildcards}

`copy` 指令支援多種模式比對：

- `*` - 比對任意字元
- `?` - 比對單一字元
- `{a,b,c}` - 大括號展開
- `**` - 遞迴比對（用於路徑中時）

```bash
# Copy all log files
xec copy hosts.server:/var/log/*.log ./logs/

# Copy specific file types
xec copy ./src/**/*.js containers.app:/app/src/

# Copy from multiple specific targets
xec copy {hosts.web1,hosts.web2}:/etc/nginx/nginx.conf ./configs/
```

## 目標解析 {#target-resolution}

目標會從您的 `.xec/config.yaml` 中解析：

```yaml
targets:
  hosts:
    web-server:
      type: ssh
      host: 192.168.1.100
      username: deploy
  containers:
    app:
      type: docker
      container: my-app
  pods:
    database:
      type: k8s
      namespace: default
      pod: mysql-abc123
```

## 效能考量 {#performance-considerations}

- 多個檔案作業時使用 `--parallel`
- 依據網路容量調整 `--max-concurrent`
- 大型檔案採用串流傳輸，不會整個載入記憶體
- 長時間執行的作業會顯示進度指示

## 錯誤處理 {#error-handling}

此指令會妥善處理常見錯誤：

- 找不到來源檔案
- 目的地權限遭拒
- 網路連線問題
- 目標無法存取
- 磁碟空間不足

使用 `-v, --verbose` 可取得詳細的錯誤資訊。

## 安全性注意事項 {#security-notes}

- 優先使用 SSH 金鑰驗證而非密碼
- 使用 `--preserve` 保留檔案權限
- 失敗時會清理暫存檔案
- 詳細模式下不會記錄敏感資料

## 相關指令 {#related-commands}

- [on](on.md) - 在 SSH 主機上執行指令
- [in](in.md) - 在容器／Pod 中執行指令
- [watch](watch.md) - 監看檔案變更

## 組態設定 {#configuration}

可在 `.xec/config.yaml` 中設定指令預設值：

```yaml
commands:
  copy:
    recursive: true
    preserve: true
    maxConcurrent: 8
```

## 結束代碼 {#exit-codes}

- `0` - 成功
- `1` - 一般錯誤
- `2` - 無效引數
- `3` - 找不到來源
- `4` - 目的地錯誤
- `5` - 網路錯誤
