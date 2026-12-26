---
title: "服务健康监控"
description: "跨多环境监控服务健康状态与可用性"
slug: "/zh/docs/recipes/maintenance/health-checks"
locale: "zh"
canonicalId: "recipes/maintenance/health-checks"
canonicalSha256: "65a70c786eca0905"
source_files:
  - packages/ops/src/health/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# 服务健康监控 {#service-health-monitoring}

## 问题 {#problem}

在多个环境（本地、容器、Kubernetes、远程服务器）中监控服务的健康状态和可用性往往需要不同的工具与方法。团队需要统一的健康检查、自动化告警以及历史追踪能力。

## 解决方案 {#solution}

Xec 通过使用同一套 API 在所有目标类型上执行健康检查，提供了一种统一的健康监控方案，无论部署环境如何都能实现一致的监控。

## 快速示例 {#quick-example}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .http('http://127.0.0.1:3000/health', { timeout: 2000, status: 200 })
  .tcp('127.0.0.1', 5432, { timeout: 1000 })
  .run();
console.log(report);
if (!report.healthy) process.exitCode = 1;
```

## 完整健康监控系统 {#complete-health-monitoring-system}

### 1. 多环境健康检查 {#1-multi-environment-health-checks}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const checker = HealthChecker.create()
  .http('https://staging.example.com/health', { timeout: 5000 })
  .custom('production-service', async () => {
    const result = await $.ssh({ host: 'prod.example.com', username: 'observer' })
      `curl --fail --silent http://localhost:3000/health`.timeout(5000).nothrow();
    return result.ok;
  });
const report = await checker.run();
for (const check of report.checks) console.log(check.name, check.healthy, check.error ?? check.message);
if (!report.healthy) throw new Error('One or more services failed their declared check');
```

### 2. Docker 容器健康监控 {#2-docker-container-health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const checker = HealthChecker.create().custom('app-container', async () => {
  const result = await $`docker inspect --format=${'{{.State.Health.Status}}'} app-container`.timeout(5000).nothrow();
  return result.ok && result.stdout.trim() === 'healthy';
});
const report = await checker.run();
console.log(report);
// Running without a declared healthcheck is not evidence of application health.
if (!report.healthy) process.exitCode = 1;
```

### 3. Kubernetes Pod 健康监控 {#3-kubernetes-pod-health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .command('kubectl --context staging --namespace myapp wait --for=condition=Ready pod --all --timeout=10s', { timeout: 15_000 })
  .http('https://staging.example.com/health', { timeout: 3000 })
  .run();
console.log(report);
if (!report.healthy) process.exitCode = 1;
// Pod readiness and application health are separate observations.
```

### 4. 持续健康监控 {#4-continuous-health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
import { getExecutionSignal } from '@xec-sh/core';
import { setTimeout as delay } from 'node:timers/promises';
const signal = getExecutionSignal();
const checker = HealthChecker.create().http('http://127.0.0.1:3000/health', { timeout: 2000 });
while (true) {
  signal?.throwIfAborted();
  const report = await checker.run({ signal });
  console.log(JSON.stringify(report));
  await delay(10_000, undefined, { signal });
}
// A supervisor owns this process; alert routing belongs to the monitoring system.
```

### 5. 配置文件 {#5-configuration-file}

使用常规的 Xec 配置来命名目标，而由强类型的 `HealthChecker` 脚本定义具体的探测逻辑。不存在独立的隐式健康检查 YAML 加载器。

```yaml
version: '1.0'
targets:
  hosts:
    production:
      type: ssh
      host: prod.example.com
      user: observer
```

上述自定义 SSH 探测显式指定了主机。如需改为使用配置中的名称，请按[配置指南](../../configuration/overview.md)所示通过 `ConfigurationManager` 和 `TargetResolver` 进行解析。

### 6. Xec 任务配置 {#6-xec-task-configuration}

```yaml
version: '1.0'
tasks:
  health:check:
    description: Run the bounded health-check script once
    command: xec run scripts/health-check.ts
  health:monitor:
    description: Run the continuous monitor in the foreground
    command: xec run scripts/continuous-monitor.ts
```

将对应的示例保存在这些路径下。持续运行任务可交由外部进程管理器托管；`daemon: true` 并非 Xec 任务选项。

## 最佳实践 {#best-practices}

### 1. 健康检查设计 {#1-health-check-design}
- **快速检查**：将单次健康检查控制在 5 秒以内
- **依赖检查**：验证关键依赖项（数据库、缓存等）
- **优雅降级**：区分致命故障与非致命故障
- **详细响应**：在响应中包含版本号、运行时长及依赖状态

### 2. 监控策略 {#2-monitoring-strategy}
- **多层检查**：覆盖应用层、系统层和基础设施层的健康状态
- **合理间隔**：在数据实时性与系统负载之间取得平衡
- **历史追踪**：存储监控指标以便进行趋势分析
- **自动恢复**：在可行场景下实现自愈机制

### 3. 告警管理 {#3-alert-management}
- **智能告警**：通过合理阈值避免告警疲劳
- **升级路径**：定义清晰的告警升级处理流程
- **关联运维手册**：将告警链接至故障排查与修复指南
- **告警关联**：聚合相关告警以定位根本原因

## 常见模式 {#common-patterns}

### 健康端点实现 {#health-endpoint-implementation}
```typescript
// The application owns /health and its DB/cache checks. Xec consumes that contract.
import { HealthChecker } from '@xec-sh/ops';
await HealthChecker.create().http('http://127.0.0.1:3000/health', { status: 200, timeout: 2000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 500 });
```

### 负载均衡器集成 {#load-balancer-integration}
```bash
# HAProxy health check
backend web_servers
    option httpchk GET /health
    http-check expect status 200
    server web1 10.0.1.10:3000 check
    server web2 10.0.1.11:3000 check
```

## 故障排查 {#troubleshooting}

### 常见问题 {#common-issues}

1. **误报健康（假阳性）**：健康检查通过但服务实际已降级
   - 增加更全面的检查项
   - 验证真实业务功能，而非仅仅检查进程是否存在

2. **服务状态抖动**：服务反复失败又恢复
   - 增大检查间隔
   - 添加迟滞阈值（hysteresis）以防止状态频繁切换

3. **级联故障**：单一故障触发大量告警
   - 建立依赖关系映射
   - 使用熔断器机制

## 相关主题 {#related-topics}

- [日志聚合](./log-aggregation.md) - 集中式日志收集
- [备份与恢复](./backup-restore.md) - 数据保护
- [证书续期](./certificate-renewal.md) - SSL 证书管理
- [GitHub Actions 集成](../integration/github-actions.md) - CI/CD 健康检查
