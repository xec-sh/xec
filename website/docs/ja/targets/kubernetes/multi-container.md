---
sidebar_position: 3
title: "マルチコンテナ Pod"
description: "マルチコンテナ Kubernetes Pod 内の特定のコンテナをターゲットにする"
slug: "/ja/docs/targets/kubernetes/multi-container"
locale: "ja"
canonicalId: "targets/kubernetes/multi-container"
canonicalSha256: "8446113f56cce4d9"
---

# マルチコンテナ Pod {#multi-container-pods}

1 つの Pod で複数のコンテナ（メインプロセスと、ロギング、プロキシ、またはメトリクス用のサイドカー）を実行できます。`kubectl exec` は 1 回の呼び出しにつきちょうど 1 つのコンテナで実行されるため、Xec の `container` オプションでどれを対象にするかを選択します。

## コンテナをターゲットにする {#targeting-a-container}

`container` はチェーン呼び出しではなく、ターゲットを作成する場所（オブジェクト形式または省略記法の `:container` サフィックス）で設定します:

```typescript
import { $ } from '@xec-sh/core';

await $.k8s({ pod: 'web-app-pod', container: 'app', namespace: 'production' })`curl -s http://localhost:8080/health`;

await $.k8s({ pod: 'web-app-pod', container: 'log-collector', namespace: 'production' })`tail -n 50 /var/log/app.log`;

// Shorthand form
await $.k8s('production/web-app-pod:log-collector')`tail -n 50 /var/log/app.log`;
```

`container` を指定しない場合、`kubectl exec` は Pod のデフォルト（最初のコンテナ）を使用します。

## コンテナを検出する {#discovering-containers}

Xec レベルでのコンテナ一覧取得機能はないため、アダプター経由で `kubectl` に直接問い合わせます:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

async function getContainers(pod: string, namespace: string): Promise<string[]> {
  const { stdout } = await k8s.executeKubectl([
    'get', 'pod', pod,
    '-n', namespace,
    '-o', 'jsonpath={.spec.containers[*].name}',
  ], { throwOnNonZeroExit: true });
  return stdout.trim().split(' ').filter(Boolean);
}
```

## すべてのコンテナでコマンドを実行する {#running-a-command-in-every-container}

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const adapter = $.getAdapter('kubernetes') as KubernetesAdapter;
const { stdout } = await adapter.executeKubectl([
  'get', 'pod', 'multi-container-pod', '-n', 'production',
  '-o', 'jsonpath={.spec.containers[*].name}',
], { throwOnNonZeroExit: true });
const containers = stdout.trim().split(/\s+/).filter(Boolean);

const results = await Promise.all(
  containers.map((container) =>
    $.k8s({ pod: 'multi-container-pod', container, namespace: 'production' })`hostname`.nothrow()
  )
);

containers.forEach((container, i) => {
  console.log(container, results[i]!.ok ? 'ok' : results[i]!.stderr);
});
```

各コンテナはそれぞれ独自の `kubectl exec` プロセスを取得します。バッチ処理はないため、コマンドごとに 1 コンテナあたり 1 つのサブプロセスになります。

## コンテナは Pod のネットワークを共有する {#containers-share-the-pods-network}

Pod 内のすべてのコンテナは 1 つのネットワーク名前空間を共有するため、1 つの IP を共有します。ポート 8080 でリッスンしているコンテナには、同じ Pod 内の他のどのコンテナからも `localhost:8080` で到達できます。また、[ポートフォワーディング](./port-forwarding.md)は特定のコンテナではなく Pod をターゲットにするため、`portForward` に `container` オプションはありません。コンテナを指定する代わりに、適切なリモートポートを選ぶことでコンテナを選択してください。

## 関連項目 {#related}

- TTY、stdin、shell/raw、およびエラーハンドリングについては [Pod 実行](./pod-execution.md) を参照してください。これらはすべてコンテナごとに同じように適用されます。
- [ポートフォワーディング](./port-forwarding.md)
- [ファイル操作](./file-operations.md)
