---
title: "Xec 实战手册"
description: "常见 Xec 用例的实用配方与真实示例"
slug: "/zh/docs/recipes"
locale: "zh"
canonicalId: "recipes/index"
canonicalSha256: "e3304012b7dd5207"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/pipeline/index.ts
---

# Xec 实战手册 {#xec-recipes-cookbook}

欢迎来到 Xec 实战手册——这里汇集了基于 Xec 通用命令执行系统构建的可复用配方，涵盖各类常见自动化任务。

## 📚 配方分类 {#-recipe-categories}

### 🚀 [部署](deployment/node-app-deploy.md) {#-deployment}
部署策略与显式验收检查

- **[Node.js 应用部署](deployment/node-app-deploy.md)** - 通过经审查的切换流程部署 Node.js 应用
- **[静态站点部署](deployment/static-site-deploy.md)** - 部署至 CDN、S3、Nginx 等目标
- **[Docker 容器部署](deployment/docker-deploy.md)** - 容器编排与管理
- **[Kubernetes 部署](deployment/k8s-deploy.md)** - 使用 Helm 部署至 Kubernetes 集群

### 🔧 [维护](maintenance/backup-restore.md) {#-maintenance}
系统维护与卓越运维

- **[日志聚合](maintenance/log-aggregation.md)** - 检查日志源并验证集中式投递
- **[备份与恢复](maintenance/backup-restore.md)** - 全面的备份策略
- **[健康检查](maintenance/health-checks.md)** - 服务监控与告警
- **[证书续期](maintenance/certificate-renewal.md)** - SSL/TLS 证书管理

### 💻 [开发](development/database-setup.md) {#-development}
开发工作流与环境搭建

- **[数据库搭建](development/database-setup.md)** - 本地数据库配置
- **[API 模拟](development/api-mocking.md)** - 用于开发的模拟服务器
- **[测试数据生成](development/test-data.md)** - 生成确定性的测试夹具
- **[热重载工作流](development/hot-reload.md)** - 支持热重载的实时开发流程

### 🔌 [集成](integration/github-actions.md) {#-integration}
第三方服务与工具集成

- **[GitHub Actions](integration/github-actions.md)** - 基于 GitHub Actions 的 CI/CD
- **[GitLab CI](integration/gitlab-ci.md)** - GitLab CI/CD 流水线
- **[Jenkins](integration/jenkins.md)** - Jenkins 自动化
- **[AWS 服务](integration/aws-integration.md)** - AWS 服务集成

## 🎯 如何使用本实战手册 {#-how-to-use-this-cookbook}

### 配方结构 {#recipe-structure}

每个配方都遵循一致的结构：

1. **问题** - 需要解决的挑战
2. **解决方案** - Xec 如何解决该问题
3. **快速示例** - 最小可运行示例
4. **完整配方** - 包含全部细节的完整实现
5. **使用示例** - 常见使用模式
6. **最佳实践** - 推荐的做法
7. **故障排除** - 常见问题与解决方案
8. **相关主题** - 关联配方的链接

### 代码验证 {#code-verification}

JavaScript 与 TypeScript 示例均已对照 Xec 的公开类型进行检查。涉及远程服务、数据库或云服务商的命令同样需要文中提到的工具、凭据以及归属于应用自身的脚本。类型检查并不代表生产部署或恢复保证：请在目标环境中运行每个配方的验收检查。

### 快速开始 {#getting-started}

1. **选择配方**，匹配你的具体用例
2. **复制配置**到你的 `.xec/config.yaml` 中
3. **调整脚本**以适配你的特定需求
4. **运行命令**，参照使用示例执行操作

## 🔍 查找合适的配方 {#-finding-the-right-recipe}

### 按用例 {#by-use-case}

**部署应用：**
- Web 应用 → [Node.js 部署](deployment/node-app-deploy.md)
- 静态网站 → [静态站点部署](deployment/static-site-deploy.md)
- 容器化应用 → [Docker 部署](deployment/docker-deploy.md)
- 微服务 → [Kubernetes 部署](deployment/k8s-deploy.md)

**管理基础设施：**
- 日志管理 → [日志聚合](maintenance/log-aggregation.md)
- 数据保护 → [备份与恢复](maintenance/backup-restore.md)
- 服务监控 → [健康检查](maintenance/health-checks.md)
- SSL 证书 → [证书续期](maintenance/certificate-renewal.md)

**开发工作流：**
- 本地开发 → [热重载](development/hot-reload.md)
- 数据库搭建 → [数据库搭建](development/database-setup.md)
- API 开发 → [API 模拟](development/api-mocking.md)
- 测试 → [测试数据生成](development/test-data.md)

**CI/CD 自动化：**
- GitHub → [GitHub Actions](integration/github-actions.md)
- GitLab → [GitLab CI](integration/gitlab-ci.md)
- Jenkins → [Jenkins 集成](integration/jenkins.md)
- AWS → [AWS 集成](integration/aws-integration.md)

### 按技术栈 {#by-technology}

**容器技术：**
- Docker → [Docker 部署](deployment/docker-deploy.md)
- Kubernetes → [Kubernetes 部署](deployment/k8s-deploy.md)
- Docker Compose → 参阅 Docker 部署相关配方

**云平台：**
- AWS → [AWS 集成](integration/aws-integration.md)、[静态站点部署](deployment/static-site-deploy.md)
- Google Cloud → 参阅 Kubernetes 与 Docker 相关配方
- Azure → 可参考 AWS 模式进行适配

**数据库：**
- PostgreSQL → [备份与恢复](maintenance/backup-restore.md)
- MySQL → [数据库搭建](development/database-setup.md)
- MongoDB → [数据库搭建](development/database-setup.md)
- Redis → [数据库搭建](development/database-setup.md)

## 💡 常见模式 {#-common-patterns}

### 并行执行 {#parallel-execution}
```typescript
const hosts = ['web-1.example.com', 'web-2.example.com'];
const results = await $.parallel.map(hosts,
  host => $.ssh({ host, username: 'observer' })`hostname`,
  { maxConcurrency: 2 });
for (const result of results.results) {
  if (result instanceof Error) throw result;
  console.log(result.stdout.trim());
}
```

### 错误处理 {#error-handling}
```typescript
const result = await $`node --version`.nothrow();
if (!result.ok) throw new Error(`Runtime probe failed: ${result.cause}`);
console.log(result.stdout.trim());
```

### 进度追踪 {#progress-tracking}
```typescript
import { Pipeline } from '@xec-sh/ops';
const result = await Pipeline.create('validate')
  .step('runtime', { run: 'node --version' })
  .step('package-manager', { run: 'npm --version', dependsOn: ['runtime'] })
  .run({}, { onEvent: event => { console.log(event); } });
if (result.status !== 'success') throw new Error(`Validation ${result.status}`);
```

### 连接复用 {#connection-reuse}
```typescript
const server = $.ssh({ host: 'staging.example.com', username: 'observer' });
await server`hostname`;
await server`uptime`;
```

## 📝 贡献配方 {#-contributing-recipes}

欢迎贡献！如需添加新的配方：

1. **遵循结构** - 使用现有配方作为模板
2. **测试代码** - 确保所有示例均可正常运行
3. **详尽文档** - 包含所有必要的说明细节
4. **引用实现** - 链接至实际的 Xec 源文件
5. **提交 PR** - 附带对该用例的说明

## 🔗 快速链接 {#-quick-links}

- [Xec 核心文档](../core/execution-engine/overview.md)
- [命令参考](../commands/overview.md)
- [配置指南](../configuration/overview.md)
- [核心概念](../introduction/core-concepts.md)

## 📊 配方统计 {#-recipe-statistics}

本实战手册将配方划分为部署、维护、开发与集成四大类。示例均使用共享的 Xec 执行、配置和生命周期 API；特定于应用的 Schema 和服务策略仍需作为显式输入提供。

## 🚦 配方成熟度 {#-recipe-maturity}

请针对实际目标选择验收标准：进程成功退出、容器健康、HTTP 端点可达以及应用数据通过校验是彼此独立的保证。在启用自动化生产变更前，请先调整并测试所选配方，并为被变更的数据和服务保留合适的恢复路径。

## 🎓 学习路径 {#-learning-path}

### 初级 {#beginner}
1. 从用于本地开发的[热重载](development/hot-reload.md)开始
2. 学习[静态站点部署](deployment/static-site-deploy.md)
3. 探索 [GitHub Actions](integration/github-actions.md) 集成

### 中级 {#intermediate}
1. 掌握 [Node.js 部署](deployment/node-app-deploy.md)
2. 实现[日志聚合](maintenance/log-aggregation.md)
3. 搭建[备份与恢复](maintenance/backup-restore.md)

### 高级 {#advanced}
1. 使用 [Docker](deployment/docker-deploy.md) 部署
2. 使用 [Kubernetes](deployment/k8s-deploy.md) 进行编排
3. 构建完整的 CI/CD 流水线

## 🆘 获取帮助 {#-getting-help}

- **文档**：查阅每个配方的详细文档
- **示例**：查看每个配方中的完整示例
- **故障排除**：每个配方均包含故障排除章节
- **支持**：针对特定配方的问题提交 Issue

---

*本实战手册会随着新配方和改进不断更新。所有配方均已针对当前 Xec 实现进行测试，并遵循文档准确性的精确要求。*
