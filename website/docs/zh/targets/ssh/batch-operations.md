---
sidebar_position: 5
title: "SSH 批量操作"
description: "在多个 SSH 主机上运行命令"
slug: "/zh/docs/targets/ssh/batch-operations"
locale: "zh"
canonicalId: "targets/ssh/batch-operations"
canonicalSha256: "5a3da9f5184f7339"
---

# SSH 批量操作 {#ssh-batch-operations}

## 概览 {#overview}

Xec 没有专门的“在 N 台主机上运行此命令”的 API。多主机执行只需对一组 `$.ssh(host)` 上下文使用原生的 `Promise.all`/`Promise.allSettled`，或者在 CLI 中使用带目标模式的 `xec on`。（`$.batch()` 虽然存在，但用途无关：它是针对单个目标并行执行一组命令字符串或 `Command` 对象，且直接返回一个 `Promise`，而不能作为标签模板函数调用——`$.batch(hosts)\`cmd\`` 是行不通的。）

## 在每台主机上运行 {#running-on-every-host}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com', 'web3.example.com'];

// Fails fast: rejects as soon as any host fails
const uptimes = await Promise.all(
  hosts.map(host => $.ssh(`deploy@${host}`)`uptime`.text())
);
uptimes.forEach((up, i) => console.log(`${hosts[i]}: ${up}`));
```

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

// Resilient: every host runs regardless of others failing
const settled = await Promise.allSettled(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl status nginx`.text())
);

for (const [i, result] of settled.entries()) {
  if (result.status === 'fulfilled') {
    console.log(`${hosts[i]}: ${result.value}`);
  } else {
    console.error(`${hosts[i]} failed:`, result.reason.message);
  }
}
```

当你只希望获取每台主机的执行结果，而不必拆解被拒绝的 Promise 时，`.nothrow()` 通常比 `Promise.allSettled` 更合适：

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

const results = await Promise.all(hosts.map(host => $.ssh(`deploy@${host}`)`uptime`.nothrow()));
const failed = results.filter(r => !r.ok);
```

## 限制并发数 {#limiting-concurrency}

对数百台主机直接执行 `Promise.all` 会同时打开同等数量的 SSH 连接。请改为分批（chunk）执行：

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

async function runWithConcurrency<T>(items: string[], limit: number, fn: (item: string) => Promise<T>): Promise<T[]> {
  const results: T[] = [];
  for (let i = 0; i < items.length; i += limit) {
    const chunk = items.slice(i, i + limit);
    results.push(...await Promise.all(chunk.map(fn)));
  }
  return results;
}

await runWithConcurrency(hosts, 5, host => $.ssh(`deploy@${host}`)`apt-get update`);
```

## 重试失败的主机 {#retrying-failed-hosts}

`$.ssh(target).retry({ maxRetries, initialDelay, maxDelay })` 会在失败时重试单个主机上的命令（请参阅 [SSH 概览](./overview.md)）。请仅对可以安全重复执行副作用的操作使用重试。此处的 `command` 是由应用自行维护的 Shell 脚本。如果只想重试批量操作中失败的主机，请检查每一项已落定的结果。

```typescript
async function withHostRetry(hosts: string[], command: string, maxAttempts = 3) {
  let remaining = hosts;
  const succeeded: string[] = [];

  for (let attempt = 1; attempt <= maxAttempts && remaining.length > 0; attempt++) {
    const results = await Promise.allSettled(
      remaining.map(host => $.ssh(`deploy@${host}`)`sh -c ${command}`)
    );

    const stillFailing: string[] = [];
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') succeeded.push(remaining[i]!);
      else stillFailing.push(remaining[i]!);
    });

    remaining = stillFailing;
    if (remaining.length > 0 && attempt < maxAttempts) {
      await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
    }
  }

  return { succeeded, failed: remaining };
}
```

## 滚动 / 顺序执行 {#rolling--sequential-execution}

对于不能同时作用于所有主机的变更，请按顺序依次执行，并在首次失败时停止：

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

for (const host of hosts) {
  console.log(`Deploying to ${host}...`);
  await $.ssh(`deploy@${host}`)`
    cd /app &&
    git pull &&
    npm ci &&
    npm run build &&
    pm2 reload app
  `;
}
```

如果希望某台主机失败后仍继续执行后续主机，请将循环体包裹在 `try`/`catch` 中。

## 从 CLI 执行 {#from-the-cli}

`xec on` 可在一个或多个已配置的主机上执行命令。包含 `*` 或 `{...}` 的目标模式会根据 `.xec/config.yaml` 中的 `targets.hosts` 进行展开：

```bash
xec on hosts.web-1 "uptime"
xec on "hosts.web-*" "systemctl status nginx" --parallel
xec on "hosts.*" --task deploy --parallel --max-concurrent 5 --fail-fast
```

`--parallel` 会在匹配的主机上并发执行（默认最大并发数为 10，可通过 `--max-concurrent` 设置）；不加该参数时，主机会逐台依次执行。`--fail-fast` 会在任一主机失败后停止向新主机发起任务（已经在运行中的主机不会被取消）。目标模式仅按主机名进行匹配——目前不支持基于标签的选择。

## 相关文档 {#related-documentation}

- [SSH 概览](./overview.md) - `.retry()` 与其他单命令链式方法
- [连接配置](./connection-config.md) - 向多台主机扇出请求时的连接池大小配置
- [认证](./authentication.md) - 按主机配置凭据
