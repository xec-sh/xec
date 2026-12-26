---
sidebar_position: 1
title: "Kubernetes ターゲットの概要"
description: "Pod/Namespace/Container 指定およびマルチクラスターコンテキストに対応した kubectl exec による Kubernetes Pod 内でのコマンド実行"
slug: "/ja/docs/targets/kubernetes/overview"
locale: "ja"
canonicalId: "targets/kubernetes/overview"
canonicalSha256: "7c3f7ed6c488b883"
---

# Kubernetes ターゲットの概要 {#kubernetes-target-overview}

## 概要 {#overview}

Kubernetes ターゲットは、`kubectl exec` を呼び出すことで Pod 内でコマンドを実行します。Xec は Kubernetes API と直接通信するのではなく、ターミナルから操作するのと同じように `kubectl` バイナリを駆動します。アダプターは `packages/core/src/adapters/kubernetes/` にあります。

## 前提条件 {#prerequisites}

```bash
kubectl version --client
kubectl cluster-info
kubectl config current-context
```

アダプターは一般的なインストール先（Homebrew、Docker Desktop、標準の Linux パス）で `kubectl` を検索し、見つからない場合は `PATH` 上の `kubectl` にフォールバックします。別の場所にある場合は `kubectlPath` を明示的に設定してください。

## 基本的な実行 {#basic-execution}

```typescript
import { $ } from '@xec-sh/core';

// Shorthand: [namespace/]pod[:container]
await $.k8s('api-pod')`ls -la /app`;
await $.k8s('prod/api-7d9f')`hostname`;
await $.k8s('prod/api-7d9f:sidecar')`ps aux`;

// Object form — the only form that accepts every option
await $.k8s({ pod: 'api-pod', namespace: 'production', container: 'app' })`npm test`;
```

`$.k8s(target)` は、短縮形式の文字列またはオプションオブジェクトのいずれか 1 つの引数のみを受け取ります。この 2 つを組み合わせることはできません。後からチェーンする `.container(...)` は存在しないため、最初の呼び出しまたは短縮形式の `:container` サフィックスで設定してください。

## チェーン {#chaining}

`$.k8s(...)` は、何かを実行する前にさらに絞り込めるコンテキストを返します:

```typescript
const app = $.k8s({ pod: 'api-pod' })
  .cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30000)                              // milliseconds; duration strings such as '30s' also work
  .retry({ maxRetries: 3, initialDelay: 1000 });

await app`npm test`;
```

各呼び出しは現在のコンテキストを変更するのではなく新しいコンテキストを返すため、他のアダプターと同様に組み合わせることができます。`.env(...)` はすでに設定されている内容とマージされ、それ以外は上書きされます。

## Pod API {#the-pod-api}

`.pod(name)` は、コンテキストにすでに設定されている Namespace 内の 1 つの Pod に紐づいたハンドルを返し、通常の exec 以上の操作を提供します:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');

await pod.exec`hostname`;                // through a shell, interpolated values quoted
await pod.raw`echo "no escaping here"`;  // values interpolated literally

await pod.logs({ tail: 100 });
await pod.portForward(8080, 80);
await pod.copyTo('./config.json', '/app/config.json');
```

`pod.exec` と `pod.raw` はどちらも、他の Xec コマンドと同じ `ProcessPromise` を返すため、`.nothrow()`、`.timeout()`、`for await` による行イテレーション、`.pipe()` がすべて動作します。コンテナ選択については [Pod の実行](./pod-execution.md) と [マルチコンテナ Pod](./multi-container.md) を、各機能の詳細については [ログストリーミング](./log-streaming.md)、[ポートフォワーディング](./port-forwarding.md)、および [ファイル操作](./file-operations.md) を参照してください。

## クラスターとコンテキスト {#cluster-and-context}

呼び出しごとに独自のクラスターを指定できます:

```typescript
await $.k8s({ pod: 'api', context: 'production-cluster', kubeconfig: '/etc/kubernetes/production.yaml' })`whoami`;
```

`context` を指定しない場合、ターゲットは実行マシンの `kubectl config current-context` が現在指しているクラスターに対して実行されます。オペレーターのローカルな `kubectl` 状態にかかわらず特定のクラスターで実行する必要がある場合は、明示的に設定してください。

個別の `$.k8s(...)` 呼び出しごとに繰り返す代わりにデフォルト値を設定するには、あらかじめ一度だけアダプターを設定します:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    kubernetes: {
      context: 'production-cluster',
      kubeconfig: '/etc/kubernetes/production.yaml',
      namespace: 'production',
      kubectlPath: '/usr/local/bin/kubectl',
      kubectlTimeout: 30000,
    },
  },
});
```

個々の `$.k8s(...)` 呼び出しに渡されたターゲットごとの値は、これらのデフォルト値を上書きします。

## 低レベルアダプターへのアクセス {#low-level-adapter-access}

Pod の準備状態の確認、ラベルセレクターの解決、任意の `kubectl` の実行など、Pod API でカバーされていない処理については、アダプターに直接アクセスしてください:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

await k8s.isPodReady('api-pod', 'production');
const pod = await k8s.getPodFromSelector('app=web', 'production');
const { stdout } = await k8s.executeKubectl(['get', 'pods', '-o', 'name'], {
  context: 'production-cluster', throwOnNonZeroExit: true,
  timeout: 10_000, maxBuffer: 1024 * 1024,
});
```

`new KubernetesAdapter(config)` はエンジンの外部で独立したインスタンスを構築し、上記の `configure()` と同じ設定形式を受け取ります。これは `$` によって管理されないため、使用後は独自の `.dispose()` を呼び出してください。

## エラーハンドリング {#error-handling}

`executeKubectl` は、デフォルトで通常の 0 以外の終了に対して `{ stdout, stderr, exitCode }` を返します。reject させるには `throwOnNonZeroExit: true` を渡してください。プロセスの起動失敗、出力上限、タイムアウト、またはキャンセルは常に reject され、成功した空の結果に変換されることはありません。タイムアウトおよびキャンセル時には、所有しているプロセスのクリーンアップ完了を待機します。

reject された `kubectl` の終了では、`code: 'KUBERNETES_ERROR'` を持つ `ExecutionError` が使用されます。stdout/stderr はエラーオブジェクトの直接のプロパティではなく `.details` 上に格納されます:

```typescript
import { ExecutionError } from '@xec-sh/core';

try {
  await $.k8s('worker-pod')`failing-command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    console.error(error.code, error.details?.stderr);
  }
}

// Or without throwing
const result = await $.k8s('worker-pod')`risky-operation`.nothrow();
if (!result.ok) {
  console.error(result.exitCode, result.stderr);
}
```

## 関連情報 {#related}

- [Pod の実行](./pod-execution.md)
- [マルチコンテナ Pod](./multi-container.md)
- [ポートフォワーディング](./port-forwarding.md)
- [ログストリーミング](./log-streaming.md)
- [ファイル操作](./file-operations.md)
- [`.xec/config.yaml` の Kubernetes ターゲット](../../configuration/targets/kubernetes-targets.md)
- [`xec in` — CLI Pod 実行](../../commands/built-in/in.md)
