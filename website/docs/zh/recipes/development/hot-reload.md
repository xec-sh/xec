---
title: "热重载开发工作流"
description: "使用 Xec 实现热重载与实时开发工作流"
slug: "/zh/docs/recipes/development/hot-reload"
locale: "zh"
canonicalId: "recipes/development/hot-reload"
canonicalSha256: "5e1217d7ccc785ae"
source_files:
  - apps/xec/src/commands/watch.ts
  - packages/loader/src/watch/file-watcher.ts
---

# 热重载开发工作流 {#hot-reload-development-workflows}

## 问题 {#problem}

搭建高效的开发工作流，实现跨多个服务和环境的自动重新构建、模块热替换（HMR）以及浏览器同步刷新。

## 解决方案 {#solution}

Xec 提供了集成的文件监听与命令执行能力，同时由所选的开发服务器负责 HMR 与后端重启。对于额外的构建步骤，请使用共享的 Xec 监听器，而不要再引入第二套监听器或重载协议。

## 快速示例 {#quick-example}

```typescript
// The package scripts own their framework's HMR/restart behavior.
// Xec awaits both programs and propagates failure and cancellation.
await $.parallel.all([
  $`npm run dev:frontend`,
  $`npm run dev:backend`
], { maxConcurrency: 2 });
```

## 完整热重载方案 {#complete-hot-reload-recipes}

### 配置 {#configuration}

```yaml
version: '1.0'
tasks:
  dev:
    description: Start the project development servers
    command: xec run scripts/dev-server.ts
  watch-assets:
    description: Rebuild additional assets through Xec's shared watcher
    command: xec watch local "src/assets/**/*" --command "npm run build:assets"
```

### 全栈开发服务器 {#full-stack-development-server}

```typescript
// scripts/dev-server.ts
import { $ } from '@xec-sh/core';

// Vite/React/your backend runtime own HMR and process replacement. Xec does not
// create another WebSocket protocol or rewrite the application's configuration.
// Define these scripts in package.json before starting this orchestrator.
await $.parallel.all([
  $`npm run dev:frontend`,
  $`npm run dev:backend`,
  $`xec watch local "src/assets/**/*" --command "npm run build:assets"`
], { maxConcurrency: 3 });
```

### 移动端开发热重载 {#mobile-development-hot-reload}

```typescript
// Let the project's installed mobile toolchain own hot reload and device selection.
// Start the desired emulator separately; do not start every device implicitly.
const platform = args[0];
if (platform === 'react-native') {
  await $`npm run dev:mobile`;
} else if (platform === 'flutter') {
  await $`flutter run --hot`;
} else {
  throw new Error('Select react-native or flutter');
}
```

## 使用示例 {#usage-examples}

```bash
# Start full development environment
xec dev

# Watch specific files
xec watch local "src/**/*.ts" --command "npm run build"

# Run the full-stack script directly
xec run scripts/dev-server.ts

# Mobile development
xec run scripts/mobile-dev.ts react-native
```

## 最佳实践 {#best-practices}

1. **高效使用文件监听**，配置合理的忽略模式（ignore patterns）
2. **对高频变更进行防抖**，避免过度触发重新构建
3. **为所有进程实现优雅关闭**
4. **尽量使用模块热替换（HMR）**
5. **将构建进程与服务进程分离**
6. **监控长时间开发会话中的内存占用**
7. **缓存依赖项**以加快重新构建速度

## 故障排查 {#troubleshooting}

### 端口已被占用 {#port-already-in-use}

检查正在监听端口的进程以及配置的服务器端口。仅停止你自己启动的开发进程，或通过该服务器的配置改用其他端口。

```bash
lsof -i :3000
```

### 热重载不生效 {#hot-reload-not-working}

首先检查开发服务器的输出日志。确认被监听的路径、被忽略的目录，以及该工具预期的是完整重启还是支持 HMR。仅针对框架自身监听图之外的文件使用 Xec 监听器；避免两个工具同时重新构建同一个输出目录。

## 相关主题 {#related-topics}

- [数据库配置](database-setup.md)
- [API 模拟](api-mocking.md)
- [测试数据生成](test-data.md)
- [Docker 开发](../deployment/docker-deploy.md)
