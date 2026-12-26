---
title: "zx/shelljs からの移行"
description: "Google の zx または shelljs から Xec へ移行するためのガイド"
slug: "/ja/docs/migration/from-zx"
locale: "ja"
canonicalId: "migration/from-zx"
canonicalSha256: "192551befea31725"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/core/process-context.ts
  - apps/xec/src/commands/run.ts
---

# zx/shelljs からの移行 {#migrating-from-zxshelljs-to-xec}

## 概要 {#overview}

このガイドでは、Google の zx または shelljs から Xec へ移行する方法を説明します。zx はシェルスクリプトにモダンな JavaScript をもたらしましたが、Xec はそのコンセプトを拡張し、マルチ環境での実行、より優れた TypeScript サポート、そして SSH/Docker/Kubernetes 統合などのエンタープライズ機能を提供します。

## Xec へ移行する理由 {#why-migrate-to-xec}

### zx の例 {#zx-example}
<!-- doc-check: skip — zx or ShellJS comparison uses its original runtime and dependencies, not Xec -->
```javascript
#!/usr/bin/env zx

import 'zx/globals';

$.verbose = false;

const branch = await $`git branch --show-current`;
const files = await glob('src/**/*.ts');

cd('/tmp');

await $`npm install`;

// Limited to local execution
await $`ssh user@server "cd /app && npm install"`;

// No built-in parallelization control
await Promise.all([
  $`npm run build`,
  $`npm run test`
]);
```

### shelljs の例 {#shelljs-example}
<!-- doc-check: skip — zx or ShellJS comparison uses its original runtime and dependencies, not Xec -->
```javascript
const shell = require('shelljs');

if (!shell.which('git')) {
  shell.echo('Git is required');
  shell.exit(1);
}

shell.cd('/tmp');
shell.rm('-rf', 'dist');

const result = shell.exec('npm install');
if (result.code !== 0) {
  shell.echo('Error: npm install failed');
  shell.exit(1);
}

// Synchronous by default, limited async support
shell.cp('-R', 'src/', 'dist/');
```

### Xec の利点 {#xec-advantages}

```typescript
// scripts/deploy.ts
import { $, glob, type ProcessPromise } from '@xec-sh/core';

// Multi-environment execution
await $`npm install`;                           // Local
await $.ssh('server')`npm install`;              // SSH
await $.docker('container')`npm install`;        // Docker
await $.k8s('pod')`npm install`;                 // Kubernetes

// Better TypeScript support with types
const result: ProcessPromise = $`git status`;
const files: string[] = await glob('**/*.ts');

// Advanced parallel execution
await $.parallel.all([
  $`npm run build`,
  $.ssh('server1')`npm test`,
  $.docker('container')`npm lint`
]);

// Enterprise features (SSH connections are pooled automatically)
await $.ssh('server')
  .retry({ maxRetries: 3 })`deploy.sh`;
```

**zx/shelljs と比較したメリット:**
- マルチ環境実行（SSH、Docker、K8s）
- コネクションプーリングと接続管理
- Result 型による優れたエラーハンドリング
- 完全な型定義を備えたフル TypeScript 対応
- 環境をまたいだ並列実行
- エンタープライズ機能（リトライ、タイムアウト、プーリング）

## コア API マッピング {#core-api-mapping}

### zx → Xec {#zx--xec}

| zx の機能 | Xec の同等機能 | 備考 |
|------------|----------------|------|
| `$\`command\`` | `$\`command\`` | 同じ構文でより多機能 |
| `cd()` | `$.cd()` または `process.chdir()` | グローバルではない：`$.cd()` は `$` を変更せず、新しいスコープ付きエンジンを返す |
| `fetch()` | `fetch()` | 同じ（ネイティブ fetch） |
| `question()` | `@xec-sh/kit` の `question()` | `@xec-sh/core` には含まれない |
| `sleep()` | `sleep()` | 同じ動作 |
| `glob()` | `glob()` | 同じ動作 |
| `fs` | `node:fs/promises` | 再エクスポートされないため、Node の標準モジュールをインポートする |
| `chalk` | `@xec-sh/kit` の `prism` | 組み込みのターミナルスタイリング。追加の Chalk 依存は不要 |
| `argv` | `argv` / `args` | zx の `argv` は minimist でパース済み。Xec の `argv` は生配列、`args` がスクリプト引数のみを保持するため、フラグには `parseArgs(args)` を使用 |
| `$.verbose` | `$.verbose` | 同じ動作 |
| `$.shell` | `$.shell()` | 代入可能なプロパティではなくメソッド |
| `nothrow()` | `nothrow()` | Result 型を返す |
| `pipe()` | `pipe()` | 拡張されたパイプ処理 |
| `quiet()` | `quiet()` | 同じ動作 |

### shelljs → Xec {#shelljs--xec}

以下の `fs` は Node 標準の `node:fs/promises` です。Xec はファイルシステムモジュールを再エクスポートしません。

| shelljs のメソッド | Xec の同等機能 | 例 |
|----------------|----------------|---------|
| `shell.exec()` | `$\`\`` | `await $\`command\`` |
| `shell.cd()` | `$.cd()` | `$.cd('/path')` |
| `shell.pwd()` | `process.cwd()` | `process.cwd()` |
| `shell.ls()` | `$\`ls\`` または `fs.readdir()` | `await fs.readdir('.')` |
| `shell.cp()` | `$\`cp\`` または `fs.cp()` | `await fs.cp(src, dest)` |
| `shell.mv()` | `$\`mv\`` または `fs.rename()` | `await fs.rename(old, new)` |
| `shell.rm()` | `$\`rm\`` または `fs.rm()` | `await fs.rm(path)` |
| `shell.mkdir()` | `fs.mkdir()` | `await fs.mkdir(dir)` |
| `shell.test()` | `fs.stat()` | `await fs.stat(path)` |
| `shell.cat()` | `fs.readFile()` | `await fs.readFile(file)` |
| `shell.which()` | `$\`which\`` | `await $\`which cmd\`` |
| `shell.echo()` | `console.log()` | `console.log(msg)` |
| `shell.grep()` | `$\`grep\`` | `await $\`grep pattern\`` |
| `shell.sed()` | `$\`sed\`` | `await $\`sed s/a/b/\`` |
| `shell.exit()` | `process.exit()` | `process.exit(code)` |

## 一般的なパターンの移行 {#common-pattern-migrations}

### 1. 基本的なコマンド実行 {#1-basic-command-execution}

**zx:**
<!-- doc-check: skip — zx or ShellJS comparison uses its original runtime and dependencies, not Xec -->
```javascript
#!/usr/bin/env zx

const branch = await $`git branch --show-current`;
console.log(`Current branch: ${branch}`);

const verbose = await $`ls -la`;

$.verbose = false;
const quiet = await $`npm install`;
```

**shelljs:**
<!-- doc-check: skip — zx or ShellJS comparison uses its original runtime and dependencies, not Xec -->
```javascript
const result = shell.exec('git branch --show-current', { silent: true });
if (result.code === 0) {
  console.log(`Current branch: ${result.stdout}`);
}

shell.exec('ls -la');

shell.exec('npm install', { silent: true });
```

**Xec:**
```typescript
import { $ } from '@xec-sh/core';

const branch = await $`git branch --show-current`.text();
console.log(`Current branch: ${branch}`);

const verbose = await $`ls -la`;

const quiet = await $`npm install`.quiet();

// Xec additions: multi-environment
const remoteBranch = await $.ssh('server')`git branch --show-current`;
const containerFiles = await $.docker('app')`ls -la`;
```

### 2. エラーハンドリング {#2-error-handling}

**zx:**
<!-- doc-check: skip — zx or ShellJS comparison uses its original runtime and dependencies, not Xec -->
```javascript
try {
  await $`exit 1`;
} catch (p) {
  console.log(`Exit code: ${p.exitCode}`);
  console.log(`Error: ${p.stderr}`);
}

// Or with nothrow
const result = await $`might-fail`.nothrow();
if (result.exitCode !== 0) {
  console.log('Command failed');
}
```

**shelljs:**
<!-- doc-check: skip — zx or ShellJS comparison uses its original runtime and dependencies, not Xec -->
```javascript
const result = shell.exec('exit 1');
if (result.code !== 0) {
  console.error('Command failed');
  console.error(result.stderr);
}

shell.config.fatal = true; // Exit on error
shell.exec('might-fail');
```

**Xec:**
```typescript
import { $ } from '@xec-sh/core';

// Try-catch style
try {
  await $`exit 1`;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  throw error;
}

// Result pattern (preferred)
const result = await $`might-fail`.nothrow();
if (!result.ok) {
  console.log('Command failed:', result.cause);
  // Access to structured error information
  console.log('Exit code:', result.exitCode);
  console.log('Stderr:', result.stderr);
}

// Multi-environment error handling
const results = await Promise.allSettled([
  $.ssh('server1')`deploy.sh`,
  $.ssh('server2')`deploy.sh`,
  $.ssh('server3')`deploy.sh`
]);

const failed = results.filter(r => r.status === 'rejected');
```

### 3. ファイル操作 {#3-file-operations}

**zx:**
<!-- doc-check: skip — zx or ShellJS comparison uses its original runtime and dependencies, not Xec -->
```javascript
import { fs } from 'zx';

const files = await fs.readdir('.');
await fs.writeFile('output.txt', 'content');
await fs.rm('temp', { recursive: true });

const configs = await glob('**/*.json');
```

**shelljs:**
<!-- doc-check: skip — zx or ShellJS comparison uses its original runtime and dependencies, not Xec -->
```javascript
shell.ls('-la', '.');
shell.echo('content').to('output.txt');
shell.rm('-rf', 'temp');

const configs = shell.ls('**/*.json');
```

**Xec:**
```typescript
import { glob } from '@xec-sh/core';
import * as fs from 'node:fs/promises';

const files = await fs.readdir('.');
await fs.writeFile('output.txt', 'content');
await fs.rm('temp', { recursive: true });

const configs = await glob('**/*.json');

// Xec additions: remote file operations
await $`xec copy local.txt server:/remote/`;
await $.ssh('server')`cat /remote/local.txt`;

// Docker file operations
await $.transfer.copy('local.txt', 'docker://container:/app/local.txt');
```

### 4. 作業ディレクトリ {#4-working-directory}

**zx:**
<!-- doc-check: skip — zx or ShellJS comparison uses its original runtime and dependencies, not Xec -->
```javascript
const cwd = process.cwd();
cd('/tmp');
await $`pwd`; // /tmp
cd(cwd);

within(async () => {
  cd('/tmp');
  await $`pwd`; // /tmp
});
await $`pwd`; // back to original
```

**shelljs:**
<!-- doc-check: skip — zx or ShellJS comparison uses its original runtime and dependencies, not Xec -->
```javascript
const cwd = shell.pwd();
shell.cd('/tmp');
shell.exec('pwd'); // /tmp
shell.cd(cwd);

shell.pushd('/tmp');
shell.exec('pwd'); // /tmp
shell.popd();
```

**Xec:**
```typescript
import { $, within } from '@xec-sh/core';

// $.cd() returns a new, scoped engine rather than mutating $ in place
const tmp = $.cd('/tmp');
await tmp`pwd`; // /tmp
await $`pwd`; // unaffected — the original $ never changed

// Scoped directory change
await within('/tmp', async () => {
  await $`pwd`; // /tmp
});
await $`pwd`; // back to original

// Remote directory context
await $.ssh('server')`cd /app && npm install`;
```

### 5. 環境変数 {#5-environment-variables}

**zx:**
<!-- doc-check: skip — zx or ShellJS comparison uses its original runtime and dependencies, not Xec -->
```javascript
process.env.NODE_ENV = 'production';
await $`echo $NODE_ENV`;

await $`NODE_ENV=production npm run build`;
```

**shelljs:**
<!-- doc-check: skip — zx or ShellJS comparison uses its original runtime and dependencies, not Xec -->
```javascript
shell.env.NODE_ENV = 'production';
shell.exec('echo $NODE_ENV');

shell.exec('NODE_ENV=production npm run build');
```

**Xec:**
```typescript
// Local environment
process.env.NODE_ENV = 'production';
await $`echo $NODE_ENV`;

// With env option
await $.env({ NODE_ENV: 'production' })`npm run build`;

// Remote environment
await $.ssh('server').env({ NODE_ENV: 'production' })`npm run build`;

// Docker environment
await $.docker('container')
  .env({ NODE_ENV: 'production' })`npm run build`;
```

### 6. パイプとストリーム {#6-piping-and-streams}

**zx:**
<!-- doc-check: skip — zx or ShellJS comparison uses its original runtime and dependencies, not Xec -->
```javascript
await $`cat file.txt | grep pattern | wc -l`;

const proc1 = $`echo "hello"`;
const proc2 = $`cat`;
await proc1.pipe(proc2);
```

**shelljs:**
<!-- doc-check: skip — zx or ShellJS comparison uses its original runtime and dependencies, not Xec -->
```javascript
shell.cat('file.txt').grep('pattern').exec('wc -l');

// Limited pipe support
shell.echo('hello').exec('cat', { silent: true });
```

**Xec:**
```typescript
// Shell pipe
await $`cat file.txt | grep pattern | wc -l`;

// Programmatic pipe
const proc1 = $`echo "hello"`;
const proc2 = $`cat`;
await proc1.pipe(proc2);

// Advanced streaming
for await (const line of $`tail -f /var/log/app.log`) {
  console.log(line);
}

// Remote streaming
for await (const line of $.ssh('server')`tail -f /var/log/app.log`) {
  console.log(line);
}
```

## 高度な移行パターン {#advanced-migration-patterns}

### 1. 並列実行 {#1-parallel-execution}

**zx:**
<!-- doc-check: skip — zx or ShellJS comparison uses its original runtime and dependencies, not Xec -->
```javascript
// Basic parallel
await Promise.all([
  $`npm run build`,
  $`npm run test`,
  $`npm run lint`
]);

// This example starts all promises at once
```

**Xec:**
```typescript
// Basic parallel
await Promise.all([
  $`npm run build`,
  $`npm run test`,
  $`npm run lint`
]);

// The callback creates each command only when its concurrency slot opens.
const servers = ['server1.example.com', 'server2.example.com'];
await $.parallel.map(servers,
  host => $.ssh({ host, username: 'deploy' })`node --version`,
  { maxConcurrency: 2 }
);
```

### 2. リモート実行 {#2-remote-execution}

**zx（限定的）:**
<!-- doc-check: skip — zx or ShellJS comparison uses its original runtime and dependencies, not Xec -->
```javascript
// Manual SSH commands
await $`ssh user@server "cd /app && npm install"`;
await $`scp local.txt user@server:/remote/`;

// This script invokes a separate OpenSSH process for each command
for (const server of servers) {
  await $`ssh ${server} "deploy.sh"`;
}
```

**Xec:**
```typescript
const servers = ['server1.example.com', 'server2.example.com'];
// Native SSH support
await $.ssh('server')`cd /app && npm install`;
await $`xec copy local.txt server:/remote/`;

// Connection pooling is on by default; tune it once, up front, if needed
import { configure } from '@xec-sh/core';
configure({ adapters: { ssh: { connectionPool: { maxConnections: 5 } } } });

await Promise.all(
  servers.map(server =>
    $.ssh(server)`deploy.sh`
  )
);

// Docker execution
await $.docker('container')`npm install`;

// Kubernetes execution
await $.k8s({ pod: 'pod-name', namespace: 'default' })`node --version`;
```

### 3. 設定とタスク {#3-configuration-and-tasks}

**zx（手動）:**
<!-- doc-check: skip — zx or ShellJS comparison uses its original runtime and dependencies, not Xec -->
```javascript
// No built-in task system
const tasks = {
  build: async () => await $`npm run build`,
  test: async () => await $`npm test`,
  deploy: async () => {
    await tasks.build();
    await tasks.test();
    await $`deploy.sh`;
  }
};

const task = args[0];
if (tasks[task]) {
  await tasks[task]();
}
```

**Xec:**
```yaml
# .xec/config.yaml
tasks:
  build:
    command: npm run build

  test:
    command: npm test

  deploy:
    needs: [build, test]
    steps:
      - name: Deploy to staging
        targets: staging
        command: deploy.sh
      - name: Deploy to production
        targets: production
        command: deploy.sh
        when: ${params.env} == 'prod'
```

上記の YAML 形式ではなくプログラムによるタスク定義を行う機能は、`@xec-sh/core` ではなく `@xec-sh/ops` によって提供されます。

## 複雑なスクリプトの移行 {#complex-script-migration}

### 元の zx スクリプト {#original-zx-script}

<!-- doc-check: skip — zx or ShellJS comparison uses its original runtime and dependencies, not Xec -->
```javascript
#!/usr/bin/env zx

import 'zx/globals';

$.verbose = true;

// Configuration
const servers = ['web1', 'web2', 'web3'];
const buildDir = 'dist';
const deployDir = '/var/www/app';

// Helper functions
async function checkServer(server) {
  try {
    await $`ssh ${server} "echo 'Server ${server} is accessible'"`;
    return true;
  } catch {
    console.error(chalk.red(`Server ${server} is not accessible`));
    return false;
  }
}

async function buildApp() {
  console.log(chalk.blue('Building application...'));

  await $`rm -rf ${buildDir}`;
  await $`npm run build`;

  const files = await glob(`${buildDir}/**/*`);
  console.log(chalk.green(`Built ${files.length} files`));
}

async function deployToServer(server) {
  console.log(chalk.yellow(`Deploying to ${server}...`));

  // Create backup
  await $`ssh ${server} "cp -r ${deployDir} ${deployDir}.backup"`;

  // Copy files
  await $`rsync -avz --delete ${buildDir}/ ${server}:${deployDir}/`;

  // Restart service
  await $`ssh ${server} "systemctl restart app"`;

  // Health check
  await sleep(2000);
  const response = await fetch(`http://${server}/health`);

  if (!response.ok) {
    console.error(chalk.red(`Health check failed for ${server}`));
    // Rollback
    await $`ssh ${server} "rm -rf ${deployDir} && mv ${deployDir}.backup ${deployDir}"`;
    await $`ssh ${server} "systemctl restart app"`;
    throw new Error(`Deployment failed for ${server}`);
  }

  console.log(chalk.green(`Successfully deployed to ${server}`));
}

// Main execution
async function main() {
  const start = Date.now();

  // Check all servers
  console.log(chalk.blue('Checking servers...'));
  const serverStatus = await Promise.all(
    servers.map(checkServer)
  );

  const availableServers = servers.filter((_, i) => serverStatus[i]);

  if (availableServers.length === 0) {
    console.error(chalk.red('No servers available'));
    process.exit(1);
  }

  // Build application
  await buildApp();

  // Deploy to servers
  console.log(chalk.blue('Starting deployment...'));

  const deployments = [];
  for (const server of availableServers) {
    deployments.push(deployToServer(server));
  }

  try {
    await Promise.all(deployments);
    console.log(chalk.green('Deployment completed successfully!'));
  } catch (error) {
    console.error(chalk.red('Deployment failed:'), error);
    process.exit(1);
  }

  const duration = (Date.now() - start) / 1000;
  console.log(chalk.cyan(`Total time: ${duration}s`));
}

await main();
```

### Xec への移行後 {#migrated-to-xec}

```typescript
// scripts/deploy.ts
import { $, glob, sleep } from '@xec-sh/core';
import { prism as chalk } from '@xec-sh/kit';
import * as fs from 'node:fs/promises';

// Type-safe configuration
interface DeployConfig {
  servers: string[];
  buildDir: string;
  deployDir: string;
  healthCheckUrl: string;
  rollbackOnFailure: boolean;
}

const config: DeployConfig = {
  servers: ['web1', 'web2', 'web3'],
  buildDir: 'dist',
  deployDir: '/var/www/app',
  healthCheckUrl: '/health',
  rollbackOnFailure: true
};

// Enhanced server check — SSH connections are pooled automatically
async function checkServer(server: string): Promise<boolean> {
  const result = await $.ssh(server)`echo "Server accessible"`
    .timeout(5000)
    .nothrow();

  if (!result.ok) {
    console.error(chalk.red(`Server ${server} is not accessible`));
    return false;
  }

  return true;
}

// Build with progress tracking
async function buildApp(): Promise<void> {
  await $.withSpinner('Building application...', async () => {
    await fs.rm(config.buildDir, { recursive: true, force: true });
    await $`npm run build`;

    const files = await glob(`${config.buildDir}/**/*`);
    console.log(chalk.green(`Built ${files.length} files`));
  });
}

// Deploy with enhanced error handling and rollback
async function deployToServer(server: string): Promise<void> {
  try {
    await $.withSpinner(`Deploying to ${server}...`, async () => {
      // Create backup with timestamp
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const backupDir = `${config.deployDir}.backup-${timestamp}`;

      await $.ssh(server)`cp -r ${config.deployDir} ${backupDir}`;

      // Copy files with progress
      await $`xec copy ${config.buildDir}/ ${server}:${config.deployDir}/`;

      // Graceful restart
      await $.ssh(server)`systemctl reload app || systemctl restart app`;

      // Health check, capped at 10s
      await sleep(2000);

      const healthCheck = await fetch(`http://${server}${config.healthCheckUrl}`, {
        signal: AbortSignal.timeout(10000)
      });

      if (!healthCheck.ok) {
        throw new Error(`Health check failed: ${healthCheck.status}`);
      }

      // Clean old backups (keep last 3)
      await $.ssh(server)`
        ls -dt ${config.deployDir}.backup-* |
        tail -n +4 |
        xargs rm -rf
      `.nothrow();
    });

    console.log(chalk.green(`Successfully deployed to ${server}`));
  } catch (error) {
    if (config.rollbackOnFailure) {
      console.log(chalk.yellow(`Rolling back ${server}...`));

      await $.ssh(server)`
        rm -rf ${config.deployDir} &&
        mv ${config.deployDir}.backup-* ${config.deployDir} &&
        systemctl restart app
      `;

      console.log(chalk.green(`Rolled back ${server}`));
    }

    throw error;
  }
}

// Main execution with enhanced features
async function main(): Promise<void> {
  const start = performance.now();

  // Parallel server checks — SSH connections are pooled automatically
  console.log(chalk.blue('Checking servers...'));

  const serverStatus = await Promise.all(
    config.servers.map(server => checkServer(server))
  );

  const availableServers = config.servers.filter((_, i) => serverStatus[i]);

  if (availableServers.length === 0) {
    throw new Error('No servers available');
  }

  console.log(chalk.green(`Available servers: ${availableServers.join(', ')}`));

  // Build application
  await buildApp();

  // Deploy with strategies
  console.log(chalk.blue('Starting deployment...'));

  const strategy = process.env.DEPLOY_STRATEGY || 'parallel';

  if (strategy === 'rolling') {
    // Rolling deployment
    for (const server of availableServers) {
      await deployToServer(server);
      await sleep(5000); // Wait between deployments
    }
  } else if (strategy === 'canary') {
    // Canary deployment
    await deployToServer(availableServers[0]);
    console.log(chalk.yellow('Canary deployment complete. Monitoring...'));
    await sleep(30000); // Monitor canary

    // Deploy to rest
    await Promise.all(
      availableServers.slice(1).map(deployToServer)
    );
  } else {
    // Parallel deployment (default)
    await Promise.all(
      availableServers.map(deployToServer)
    );
  }

  const duration = (performance.now() - start) / 1000;
  console.log(chalk.cyan(`✨ Deployment completed in ${duration.toFixed(2)}s`));

  // Close pooled SSH connections
  await $.dispose();
}

// Error handling and execution
await main().catch((error) => {
  console.error(chalk.red('Fatal error:'), error);
  process.exit(1);
});
```

## 機能比較 {#feature-comparison}

### 両方で利用可能な機能 {#features-available-in-both}

- テンプレートリテラルによるコマンド実行
- ファイルシステム操作
- glob パターンマッチング
- プロセス制御（cd、env）
- Promise ベースの非同期操作
- カラー出力（chalk / prism）
- HTTP リクエスト（fetch）

### Xec 独自の機能 {#xec-exclusive-features}

| 機能 | 説明 | 例 |
|---------|-------------|---------|
| SSH 実行 | プーリング付きのネイティブ SSH | `$.ssh('server')\`command\`` |
| Docker サポート | コンテナ内実行 | `$.docker('name')\`cmd\`` |
| Kubernetes | Pod 内実行 | `$.k8s('pod')\`cmd\`` |
| コネクションプーリング | 接続の再利用（デフォルトで有効） | `configure({ adapters: { ssh: { connectionPool: { maxConnections: 10 } } } })` |
| リトライロジック | 自動リトライ | `$.ssh('server').retry({ maxRetries: 3 })` |
| タイムアウト制御 | コマンドタイムアウト | `.timeout(5000)` |
| Result 型 | 構造化されたエラー | `result.ok, result.cause` |
| タスクシステム | 設定ベース | `.xec/config.yaml` |
| マルチターゲット | 複数ターゲットで実行 | `Promise.all(hosts.map(h => $.ssh(h)\`cmd\`))` |
| ファイル転送 | 環境間でのファイルコピー | `xec copy src dst` |

## 移行戦略 {#migration-strategy}

### フェーズ 1: セットアップ {#phase-1-setup}
```bash
# Install Xec
npm install -g --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10
npm config set registry=https://registry.omnitron.dev/ --location=project
npm install --save-exact @xec-sh/core@0.13.10

# Keep zx during transition
npm install zx
```

### フェーズ 2: 段階的な移行 {#phase-2-gradual-migration}

<!-- doc-check: skip — zx or ShellJS comparison uses its original runtime and dependencies, not Xec -->
```typescript
// hybrid-script.ts
import { $ as zx$ } from 'zx';
import { $ as xec$ } from '@xec-sh/core';

// Use zx for local operations
await zx$`npm install`;

// Use Xec for remote operations
await xec$.ssh('server')`npm install`;

// Gradually replace zx calls with Xec
```

### フェーズ 3: 完全な移行 {#phase-3-complete-migration}

1. すべての zx インポートを Xec に置き換える
2. より優れた型付けのために TypeScript へ変換する
3. マルチ環境機能を追加する
4. コネクションプーリングを実装する
5. リトライとタイムアウトのロジックを追加する

## よくある落とし穴 {#common-pitfalls}

### 1. グローバルインポート {#1-global-imports}
**zx:** `import 'zx/globals'` によりすべてがグローバルになる
**Xec:** 明確さのため明示的なインポートが推奨される

### 2. エラーハンドリング {#2-error-handling-1}
**zx:** デフォルトで例外をスローする
**Xec:** Result パターンを使う場合は `.nothrow()` を使用する

### 3. シェルの違い {#3-shell-differences}
**zx:** システムシェルを使用する
**Xec:** 一貫したクロスプラットフォームのシェルを提供する

## まとめ {#summary}

zx/shelljs から Xec へ移行することで、以下が得られます。
- ✅ マルチ環境実行（SSH、Docker、K8s）
- ✅ コネクションプーリングと接続管理
- ✅ エンタープライズ機能（リトライ、タイムアウト）
- ✅ より優れた TypeScript サポート
- ✅ 設定ベースのタスク
- ✅ 環境をまたいだファイル操作

まずはローカルスクリプトから始めて、段階的にマルチ環境機能を追加し、Xec の機能を最大限に活用してください。
