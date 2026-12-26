---
sidebar_position: 1
title: "目标概述"
description: "面向本地 Shell、SSH 主机、Docker 容器和 Kubernetes Pod 的统一执行 API"
slug: "/zh/docs/targets/overview"
locale: "zh"
canonicalId: "targets/overview"
canonicalSha256: "9d21a91d024815f6"
---

# 目标概述 {#targets-overview}

目标（Target）即命令运行的位置。Xec 内置四种目标：本地机器、SSH 主机、Docker 容器和 Kubernetes Pod。四者均位于同一套模板字面量 API 之后，因此当运行位置发生变化时，执行命令的代码无需改动。

```typescript
import { $ } from '@xec-sh/core';

await $`uptime`;                          // local machine
await $.ssh('deploy@web-1')`uptime`;      // SSH host
await $.docker('my-app')`uptime`;         // Docker container
await $.k8s('prod/api-7d9f')`uptime`;     // Kubernetes pod
```

每种目标都在 `@xec-sh/core` 中作为一个适配器实现。适配器采用惰性加载——从不涉及 Kubernetes 的脚本永远不会为 Kubernetes 适配器付出加载开销。

## 四种目标 {#the-four-targets}

### [本地](./local/overview.md) {#local}

默认目标。命令在执行脚本的机器上通过 Node、Bun 和 Deno 共享的 `node:child_process` API 运行——无需任何配置。该章节涵盖本地执行的[Shell 选择](./local/shell-config.md)和[故障排查](./local/troubleshooting.md)。

### [SSH](./ssh/overview.md) {#ssh}

命令通过由 `@xec-sh/ssh` 管理的连接池在远程主机上运行。该章节涵盖[连接配置](./ssh/connection-config.md)、[身份认证](./ssh/authentication.md)、[sudo 与安全](./ssh/sudo-security.md)、[隧道转发](./ssh/tunneling.md)以及跨多台主机的[批量操作](./ssh/batch-operations.md)。

### [Docker](./docker/overview.md) {#docker}

通过调用本地 `docker` CLI 在容器内运行命令——既可以 `exec` 进入正在运行的容器，也可以基于镜像执行临时的 `run`。该章节涵盖[容器生命周期 API](./docker/container-lifecycle.md)、[Compose 集成](./docker/compose-integration.md)、[卷管理](./docker/volume-management.md)和[网络](./docker/networking.md)。

### [Kubernetes](./kubernetes/overview.md) {#kubernetes}

通过 `kubectl exec` 在 Pod 内运行命令，支持指定命名空间、容器和 kubeconfig 上下文。该章节涵盖 [Pod 执行](./kubernetes/pod-execution.md)、[多容器 Pod](./kubernetes/multi-container.md)、[端口转发](./kubernetes/port-forwarding.md)、[日志流](./kubernetes/log-streaming.md)和[文件操作](./kubernetes/file-operations.md)。

## 跨目标保持一致的特性 {#what-stays-the-same-across-targets}

每个目标都返回相同的 `ExecutionResult`——`stdout`、`stderr`、`exitCode` 和 `ok`——并且在失败时以相同的方式抛出异常，除非你显式选择不抛出：

```typescript
const result = await $.ssh('deploy@web-1')`systemctl is-active nginx`.nothrow();
if (!result.ok) {
  console.error(`nginx is not active: ${result.stderr.trim()}`);
}
```

每个目标上下文在命令运行前都支持相同的链式配置方法：

```typescript
const app = $.docker('my-app')
  .cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30000);

await app`npm run build`;
```

在每个适配器上，模板中插入的值都会按目标的 shell 进行转义。`$.transfer.copy` 支持在本地、SSH 和 Docker 目标之间移动文件（Kubernetes 拥有基于 `kubectl cp` 构建的独立[文件操作](./kubernetes/file-operations.md)）。正因为接口完全一致，一个接收引擎实例的函数可以原封不动地运行在这四种目标中的任意一种之上——[跨环境协同工作](../guides/infrastructure/multi-environment.md)正是基于此构建，涵盖多主机发布、重试以及跨目标流水线。

## CLI 中的目标 {#targets-in-the-cli}

脚本在代码中选择目标，如上所示。CLI 则从 `.xec/config.yaml` 中选择目标，其中具名目标携带了连接详细信息：

```yaml
# .xec/config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      privateKey: ~/.ssh/id_ed25519
  containers:
    app:
      container: my-app
```

```bash
xec on hosts.production "systemctl status nginx"   # SSH host
xec in containers.app "npm test"                   # Docker container
```

[目标配置](../configuration/targets/overview.md)文档记录了每种目标类型的完整 YAML Schema。
