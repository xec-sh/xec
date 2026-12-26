---
sidebar_position: 5
title: "ログストリーミング"
description: "制限付きバッファリングと明示的な完了処理を伴う Kubernetes ログの取得およびフォロー"
slug: "/ja/docs/targets/kubernetes/log-streaming"
locale: "ja"
canonicalId: "targets/kubernetes/log-streaming"
canonicalSha256: "fea44fe0cdf39fbd"
---

# ログストリーミング {#log-streaming}

Pod ハンドルは、`$.k8s(...)` で選択された Namespace、コンテキスト、および kubeconfig を使用して `kubectl logs` を実行します。単発の取得ではテキストを返し、ストリーミングでは監視可能な完了状態（completion）と待機可能なシャットダウンを備えたハンドルを公開します。

## 静的取得 {#static-retrieval}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const logs = await pod.logs({ tail: 100, timestamps: true });
console.log(logs);

// Requires an actual previous container instance.
const previous = await pod.logs({ previous: true, tail: 200 });
```

`pod.logs()` はフォロー（追従）しません。`kubectl` が 0 以外の終了コードで終了すると、`code: 'KUBERNETES_ERROR'` を持つ `ExecutionError` で reject されます。

## リアルタイムストリーミング {#real-time-streaming}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const stream = await pod.streamLogs(
  line => process.stdout.write(line),
  { follow: true, tail: 10, maxBuffer: 1024 * 1024 }
);

try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

コールバックは、元の改行を含む完全な行を受け取ります。空行、空白、およびネイティブチャンクをまたいで分割された UTF-8 文字も保持されます。改行で終わらない最終行は、改行を追加せずに 1 回だけ配信されます。トリミングや整形は呼び出し側の選択に委ねられます。

`stream.completion` は、子プロセスとその出力が終了した後に settle します。終了エラー、コールバックのエラー、キャンセル、デッドライン、またはバッファ上限に達した場合は reject されます。`await stream.stop()` は終了を要求し、同じ完了を待機します。繰り返し呼び出しても同じ結果が返されます。意図的な停止によって `kubectl` エラーが新たに生成されることはありませんが、すでに観測されていた失敗はそのまま失敗として残ります。

`follow()` は `follow: true` を有効にします。そのオプションでは `follow` と `previous` が除外されます:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const stream = await pod.follow(line => process.stdout.write(line), {
  tail: 20, timestamps: true,
});

// When the owning operation is finished:
await stream.stop();
```

## デッドラインとキャンセル {#deadlines-and-cancellation}

フォローストリームにはデフォルトでデッドラインがありません。`timeout` はミリ秒単位で指定し、`0` を指定すると無効になります。非フォローストリームでは、アダプターに設定されたデッドラインが使用されます。`maxBuffer` はストリーム全体を保持するのではなく、各ログ行とキャプチャされた標準エラー出力（stderr）のサイズを制限します。上限またはデッドラインに達すると、completion が reject される前に所有している `kubectl` プロセスが停止されます。

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const cancellation = new AbortController();
const stream = await pod.follow(line => process.stdout.write(line), {
  signal: cancellation.signal,
  timeout: 60_000,
  maxBuffer: 1024 * 1024,
});

try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

この API を組み込む際は、所有側の操作の `AbortSignal` を渡してください。Xec CLI スクリプト内では、`getExecutionSignal()` がコマンドの協調的キャンセルスコープを公開するため、競合するプロセスシグナルハンドラーを登録しないでください。

## コンテナを指定したストリーミング {#container-specific-streaming}

```typescript
const multiPod = $.k8s({ namespace: 'production' }).pod('multi-container-pod');
const stream = await multiPod.follow(line => process.stdout.write(line), {
  container: 'nginx', tail: 50,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

## 低レベルアダプター形式 {#low-level-adapter-form}

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;
const stream = await k8s.streamLogs('web-server-pod', line => process.stdout.write(line), {
  namespace: 'production', context: 'production-cluster',
  follow: true, timestamps: true,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

## 複数の Pod {#multiple-pods}

組み込みの集約機能はありません。各ストリームを所有し、完了ハンドラーをアタッチして、すべてのシャットダウンを待機してください。`finally` ブロックにより、前のストリームが開いた後に後続のストリームの開始に失敗した場合も確実にカバーされます。

```typescript
import type { K8sLogStream } from '@xec-sh/core';

async function streamAll(pods: string[], namespace: string, signal: AbortSignal) {
  const streams: K8sLogStream[] = [];
  try {
    for (const name of pods) {
      streams.push(await $.k8s({ namespace }).pod(name).follow(
        line => process.stdout.write(`[${name}] ${line}`), { signal, tail: 50 },
      ));
    }
    await Promise.all(streams.map(stream => stream.completion));
  } finally {
    await Promise.allSettled(streams.map(stream => stream.stop()));
  }
}
```

## ベストプラクティス {#best-practices}

- フォロー開始前に配信される初期履歴を制限するため、`tail` に上限を設定する。
- `completion` を監視する。ハンドルを受け取ったことは、ストリームが健全に維持されることの証明にはならない。
- 操作が所有するリソースを解放する前に `stop()` を `await` する。
- `previous: true` には実際に終了した過去のコンテナインスタンスが必要であり、フォールバックは行われない。
