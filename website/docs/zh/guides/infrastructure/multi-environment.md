---
sidebar_position: 3
title: "跨环境协同工作"
description: "在本地、SSH、Docker 和 Kubernetes 目标之间共享类型化步骤"
slug: "/zh/docs/guides/infrastructure/multi-environment"
locale: "zh"
canonicalId: "guides/infrastructure/multi-environment"
canonicalSha256: "21625d0d71af98a5"
---

# 跨环境协同工作 {#working-across-environments}

Xec 在本地进程、SSH 主机、Docker 容器和 Kubernetes Pod 之间使用统一的命令接口。先共享命令步骤，再在调用点选择其目标。以下示例假设所命名的主机、容器和 Pod 已存在，且调用方拥有对它们的访问权限。

## 步骤是一个接收引擎的函数 {#a-step-is-a-function-that-takes-an-engine}

共享步骤只需依赖可调用的命令接口。目标上下文还会暴露额外操作，例如 SSH 文件传输或 Kubernetes 日志查看。

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type CommandTarget = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;

async function diskFree(target: CommandTarget): Promise<string> {
  return target`df -Pk /`.text();
}

await diskFree($);
await diskFree($.ssh('deploy@web-1'));
await diskFree($.docker('api'));
await diskFree($.k8s({ pod: 'api-pod', namespace: 'prod', context: 'production' }));
```

## 对多个目标运行同一步骤 {#running-one-step-against-many-targets}

`parallel` 会按声明的并发上限启动惰性命令，并等待所有结果完成。一次只读的集群探测即可检查所有目标。

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2', 'web-3', 'web-4'];
const outcome = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 }
);

console.log(`${outcome.succeeded.length} active, ${outcome.failed.length} failed`);
```

默认的 `stopOnError: false` 会同时收集被拒绝的命令和返回非零状态码的结果。`.nothrow()` 会保留失败命令的结果以便检查。

### 标识哪个目标失败 {#naming-which-target-failed}

`results` 会保留输入顺序。失败项可能包含一个执行结果，或包含命令完成前抛出的错误。

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2'];
const outcome = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 }
);

for (const [index, result] of outcome.results.entries()) {
  if (result instanceof Error) {
    console.error(hosts[index], result.message);
  } else if (!result.ok) {
    console.error(hosts[index], result.exitCode, result.stderr);
  }
}
```

### 在第一个异常目标处停止 {#stopping-at-the-first-bad-target}

在顺序发布中，可将 `stopOnError` 与并发数 1 配合使用。已经启动的命令会被允许执行完毕。请保持输入命令为惰性状态，以便由并发限制控制它们的启动时机。

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2'];
const rollout = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`).cd('/srv/app')`./deploy.sh`.nothrow()),
  { maxConcurrent: 1, stopOnError: true }
);

if (rollout.failed.length > 0) {
  throw new Error(`Stopped after ${rollout.succeeded.length} successful deployments`);
}
```

## 重试不稳定步骤 {#retrying-a-flaky-step}

`retry` 使用 `isRetryable` 对命令结果进行分类。此示例针对选定的 curl 失败情况重复执行只读的就绪探针请求。带有未知远程结果的 SSH 连接中断会向上传播给调用方以便检查。

```typescript
import { $, retry, RetryError } from '@xec-sh/core';

const web = $.ssh('deploy@web-1');
try {
  await retry(
    () => web`curl --fail --silent --show-error --max-time 5 http://localhost:8080/health`,
    {
      maxRetries: 5,
      initialDelay: 500,
      maxDelay: 4000,
      isRetryable: result => [7, 22, 28].includes(result.exitCode),
    }
  );
} catch (error) {
  if (error instanceof RetryError) {
    console.error(`Readiness failed after ${error.attempts} attempts`);
    console.error(error.lastResult.stderr);
  }
  throw error;
}
```

对于会修改状态的操作，请在决定是否再次执行之前，先确定上一次尝试的结果及其幂等性契约。

## 相互依赖的阶段 {#stages-that-depend-on-each-other}

对于简短的脚本，`await` 能让执行顺序一目了然。SSH 的公开传输方法共享其目标配置与连接处理机制。

```typescript
import { $ } from '@xec-sh/core';

const web = $.ssh('deploy@web-1');
await $`npm ci`;
await $`npm run build`;
await web`mkdir -p /srv/app/candidate`;
await web.uploadDirectory('./dist', '/srv/app/candidate');
await web`test -f /srv/app/candidate/index.html`;
```

对于可复用的构建图，请使用配置了 `dependsOn`、并发度、矩阵和缓存的 Xec 任务。对于应用部署，请使用共享的部署操作并定义应用的健康检查与回滚流程。[任务配置](../../configuration/tasks/overview.md)、[部署操作](../../ops/deploy.md)

## 在目标之间共享配置 {#sharing-configuration-between-targets}

创建一次已配置的目标，并将其传递给需要它的各个步骤。

```typescript
import { $ } from '@xec-sh/core';

export const web = (host: string) =>
  $.ssh(`deploy@${host}`).with({
    defaultCwd: '/srv/app',
    defaultEnv: { NODE_ENV: 'production' },
    timeout: '5m',
  });

console.log(await web('web-1')`node --version`.text());
```

`within()` 会将配置作用域限定在某个异步操作及其并发子任务中。

```typescript
import { $, within } from '@xec-sh/core';

await within({ defaultEnv: { DEPLOY_ID: 'candidate-42' } }, async () => {
  await Promise.all([
    $`node -e 'console.log(process.env.DEPLOY_ID)'`,
    $`node --version`,
  ]);
});
```

## 这不能替代的部分 {#what-this-does-not-give-you}

特定于应用的恢复机制仍然需要声明完整的流程和健康检查。一条已完成的命令只能证明它自身的退出状态。在将一次发布记录为已验收之前，请验证实际部署的版本与服务状态。持久化控制器可以构建在这些命令、任务和部署 API 之上，同时自行持有应用注册表与恢复策略。
