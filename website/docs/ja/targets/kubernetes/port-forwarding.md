---
sidebar_position: 4
title: "ポートフォワーディング"
description: "Pod サービスへのローカルアクセスを実現する Kubernetes ポートフォワーディング"
slug: "/ja/docs/targets/kubernetes/port-forwarding"
locale: "ja"
canonicalId: "targets/kubernetes/port-forwarding"
canonicalSha256: "b3c91ebf4007569c"
---

# ポートフォワーディング {#port-forwarding}

ポートフォワーディングは `kubectl port-forward` を子プロセスとして実行し、ローカルポートを Pod のポートにバインドします。個別のコンテナではなく Pod の共有ネットワーク名前空間を対象とします。詳細は[マルチコンテナ Pod](./multi-container.md) を参照してください。

## 固定ローカルポート {#fixed-local-port}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'default' }).pod('web-app');

const forward = await pod.portForward(8080, 80); // already open when this resolves
console.log(`Access app at: http://localhost:${forward.localPort}`);

await $`curl http://localhost:8080/health`;

await forward.close();
```

## 動的ローカルポート {#dynamic-local-port}

OS にローカルポートを割り当てさせます。返される `localPort` は、事前に推測されたランダムな候補ではなく、kubectl によって報告された実際のリスナーポートです。

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const forward = await pod.portForwardDynamic(3000); // remote port 3000, local port assigned
console.log(`API available at: http://localhost:${forward.localPort}`);

await forward.close();
```

## フォワードの状態 {#forward-state}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const forward = await pod.portForward(5432, 5432);

console.log(forward.localPort, forward.remotePort, forward.isOpen); // true

await forward.close();
console.log(forward.isOpen); // false
```

開いたフォワードはそれぞれが稼働中の `kubectl` サブプロセスであるため、必ずクローズしてください。

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const dbForward = await pod.portForward(5432, 5432);
try {
  await $`pg_dump -h localhost -p ${dbForward.localPort} mydb > backup.sql`;
} finally {
  await dbForward.close();
}
```

## 期限、キャンセル、および所有権 {#deadlines-cancellation-and-ownership}

どちらの Pod メソッドも最終引数として `{ timeout, signal, maxBuffer }` を受け取ります。`timeout` は準備完了までの期限をミリ秒単位で制限します（`0` を指定するとその期限を無効化します）。`signal` は準備完了後もアタッチされたままになるため、キャンセルによって開いているフォワードもクローズされます。Pod のターゲットに設定されたコンテキストと kubeconfig がこの操作に適用されます。

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
import { getExecutionSignal } from '@xec-sh/core';

const forward = await pod.portForwardDynamic(3000, {
  timeout: 10_000,
  signal: getExecutionSignal(),
  maxBuffer: 1024 * 1024,
});
try {
  await $`curl http://localhost:${forward.localPort}/health`;
} finally {
  await forward.close();
}
```

終了コードが 0 であっても、準備完了を報告する前に kubectl が終了した場合、Promise は reject されます。`close()` はネイティブプロセスの終了を待機し、アダプターの破棄（disposal）も開いている、または開始中のフォワードの終了を待機します。準備完了になったフォワードでも後から停止することがあります。`isOpen` はその状態を反映しますが、アプリケーションレベルの接続性は別途確認する必要があります。

## 複数フォワード {#multiple-forwards}

```typescript
const k8s = $.k8s({ namespace: 'production' });

const webForward = await k8s.pod('web-server').portForward(8080, 80);
const dbForward = await k8s.pod('database').portForward(5432, 5432);

await $`curl http://localhost:${webForward.localPort}/health`;
await $`pg_isready -h localhost -p ${dbForward.localPort}`;

await Promise.all([webForward.close(), dbForward.close()]);
```

## 低レベルアダプター形式 {#low-level-adapter-form}

Pod ハンドルを使用しない場合、アダプター自身の `portForward` には明示的な `.open()` の呼び出しが必要です。Pod API とは異なり、自動的には開きません。

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

const forward = await k8s.portForward('nginx-pod', 0, 80, {
  namespace: 'production',
  dynamicLocalPort: true,
});
await forward.open();

await forward.close();
```

## エラーハンドリング {#error-handling}

```typescript
async function robustPortForward(podName: string, localPort: number, remotePort: number) {
  const pod = $.k8s({ namespace: 'default' }).pod(podName);

  try {
    return await pod.portForward(localPort, remotePort);
  } catch (error) {
    if (error instanceof Error && error.message.includes('address already in use')) {
      return await pod.portForwardDynamic(remotePort);
    }
    throw error;
  }
}
```

## ベストプラクティス {#best-practices}

- ローカルポートの競合を避けるため、動的ポート（`portForwardDynamic`）の使用を優先してください。
- `finally` ブロック内で `close()` を await し、所有元の操作のシグナルを渡してください。Xec CLI スクリプトでは、プロセスシグナルハンドラーが競合しないよう、独自のキャンセルスコープを使用します。
- `kubectl port-forward` はデフォルトで localhost のみにバインドされます。追加設定なしでは他のマシンからフォワードに到達できません。
- フォワードに依存する前に接続性をテストしてください: `` await $`nc -z localhost ${forward.localPort}`.nothrow() ``。
