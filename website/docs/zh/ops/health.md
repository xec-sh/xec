---
sidebar_position: 5
sidebar_label: "健康检查"
title: "健康检查框架"
description: "支持显式取消的异步 HTTP、TCP、命令及自定义健康检查"
slug: "/zh/docs/ops/health"
locale: "zh"
canonicalId: "ops/health"
canonicalSha256: "3c5364b479a33a79"
---

# 健康检查框架 {#health-check-framework}

`HealthChecker` 会评估已声明的观测项，并为每项检查返回结果。各检查默认并发运行；传入 `run({ sequential: true })` 则按声明顺序依次执行。

## 用法 {#usage}

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .http('https://api.example.com/health', { status: 200, timeout: 5000 })
  .tcp('db.example.com', 5432, { timeout: 3000 })
  .command({ command: 'docker', args: ['ps', '--format', '{{.Names}}'], shell: false }, { contains: 'api' })
  .run();
console.log(report.healthy, report.checks);
```

## 检查类型 {#check-types}

### HTTP {#http}

`http(url, options)` 将响应状态码与 `status`（默认为 200）进行比对。可选的 `contains` 还会校验响应体内容。`method`、`headers` 和 `body` 会传递给 fetch。超时时间涵盖响应头与响应体读取，默认为 10 秒。

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .http('https://api.example.com/health', { status: 200, contains: '"ok":true', timeout: 5000 })
  .run();
console.log(report.summary);
```

### TCP {#tcp}

`tcp(host, port, { timeout })` 用于判断能否建立 TCP 连接。它不会进行身份认证或校验服务协议。在检查结束前会关闭套接字。默认超时时间为 5 秒。

### 命令 {#command}

`command(source, options)` 接受受信任的 Shell 源码字符串，或带有字面量 `args` 的核心 `Command`。该命令使用通用的异步 Xec 执行引擎运行，默认截止时间为 10 秒。

必须同时满足 `exitCode`（默认为 0）和可选的 `contains` 条件。可以预期非零退出码，但它绝不会绕过输出谓词校验。被取消或收到信号终止的命令均视为不健康。输出谓词读取的是精确的协议输出；诊断消息则会保持脱敏处理。

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .command({ command: 'git', args: ['rev-parse', '--is-inside-work-tree'], shell: false }, {
    exitCode: 0, contains: 'true', timeout: 5000, cwd: process.cwd(),
  }).run();
console.log(report.healthy);
```

命令选项还支持 `env`、`cwd` 和 `signal`。当参数值来自配置或用户输入时，优先使用参数向量（argument vector），而不要使用插值拼接的 Shell 字符串。

### 自定义 {#custom}

自定义检查返回一个布尔值，或返回一个字符串（表示健康且附带该消息）。它会接收当前运行的可选取消信号。自定义异步操作必须配合取消信号及时响应取消。

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .custom('version', async signal => {
    const response = await fetch('https://api.example.com/version', { signal });
    if (!response.ok) { await response.body?.cancel(); return false; }
    return (await response.text()).startsWith('1.');
  }).run({ signal: AbortSignal.timeout(5000) });
console.log(report.healthy);
```

## 等待直至健康 {#wait-until-healthy}

```typescript
import { HealthChecker } from '@xec-sh/ops';

const checker = HealthChecker.create().tcp('127.0.0.1', 8080);
const report = await checker.waitUntilHealthy({ timeout: 60_000, interval: 1000 });
console.log(report.summary);
```

轮询使用单一的总截止时间，包含活动检查和重试延迟在内。超时后不会额外执行一次无界检查。调用方传入的 `signal` 会取消轮询和正在运行的命令。取消会使本次运行直接被拒绝（reject），而不会伪装成普通的不健康检查结果。

## 报告结构 {#report-structure}

检查报告包含 `healthy`、`timestamp`、总耗时 `duration`、按序排列的 `checks` 以及健康/不健康数量汇总。每项检查包含 `name`、`healthy`、`duration` 以及可选的 `message` 或 `error`。空的检查器没有任何观测项；在将报告作为就绪证据之前，请先声明符合您就绪策略要求的检查项。
