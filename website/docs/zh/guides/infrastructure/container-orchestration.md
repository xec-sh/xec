---
sidebar_position: 2
title: "容器编排"
description: "通过 Xec 管理 Docker 服务与 Kubernetes 工作负载"
slug: "/zh/docs/guides/infrastructure/container-orchestration"
locale: "zh"
canonicalId: "guides/infrastructure/container-orchestration"
canonicalSha256: "8d6935488d524f93"
---

# 容器编排 {#container-orchestration}

## 问题 {#problem}

容器部署需要把产物选择、服务生命周期与应用就绪状态检查结合起来。Xec 提供了共享的命令 API 与 Docker 服务 API，使脚本能够将这些操作保持显式，并验证它们的执行结果。

## 前置条件 {#prerequisites}

- Xec CLI 及其公开包
- 运行 Docker 示例需要正在运行的 Docker 守护进程
- 运行 Kubernetes 示例需要 `kubectl` 及已授权的 kubeconfig
- 与示例匹配的应用镜像、清单文件及健康检查

## 解决方案 {#solution}

### 步骤 1：Docker 容器管理 {#step-1-docker-container-management}

使用公开的流式 API 声明候选容器。为其指定独立的名称，并在启动前配置应用健康检查。本示例假定镜像在 3000 端口上提供 HTTP 服务，并包含支持 `fetch` 的 Node.js。

```typescript
import { $ } from '@xec-sh/core';

const candidate = $.docker().ephemeral('registry.example.com/myapp:1.2.3')
  .name('myapp-candidate')
  .autoRemove(false)
  .ports(['127.0.0.1:8081:3000'])
  .env({ NODE_ENV: 'production' })
  .command(['node', 'dist/index.js'])
  .healthcheck(
    'node -e "fetch(\'http://127.0.0.1:3000/health\').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"',
    { interval: '5s', timeout: '3s', retries: 3 }
  );

await candidate.start();
await candidate.waitForReady(60_000);
const status = await candidate.status();
if (!status.running || status.healthy !== true) throw new Error('Candidate is not ready');
console.log(status.containers);
```

在候选容器通过就绪检查且已声明的流量切换成功之前，请保留当前正在运行的服务。你可以使用 `$.docker().container(name)` 通过相同的生命周期接口检查或控制现有服务。

### 步骤 2：Docker Compose 工作流 {#step-2-docker-compose-workflows}

Compose 文件负责管理其服务依赖、数据卷和健康检查。请在构建、启动、命令执行和日志查看过程中保持使用同一个项目名称。

```typescript
import { $, retry } from '@xec-sh/core';

const compose = $.docker().compose('compose.yaml').withProject('myproject');
await compose.build();
await compose.up();
await retry(() => compose.exec('database', 'pg_isready -U postgres'), {
  maxRetries: 15,
  initialDelay: 1000,
  maxDelay: 1000,
  isRetryable: result => result.exitCode === 1 || result.exitCode === 2,
});
await compose.exec('app', 'npm run migrate');
await compose.exec('app', 'curl --fail --silent --show-error --max-time 5 http://localhost:3000/health');
console.log(await compose.ps());
```

就绪检查命令用于测试服务本身。仅仅在 `compose ps` 中看到服务名称，既不能证明服务已就绪，也不能证明部署了正确的应用版本。对于蓝绿部署，请为每一侧分配独立的 Compose 项目，验证候选环境后，再通过应用配置的路由器切换流量。

### 步骤 3：Kubernetes 部署 {#step-3-kubernetes-deployments}

通过共享命令引擎并显式指定上下文（context）与命名空间（namespace）来运行集群操作。`$.k8s()` 提供了 Pod 命令执行、文件传输、日志和端口转发能力。

```typescript
import { $ } from '@xec-sh/core';

const cluster = ['--context', 'staging', '--namespace', 'myapp'];
await $.exec('kubectl', {
  args: [...cluster, 'apply', '-f', 'k8s/staging/'],
  shell: false,
  timeout: '2m',
});
await $.exec('kubectl', {
  args: [...cluster, 'rollout', 'status', 'deployment/myapp', '--timeout=120s'],
  shell: false,
  timeout: '130s',
});
const pods = await $.exec('kubectl', {
  args: [...cluster, 'get', 'pods', '-l', 'app=myapp', '-o', 'json'],
  shell: false,
}).json<{ items: { metadata: { name: string } }[] }>();
if (pods.items.length === 0) throw new Error('Deployment has no matching pods');
for (const pod of pods.items) {
  const target = $.k8s({ pod: pod.metadata.name, namespace: 'myapp', context: 'staging' });
  await target`node --version`;
}
```

就绪探针（readiness probe）和存活探针（liveness probe）应放在版本化的清单文件中。在退役旧版本之前，滚动发布还必须通过应用的验收检查。

### 步骤 4：混合编排 {#step-4-hybrid-orchestration}

同一个探测逻辑可以同时作用于本地 Docker 和 Kubernetes 目标。请在结果中保留目标标识，以便运维人员定位失败的工作负载。

```typescript
import { $, parallel } from '@xec-sh/core';

const targets = [
  { name: 'local/myapp', exec: $.docker('myapp') },
  { name: 'staging/myapp-0', exec: $.k8s({ pod: 'myapp-0', namespace: 'myapp', context: 'staging' }) },
];
const result = await parallel(
  targets.map(target => target.exec`curl --fail --silent --show-error --max-time 5 http://localhost:3000/health`.nothrow()),
  { maxConcurrent: 2 }
);
for (const [index, observation] of result.results.entries()) {
  console.log(targets[index]?.name, observation instanceof Error ? observation.message : observation.exitCode);
}
if (result.failed.length) throw new AggregateError(result.failed, 'Workload checks failed');
```

请使用 Xec 任务来编排外围的构建图，并使用部署钩子实现应用特定的激活与回滚逻辑。[任务](../../configuration/tasks/overview.md)、[部署操作](../../ops/deploy.md)。

### 步骤 5：容器镜像仓库管理 {#step-5-container-registry-management}

请通过标准输入传递具有最小作用域的镜像仓库凭据。在发布前验证镜像，并将镜像摘要（digest）保留在发布记录中。

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const registry = 'registry.example.com';
const image = `${registry}/myapp:1.2.3`;
const secrets = new SecretManager({ type: 'env' });
const token = await secrets.getRequired('registry-token');
if (!registerSecret(token)) throw new Error('Registry token is too short to register');
await $.exec('docker', {
  args: ['login', registry, '--username', 'automation', '--password-stdin'],
  shell: false,
  stdin: token,
});
await $.docker().build('.', image).execute();
await $`trivy image --exit-code 1 --severity CRITICAL ${image}`;
await $.docker().run`push ${image}`;
console.log(await $.docker().run`image inspect ${image} --format '{{json .RepoDigests}}'`.text());
```

请根据正在运行的引用和回滚引用来配置镜像仓库的保留策略。清理旧镜像应与发布新镜像保持为相互独立的操作。

## 最佳实践 {#best-practices}

- 固定镜像版本并记录镜像仓库摘要。
- 为每个工作负载声明资源限制和就绪检查。
- 当不需要外部访问时，将本地测试端口绑定到回环地址。
- 显式指定 Kubernetes 上下文与命名空间。
- 在验收完成之前保留上一版本。
- 在重试变更操作之前，检查命令失败详情和部分执行结果。

## 常见陷阱 {#common-pitfalls}

`unhealthy` 状态字符串中也包含 `healthy` 子串。请精确比较结构化的健康状态值，或使用流式服务 API 的 `status()` 与 `waitForReady()`。请将应用就绪状态与进程是否存在区分开来。

## 故障排查 {#troubleshooting}

### 问题：容器启动失败 {#issue-container-fails-to-start}

```typescript
import { $ } from '@xec-sh/core';

const container = $.docker().container('myapp-candidate');
console.log(await container.logs({ tail: 50 }));
console.log(await container.status());
```

### 问题：Pod 长期处于 Pending 状态 {#issue-pod-stuck-in-pending}

```bash
kubectl --context staging -n myapp describe pod myapp-0
kubectl --context staging -n myapp get events --sort-by=.lastTimestamp
kubectl --context staging -n myapp get pvc
```

### 问题：镜像拉取错误 {#issue-image-pull-errors}

```typescript
import { $ } from '@xec-sh/core';

const image = 'registry.example.com/myapp:1.2.3';
await $.docker().pull(image);
await $`kubectl --context staging -n myapp describe pod myapp-0`;
```

请检查 Pod 事件以及所配置的 image-pull secret 引用。避免在诊断输出中泄露凭据内容。

### 问题：服务发现失败 {#issue-service-discovery-failing}

```bash
kubectl --context staging -n myapp get services
kubectl --context staging -n myapp get endpointslices
kubectl --context staging -n myapp get networkpolicies
```

## 相关指南 {#related-guides}

- [服务器管理](./server-management.md)
- [跨环境协作](./multi-environment.md)
- [错误处理](../advanced/error-handling.md)
