---
sidebar_position: 1
title: "Kubernetes 目标概览"
description: "通过 kubectl exec 在 Kubernetes Pod 中执行命令，支持 Pod/命名空间/容器定位及多集群上下文"
slug: "/zh/docs/targets/kubernetes/overview"
locale: "zh"
canonicalId: "targets/kubernetes/overview"
canonicalSha256: "7c3f7ed6c488b883"
---

# Kubernetes 目标概览 {#kubernetes-target-overview}

## 概览 {#overview}

Kubernetes 目标通过调用 `kubectl exec` 在 Pod 内执行命令。Xec 不会直接与 Kubernetes API 通信——它像您在终端中操作一样驱动 `kubectl` 二进制程序。该适配器位于 `packages/core/src/adapters/kubernetes/`。

## 前置条件 {#prerequisites}

```bash
kubectl version --client
kubectl cluster-info
kubectl config current-context
```

适配器会在常见的安装位置（Homebrew、Docker Desktop、标准 Linux 路径）查找 `kubectl`，否则回退到 `PATH` 中的 `kubectl`。如果您的 `kubectl` 位于其他位置，请显式设置 `kubectlPath`。

## 基本执行 {#basic-execution}

```typescript
import { $ } from '@xec-sh/core';

// Shorthand: [namespace/]pod[:container]
await $.k8s('api-pod')`ls -la /app`;
await $.k8s('prod/api-7d9f')`hostname`;
await $.k8s('prod/api-7d9f:sidecar')`ps aux`;

// Object form — the only form that accepts every option
await $.k8s({ pod: 'api-pod', namespace: 'production', container: 'app' })`npm test`;
```

`$.k8s(target)` 仅接受一个参数，可以是简写字符串或选项对象——两者不能混用。之后也没有可链式调用的 `.container(...)` 方法；请在初始调用或简写字符串的 `:container` 后缀中指定容器。

## 链式调用 {#chaining}

`$.k8s(...)` 返回一个上下文，您可以在运行任何命令之前对其进行进一步细化：

```typescript
const app = $.k8s({ pod: 'api-pod' })
  .cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30000)                              // milliseconds; duration strings such as '30s' also work
  .retry({ maxRetries: 3, initialDelay: 1000 });

await app`npm test`;
```

每次调用都会返回一个新的上下文，而不会修改当前上下文，因此它的组合方式与其他适配器一致。`.env(...)` 会与已设置的环境变量合并；其余方法则会覆盖原有设置。

## Pod API {#the-pod-api}

`.pod(name)` 返回一个绑定到单个 Pod 的句柄（使用上下文中已设置的命名空间），提供比普通 exec 更丰富的能力：

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');

await pod.exec`hostname`;                // through a shell, interpolated values quoted
await pod.raw`echo "no escaping here"`;  // values interpolated literally

await pod.logs({ tail: 100 });
await pod.portForward(8080, 80);
await pod.copyTo('./config.json', '/app/config.json');
```

`pod.exec` 和 `pod.raw` 都返回与其他 Xec 命令相同的 `ProcessPromise`——`.nothrow()`、`.timeout()`、`for await` 逐行迭代以及 `.pipe()` 均可使用。关于容器选择请参阅 [Pod 执行](./pod-execution.md) 和 [多容器 Pod](./multi-container.md)，关于各项能力的深入介绍请参阅[日志流式传输](./log-streaming.md)、[端口转发](./port-forwarding.md)和[文件操作](./file-operations.md)。

## 集群与上下文 {#cluster-and-context}

每次调用都可以指定各自独立的集群：

```typescript
await $.k8s({ pod: 'api', context: 'production-cluster', kubeconfig: '/etc/kubernetes/production.yaml' })`whoami`;
```

如果未指定 `context`，目标将在运行该代码的机器上使用 `kubectl config current-context` 当前指向的集群——对于必须落到特定集群而不能依赖操作员本地 kubectl 状态的操作，请务必显式设置它。

如果想为所有 `$.k8s(...)` 调用设置默认值而不必重复书写，可以在一开始对适配器进行一次性配置：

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

传递给单个 `$.k8s(...)` 调用的针对性参数会覆盖这些默认值。

## 底层适配器访问 {#low-level-adapter-access}

对于 Pod API 未涵盖的操作——例如检查 Pod 就绪状态、解析标签选择器或运行任意 `kubectl` 命令——可以直接访问适配器：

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

`new KubernetesAdapter(config)` 会在执行引擎之外构建一个独立实例，其接受与上文 `configure()` 相同的配置结构。由于它不受 `$` 管理，使用完毕后请调用其自身的 `.dispose()` 方法。

## 错误处理 {#error-handling}

默认情况下，对于常规的非零退出状态，`executeKubectl` 会返回 `{ stdout, stderr, exitCode }`。传入 `throwOnNonZeroExit: true` 可使其拒绝并抛出异常。进程启动失败、超出输出限制、超时或取消仍会触发拒绝；它们绝不会被转换为成功的空结果。超时与取消会等待所拥有的进程清理完毕。

被拒绝的 kubectl 退出会抛出带有 `code: 'KUBERNETES_ERROR'` 的 `ExecutionError`——stdout/stderr 保存在 `.details` 中，而非直接挂在错误对象本身上：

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

## 相关文档 {#related}

- [Pod 执行](./pod-execution.md)
- [多容器 Pod](./multi-container.md)
- [端口转发](./port-forwarding.md)
- [日志流式传输](./log-streaming.md)
- [文件操作](./file-operations.md)
- [`.xec/config.yaml` 中的 Kubernetes 目标](../../configuration/targets/kubernetes-targets.md)
- [`xec in` — CLI Pod 执行](../../commands/built-in/in.md)
