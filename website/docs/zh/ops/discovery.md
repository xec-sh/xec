---
sidebar_position: 6
sidebar_label: "发现"
title: "基础设施发现"
description: "对 Docker 容器、Kubernetes Pod 和 TCP 目标进行有界异步发现"
slug: "/zh/docs/ops/discovery"
locale: "zh"
canonicalId: "ops/discovery"
canonicalSha256: "c6dcf5c0891e3233"
---

# 基础设施发现 {#infrastructure-discovery}

`Discovery` 读取已配置的数据源并返回强类型的目标描述。它通过公共的 Xec 执行引擎，使用字面量参数向量运行本地 Docker 和 kubectl 命令。它不会部署资源，也不会自动为后续命令选定目标。

## 用法 {#usage}

```typescript
import { Discovery } from '@xec-sh/ops';

const targets = await Discovery.create()
  .docker({ label: 'env=prod', status: 'running' })
  .kubernetes({ namespace: 'production', label: 'app=web', context: 'production' })
  .scan({ timeout: 30_000 });
console.log(targets);
```

## 数据源 {#sources}

### Docker {#docker}

选项包括 `label`、`name`、`status`（`running`、`exited` 或 `all`）和 `network`。它们会各自转为独立的 Docker 过滤参数。请求 exited 或 all 容器时，查询会包含已停止的容器。

```typescript
import { Discovery } from '@xec-sh/ops';

const containers = await Discovery.create()
  .docker({ status: 'exited', label: 'managed-by=xec' })
  .scan();
console.log(containers.map(target => target.container));
```

### Kubernetes {#kubernetes}

选项包括 `namespace`、`label`、`fieldSelector` 和 `context`。发现服务会解析 Pod 列表响应，并保留命名空间、Pod 标识、标签、运行阶段（phase）、节点和容器名称。格式错误的响应将被视作失败，而不是空集群。

```typescript
import { Discovery } from '@xec-sh/ops';

const pods = await Discovery.create().kubernetes({
  namespace: 'production', context: 'prod-cluster',
  label: 'app=api', fieldSelector: 'status.phase=Running',
}).scan();
console.log(pods);
```

### SSH {#ssh}

`ssh({ hosts, port, timeout })` 会探测每个显式指定主机的 TCP 连通性。默认端口为 22，单主机超时时间为 2 秒。它不会展开 CIDR 网段、执行 SSH 握手、进行身份验证或校验主机密钥。因此，发现成功并不代表后续 SSH 命令一定获得授权。

```typescript
import { Discovery } from '@xec-sh/ops';

const hosts = await Discovery.create()
  .ssh({ hosts: ['10.0.1.1', '10.0.1.2'], port: 22, timeout: 2000 })
  .scan({ timeout: 10_000 });
console.log(hosts);
```

### 自定义 {#custom}

自定义数据源会接收操作的取消信号，并返回 `DiscoveredTarget[]`。它必须在返回前完成自身工作及资源清理。

```typescript
import { Discovery, type DiscoveredTarget } from '@xec-sh/ops';

const discovery = Discovery.create().custom('inventory', async signal => {
  const response = await fetch('https://inventory.example.com/targets', { signal });
  if (!response.ok) { await response.body?.cancel(); throw new Error(`Inventory HTTP ${response.status}`); }
  const records = await response.json() as Array<{ id: string; host: string }>;
  return records.map((record): DiscoveredTarget => ({ id: record.id, type: 'custom', host: record.host }));
});
console.log(await discovery.scan());
```

## 分组结果 {#grouped-results}

```typescript
import { Discovery } from '@xec-sh/ops';

const grouped = await Discovery.create().docker({ status: 'running' }).scanGrouped();
console.log(grouped.docker ?? []);
```

## 取消与失败 {#cancellation-and-failures}

`scan` 和 `scanGrouped` 接受 `timeout`（默认 30 秒）、`signal`、`env` 和 `cwd`。可以通过环境变量选择特定的工具安装；Kubernetes `context` 用于显式选择集群。命令与套接字会在操作返回前全部 settle。

各数据源并发运行。如果任意数据源失败，发现操作会等待所有已启动的数据源完成后再 reject；请检查错误的 causes 字段。空的结果且操作成功，仅表示所查询的数据源未返回匹配目标；它不再掩盖缺失的二进制文件、权限错误、非零命令退出码或格式错误的 JSON。自定义数据源必须配合传入的取消信号工作。

## 目标结构 {#target-structure}

每个目标都包含 `id` 和 `type`（`docker`、`kubernetes`、`ssh` 或 `custom`）。根据数据源的不同，还可能包含 `host`、`port`、`container`、`pod`、`namespace`、`labels` 和 `meta`。协议字段（包括标签）会被原样保留；错误与诊断事件会单独进行脱敏处理。
