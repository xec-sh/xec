---
title: "Kubernetes 目標"
description: "設定用於叢集執行的 Kubernetes Pod 目標"
slug: "/zh-tw/docs/configuration/targets/kubernetes-targets"
locale: "zh-tw"
canonicalId: "configuration/targets/kubernetes-targets"
canonicalSha256: "8a82471be3031e4f"
---

# Kubernetes 目標 {#kubernetes-targets}

Kubernetes 目標透過 `kubectl exec` 在 Pod 內部執行指令。請在 `.xec/config.yaml` 中的 `targets.pods` 底下宣告它們，並以 `pods.<name>` 的形式參照。

## 基本組態 {#basic-configuration}

```yaml
targets:
  pods:
    api:
      namespace: production
      pod: api-server-7d9c5b4f8-x2n4l
      container: app
```

```bash
xec in pods.api "ps aux"
```

系統必須已安裝 `kubectl` 並完成對目標叢集的驗證。

## 參考資料 {#reference}

CLI 會將下列欄位轉發至 Kubernetes 配接器：

```yaml
targets:
  pods:
    example:
      # Pod identification
      pod: api-server-abc123        # pod name, or a label selector: "-l app=api"
      namespace: production          # default: "default"
      container: app                 # container within the pod (default: first)

      # Cluster selection
      context: prod-cluster          # kubectl context; default: current-context
      kubeconfig: ~/.kube/prod       # kubeconfig file; default: ambient

      # Exec behaviour
      tty: true                      # allocate a TTY
      stdin: true                    # keep stdin open
      execFlags: ["--request-timeout=30s"]  # extra flags passed to kubectl exec

      # Environment for every command on this target
      env:
        DEPLOY_ENV: production
```

以 `-l` 開頭的 `pod` 值會在 exec 呼叫執行前，解析為符合該標籤選擇器（label selector）的第一個 Pod：

```yaml
targets:
  pods:
    frontend:
      namespace: production
      pod: "-l app=frontend"
```

Pod 項目底下的其他索引鍵（如 `selector`、`timeout`、`shell`、個別目標緩衝區上限）雖然可被解析器接受，但不會轉發至連線層。

## 明確指定叢集名稱 {#naming-a-cluster-explicitly}

若未指定 `context`，目標將會使用當下 `kubectl config current-context` 所指向的任何叢集——這可能導致名為 `production` 的目標在無意間針對 staging 環境執行。正式環境目標應明確指定其叢集：

```yaml
targets:
  pods:
    prod-api:
      context: prod-cluster
      namespace: production
      pod: "-l app=api"
```

## 環境變數 {#environment-variables}

`env` 會套用至在該目標上執行的每一個指令：

```yaml
targets:
  pods:
    worker:
      namespace: jobs
      pod: "-l app=worker"
      env:
        QUEUE: high-priority
```

## 範例 {#examples}

### 資料庫遷移 {#database-migration}

```yaml
targets:
  pods:
    db-migrate:
      context: prod-cluster
      namespace: production
      pod: "-l app=api"
      container: app
```

```bash
xec in pods.db-migrate "npm run migrate"
```

### 偵錯特定 Pod {#debugging-a-specific-pod}

```yaml
targets:
  pods:
    debug:
      namespace: staging
      pod: api-server-7d9c5b4f8-x2n4l
      tty: true
      stdin: true
```

## 疑難排解 {#troubleshooting}

```bash
# Test the target
xec in pods.api "echo ok"

# Verbose output
xec --verbose in pods.api "echo ok"

# Show the resolved target configuration
xec config get targets.pods.api

# Check what kubectl itself sees
kubectl --context prod-cluster -n production get pods
```

常見失敗原因：

- **找不到 Pod** —— Pod 名稱已過時（每次部署都會替換 Pod）或選擇器未符合任何項目。建議優先使用 `-l` 選擇器，而非寫死 Pod 名稱。
- **錯誤的叢集** —— 未設定 `context`，且 `current-context` 指向了其他叢集。
- **找不到容器** —— 該 Pod 包含多個容器，且 `container:` 指定的名稱不在其中。請使用 `kubectl get pod <name> -o jsonpath='{.spec.containers[*].name}'` 列出所有容器名稱。

## 下一步 {#next-steps}

- [SSH 目標](./ssh-targets.md) - 遠端主機組態
- [Docker 目標](./docker-targets.md) - 容器組態

## 另請參閱 {#see-also}

- [Kubernetes 執行](../../targets/kubernetes/overview.md) - Kubernetes 配接器與 Pod API
- [in 指令](../../commands/built-in/in.md) - 在 Pod 中執行指令
- [forward 指令](../../commands/built-in/forward.md) - 連接埠轉發
- [logs 指令](../../commands/built-in/logs.md) - 日誌串流
