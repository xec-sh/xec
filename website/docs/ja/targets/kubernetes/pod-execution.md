---
sidebar_position: 2
title: "Pod の実行"
description: "Xec を使用した Kubernetes Pod 内でのコマンド実行"
slug: "/ja/docs/targets/kubernetes/pod-execution"
locale: "ja"
canonicalId: "targets/kubernetes/pod-execution"
canonicalSha256: "7fe9f32da19637d7"
---

# Pod の実行 {#pod-execution}

Pod 内でのコマンド実行は `kubectl exec` を経由します。このページでは、その呼び出しを制御するオプション（Pod の選択、TTY/stdin、シェル実行と raw 実行の違い、環境変数と作業ディレクトリ、タイムアウト、およびエラーハンドリング）について説明します。`$.k8s(...)` の基本については [Kubernetes ターゲットの概要](./overview.md) を、特定のコンテナをターゲットにする方法については [マルチコンテナ Pod](./multi-container.md) を参照してください。

## Pod での直接実行 {#direct-pod-execution}

```typescript
import { $ } from '@xec-sh/core';

const processes = await $.k8s({
  pod: 'web-server-abc123',
  namespace: 'production',
})`ps aux`.text();

console.log(processes);
```

## Pod インスタンスの使用 {#using-a-pod-instance}

同じ Pod に対して複数のコマンドを実行する場合は、ハンドルを一度取得して再利用します。

```typescript
const pod = $.k8s({ namespace: 'default' }).pod('my-app-pod');

const hostname = await pod.exec`hostname`.text();
const processes = await pod.exec`ps aux | grep node`;

console.log(`Pod: ${hostname}`);
```

## ラベルによる Pod の選択 {#pod-selection-by-label}

`-l` で始まる `pod` の値は、exec 呼び出しが実行される前に一致する Pod 名に解決されます。アダプターはセレクターに一致する最初の Pod を検索し、セレクター自体ではなくその Pod に対して exec を実行します。

```typescript
await $.k8s({
  pod: '-l app=web,env=production',
  namespace: 'production',
})`systemctl status nginx`;
```

Pod 名に対する glob マッチングや正規表現マッチングはありません。`-l` プレフィックスのない `pod` の値は、リテラルの Pod 名として使用されます。

## TTY と Stdin {#tty-and-stdin}

```typescript
// Full interactive TTY (implies stdin)
await $.k8s({ pod: 'debug-pod', tty: true })`top -b -n 1`;

// Explicitly disable stdin (no -i passed to kubectl)
await $.k8s({ pod: 'worker-pod', stdin: false })`batch-process --config /app/config.json`;
```

`stdin` が明示的に `false` でない限り、`kubectl exec` にはデフォルトで `-i` が渡されます。通常のコマンドでもすでに stdin がアタッチされた状態で実行されます。`tty: true` は `-t` も追加し、`stdin` オプションにかかわらず常に `-i` を暗黙的に有効にします。

## カスタム kubectl フラグ {#custom-kubectl-flags}

`execFlags` は `kubectl exec` の呼び出しに生の引数を追加します。

```typescript
await $.k8s({
  pod: 'my-pod',
  execFlags: ['--request-timeout=30s'],
})`long-running-command`;
```

## シェル実行と Raw 実行 {#shell-vs-raw-execution}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
// Through a shell — interpolated values are quoted for it
await pod.exec`ps aux | grep node | wc -l`;
await pod.exec`echo $HOME`;                 // shell expands this

const userInput = 'x; rm -rf /tmp/*';
await pod.exec`echo ${userInput}`;          // safe: shell-escaped, printed literally
await pod.raw`echo ${userInput}`;           // unsafe: spliced into the command as-is
```

どちらも Pod 内のシェル経由で実行されるため、パイプ、`&&`、リダイレクトはどちらでも動作します。違いは、補間された `${}` の値が事前にエスケープされるかどうかだけです。`exec` がデフォルトであり、信頼できない値に対しても安全です。`raw` は、すでに信頼できる値、またはシェル構文として解釈させることを意図した値にのみ使用してください。

## 環境変数と作業ディレクトリ {#environment-and-working-directory}

`namespace` と `container` は `$.k8s(...)` またはショートハンド呼び出し時に一度だけ設定され、メソッドチェーンで変更することはできません。一方、`env` と `cwd` は変更できます。

```typescript
const configured = $.k8s({ pod: 'my-pod' })
  .env({ DATABASE_URL: 'postgres://localhost:5432/mydb' })
  .cd('/app');

await configured`echo "DB: $DATABASE_URL" && pwd`;
```

どちらもシェルのプレリュード（`cd ... && export ... && <command>`）として Pod に渡されるため、Xec を実行しているマシン上ではなく Pod の内部で実行されます。

## タイムアウトとリトライ {#timeouts-and-retries}

```typescript
const longRunning = $.k8s({ pod: 'batch-processor' }).timeout(300_000); // ms
await longRunning`large-batch-job --input /data/large-file.csv`;

const resilient = $.k8s({ pod: 'api-pod' }).retry({
  maxRetries: 3,
  initialDelay: 1000,
});
await resilient`curl -f http://external-api/data`;
```

## 出力のストリーミング {#streaming-output}

`ProcessPromise` は、Kubernetes を含む長時間実行コマンドの非同期行イテレーションをサポートしています。

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const tail = pod.exec`tail -f /var/log/app.log`;

for await (const line of tail) {
  if (line.includes('ERROR')) console.error(line);
}
```

停止するには、ループから抜けて `tail.kill()` を呼び出します。任意のストリーミングコマンドではなく、特に Pod のログを取得する場合は、`pod.streamLogs()` / `pod.follow()` の使用を推奨します。詳細は [ログストリーミング](./log-streaming.md) を参照してください。

## エラーハンドリング {#error-handling}

```typescript
import { ExecutionError } from '@xec-sh/core';

try {
  await $.k8s({ pod: 'worker-pod' })`failing-command`;
} catch (error) {
  if (error instanceof ExecutionError && error.code === 'KUBERNETES_ERROR') {
    console.log('kubectl failed:', error.message);
    console.log('stderr:', error.details?.stderr);
  }
}
```

例外をスローする代わりに結果オブジェクトを取得するには、`.nothrow()` を使用します。

```typescript
const result = await $.k8s({ pod: 'test-pod' })`risky-operation`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed with code:', result.exitCode);
  console.log('Error:', result.stderr);
}
```

## Pod の準備状態の確認 {#checking-pod-readiness}

`isPodReady` と `getPodFromSelector` は Pod コンテキストではなくアダプター上に存在するため、`$.getAdapter('kubernetes')` 経由でアクセスします。

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

if (await k8s.isPodReady('my-pod', 'default')) {
  await $.k8s({ pod: 'my-pod' })`echo ready`;
}
```
