---
sidebar_position: 2
title: "ローカル開発環境"
description: "Xec を使用したローカル開発環境のセットアップと管理"
slug: "/ja/docs/guides/development/dev-environments"
locale: "ja"
canonicalId: "guides/development/dev-environments"
canonicalSha256: "90db1e9e3f825d20"
---

# ローカル開発環境 {#local-development-environments}

## 課題 {#problem}

開発チームには、本番環境と一致する一貫性があり再現可能なローカル環境が必要です。手動でのセットアップは「自分のマシンでは動く」問題や設定のドリフトを引き起こし、新しい開発者のオンボーディングに無駄な時間を費やす原因となります。

## 前提条件 {#prerequisites}

- Xec CLI がインストールされていること（`npm install -g --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10`）
- Docker がインストールされていること（コンテナベースの環境向け）
- Xec 設定の基本的な理解

## 解決策 {#solution}

### ステップ 1: 開発環境を初期化する {#step-1-initialize-your-development-environment}

開発環境を定義するために `.xec/config.yaml` ファイルを作成します:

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

### ステップ 2: 環境固有のスクリプトを作成する {#step-2-create-environment-specific-scripts}

`.xec/scripts/dev-setup.js` に開発用スクリプトを作成します:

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

### ステップ 3: 複数環境を管理する {#step-3-manage-multiple-environments}

さまざまな開発シナリオ向けにプロファイルを作成します:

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

### ステップ 4: コンテナベースの開発 {#step-4-container-based-development}

完全にコンテナ化された開発環境向け:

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

Xec で使用します:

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

### ステップ 5: ホットリロードとファイル監視 {#step-5-hot-reload-and-file-watching}

ソースが変更されたときにコマンド、タスク、またはスクリプトを実行するには、CLI のウォッチャーを使用します。ローカルウォッチャーはデバウンスと明示的なポーリングモードをサポートしています。

```bash
xec watch local src tests --pattern '*.ts' --command 'npm run check' --debounce 1000 --initial
```

ネイティブの変更通知が信頼できないファイルシステムでは、ポーリングを選択してください。

```bash
xec watch local src tests --pattern '*.ts' --command 'npm run check' --poll --interval 1000
```

チェックコマンドが自身のビルドおよびテスト依存関係を担うようにしてください。名前付きタスクの場合は、プロジェクトの Xec タスク宣言とともに `--task check` を使用します。

## ベストプラクティス {#best-practices}

1. **環境をバージョン管理する**
   - 常に `.xec/config.yaml` をコミットする
   - `.env.example` テンプレートを使用する
   - 環境固有の要件を文書化する

2. **依存関係を分離する**
   - サービスにはコンテナを使用する
   - グローバルインストールを避ける
   - バージョンを明示的にピン留めする

3. **すべてを自動化する**
   - ワンコマンドでのセットアップ
   - 自動化されたヘルスチェック
   - 自己文書化されたスクリプト

4. **環境の同等性（Environment Parity）**
   - 本番環境のバージョンに合わせる
   - 同じ設定構造を使用する
   - 本番環境に近いデータでテストする

5. **高速なフィードバックループ**
   - コード変更時のホットリロード
   - 自動テスト実行
   - 即時のエラー通知

## よくある落とし穴 {#common-pitfalls}

1. **ハードコードされたパス**
   - ❌ `/Users/john/projects/myapp`
   - ✅ 相対パスまたは `${XEC_PROJECT_ROOT}` を使用する

2. **ヘルスチェックの欠如**
   - ❌ サービスが即座に準備完了になると仮定する
   - ✅ 常にサービスが正常になるまで待機する

3. **コミットされていない環境ファイル**
   - ❌ `.env.example` の更新を忘れる
   - ✅ Git フックを使用して更新漏れをチェックする

4. **リソースの競合**
   - ❌ 空き状況を確認せずに固定ポートを使用する
   - ✅ 動的ポートを使用するか、バインド前に確認する

## トラブルシューティング {#troubleshooting}

### 問題: ポートがすでに使用中 {#issue-port-already-in-use}
```bash
# Find process using port
lsof -i :3000

# Kill process or use different port
xec config set ports.app 3001
```

### 問題: コンテナの権限 {#issue-container-permissions}
```yaml
# Fix volume permissions
services:
  app:
    user: "${UID}:${GID}"
    volumes:
      - .:/app:delegated
```

### 問題: ファイル同期が遅い {#issue-slow-file-syncing}
```yaml
# Optimize Docker volume performance
volumes:
  - .:/app:cached  # For read-heavy workloads
  - ./src:/app/src:delegated  # For write-heavy workloads
```

### 問題: 環境変数が読み込まれない {#issue-environment-variables-not-loading}
```javascript
// Check environment loading
await $`xec run env:check`;

// Debug specific variable
console.log(process.env.MY_VAR);
```

## 関連ガイド {#related-guides}

- [デバッグ](./debugging.md) - Xec スクリプトのデバッグ
- [コンテナオーケストレーション](../infrastructure/container-orchestration.md) - 高度な Docker ワークフロー
