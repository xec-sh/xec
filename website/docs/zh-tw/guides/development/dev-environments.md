---
sidebar_position: 2
title: "本機開發環境"
description: "使用 Xec 設定並管理本機開發環境"
slug: "/zh-tw/docs/guides/development/dev-environments"
locale: "zh-tw"
canonicalId: "guides/development/dev-environments"
canonicalSha256: "90db1e9e3f825d20"
---

# 本機開發環境 {#local-development-environments}

## 問題 {#problem}

開發團隊需要一致、可重現且與正式環境相符的本機環境。手動設定容易導致「在我機器上可以正常運作」的問題、組態偏移（configuration drift），並在新進開發人員入職設定上浪費時間。

## 先決條件 {#prerequisites}

- 已安裝 Xec CLI（`npm install -g --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10`）
- 已安裝 Docker（用於容器化環境）
- 具備 Xec 組態的基礎知識

## 解決方案 {#solution}

### 步驟 1：初始化您的開發環境 {#step-1-initialize-your-development-environment}

建立 `.xec/config.yaml` 檔案來定義您的開發環境：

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

### 步驟 2：建立環境專屬腳本 {#step-2-create-environment-specific-scripts}

在 `.xec/scripts/dev-setup.js` 中建立開發腳本：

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

### 步驟 3：管理多個環境 {#step-3-manage-multiple-environments}

為不同的開發情境建立設定檔：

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

### 步驟 4：容器化開發 {#step-4-container-based-development}

針對完全容器化的開發環境：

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

搭配 Xec 使用：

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

### 步驟 5：熱重載與檔案監控 {#step-5-hot-reload-and-file-watching}

使用 CLI 的監控器（watcher），在原始碼變更時執行命令、任務或腳本。本機監控器支援防抖動（debouncing）與明確的輪詢（polling）模式。

```bash
xec watch local src tests --pattern '*.ts' --command 'npm run check' --debounce 1000 --initial
```

在原生變更通知不可靠的檔案系統上，請選用輪詢模式。

```bash
xec watch local src tests --pattern '*.ts' --command 'npm run check' --poll --interval 1000
```

請讓檢查命令自行負責其建置與測試相依性。若要執行具名任務，請使用 `--task check` 搭配專案的 Xec 任務宣告。

## 最佳實務 {#best-practices}

1. **將環境納入版本控制**
   - 務必提交 `.xec/config.yaml`
   - 使用 `.env.example` 範本
   - 記錄環境專屬需求

2. **隔離相依套件**
   - 使用容器運行服務
   - 避免全域安裝
   - 明確釘選版本

3. **將所有流程自動化**
   - 單一命令即可完成環境設定
   - 自動化健康檢查
   - 具備自我說明能力的腳本

4. **環境一致性**
   - 對齊正式環境版本
   - 使用相同的組態結構
   - 使用接近正式環境的資料進行測試

5. **快速回饋迴圈**
   - 程式碼變更時觸發熱重載
   - 自動執行測試
   - 即時錯誤通知

## 常見陷阱 {#common-pitfalls}

1. **寫死路徑**
   - ❌ `/Users/john/projects/myapp`
   - ✅ 使用相對路徑或 `${XEC_PROJECT_ROOT}`

2. **缺少健康檢查**
   - ❌ 假設服務會立即就緒
   - ✅ 務必等待服務進入健康狀態

3. **未提交環境檔案範本**
   - ❌ 忘記更新 `.env.example`
   - ✅ 使用 git hooks 檢查是否有待更新項目

4. **資源衝突**
   - ❌ 未檢查可用性就使用固定連接埠
   - ✅ 使用動態連接埠或在繫結前先檢查

## 疑難排解 {#troubleshooting}

### 問題：連接埠已被使用 {#issue-port-already-in-use}
```bash
# Find process using port
lsof -i :3000

# Kill process or use different port
xec config set ports.app 3001
```

### 問題：容器權限問題 {#issue-container-permissions}
```yaml
# Fix volume permissions
services:
  app:
    user: "${UID}:${GID}"
    volumes:
      - .:/app:delegated
```

### 問題：檔案同步速度緩慢 {#issue-slow-file-syncing}
```yaml
# Optimize Docker volume performance
volumes:
  - .:/app:cached  # For read-heavy workloads
  - ./src:/app/src:delegated  # For write-heavy workloads
```

### 問題：環境變數未載入 {#issue-environment-variables-not-loading}
```javascript
// Check environment loading
await $`xec run env:check`;

// Debug specific variable
console.log(process.env.MY_VAR);
```

## 相關指南 {#related-guides}

- [偵錯](./debugging.md) - 偵錯 Xec 腳本
- [容器編排](../infrastructure/container-orchestration.md) - 進階 Docker 工作流程
