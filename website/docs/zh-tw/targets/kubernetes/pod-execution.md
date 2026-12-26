---
sidebar_position: 2
title: "Pod 執行"
description: "使用 Xec 在 Kubernetes Pod 內執行指令"
slug: "/zh-tw/docs/targets/kubernetes/pod-execution"
locale: "zh-tw"
canonicalId: "targets/kubernetes/pod-execution"
canonicalSha256: "7fe9f32da19637d7"
---

# Pod 執行 {#pod-execution}

在 Pod 中執行指令會透過 `kubectl exec` 進行。本頁涵蓋決定該呼叫行為的各項選項：Pod 選取、TTY／標準輸入、Shell 與原始執行、環境變數與工作目錄、逾時設定，以及錯誤處理。關於 `$.k8s(...)` 的基本用法，請參閱 [Kubernetes 目標概觀](./overview.md)；關於鎖定特定容器，請參閱[多容器 Pod](./multi-container.md)。

## 直接在 Pod 中執行 {#direct-pod-execution}

```typescript
import { $ } from '@xec-sh/core';

const processes = await $.k8s({
  pod: 'web-server-abc123',
  namespace: 'production',
})`ps aux`.text();

console.log(processes);
```

## 使用 Pod 執行個體 {#using-a-pod-instance}

若要針對同一個 Pod 執行多個指令，可先取得單一控制代碼（handle）：

```typescript
const pod = $.k8s({ namespace: 'default' }).pod('my-app-pod');

const hostname = await pod.exec`hostname`.text();
const processes = await pod.exec`ps aux | grep node`;

console.log(`Pod: ${hostname}`);
```

## 依標籤選取 Pod {#pod-selection-by-label}

以 `-l` 開頭的 `pod` 值會在執行 exec 呼叫前先解析為相符的 Pod 名稱——配接器會查詢符合該選取器的第一個 Pod 並進入該 Pod 執行，而不是直接對選取器本身執行 exec：

```typescript
await $.k8s({
  pod: '-l app=web,env=production',
  namespace: 'production',
})`systemctl status nginx`;
```

Pod 名稱不支援 glob 或正規表示式比對——不具 `-l` 前綴的 `pod` 值一律會被視為字面上的 Pod 名稱。

## TTY 與標準輸入 {#tty-and-stdin}

```typescript
// Full interactive TTY (implies stdin)
await $.k8s({ pod: 'debug-pod', tty: true })`top -b -n 1`;

// Explicitly disable stdin (no -i passed to kubectl)
await $.k8s({ pod: 'worker-pod', stdin: false })`batch-process --config /app/config.json`;
```

只要 `stdin` 未明確設為 `false`，`kubectl exec` 預設就會帶上 `-i`——一般指令在執行時已附加標準輸入。`tty: true` 會額外加上 `-t`，且無論 `stdin` 選項為何，都一律會隱含啟用 `-i`。

## 自訂 kubectl 旗標 {#custom-kubectl-flags}

`execFlags` 會將原始引數附加到 `kubectl exec` 呼叫指令中：

```typescript
await $.k8s({
  pod: 'my-pod',
  execFlags: ['--request-timeout=30s'],
})`long-running-command`;
```

## Shell 與原始執行 {#shell-vs-raw-execution}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
// Through a shell — interpolated values are quoted for it
await pod.exec`ps aux | grep node | wc -l`;
await pod.exec`echo $HOME`;                 // shell expands this

const userInput = 'x; rm -rf /tmp/*';
await pod.exec`echo ${userInput}`;          // safe: shell-escaped, printed literally
await pod.raw`echo ${userInput}`;           // unsafe: spliced into the command as-is
```

兩者仍會透過 Pod 內的 Shell 執行（管線、`&&`、重新導向在兩者中皆可使用）——唯一的差異在於插值（interpolated）的 `${}` 值是否會先經過跳脫處理。`exec` 為預設值且對不受信任的值安全；僅對您已信任的值或本就預期作為 Shell 語法的值使用 `raw`。

## 環境變數與工作目錄 {#environment-and-working-directory}

`namespace` 與 `container` 是在呼叫 `$.k8s(...)` 或使用簡寫時一次性設定的——無法透過鏈式呼叫變更。`env` 與 `cwd` 則可以：

```typescript
const configured = $.k8s({ pod: 'my-pod' })
  .env({ DATABASE_URL: 'postgres://localhost:5432/mydb' })
  .cd('/app');

await configured`echo "DB: $DATABASE_URL" && pwd`;
```

兩者都會以 Shell 前置指令（`cd ... && export ... && <command>`）的形式送達 Pod——它們是在 Pod 內部執行，而非在執行 Xec 的機器上執行。

## 逾時與重試 {#timeouts-and-retries}

```typescript
const longRunning = $.k8s({ pod: 'batch-processor' }).timeout(300_000); // ms
await longRunning`large-batch-job --input /data/large-file.csv`;

const resilient = $.k8s({ pod: 'api-pod' }).retry({
  maxRetries: 3,
  initialDelay: 1000,
});
await resilient`curl -f http://external-api/data`;
```

## 串流輸出 {#streaming-output}

`ProcessPromise` 支援對任何長時間執行的指令進行非同步逐行疊代，Kubernetes 也不例外：

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const tail = pod.exec`tail -f /var/log/app.log`;

for await (const line of tail) {
  if (line.includes('ERROR')) console.error(line);
}
```

跳出迴圈並呼叫 `tail.kill()` 即可停止它。若是專門針對 Pod 日誌（而非任意串流指令），請優先使用 `pod.streamLogs()`／`pod.follow()`——詳情請參閱[日誌串流](./log-streaming.md)。

## 錯誤處理 {#error-handling}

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

使用 `.nothrow()` 可取得結果物件而非拋出錯誤：

```typescript
const result = await $.k8s({ pod: 'test-pod' })`risky-operation`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed with code:', result.exitCode);
  console.log('Error:', result.stderr);
}
```

## 檢查 Pod 就緒狀態 {#checking-pod-readiness}

`isPodReady` 與 `getPodFromSelector` 位於配接器上，而非 Pod 情境中——請透過 `$.getAdapter('kubernetes')` 存取它們：

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

if (await k8s.isPodReady('my-pod', 'default')) {
  await $.k8s({ pod: 'my-pod' })`echo ready`;
}
```
