---
sidebar_position: 2
title: "本地开发环境"
description: "使用 Xec 搭建与管理本地开发环境"
slug: "/zh/docs/guides/development/dev-environments"
locale: "zh"
canonicalId: "guides/development/dev-environments"
canonicalSha256: "90db1e9e3f825d20"
---

# 本地开发环境 {#local-development-environments}

## 问题 {#problem}

开发团队需要一致、可复现且与生产环境相匹配的本地开发环境。手动配置会导致“在我机器上是好的”这类问题、配置漂移以及新成员入职时的大量时间浪费。

## 前置条件 {#prerequisites}

- 已安装 Xec CLI（`npm install -g --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10`）
- 已安装 Docker（用于基于容器的环境）
- 具备 Xec 配置的基础知识

## 解决方案 {#solution}

### 第 1 步：初始化开发环境 {#step-1-initialize-your-development-environment}

创建 `.xec/config.yaml` 文件来定义你的开发环境：

```yaml
name: my-app-dev
description: Local development environment

targets:
  local:
    type: local
    env:
      NODE_ENV: development
      DEBUG: "app:*"
  
  containers:
    database:
      type: docker
      image: postgres:15
      ports:
        - "5432:5432"
      env:
        POSTGRES_USER: dev
        POSTGRES_PASSWORD: dev
        POSTGRES_DB: myapp
      volumes:
        - ./data/postgres:/var/lib/postgresql/data
    
    redis:
      type: docker
      image: redis:7-alpine
      ports:
        - "6379:6379"

tasks:
  setup:
    description: Setup development environment
    steps:
      - name: Install dependencies
        command: npm install
      
      - name: Start services
        task: start-services
      
      - name: Run migrations
        command: npm run migrate
      
      - name: Seed database
        command: npm run seed
  
  start-services:
    description: Start all development services
    steps:
      - name: Start database
        command: docker start myapp-postgres || docker run -d --name myapp-postgres -p 5432:5432 -e POSTGRES_USER=dev -e POSTGRES_PASSWORD=dev -e POSTGRES_DB=myapp postgres:15
      
      - name: Start Redis
        command: docker start myapp-redis || docker run -d --name myapp-redis -p 6379:6379 redis:7-alpine
      
      - name: Wait for services
        command: |
          echo "Waiting for services to be ready..."
          while ! nc -z localhost 5432; do sleep 1; done
          while ! nc -z localhost 6379; do sleep 1; done
          echo "All services ready!"
  
  dev:
    description: Start development server
    steps:
      - name: Ensure services running
        task: start-services
      
      - name: Start dev server
        command: npm run dev
        interactive: true
```

### 第 2 步：创建环境专属脚本 {#step-2-create-environment-specific-scripts}

在 `.xec/scripts/dev-setup.js` 中创建开发脚本：

```javascript
#!/usr/bin/env xec

import { $ } from '@xec-sh/core';
import { existsSync } from 'node:fs';

// Check required tools
async function checkRequirements() {
  const checks = [
    { cmd: 'node --version', name: 'Node.js', min: '18.0.0' },
    { cmd: 'npm --version', name: 'npm', min: '8.0.0' },
    { cmd: 'docker --version', name: 'Docker' }
  ];

  for (const check of checks) {
    try {
      const version = await $.exec(check.cmd).text();
      console.log(`✓ ${check.name}: ${version}`);
    } catch (error) {
      console.error(`✗ ${check.name} not found`);
      process.exit(1);
    }
  }
}

// Setup environment variables
async function setupEnv() {
  const envFile = '.env.local';
  
  if (!existsSync(envFile)) {
    console.log('Creating .env.local from template...');
    await $`cp .env.example ${envFile}`;
    
    // Generate secrets
    const secret = await $`openssl rand -hex 32`.text();
    await $`sed -i '' 's/JWT_SECRET=.*/JWT_SECRET=${secret}/' ${envFile}`;
  }
}

// Main setup
async function main() {
  console.log('🚀 Setting up development environment...\n');
  
  await checkRequirements();
  await setupEnv();
  
  // Run setup task
  await $`xec run setup`;
  
  console.log('\n✅ Development environment ready!');
  console.log('Run "xec run dev" to start the development server');
}

main().catch(console.error);
```

### 第 3 步：管理多套环境 {#step-3-manage-multiple-environments}

为不同的开发场景创建配置档：

```yaml
# .xec/config.yaml
profiles:
  default:
    env:
      NODE_ENV: development
      API_URL: http://localhost:3000
  
  testing:
    env:
      NODE_ENV: test
      DATABASE_URL: postgres://test:test@localhost:5432/test
  
  staging:
    env:
      NODE_ENV: staging
      API_URL: https://staging.example.com

commands:
  env:
    switch:
      description: Switch environment profile
      options:
        - name: profile
          type: string
          required: true
          choices: [default, testing, staging]
      action: |
        echo "Switching to ${profile} environment..."
        xec config set profile ${profile}
        xec run setup
```

### 第 4 步：基于容器的开发 {#step-4-container-based-development}

用于完全容器化的开发流程：

```yaml
# docker-compose.xec.yaml
version: '3.8'

services:
  app:
    build: .
    volumes:
      - .:/app
      - /app/node_modules
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=development
    command: npm run dev
    depends_on:
      - postgres
      - redis
  
  postgres:
    image: postgres:15
    environment:
      POSTGRES_USER: dev
      POSTGRES_PASSWORD: dev
      POSTGRES_DB: myapp
    volumes:
      - postgres_data:/var/lib/postgresql/data
  
  redis:
    image: redis:7-alpine

volumes:
  postgres_data:
```

配合 Xec 使用：

```javascript
#!/usr/bin/env xec
// .xec/scripts/docker-dev.js

import { $ } from '@xec-sh/core';

const compose = $.docker().compose('docker-compose.xec.yaml').withProject('myapp-dev');

// Start development environment
await compose.up();

// Follow logs
await compose.logs('app', true);
```

### 第 5 步：热重载与文件监听 {#step-5-hot-reload-and-file-watching}

使用 CLI 的文件监听器在源码变更时自动运行命令、任务或脚本。本地监听器支持防抖以及显式轮询模式。

```bash
xec watch local src tests --pattern '*.ts' --command 'npm run check' --debounce 1000 --initial
```

在原生变更通知不可靠的文件系统上，请选择轮询模式：

```bash
xec watch local src tests --pattern '*.ts' --command 'npm run check' --poll --interval 1000
```

请让检查命令自行负责其构建与测试依赖。对于具名任务，请配合项目的 Xec 任务声明使用 `--task check`。

## 最佳实践 {#best-practices}

1. **对环境配置进行版本控制**
   - 始终提交 `.xec/config.yaml`
   - 使用 `.env.example` 模板
   - 记录特定环境的前置要求

2. **隔离依赖**
   - 使用容器运行各类服务
   - 避免全局安装
   - 显式固定版本号

3. **一切自动化**
   - 单命令完成初始化
   - 自动化健康检查
   - 编写自文档化的脚本

4. **环境一致性**
   - 与生产环境版本保持一致
   - 使用相同的配置结构
   - 使用贴近生产的数据进行测试

5. **快速反馈循环**
   - 代码变更即触发热重载
   - 自动运行测试
   - 即时错误通知

## 常见陷阱 {#common-pitfalls}

1. **硬编码路径**
   - ❌ `/Users/john/projects/myapp`
   - ✅ 使用相对路径或 `${XEC_PROJECT_ROOT}`

2. **缺少健康检查**
   - ❌ 假定服务启动后立即就绪
   - ✅ 始终等待服务进入健康状态

3. **未提交环境模板文件**
   - ❌ 忘记更新 `.env.example`
   - ✅ 使用 git 钩子检查文件是否同步更新

4. **资源冲突**
   - ❌ 未检查端口可用性就使用固定端口
   - ✅ 使用动态端口或在绑定前进行检查

## 故障排查 {#troubleshooting}

### 问题：端口已被占用 {#issue-port-already-in-use}
```bash
# Find process using port
lsof -i :3000

# Kill process or use different port
xec config set ports.app 3001
```

### 问题：容器权限问题 {#issue-container-permissions}
```yaml
# Fix volume permissions
services:
  app:
    user: "${UID}:${GID}"
    volumes:
      - .:/app:delegated
```

### 问题：文件同步缓慢 {#issue-slow-file-syncing}
```yaml
# Optimize Docker volume performance
volumes:
  - .:/app:cached  # For read-heavy workloads
  - ./src:/app/src:delegated  # For write-heavy workloads
```

### 问题：环境变量未加载 {#issue-environment-variables-not-loading}
```javascript
// Check environment loading
await $`xec run env:check`;

// Debug specific variable
console.log(process.env.MY_VAR);
```

## 相关指南 {#related-guides}

- [调试](./debugging.md) - 调试 Xec 脚本
- [容器编排](../infrastructure/container-orchestration.md) - 高级 Docker 工作流
