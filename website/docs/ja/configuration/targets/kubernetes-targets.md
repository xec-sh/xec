---
title: "Kubernetes ターゲット"
description: "クラスター実行用の Kubernetes Pod ターゲットを設定します"
slug: "/ja/docs/configuration/targets/kubernetes-targets"
locale: "ja"
canonicalId: "configuration/targets/kubernetes-targets"
canonicalSha256: "8a82471be3031e4f"
---

# Kubernetes ターゲット {#kubernetes-targets}

Kubernetes ターゲットは `kubectl exec` を介して Pod 内でコマンドを実行します。`.xec/config.yaml` の `targets.pods` 配下で宣言し、`pods.<name>` として参照します。

## 基本設定 {#basic-configuration}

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

`kubectl` がインストールされており、クラスターに対して認証されている必要があります。

## リファレンス {#reference}

CLI が Kubernetes アダプターに転送するフィールド：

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

`-l` で始まる `pod` の値は、exec 呼び出しが実行される前にラベルセレクターに一致する最初の Pod に解決されます：

```yaml
targets:
  pods:
    frontend:
      namespace: production
      pod: "-l app=frontend"
```

Pod エントリ配下の他のキー（`selector`、`timeout`、`shell`、ターゲットごとのバッファ制限）はパーサーによって受け入れられますが、接続には転送されません。

## クラスターの明示的な指定 {#naming-a-cluster-explicitly}

`context` がない場合、ターゲットはその時点で `kubectl config current-context` が指している環境に属します。`production` という名前のターゲットが、気づかないうちにステージングに対して実行されてしまう可能性があります。本番ターゲットではクラスターを明示的に指定してください：

```yaml
targets:
  pods:
    prod-api:
      context: prod-cluster
      namespace: production
      pod: "-l app=api"
```

## 環境変数 {#environment-variables}

`env` はターゲット上で実行されるすべてのコマンドに適用されます：

```yaml
targets:
  pods:
    worker:
      namespace: jobs
      pod: "-l app=worker"
      env:
        QUEUE: high-priority
```

## 例 {#examples}

### データベースマイグレーション {#database-migration}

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

### 特定の Pod のデバッグ {#debugging-a-specific-pod}

```yaml
targets:
  pods:
    debug:
      namespace: staging
      pod: api-server-7d9c5b4f8-x2n4l
      tty: true
      stdin: true
```

## トラブルシューティング {#troubleshooting}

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

よくある失敗の原因：

- **Pod が見つからない** — Pod 名が古い（Pod はデプロイごとに置き換わります）か、セレクターが何にも一致していません。リテラルの Pod 名よりも `-l` セレクターを優先してください。
- **間違ったクラスター** — `context` が設定されておらず、`current-context` が別の場所を指しています。
- **コンテナが見つからない** — Pod に複数のコンテナがあり、`container:` がそのいずれの名前とも一致していません。`kubectl get pod <name> -o jsonpath='{.spec.containers[*].name}'` で一覧表示してください。

## 次のステップ {#next-steps}

- [SSH ターゲット](./ssh-targets.md) - リモートホストの設定
- [Docker ターゲット](./docker-targets.md) - コンテナの設定

## 関連項目 {#see-also}

- [Kubernetes 実行](../../targets/kubernetes/overview.md) - Kubernetes アダプターと Pod API
- [in コマンド](../../commands/built-in/in.md) - Pod 内でのコマンド実行
- [forward コマンド](../../commands/built-in/forward.md) - ポートフォワーディング
- [logs コマンド](../../commands/built-in/logs.md) - ログストリーミング
