---
title: "Kubernetes 适配器"
description: "通过 kubectl 在 Kubernetes Pod 中执行命令"
slug: "/zh/docs/core/execution-engine/adapters/k8s-adapter"
locale: "zh"
canonicalId: "core/execution-engine/adapters/k8s-adapter"
canonicalSha256: "e2e97aeb60183e1a"
---

# Kubernetes 适配器 {#kubernetes-adapter}

Kubernetes 适配器支持在现有的 Kubernetes Pod 中执行命令，并基于 `kubectl` 提供端口转发、日志访问和文件复制能力。

## 概览 {#overview}

Kubernetes 适配器（`packages/core/src/adapters/kubernetes/index.ts`）通过调用 `kubectl` 实现以下功能：

- **Pod 命令执行**，支持在多容器 Pod 中指定特定容器
- **端口转发**至指定 Pod
- **日志获取与流式传输**
- **文件复制**（通过 `kubectl cp` 与 Pod 互传文件）
- **命名空间（Namespace）与上下文（Context）指定**

它不会创建、修补或删除集群资源——不会操作 Pod、Job、ConfigMap、Secret 或 Namespace。所有操作均针对已存在的 Pod；创建 Pod 不在能力范围内，这与 SSH 适配器不会去置备其所连接的主机是一个道理。

## 基本用法 {#basic-usage}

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

`$.k8s(target)` 返回一个 `K8sExecutionContext`，它具备与其他所有目标相同的链式 API（`.env()`、`.cd()`、`.timeout()`、`.shell()`、`.retry()`、`.with()`、`.pwd()`、`.which()`、`.transfer` 等）——针对 K8s 目标编写的步骤，其运行方式与针对 SSH、Docker 或本地目标完全一致。

## Pod 配置 {#pod-configuration}

### 操作现有 Pod {#working-with-existing-pods}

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

`KubernetesAdapterOptions` 还支持 `context`（指定要使用的集群上下文——不设置时将沿用 `kubectl config current-context` 的当前值）和 `kubeconfig`（指定 kubeconfig 文件的路径）：

```typescript
const staging = $.k8s({
  pod: 'app-pod',
  namespace: 'staging',
  context: 'staging-cluster'
});
```

## 命名空间与上下文 {#namespace-and-context}

适配器不提供命名空间管理 API（不存在 `createNamespace`、`deleteNamespace` 及类似方法）——目标上的 `namespace` 仅用于指定 `kubectl` 在哪个命名空间中查找您所指定的 Pod：

```typescript
// Default namespace
const defaultNs = $.k8s({ pod: 'my-pod' });

// A specific one
const prodNs = $.k8s({ pod: 'app-pod', namespace: 'production' });
```

### 在 Pod 之间移动数据 {#moving-data-between-pods}

适配器没有专用的跨命名空间复制方法；与本地操作一样，您可以先捕获命令输出，再将其插值传递到下一个命令中：

```typescript
const source = $.k8s({ pod: 'source-pod', namespace: 'dev' });
const dest = $.k8s({ pod: 'dest-pod', namespace: 'staging' });

const data = (await source`cat /data/export.json`).stdout;
await dest`cat > /data/import.json <<'XEC_EOF'
${data}
XEC_EOF`;
```

## 端口转发 {#port-forwarding}

端口转发是**Pod** 上的方法，通过 `.pod(name)` 访问——不存在 `$.k8s.portForward(...)`；`k8s` 是一个方法而非命名空间，且转发能力未直接暴露在上下文对象上：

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

`K8sPortForward` 具有 `.localPort`、`.remotePort`、`.isOpen` 和 `.close()` 属性与方法。如果需要在同一个 Pod 上转发多个端口，请打开多个转发实例——这里不提供批量/多端口形式。

## 日志 {#logs}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('app-pod');

// One-shot retrieval
const logs = await pod.logs({ tail: 100, timestamps: true });

// A specific container's logs
const nginxLogs = await pod.logs({ container: 'nginx' });

// The previous instance of a crashed/restarted container
const crashLogs = await pod.logs({ previous: true, container: 'app' });
```

### 流式日志 {#streaming-logs}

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

### 跨多个 Pod 查看日志 {#logs-across-several-pods}

适配器未提供基于标签的日志聚合调用。请直接使用 `kubectl` 列出匹配的 Pod，然后逐个读取：

```typescript
const names = (await $`kubectl get pods -n production -l app=web-server -o jsonpath='{.items[*].metadata.name}'`.text())
  .split(/\s+/);

for (const name of names) {
  const logs = await $.k8s({ namespace: 'production' }).pod(name).logs({ tail: 50 });
  console.log(`${name}:\n${logs}`);
}
```

`KubernetesAdapter.getPodFromSelector(selector, namespace?)` 和 `.isPodReady(pod, namespace?)` 也存在，它们提供了单 Pod 版本的实现（查找标签选择器的第一个匹配项以及检查就绪状态），可通过将 `($.getAdapter('kubernetes'))` 强转为 `KubernetesAdapter` 来调用；但对于涉及多个 Pod 的场景，直接运行 `kubectl get pods` 会更简单。

## 文件操作 {#file-operations}

```typescript
const pod = $.k8s({ namespace: 'default' }).pod('app-pod');

// Copy a file (or a directory — kubectl cp handles both) to the pod
await pod.copyTo('/local/config.yaml', '/app/config.yaml');

// Copy from the pod
await pod.copyFrom('/app/logs/error.log', '/local/logs/error.log');

// With a specific container
await pod.copyTo('/local/nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
```

这里不提供压缩选项——`copyTo`/`copyFrom` 直接按照命令行上 `kubectl cp` 的行为运行。这些是面向 Pod 的原生调用；统一的跨目标接口通过 `$.k8s(pod).transfer.upload(local, remote)` 和 `.download(remote, local)` 调用同一个 `kubectl cp`，并沿用目标的命名空间、容器和集群上下文。仅 `$.transfer.copy()` 的 URL 语法不支持 Kubernetes 路径——它只处理本地/SSH/Docker 路径。

## 多容器 Pod {#multi-container-pods}

Sidecar 容器——例如 Istio 等服务网格代理、日志采集代理，或与主容器在同一 Pod 中运行的任何容器——其访问方式与其他容器相同：显式指定其名称即可。

```typescript
// The main container
const app = $.k8s({ pod: 'app-pod', container: 'app', namespace: 'default' });
await app`npm run migrate`;

// A sidecar
const proxy = $.k8s({ pod: 'app-pod', container: 'istio-proxy', namespace: 'default' });
await proxy`curl -s localhost:15000/clusters`;
```

适配器没有专用的“列出此 Pod 中的容器”调用——请直接从 `kubectl get pod` 读取：`` await $`kubectl get pod app-pod -n default -o jsonpath='{.spec.containers[*].name}'` ``。

## 错误处理 {#error-handling}

失败时会抛出 `KubernetesError` 或 `CommandError`，两者均继承自 `ExecutionError`，可通过 `kind` 字段而非特定错误码进行分支处理：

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

## 实现细节 {#implementation-details}

Kubernetes 适配器在以下文件中实现：
- `packages/core/src/adapters/kubernetes/index.ts` — 主适配器、`kubectl` 调用、端口转发、日志流式传输、文件复制
- `packages/core/src/adapters/kubernetes/kubernetes-api.ts` — `K8sExecutionContext`/`K8sPod`，即本页展示的链式 API 接口
- `packages/core/src/adapters/kubernetes/kubernetes-utils.ts` — 目标解析与辅助工具

## 另请参阅 {#see-also}

- [SSH 适配器](/zh/docs/core/execution-engine/adapters/ssh-adapter)
- [Docker 适配器](/zh/docs/core/execution-engine/adapters/docker-adapter)
- [流式处理](/zh/docs/core/execution-engine/features/streaming)
