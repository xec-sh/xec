---
title: "forward"
description: "將遠端目標的連接埠轉發至本機"
slug: "/zh-tw/docs/commands/built-in/forward"
locale: "zh-tw"
canonicalId: "commands/built-in/forward"
canonicalSha256: "89cb639e31cc7713"
---

# forward {#forward}

在本機系統與遠端目標（SSH 主機、Docker 容器、Kubernetes Pod）之間轉發連接埠。

## 語法摘要 {#synopsis}

```bash
xec forward [options] <target> <port-mapping>
xec fwd [options] <target> <port-mapping>  # Alias
```

## 說明 {#description}

`forward` 命令可在本機與遠端目標之間建立連接埠轉發通道。它支援 SSH 連接埠轉發、Docker 容器連接埠對應，以及 Kubernetes Pod 連接埠轉發。

## 引數 {#arguments}

- `<target>` - 要進行轉發的目標（SSH 主機、Docker 容器或 Kubernetes Pod）
- `<port-mapping>` - 連接埠對應規格（請參閱下方的「連接埠對應格式」）

### 連接埠對應格式 {#port-mapping-format}

連接埠對應可以透過以下格式指定：
- `PORT` - 轉發相同的連接埠號（local:PORT → remote:PORT）
- `LOCAL:REMOTE` - 將本機連接埠轉發至不同的遠端連接埠
- `0:REMOTE` - 自動選取可用的本機連接埠
- `PORT1,PORT2` - 轉發多個連接埠（以逗號分隔）
- `LOCAL1:REMOTE1,LOCAL2:REMOTE2` - 多組自訂對應

## 選項 {#options}

### 一般選項 {#common-options}

- `-o, --output <format>` - 輸出格式：`text`（預設）、`json`、`yaml`、`csv`
- `-c, --config <path>` - 組態檔案路徑

### 通用選項 {#general-options}

- `-p, --profile <profile>` - 要使用的組態設定檔（profile）
- `-i, --interactive` - 用於設定連接埠轉發的互動模式
- `-b, --bind <address>` - 本機繫結位址（預設：127.0.0.1）
- `-r, --reverse` - 反向連接埠轉發（遠端至本機）- 僅限 SSH 目標
- `--background` - 在背景執行連接埠轉發
- `-v, --verbose` - 啟用詳細輸出
- `-q, --quiet` - 抑制輸出
- `--dry-run` - 預覽連接埠轉發設定而不實際建立連線

## 範例 {#examples}

### 基本連接埠轉發 {#basic-port-forwarding}

轉發常見的服務連接埠：

```bash
# Forward PostgreSQL from SSH host
xec forward hosts.db 5432

# Forward MySQL from Docker container
xec forward containers.mysql 3306

# Forward Redis from Kubernetes pod
xec forward pods.redis 6379
```

### 自訂連接埠對應 {#custom-port-mapping}

對應至不同的本機連接埠：

```bash
# Forward remote port 80 to local port 8080
xec forward pods.webapp 8080:80

# Forward remote PostgreSQL to local port 15432
xec forward hosts.database 15432:5432

# Forward multiple services
xec forward hosts.server 8080:80,8443:443
```

### 自動選取連接埠 {#auto-port-selection}

讓 Xec 自動選取可用的本機連接埠：

```bash
# Auto-select local port for remote service
xec forward hosts.api 0:3000

# Auto-select for multiple ports
xec forward containers.app 0:8080,0:9090
```

### 不同的繫結位址 {#different-bind-addresses}

控制本機繫結位址：

```bash
# Bind to all interfaces (accessible from network)
xec forward --bind 0.0.0.0 hosts.web 8080:80

# Bind to specific interface
xec forward --bind 192.168.1.100 containers.api 3000

# Default: localhost only (127.0.0.1)
xec forward hosts.db 5432
```

### 背景模式 {#background-mode}

在背景執行連接埠轉發：

```bash
# Start forwarding in background
xec forward --background pods.service 8080

# Multiple background forwards
xec forward --background hosts.db 5432
xec forward --background hosts.cache 6379
```

### 互動模式 {#interactive-mode}

使用互動式提示進行組態設定：

```bash
# Interactive setup
xec forward -i

# Prompts for:
# - Target type (SSH/Docker/Kubernetes)
# - Specific target selection
# - Remote port
# - Local port configuration
# - Additional options
```

## 目標類型 {#target-types}

### SSH 主機 {#ssh-hosts}

透過 SSH 通道轉發連接埠：

```bash
# Basic SSH forwarding
xec forward hosts.prod 3000

# Multiple SSH forwards
xec forward hosts.gateway 80,443,3306

# Custom SSH host configuration
xec forward hosts.bastion 22222:22
```

### Docker 容器 {#docker-containers}

從 Docker 容器轉發連接埠：

```bash
# Forward from running container
xec forward containers.webapp 8080

# Forward multiple container ports
xec forward containers.stack 3000,3001,3002

# Uses Docker networking internally
xec forward containers.db 27017
```

### Kubernetes Pod {#kubernetes-pods}

從 Kubernetes Pod 轉發連接埠：

```bash
# Forward from pod
xec forward pods.frontend 3000

# Forward with namespace (from config)
xec forward pods.backend 8080

# Multiple pod ports
xec forward pods.monitoring 9090,9093,3000
```

## 進階用法 {#advanced-usage}

### 多重連接埠轉發 {#multiple-port-forwarding}

同時轉發多個連接埠：

```bash
# Forward web and API ports
xec forward hosts.server 80,443,3000,8080

# Different local/remote mappings
xec forward containers.stack 8080:80,8443:443,13306:3306

# Mix auto and fixed ports
xec forward pods.services 0:9090,8080:8080,0:3000
```

### 通道鏈 {#tunnel-chains}

建立複雜的轉發情境：

```bash
# Forward through jump host (configured in SSH)
xec forward hosts.internal-db 5432

# Access container through SSH tunnel
xec forward hosts.docker-host 8080:80

# Kubernetes through bastion
xec forward hosts.k8s-bastion 6443:6443
```

### 服務探索 {#service-discovery}

搭配服務探索模式使用：

```bash
# Forward all database ports
xec forward hosts.db 5432,6379,27017

# Forward monitoring stack
xec forward pods.monitoring 3000,9090,9093,8086

# Forward development services
xec forward containers.dev 3000,3001,4200,8080
```

## 組態設定 {#configuration}

在 `.xec/config.yaml` 中設定預設的轉發選項：

```yaml
targets:
  hosts:
    database:
      type: ssh
      host: db.internal
      username: deploy
      # SSH config for tunneling
      localForward:
        - 5432:localhost:5432
        - 6379:localhost:6379

commands:
  forward:
    bind: "127.0.0.1"
    background: false
```

## 網路安全 {#network-security}

### 繫結位址安全性 {#bind-address-security}

- `127.0.0.1`（預設）- 僅限本機存取
- `0.0.0.0` - 開放網路存取（請謹慎使用）
- 特定 IP - 繫結至特定的網路介面

### 防火牆考量 {#firewall-considerations}

```bash
# Local-only (safe default)
xec forward hosts.db 5432

# Network accessible (requires firewall rules)
xec forward --bind 0.0.0.0 hosts.api 8080

# Check local port usage
netstat -an | grep LISTEN
```

## 疑難排解 {#troubleshooting}

### 常見問題 {#common-issues}

**連接埠已被佔用：**
```bash
# Use different local port
xec forward hosts.service 18080:8080

# Or auto-select
xec forward hosts.service 0:8080
```

**權限遭拒（連接埠 < 1024）：**
```bash
# Use higher local port
xec forward hosts.web 8080:80

# Or use sudo (not recommended)
sudo xec forward hosts.web 80
```

**連線遭拒：**
- 確認目標服務正在執行
- 檢查防火牆規則
- 確認目標組態設定

### 除錯 {#debugging}

```bash
# Verbose output for debugging
xec forward -v hosts.service 3000

# Dry run to test configuration
xec forward --dry-run pods.app 8080:80

# Check active forwards
ps aux | grep "xec forward"
netstat -an | grep LISTEN
```

## 清理資源 {#cleanup}

發生以下情況時，連接埠轉發會自動清理：
- 程序終止（Ctrl+C）
- 終端機工作階段結束
- 系統關機

針對背景轉發：
```bash
# Find forward processes
ps aux | grep "xec forward"

# Kill specific forward
kill <pid>

# Kill all forwards
pkill -f "xec forward"
```

## 效能考量 {#performance-considerations}

- SSH 轉發會增加加密負荷
- Docker 轉發使用 socat 以提升效率
- Kubernetes 轉發使用原生 kubectl
- 在可行情況下，多個連接埠會共用同一個通道

## 限制 {#limitations}

- 反向轉發（`-r`）僅適用於 SSH 目標
- 不支援 UDP 轉發
- 不提供動態連接埠轉發（SOCKS）
- 每個目標最多支援 65535 個連接埠

## 相關命令 {#related-commands}

- [on](on.md) - 在 SSH 主機上執行命令
- [in](in.md) - 在容器／Pod 中執行命令
- [copy](copy.md) - 在本機與目標之間傳輸檔案

## 結束代碼 {#exit-codes}

- `0` - 成功，已建立轉發
- `1` - 一般錯誤
- `2` - 無效的引數
- `3` - 找不到目標
- `4` - 連接埠繫結失敗
- `5` - 網路錯誤
