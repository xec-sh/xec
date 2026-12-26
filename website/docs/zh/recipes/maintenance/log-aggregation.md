---
title: "日志聚合"
description: "通过 Xec 配置的目标检查与关联日志"
slug: "/zh/docs/recipes/maintenance/log-aggregation"
locale: "zh"
canonicalId: "recipes/maintenance/log-aggregation"
canonicalSha256: "4000ad360e6f2b9f"
source_files:
  - apps/xec/src/commands/logs.ts
  - packages/ops/src/config/target-resolver.ts
---

# 日志聚合 {#log-aggregation}

## 问题 {#problem}

一次故障可能横跨本地文件、SSH 主机、Docker 容器以及 Kubernetes Pod。运维人员需要显式指定日志来源并获取有效的时间戳，同时无需在部署脚本内部重新造一套应用的日志系统。

## 解决方案 {#solution}

使用 Xec 的 `logs` 命令进行排查查看。耐久投递、保留周期和告警由独立配置的采集器与存储服务负责。能够看到实时输出流并不代表每条记录都已成功进入耐久存储。

## 快速示例 {#quick-example}

```bash
xec logs hosts.web-1 /var/log/app.log --tail 100 --timestamps
xec logs containers.app --tail 100 --timestamps
xec logs pods.api --tail 100 --timestamps
```

## 完整日志聚合方案 {#complete-log-aggregation-recipes}

### 配置 {#configuration}

```yaml
version: '1.0'
targets:
  hosts:
    web-1:
      type: ssh
      host: web-1.example.com
      user: observer
    web-2:
      type: ssh
      host: web-2.example.com
      user: observer
  containers:
    app:
      type: docker
      container: app-container
  pods:
    api:
      type: kubernetes
      pod: api-server
      namespace: production
      context: production-cluster
tasks:
  follow-logs:
    command: xec run scripts/follow-logs.ts
  setup-logging:
    command: xec run scripts/setup-logging.ts
```

请单独配置目标凭据与读取权限。Docker 和 Kubernetes 的日志命令在拥有对应客户端的控制节点上运行，而不会在目标容器内部执行。

### 多源日志聚合 {#multi-source-log-aggregation}

如需查看有界范围的故障日志，请使用带引号的目标模式：

```bash
xec logs 'hosts.web-*' /var/log/app.log --tail 100 --aggregate --prefix
```

聚合功能会按可识别的时间戳排序，但不会伪造时钟同步。无法识别时间戳的行仍会保留与其来源的关联。多目标检查会保留成功采集的输出，并在任何选定目标失败时使命令失败。在宣称覆盖完整之前，请先查看每个来源的诊断信息。

对于要求严格的脚本，请分别 await 每个声明来源的命令。任一目标失败都会使命令被拒绝：

```typescript
// scripts/collect-logs.ts
await $`xec logs hosts.web-1 /var/log/app.log --tail 100 --timestamps`;
await $`xec logs containers.app --tail 100 --timestamps`;
await $`xec logs pods.api --tail 100 --timestamps`;
```

如需持续跟踪这些来源，请让共享的执行生命周期统一管理全部三个 CLI 进程：

```typescript
// scripts/follow-logs.ts
await $.parallel.all([
  $`xec logs hosts.web-1 /var/log/app.log --follow --prefix`,
  $`xec logs containers.app --follow --prefix`,
  $`xec logs pods.api --follow --prefix`
], { maxConcurrency: 3 });
```

### 部署集中式日志栈 {#setup-centralized-logging-stack}

在应用中维护一份经过评审的部署声明。在其中固定采集器与存储镜像版本、限制监听地址、配置认证并定义健康检查和持久卷。Xec 负责启动并验证该声明：

```typescript
// scripts/setup-logging.ts
await $`docker compose -f observability/compose.yaml config --quiet`;
await $`docker compose -f observability/compose.yaml up -d --wait --wait-timeout 120`;
// This project-owned command sends a unique probe and verifies it in the store.
await $`npm run verify:log-delivery`;
```

`up --wait` 会验证声明的容器健康检查。只有应用自身的投递探测才能确认端到端的数据接入是否正常；Xec 不会隐式生成任何 ELK 或 Loki 配置。

### 日志分析与告警 {#log-analysis-and-alerting}

对于已采集的应用 NDJSON 文件，在计数前请先校验每条记录。此示例仅报告统计计数，不会将可能包含敏感信息的日志消息转发到其他服务。

```typescript
// scripts/analyze-logs.ts
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

const file = args[0];
if (!file) throw new Error('Pass an application NDJSON log file');
const input = createReadStream(file, { encoding: 'utf8' });
const lines = createInterface({ input, crlfDelay: Infinity });
const counts = new Map<string, number>();
let records = 0;
try {
  for await (const line of lines) {
    if (!line.trim()) continue;
    const record: unknown = JSON.parse(line);
    if (!record || typeof record !== 'object' || !('level' in record) || typeof record.level !== 'string') {
      throw new Error(`Invalid structured record after ${records} accepted records`);
    }
    counts.set(record.level, (counts.get(record.level) ?? 0) + 1);
    records++;
  }
} finally {
  lines.close();
  input.destroy();
}
console.log(JSON.stringify({ records, counts: Object.fromEntries(counts) }));
```

告警阈值、通知凭据和去重逻辑属于监控系统的职责。格式损坏的文件会使本次分析直接报错，而不会静默压低观测到的错误数。

## 用法示例 {#usage-examples}

```bash
xec logs hosts.web-1 /var/log/app.log --grep ERROR --context 3
xec logs pods.api --previous --tail 100
xec follow-logs
xec run scripts/analyze-logs.ts .observations/app.ndjson
```

## 最佳实践 {#best-practices}

- 使用包含来源、时间戳和关联 ID 的结构化应用日志记录。
- 区分事件发生时间与接入时间，并记录时钟误差。
- 将保留与脱敏策略放在采集器/存储层处理，不要使用临时拼凑的 Shell 清理脚本。
- 在验收日志部署前，使用唯一探测消息验证投递链路。
- 限制故障排查查询的范围并收紧日志读取权限。

## 故障排查 {#troubleshooting}

### 日志量过大 {#high-log-volume}

检查采集器背压、接入延迟与磁盘使用情况。通过应用受支持的配置调整日志级别。切勿压缩或删除仍被正在运行的写入进程占用的文件。

```bash
docker compose -f observability/compose.yaml ps
docker compose -f observability/compose.yaml logs --tail 100
```

### 日志缺失 {#missing-logs}

先检查单个指定来源，再检查采集器，最后排查存储查询。来源失败、时间戳无效以及查询结果为空的成功查询，分别属于三种不同的观测结果。在故障报告中请保留这种区分。

## 相关主题 {#related-topics}

- [健康检查](health-checks.md)
- [备份与恢复](backup-restore.md)
- [GitHub Actions 集成](../integration/github-actions.md)
