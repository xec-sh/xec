---
sidebar_position: 2
title: "Pod 执行"
description: "使用 Xec 在 Kubernetes Pod 中执行命令"
slug: "/zh/docs/targets/kubernetes/pod-execution"
locale: "zh"
canonicalId: "targets/kubernetes/pod-execution"
canonicalSha256: "7fe9f32da19637d7"
---

# Pod 执行 {#pod-execution}

在 Pod 中执行命令会通过 `kubectl exec` 进行。本页介绍控制该调用的各项选项：Pod 选择、TTY/stdin、Shell 与原始模式、环境变量和工作目录、超时控制以及错误处理。有关 `$.k8s(...)` 的基础知识，请参阅 [Kubernetes 目标概述](./overview.md)；有关指定多容器 Pod 中的特定容器，请参阅[多容器 Pod](./multi-container.md)。

## 直接执行 Pod 命令 {#direct-pod-execution}

```typescript
import { $ } from '@xec-sh/core';

const processes = await $.k8s({
  pod: 'web-server-abc123',
  namespace: 'production',
})`ps aux`.text();

console.log(processes);
```

## 使用 Pod 实例 {#using-a-pod-instance}

如需对同一个 Pod 执行多个命令，可先获取一次句柄：

```typescript
const pod = $.k8s({ namespace: 'default' }).pod('my-app-pod');

const hostname = await pod.exec`hostname`.text();
const processes = await pod.exec`ps aux | grep node`;

console.log(`Pod: ${hostname}`);
```

## 按标签选择 Pod {#pod-selection-by-label}

以 `-l` 开头的 `pod` 值会在 exec 调用运行前被解析为匹配的 Pod 名称——适配器会查找选择器匹配到的第一个 Pod 并进入其中执行，而不是直接把选择器传给 exec：

```typescript
await $.k8s({
  pod: '-l app=web,env=production',
  namespace: 'production',
})`systemctl status nginx`;
```

Pod 名称不支持 glob 或正则匹配——不带 `-l` 前缀的 `pod` 值会被当作字面量 Pod 名称使用。

## TTY 与标准输入（Stdin） {#tty-and-stdin}

```typescript
// Full interactive TTY (implies stdin)
await $.k8s({ pod: 'debug-pod', tty: true })`top -b -n 1`;

// Explicitly disable stdin (no -i passed to kubectl)
await $.k8s({ pod: 'worker-pod', stdin: false })`batch-process --config /app/config.json`;
```

只要 `stdin` 未被显式设为 `false`，`kubectl exec` 默认就会附带 `-i`——普通命令默认就已经连接了标准输入。`tty: true` 会额外添加 `-t`，并且无论 `stdin` 选项如何设置，始终隐含 `-i`。

## 自定义 kubectl 标志 {#custom-kubectl-flags}

`execFlags` 会将原始参数追加到 `kubectl exec` 调用中：

```typescript
await $.k8s({
  pod: 'my-pod',
  execFlags: ['--request-timeout=30s'],
})`long-running-command`;
```

## Shell 执行与原始执行 {#shell-vs-raw-execution}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
// Through a shell — interpolated values are quoted for it
await pod.exec`ps aux | grep node | wc -l`;
await pod.exec`echo $HOME`;                 // shell expands this

const userInput = 'x; rm -rf /tmp/*';
await pod.exec`echo ${userInput}`;          // safe: shell-escaped, printed literally
await pod.raw`echo ${userInput}`;           // unsafe: spliced into the command as-is
```

这两种方式都会通过 Pod 内的 Shell 运行（管道、`&&`、重定向在两者中均可使用）——唯一的区别在于插入的 `${}` 值是否会先经过转义。`exec` 是默认方式，对不受信任的值是安全的；仅对你已经信任的值或本就打算作为 Shell 语法的内容使用 `raw`。

## 环境变量与工作目录 {#environment-and-working-directory}

`namespace` 和 `container` 仅在调用 `$.k8s(...)` 或简写方法时设置一次——无法通过链式调用修改。`env` 和 `cwd` 则可以链式修改：

```typescript
const configured = $.k8s({ pod: 'my-pod' })
  .env({ DATABASE_URL: 'postgres://localhost:5432/mydb' })
  .cd('/app');

await configured`echo "DB: $DATABASE_URL" && pwd`;
```

这两者都会以 Shell 前导命令（`cd ... && export ... && <command>`）的形式传入 Pod——它们在 Pod 内部运行，而不是在运行 Xec 的机器上运行。

## 超时与重试 {#timeouts-and-retries}

```typescript
const longRunning = $.k8s({ pod: 'batch-processor' }).timeout(300_000); // ms
await longRunning`large-batch-job --input /data/large-file.csv`;

const resilient = $.k8s({ pod: 'api-pod' }).retry({
  maxRetries: 3,
  initialDelay: 1000,
});
await resilient`curl -f http://external-api/data`;
```

## 流式输出 {#streaming-output}

`ProcessPromise` 支持对任何长时间运行的命令进行异步按行迭代，Kubernetes 也不例外：

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const tail = pod.exec`tail -f /var/log/app.log`;

for await (const line of tail) {
  if (line.includes('ERROR')) console.error(line);
}
```

跳出循环并调用 `tail.kill()` 即可停止它。如果是专门针对 Pod 日志（而非任意流式命令），建议优先使用 `pod.streamLogs()` / `pod.follow()`——请参阅[日志流式传输](./log-streaming.md)。

## 错误处理 {#error-handling}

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

使用 `.nothrow()` 可获取结果对象而非抛出异常：

```typescript
const result = await $.k8s({ pod: 'test-pod' })`risky-operation`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed with code:', result.exitCode);
  console.log('Error:', result.stderr);
}
```

## 检查 Pod 就绪状态 {#checking-pod-readiness}

`isPodReady` 和 `getPodFromSelector` 位于适配器上，而不是 Pod 上下文上——可通过 `$.getAdapter('kubernetes')` 访问它们：

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

if (await k8s.isPodReady('my-pod', 'default')) {
  await $.k8s({ pod: 'my-pod' })`echo ready`;
}
```
