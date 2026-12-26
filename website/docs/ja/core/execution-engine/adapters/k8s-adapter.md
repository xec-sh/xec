---
title: "Kubernetes アダプター"
description: "kubectl を介した Kubernetes Pod 内でのコマンド実行"
slug: "/ja/docs/core/execution-engine/adapters/k8s-adapter"
locale: "ja"
canonicalId: "core/execution-engine/adapters/k8s-adapter"
canonicalSha256: "e2e97aeb60183e1a"
---

# Kubernetes アダプター {#kubernetes-adapter}

Kubernetes アダプターは、既存の Kubernetes Pod 内でのコマンド実行を可能にし、`kubectl` 上に構築されたポートフォワーディング、ログアクセス、およびファイルコピー機能を提供します。

## 概要 {#overview}

Kubernetes アダプター（`packages/core/src/adapters/kubernetes/index.ts`）は `kubectl` を呼び出して以下を提供します:

- **Pod コマンド実行**（マルチコンテナ Pod 内の特定コンテナの指定を含む）
- Pod への**ポートフォワーディング**
- **ログの取得とストリーミング**
- Pod との間の**ファイルコピー**（`kubectl cp` 経由）
- **Namespace およびコンテキストの指定**

Pod、Job、ConfigMap、Secret、Namespace などのクラスターリソースの作成、パッチ適用、削除は行いません。ここでのすべての操作はすでに存在する Pod を対象としており、SSH アダプターが接続先のホストをプロビジョニングしないのと同様に、Pod の作成は対象範囲外です。

## 基本的な使い方 {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Execute in an existing pod — string shorthand or options object
const pod = $.k8s('production/my-app-7d9f8c6b5-x2vjm');
// same as: $.k8s({ pod: 'my-app-7d9f8c6b5-x2vjm', namespace: 'production' })

const files = await pod`ls -la /app`.text();
console.log(files);

// Execute in a specific container of a multi-container pod
const container = $.k8s({
  pod: 'multi-container-pod',
  container: 'app',
  namespace: 'default'
});

await container`cat /etc/config/app.yaml`;
```

`$.k8s(target)` は、他のすべてのターゲットと同じチェーン API（`.env()`、`.cd()`、`.timeout()`、`.shell()`、`.retry()`、`.with()`、`.pwd()`、`.which()`、`.transfer` など）を持つ `K8sExecutionContext` を返します。K8s ターゲット向けに記述されたステップは、SSH、Docker、またはローカルに対しても同じように動作します。

## Pod の設定 {#pod-configuration}

### 既存の Pod の操作 {#working-with-existing-pods}

```typescript
// Connect to a running pod
const existing = $.k8s({
  pod: 'web-server-abc123',
  namespace: 'production'
});

// Execute commands
await existing`ps aux`;
for await (const line of existing`tail -f /var/log/app.log`) {
  console.log(line);
}

// A specific container
const sidecar = $.k8s({
  pod: 'app-pod',
  container: 'logging-agent',
  namespace: 'monitoring'
});
```

`KubernetesAdapterOptions` は `context`（使用するクラスターコンテキスト — 省略時は `kubectl config current-context` の値）および `kubeconfig`（特定の kubeconfig ファイルへのパス）も受け取ります:

```typescript
const staging = $.k8s({
  pod: 'app-pod',
  namespace: 'staging',
  context: 'staging-cluster'
});
```

## Namespace とコンテキスト {#namespace-and-context}

Namespace 管理 API（`createNamespace`、`deleteNamespace` など）は存在しません。ターゲット上の `namespace` は、指定した Pod を `kubectl` が検索する対象の Namespace を選択するだけです:

```typescript
// Default namespace
const defaultNs = $.k8s({ pod: 'my-pod' });

// A specific one
const prodNs = $.k8s({ pod: 'app-pod', namespace: 'production' });
```

### Pod 間でのデータ移動 {#moving-data-between-pods}

Namespace をまたぐ専用のコピーメソッドはありません。ローカルの場合と同じように、出力を取得して次のコマンドに補間します:

```typescript
const source = $.k8s({ pod: 'source-pod', namespace: 'dev' });
const dest = $.k8s({ pod: 'dest-pod', namespace: 'staging' });

const data = (await source`cat /data/export.json`).stdout;
await dest`cat > /data/import.json <<'XEC_EOF'
${data}
XEC_EOF`;
```

## ポートフォワーディング {#port-forwarding}

ポートフォワーディングは `.pod(name)` 経由で到達する **Pod** 上のメソッドです。`$.k8s.portForward(...)` は存在せず、`k8s` は名前空間ではなくメソッドであり、フォワーディングはコンテキスト上に直接公開されていません:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-service-7d9f8c6b5-x2vjm');

// Forward a fixed local port to a pod port
const forward = await pod.portForward(8080, 80);

// Access the pod locally
const response = await fetch('http://localhost:8080');

// Close forwarding
await forward.close();
```

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'data', context: 'development' }).pod('database-pod');
const forward = await pod.portForwardDynamic(5432);
try {
  await $`psql -h 127.0.0.1 -p ${forward.localPort} -U app -d app -c 'SELECT 1'`;
} finally {
  await forward.close();
}
```

`K8sPortForward` は `.localPort`、`.remotePort`、`.isOpen`、および `.close()` を持ちます。同じ Pod で複数のポートを扱う場合は、フォワードを複数開いてください。バッチ/マルチポート形式はありません。

## ログ {#logs}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('app-pod');

// One-shot retrieval
const logs = await pod.logs({ tail: 100, timestamps: true });

// A specific container's logs
const nginxLogs = await pod.logs({ container: 'nginx' });

// The previous instance of a crashed/restarted container
const crashLogs = await pod.logs({ previous: true, container: 'app' });
```

### ログのストリーミング {#streaming-logs}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'production', context: 'production' }).pod('worker-0');
const stream = await pod.follow(line => { process.stdout.write(line); }, {
  container: 'app', tail: 100, timeout: 60_000,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

### 複数 Pod にまたがるログ {#logs-across-several-pods}

ラベルベースのログ集約呼び出しはありません。`kubectl` で一致する Pod を直接一覧表示してから、それぞれを読み取ってください:

```typescript
const names = (await $`kubectl get pods -n production -l app=web-server -o jsonpath='{.items[*].metadata.name}'`.text())
  .split(/\s+/);

for (const name of names) {
  const logs = await $.k8s({ namespace: 'production' }).pod(name).logs({ tail: 50 });
  console.log(`${name}:\n${logs}`);
}
```

`KubernetesAdapter.getPodFromSelector(selector, namespace?)` および `.isPodReady(pod, namespace?)` も存在し、単一 Pod 版の同様の処理（ラベルセレクターに最初に一致した Pod の取得と準備状態のチェック）を行います。これらは `($.getAdapter('kubernetes'))` を `KubernetesAdapter` にキャストすることで利用できますが、1 つの Pod を超える操作には `kubectl get pods` の方がシンプルです。

## ファイル操作 {#file-operations}

```typescript
const pod = $.k8s({ namespace: 'default' }).pod('app-pod');

// Copy a file (or a directory — kubectl cp handles both) to the pod
await pod.copyTo('/local/config.yaml', '/app/config.yaml');

// Copy from the pod
await pod.copyFrom('/app/logs/error.log', '/local/logs/error.log');

// With a specific container
await pod.copyTo('/local/nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
```

圧縮オプションはありません。`copyTo`/`copyFrom` はコマンドラインで動作するのと同じように `kubectl cp` を実行します。これらは Pod 固有の呼び出しです。ターゲット間での統一インターフェースでは、`$.k8s(pod).transfer.upload(local, remote)` および `.download(remote, local)` を通じて同じ `kubectl cp` に到達でき、ターゲットの Namespace、コンテナ、クラスターコンテキストが引き継がれます。`$.transfer.copy()` の URL 構文にのみ Kubernetes 向けの指定はなく、ローカル/SSH/Docker パスのみを扱います。

## マルチコンテナ Pod {#multi-container-pods}

サイドカーコンテナ（Istio のようなサービスメッシュプロキシ、ログエージェント、同じ Pod 内のメインコンテナと並行して動作するものなど）には、他のコンテナと同じ方法でアクセスします。つまり、明示的に名前を指定します。

```typescript
// The main container
const app = $.k8s({ pod: 'app-pod', container: 'app', namespace: 'default' });
await app`npm run migrate`;

// A sidecar
const proxy = $.k8s({ pod: 'app-pod', container: 'istio-proxy', namespace: 'default' });
await proxy`curl -s localhost:15000/clusters`;
```

「この Pod 内のコンテナを一覧表示する」専用呼び出しはありません。`kubectl get pod` から直接読み取ってください: `` await $`kubectl get pod app-pod -n default -o jsonpath='{.spec.containers[*].name}'` ``

## エラーハンドリング {#error-handling}

失敗時には `KubernetesError` または `CommandError` がスローされます。どちらも `ExecutionError` を継承しており、特定のエラーコードではなく `kind` で分岐できます:

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const pod = $.k8s({ pod: 'app-pod', namespace: 'default' });

try {
  await pod`command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    if (error.kind === 'not-found') {
      console.error('Pod or container does not exist');
    } else if (error.kind === 'connection-refused' || error.kind === 'connection-lost') {
      console.error('Cluster unreachable — check kubeconfig and context');
    }
  }
}
```

## 実装の詳細 {#implementation-details}

Kubernetes アダプターは以下のファイルに実装されています:
- `packages/core/src/adapters/kubernetes/index.ts` — メインアダプター、`kubectl` 呼び出し、ポートフォワーディング、ログストリーミング、ファイルコピー
- `packages/core/src/adapters/kubernetes/kubernetes-api.ts` — `K8sExecutionContext`/`K8sPod`（このページ全体で紹介している流暢な API）
- `packages/core/src/adapters/kubernetes/kubernetes-utils.ts` — ターゲットの解析とヘルパー

## 関連項目 {#see-also}

- [SSH アダプター](/ja/docs/core/execution-engine/adapters/ssh-adapter)
- [Docker アダプター](/ja/docs/core/execution-engine/adapters/docker-adapter)
- [ストリーミング](/ja/docs/core/execution-engine/features/streaming)
