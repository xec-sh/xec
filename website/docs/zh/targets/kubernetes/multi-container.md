---
sidebar_position: 3
title: "多容器 Pod"
description: "在多容器 Kubernetes Pod 中定位指定容器"
slug: "/zh/docs/targets/kubernetes/multi-container"
locale: "zh"
canonicalId: "targets/kubernetes/multi-container"
canonicalSha256: "8446113f56cce4d9"
---

# 多容器 Pod {#multi-container-pods}

一个 Pod 中可以同时运行多个容器——例如一个主进程搭配负责日志、代理或指标采集的边车（sidecar）容器。每次 `kubectl exec` 调用只能在其中一个容器中运行，因此需要使用 Xec 的 `container` 选项来指定目标容器。

## 指定目标容器 {#targeting-a-container}

`container` 需要在创建目标时通过对象形式或简写形式的 `:container` 后缀来设置，而不是通过链式调用来指定：

```typescript
import { $ } from '@xec-sh/core';

await $.k8s({ pod: 'web-app-pod', container: 'app', namespace: 'production' })`curl -s http://localhost:8080/health`;

await $.k8s({ pod: 'web-app-pod', container: 'log-collector', namespace: 'production' })`tail -n 50 /var/log/app.log`;

// Shorthand form
await $.k8s('production/web-app-pod:log-collector')`tail -n 50 /var/log/app.log`;
```

如果未指定 `container`，`kubectl exec` 将默认使用 Pod 中的第一个容器。

## 发现容器列表 {#discovering-containers}

Xec 本身不提供容器列表查询接口——请直接通过适配器调用 `kubectl` 进行查询：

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

## 在每个容器中运行命令 {#running-a-command-in-every-container}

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

每个容器都会启动各自独立的 `kubectl exec` 进程——此处不存在批处理机制，因此每个容器执行每条命令都会对应一个子进程。

## 容器共享 Pod 的网络 {#containers-share-the-pods-network}

同一 Pod 中的所有容器共享同一个网络命名空间，因而共享同一个 IP 地址。监听 8080 端口的容器可以从同一 Pod 内的任何其他容器通过 `localhost:8080` 访问；同时，[端口转发](./port-forwarding.md)针对的是整个 Pod 而非单个容器——`portForward` 上并没有 `container` 选项。请通过选择正确的远程端口来定位目标容器，而不是通过容器名称。

## 相关内容 {#related}

- [Pod 执行](./pod-execution.md)——其中介绍的 TTY、stdin、shell/raw 模式以及错误处理均以相同方式适用于各个容器。
- [端口转发](./port-forwarding.md)
- [文件操作](./file-operations.md)
