---
sidebar_position: 5
title: "ポータブルスクリプト"
description: "ランタイムとターゲットの要件を明示しながら $target 経由でコマンドをルーティングする"
slug: "/ja/docs/introduction/portable-scripts"
locale: "ja"
canonicalId: "introduction/portable-scripts"
canonicalSha256: "232b17e9f2a015b3"
---

# ポータブルスクリプト {#portable-scripts}

ポータブルな Xec スクリプトは、TypeScript によるオーケストレーションを CLI を実行しているマシン上に保ったまま、`$target` を通じてコマンドをルーティングします。同一の実行 API でローカル、SSH、Docker、および Kubernetes の各ターゲットへ到達できます。ただし、ポータビリティを実現するには、各ターゲット上で互換性のあるコマンド、パス、パーミッション、およびシェル構文が利用可能である必要があります。

## `$target` の概念 {#the-target-concept}

Xec の CLI コマンド（`xec run`、`xec on`、`xec in`）でスクリプトを実行すると、実行エンジンはスクリプトのコンテキストに 2 つのグローバル変数を注入します。1 つは現在のターゲットにバインドされた実行エンジンである `$target`（これを通じてコマンドを実行するとそのターゲット上で実行されます）、もう 1 つはそのターゲットを記述するプレーンオブジェクトである `$targetInfo` です。通常の `$` は、ターゲットにかかわらず常にローカルで実行されます。

### 仕組み {#how-it-works}

```javascript
// deploy.js - A universal deployment script
console.log(`Deploying to: ${$targetInfo.type}`);
console.log(`Target name: ${$targetInfo.name}`);

// This same code works everywhere — $target routes each
// command to whatever environment the script was launched against:
await $target`npm install`;
await $target`npm run build`;
await $target`pm2 restart app`;
```

このスクリプトはどの環境でも実行できます。

```bash
# Local execution
xec run deploy.js
# Output: Deploying to: local

# SSH execution
xec on prod-server deploy.js
# Output: Deploying to: ssh

# Docker execution
xec in my-container deploy.js
# Output: Deploying to: docker

# Kubernetes execution
xec in my-pod deploy.js
# Output: Deploying to: kubernetes
```

## 仕組みの核：自動コンテキスト注入 {#the-magic-automatic-context-injection}

CLI コマンドを使用してスクリプトを実行すると、Xec は以下を行います。

1. **ターゲットに基づいた実行コンテキストを作成する**
2. **スクリプトに `$target` と `$targetInfo` をグローバルに注入する**
3. **適切なアダプター経由で `$target` コマンドをルーティングする**
4. **環境間で一貫した動作を維持する**

### 例：ユニバーサルヘルスチェック {#example-universal-health-check}

```javascript
// health-check.js
const checks = {
  local: async () => {
    const disk = await $target`df -h /`.text();
    const memory = await $target`free -m`.text();
    return { disk, memory };
  },
  
  ssh: async () => {
    const uptime = await $target`uptime`.text();
    const connections = await $target`ss -tun | wc -l`.text();
    return { uptime, connections };
  },
  
  docker: async () => {
    const processes = await $target`ps aux`.text();
    const network = await $target`netstat -an`.text();
    return { processes, network };
  },
  
  kubernetes: async () => {
    const pods = await $target`cat /etc/hostname`.text();
    const memory = await $target`cat /sys/fs/cgroup/memory.max`.text();
    return { pods, memory };
  }
};

// Run environment-specific checks
const results = await checks[$targetInfo.type]();
console.log(`Health check for ${$targetInfo.name}:`, results);
```

## `$targetInfo` のプロパティ {#targetinfo-properties}

`$target` 自体は実行エンジンであり、テンプレートリテラルで呼び出します。メタデータは `$targetInfo` に格納されています。

```typescript
interface TargetInfo {
  type: 'local' | 'ssh' | 'docker' | 'kubernetes';
  name?: string;       // Target name from config
  host?: string;       // SSH targets
  container?: string;  // Docker targets
  pod?: string;        // Kubernetes targets
  namespace?: string;  // Kubernetes targets
  config: any;         // Full resolved target configuration
}
```

### ターゲット情報へのアクセス {#accessing-target-information}

```javascript
// script.js
console.log('Execution context:');
console.log(`  Type: ${$targetInfo.type}`);
console.log(`  Name: ${$targetInfo.name}`);

if ($targetInfo.type === 'ssh') {
  console.log(`  Host: ${$targetInfo.host}`);
} else if ($targetInfo.type === 'docker') {
  console.log(`  Container: ${$targetInfo.container}`);
} else if ($targetInfo.type === 'kubernetes') {
  console.log(`  Pod: ${$targetInfo.pod}`);
  console.log(`  Namespace: ${$targetInfo.namespace}`);
}
```

## 実践的なユースケース {#real-world-use-cases}

### 1. ユニバーサルビルドスクリプト {#1-universal-build-script}

```javascript
// build.js
console.log(`Building on ${$targetInfo.type} environment`);

// Clean previous build
await $target`rm -rf dist`;

// Install dependencies
await $target`npm ci`;

// Run build
await $target`npm run build`;

// Run tests
const testResult = await $target`npm test`.nothrow();
if (!testResult.ok) {
  console.error('Tests failed!');
  process.exit(1);
}

// Deploy if tests pass
if ($targetInfo.type === 'ssh' && $targetInfo.name.includes('prod')) {
  await $target`pm2 restart app`;
  console.log('Production deployment complete');
} else {
  console.log('Build complete (no deployment for this target)');
}
```

### 2. マルチ環境データベースバックアップ {#2-multi-environment-database-backup}

```javascript
// backup.js — pg_dump connects over the network, so the commands
// themselves run locally; the target only selects the connection string.
const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const backupFile = `backup-${$targetInfo.name}-${timestamp}.sql`;

// Environment-specific connection strings
/** @type {Record<string, string>} */
const connections = {
  local: 'postgresql://localhost/myapp',
  'hosts.staging': 'postgresql://staging-db/myapp',
  'hosts.production': 'postgresql://prod-db/myapp',
  'containers.postgres': 'postgresql://postgres/myapp'
};

const connStr = connections[$targetInfo.name];
if (!connStr) throw new Error(`No database configured for target ${$targetInfo.name}`);

// Perform backup
await $`pg_dump ${connStr} > ${backupFile}`;
console.log(`Backup created: ${backupFile}`);

// Upload to S3 (works from any environment)
await $`aws s3 cp ${backupFile} s3://my-backups/${backupFile}`;
console.log(`Backup uploaded to S3`);

// Clean local file
await $`rm ${backupFile}`;
```

### 3. サービス管理 {#3-service-management}

```javascript
// service-status.js — these are read-only commands installed on each target.
// Container lifecycle belongs to its controller, not to a command inside it.
/** @type {Record<import('@xec-sh/loader').TargetInfo['type'], string>} */
const statusCommands = {
  local: 'npm run status',
  ssh: 'systemctl status myapp',
  docker: 'supervisorctl status app',
  kubernetes: 'npm run status'
};

console.log(`Checking ${$targetInfo.name}`);
// The fixed, trusted command is a complete shell string.
const output = await $target.exec(statusCommands[$targetInfo.type]).text();
console.log(output);
```

## 高度なパターン {#advanced-patterns}

### ターゲットに基づく条件分岐ロジック {#conditional-logic-based-on-target}

```javascript
// deploy.js
// Skip certain steps based on environment
if ($targetInfo.type !== 'local') {
  await $target`git pull origin main`;
}

// Use different package managers
const installer = $targetInfo.type === 'docker' ? 'pnpm' : 'npm';
await $target`${installer} install`;

// Environment-specific optimizations
if ($targetInfo.type === 'kubernetes') {
  // Inspect the cluster from the local machine — kubectl runs here
  await $`kubectl get pods -n ${$targetInfo.namespace}`;
} else if ($targetInfo.type === 'ssh') {
  // On SSH, check system resources
  await $target`free -m && df -h`;
}
```

### ターゲットを意識したロギング {#target-aware-logging}

```javascript
// logger.js
class TargetAwareLogger {
  /** @param {string} message */
  async log(message) {
    const prefix = `[${$targetInfo.type}:${$targetInfo.name}]`;
    console.log(`${prefix} ${message}`);
    
    // Also log to environment-specific location on the target
    if ($targetInfo.type === 'ssh') {
      await $target`printf "%s\\n" ${`${prefix} ${message}`} >> /var/log/app.log`;
    } else if ($targetInfo.type === 'docker') {
      await $target`printf "%s\\n" ${`${prefix} ${message}`} >> /app/logs/app.log`;
    }
  }
}

const logger = new TargetAwareLogger();
await logger.log('Application started');
```

## ベストプラクティス {#best-practices}

### 1. ポータビリティを意識した設計 {#1-design-for-portability}

```javascript
// Good: Works everywhere
await $target`npm test`;

// Avoid: Environment-specific paths
await $target`/usr/local/bin/npm test`;  // May not exist everywhere
```

### 2. ターゲット間の違いを適切に処理する {#2-handle-target-variations-gracefully}

```javascript
// Good: Defensive programming
const logPath = {
  local: './logs',
  ssh: '/var/log/app',
  docker: '/app/logs',
  kubernetes: '/var/log/pods'
}[$targetInfo.type] || './logs';

await $target`mkdir -p ${logPath}`;
```

### 3. 設定にターゲット情報を使用する {#3-use-target-information-for-configuration}

```javascript
// Good: Target-aware configuration
const config = {
  apiUrl: $targetInfo.name.includes('prod') 
    ? 'https://api.production.com'
    : 'https://api.staging.com',
  logLevel: $targetInfo.type === 'local' ? 'debug' : 'info',
  workers: $targetInfo.type === 'kubernetes' ? 1 : 4  // K8s handles scaling
};
```

### 4. デバッグにターゲットを活用する {#4-leverage-target-for-debugging}

```javascript
// Good: Enhanced debugging in development
if ($targetInfo.type === 'local' || $targetInfo.name.includes('dev')) {
  console.log('Debug: Current environment:', $targetInfo);
  console.log('Debug: Environment variables:', process.env);
}
```

## ポータブルスクリプトのテスト {#testing-portable-scripts}

### ローカルテスト {#local-testing}

```bash
# Test locally first — under `xec run` the script gets a local-bound
# $target, so target-aware code paths are exercised with type 'local'
xec run my-script.js
```

### マルチ環境テスト {#multi-environment-testing}

```javascript
// test-portable.js
const environments = ['local', 'hosts.staging', 'containers.test'];

for (const env of environments) {
  console.log(`Testing on ${env}...`);
  const result = await $`xec on ${env} ./my-script.js`.nothrow();
  
  if (result.ok) {
    console.log(`✓ ${env} passed`);
  } else {
    console.log(`✗ ${env} failed:`, result.stderr);
  }
}
```

## 従来のアプローチとの比較 {#comparison-with-traditional-approaches}

### 従来：環境固有のスクリプト {#traditional-environment-specific-scripts}

```bash
# Different scripts for different environments
deploy-local.sh
deploy-ssh.sh
deploy-docker.sh
deploy-k8s.sh
```

### Xec：1 つのポータブルスクリプト {#xec-one-portable-script}

```javascript
// deploy.js - Works everywhere
await $target`npm install`;
await $target`npm run build`;
await $target`npm run deploy:${$targetInfo.type}`;
```

## 設定との統合 {#integration-with-configuration}

`$target` と Xec の設定システムを組み合わせます。

```yaml
# .xec/config.yaml
targets:
  hosts:
    prod:
      type: ssh
      host: prod.example.com
      env:
        NODE_ENV: production
        API_KEY: ${secrets.prod_api_key}
```

```javascript
// script.js
// Access both $target and config
console.log(`Running on ${$targetInfo.name}`);
console.log(`API Key: ${process.env.API_KEY}`);
```

## まとめ {#summary}

`$target` の概念により、以下のメリットが得られます。

- **Write Once, Run Anywhere**: 同じスクリプトがすべての環境で動作
- **環境認識**: 実行コンテキストに応じてスクリプトを適応可能
- **メンテナンスの簡素化**: 複数のスクリプトではなく 1 つのスクリプトで管理
- **一貫した動作**: 異なる環境でも同じコマンドを実行
- **強力な抽象化**: 環境の詳細ではなくロジックに集中

これにより、Xec は以下の用途に最適です。
- DevOps 自動化
- マルチ環境デプロイ
- クロスプラットフォームテスト
- インフラ管理
- ユニバーサルツール開発

## 次のステップ {#next-steps}

- [コアコンセプト](./core-concepts.md) - Xec のアーキテクチャを理解する
- [設定](../configuration/overview.md) - ターゲットを設定する
- [CLI コマンド](../commands/overview.md) - ポータブルな実行に CLI を使用する
- [スクリプティングガイド](../scripting/basics/first-script.md) - 高度なスクリプトを書く
