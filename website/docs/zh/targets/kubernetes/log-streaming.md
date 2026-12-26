---
sidebar_position: 5
title: "日志流式传输"
description: "以有界缓冲和显式完成语义获取或跟踪 Kubernetes 日志"
slug: "/zh/docs/targets/kubernetes/log-streaming"
locale: "zh"
canonicalId: "targets/kubernetes/log-streaming"
canonicalSha256: "fea44fe0cdf39fbd"
---

# 日志流式传输 {#log-streaming}

Pod 句柄会使用在 `$.k8s(...)` 上指定的命名空间、上下文和 kubeconfig 来运行 `kubectl logs`。单次获取会直接返回文本；流式传输则返回一个句柄，支持可观测的完成状态以及可等待的关闭流程。

## 静态获取 {#static-retrieval}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const logs = await pod.logs({ tail: 100, timestamps: true });
console.log(logs);

// Requires an actual previous container instance.
const previous = await pod.logs({ previous: true, tail: 200 });
```

`pod.logs()` 不会持续跟踪日志。当 kubectl 以非零状态码退出时，将拒绝并抛出带有 `code: 'KUBERNETES_ERROR'` 的 `ExecutionError`。

## 实时流式传输 {#real-time-streaming}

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

回调函数会接收到完整的行，包含其原始换行符。空行、空白字符以及跨原生数据块切分的 UTF-8 字符都会完整保留。如果最后一行没有换行符结尾，则会原样交付一次而不会额外添加换行符。是否需要裁剪或格式化由调用方自行决定。

`stream.completion` 会在子进程及其输出全部结束后进入 settled 状态。当出现失败退出、回调报错、取消、超时或超出缓冲上限时，该 Promise 会拒绝。`await stream.stop()` 会请求终止并等待同一个 completion；重复调用会共享该结果。主动停止不会人为制造 kubectl 错误，但已经观测到的失败仍会作为失败保留。

`follow()` 默认启用 `follow: true`；其选项中排除了 `follow` 和 `previous`：

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const stream = await pod.follow(line => process.stdout.write(line), {
  tail: 20, timestamps: true,
});

// When the owning operation is finished:
await stream.stop();
```

## 超时与取消 {#deadlines-and-cancellation}

持续跟踪流（follow stream）默认没有超时限制。`timeout` 的单位为毫秒；设为 `0` 表示禁用。非跟踪流使用适配器配置的默认超时时间。`maxBuffer` 分别限制单条日志行和捕获的 stderr 大小，而非保留整个流的历史内容。超出限制或到达超时时间会先停止所拥有的 kubectl 进程，然后再使 completion 拒绝。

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

在嵌入此 API 时，请传入所属操作的 `AbortSignal`。在 Xec CLI 脚本中，`getExecutionSignal()` 会暴露命令的协作式取消作用域；请勿安装相互竞争的进程信号处理器。

## 指定容器流式传输 {#container-specific-streaming}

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

## 底层适配器形式 {#low-level-adapter-form}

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

## 多个 Pod {#multiple-pods}

适配器不提供内置的多 Pod 聚合功能。请自行管理每个流、附加完成处理器并等待全部流关闭。下方的 `finally` 块同样覆盖了前一个流已打开但后续流启动失败的情况。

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

## 最佳实践 {#best-practices}

- 通过 `tail` 限制在开始持续跟踪前交付的历史日志行数。
- 观测 `completion`；拿到流句柄并不代表该流会一直保持健康。
- 在释放操作所拥有的资源前，先等待 `stop()` 完成。
- `previous: true` 要求容器确实存在先前的实例；否则没有回退方案。
