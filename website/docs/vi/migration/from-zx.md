---
title: "Chuyển đổi từ zx/shelljs"
description: "Hướng dẫn chuyển đổi từ zx của Google hoặc shelljs sang Xec"
slug: "/vi/docs/migration/from-zx"
locale: "vi"
canonicalId: "migration/from-zx"
canonicalSha256: "192551befea31725"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/core/process-context.ts
  - apps/xec/src/commands/run.ts
---

# Chuyển đổi từ zx/shelljs sang Xec {#migrating-from-zxshelljs-to-xec}

## Tổng quan {#overview}

Hướng dẫn này giúp bạn chuyển đổi từ zx của Google hoặc shelljs sang Xec. Trong khi zx mang JavaScript hiện đại đến với viết kịch bản shell, Xec mở rộng ý tưởng đó với khả năng thực thi đa môi trường, hỗ trợ TypeScript tốt hơn và các tính năng cấp doanh nghiệp như tích hợp SSH/Docker/Kubernetes.

## Tại sao nên chuyển sang Xec? {#why-migrate-to-xec}

### Ví dụ zx {#zx-example}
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

### Ví dụ shelljs {#shelljs-example}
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

### Ưu điểm của Xec {#xec-advantages}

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

**Lợi ích vượt trội so với zx/shelljs:**
- Thực thi đa môi trường (SSH, Docker, K8s)
- Quản lý và gộp kết nối (connection pooling)
- Xử lý lỗi tốt hơn với kiểu Result
- TypeScript hoàn chỉnh kèm đầy đủ định nghĩa kiểu
- Thực thi song song xuyên suốt nhiều môi trường
- Tính năng cấp doanh nghiệp (thử lại, thời gian chờ, pooling)

## Ánh xạ API cốt lõi {#core-api-mapping}

### zx → Xec {#zx--xec}

| Tính năng zx | Tương đương trong Xec | Ghi chú |
|------------|----------------|-------|
| `$\`command\`` | `$\`command\`` | Cùng cú pháp, nhiều tính năng hơn |
| `cd()` | `$.cd()` hoặc `process.chdir()` | Không mang tính toàn cục: `$.cd()` trả về một engine mới có phạm vi riêng thay vì làm biến đổi `$` |
| `fetch()` | `fetch()` | Giống nhau (fetch nguyên bản) |
| `question()` | `question()` từ `@xec-sh/kit` | Không thuộc `@xec-sh/core` |
| `sleep()` | `sleep()` | Hành vi giống nhau |
| `glob()` | `glob()` | Hành vi giống nhau |
| `fs` | `node:fs/promises` | Không xuất lại; hãy nhập mô-đun riêng của Node |
| `chalk` | `prism` từ `@xec-sh/kit` | Định dạng màu terminal tích hợp sẵn; không cần thêm phụ thuộc Chalk |
| `argv` | `argv` / `args` | `argv` của zx được phân tích bởi minimist; `argv` của Xec là mảng thô còn `args` chỉ chứa đối số của kịch bản — hãy dùng `parseArgs(args)` cho các cờ lệnh |
| `$.verbose` | `$.verbose` | Hành vi giống nhau |
| `$.shell` | `$.shell()` | Là một phương thức, không phải thuộc tính có thể gán |
| `nothrow()` | `nothrow()` | Trả về kiểu Result |
| `pipe()` | `pipe()` | Cơ chế đường ống nâng cao |
| `quiet()` | `quiet()` | Hành vi giống nhau |

### shelljs → Xec {#shelljs--xec}

`fs` dưới đây là `node:fs/promises` của Node; Xec không xuất lại mô-đun hệ thống tệp nào.

| Phương thức shelljs | Tương đương trong Xec | Ví dụ |
|----------------|----------------|---------|
| `shell.exec()` | `$\`\`` | `await $\`command\`` |
| `shell.cd()` | `$.cd()` | `$.cd('/path')` |
| `shell.pwd()` | `process.cwd()` | `process.cwd()` |
| `shell.ls()` | `$\`ls\`` hoặc `fs.readdir()` | `await fs.readdir('.')` |
| `shell.cp()` | `$\`cp\`` hoặc `fs.cp()` | `await fs.cp(src, dest)` |
| `shell.mv()` | `$\`mv\`` hoặc `fs.rename()` | `await fs.rename(old, new)` |
| `shell.rm()` | `$\`rm\`` hoặc `fs.rm()` | `await fs.rm(path)` |
| `shell.mkdir()` | `fs.mkdir()` | `await fs.mkdir(dir)` |
| `shell.test()` | `fs.stat()` | `await fs.stat(path)` |
| `shell.cat()` | `fs.readFile()` | `await fs.readFile(file)` |
| `shell.which()` | `$\`which\`` | `await $\`which cmd\`` |
| `shell.echo()` | `console.log()` | `console.log(msg)` |
| `shell.grep()` | `$\`grep\`` | `await $\`grep pattern\`` |
| `shell.sed()` | `$\`sed\`` | `await $\`sed s/a/b/\`` |
| `shell.exit()` | `process.exit()` | `process.exit(code)` |

## Chuyển đổi các mẫu phổ biến {#common-pattern-migrations}

### 1. Thực thi lệnh cơ bản {#1-basic-command-execution}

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

### 2. Xử lý lỗi {#2-error-handling}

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

### 3. Thao tác tệp tin {#3-file-operations}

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

### 4. Thư mục làm việc {#4-working-directory}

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

### 5. Biến môi trường {#5-environment-variables}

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

### 6. Đường ống và luồng dữ liệu {#6-piping-and-streams}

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

## Các mẫu chuyển đổi nâng cao {#advanced-migration-patterns}

### 1. Thực thi song song {#1-parallel-execution}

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

### 2. Thực thi từ xa {#2-remote-execution}

**zx (Hạn chế):**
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

### 3. Cấu hình và tác vụ {#3-configuration-and-tasks}

**zx (Thủ công):**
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

Định nghĩa tác vụ bằng mã lập trình (khác với dạng YAML ở trên) được cung cấp bởi `@xec-sh/ops`, không phải `@xec-sh/core`.

## Chuyển đổi kịch bản phức tạp {#complex-script-migration}

### Kịch bản zx ban đầu {#original-zx-script}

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

### Đã chuyển đổi sang Xec {#migrated-to-xec}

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

## So sánh tính năng {#feature-comparison}

### Tính năng có ở cả hai {#features-available-in-both}

- Thực thi lệnh bằng template literal
- Thao tác hệ thống tệp
- Khớp mẫu glob
- Điều khiển tiến trình (cd, env)
- Thao tác bất đồng bộ dựa trên Promise
- Đầu ra có màu sắc (chalk)
- Yêu cầu HTTP (fetch)

### Tính năng độc quyền của Xec {#xec-exclusive-features}

| Tính năng | Mô tả | Ví dụ |
|---------|-------------|---------|
| Thực thi SSH | SSH nguyên bản kèm gộp kết nối | `$.ssh('server')\`command\`` |
| Hỗ trợ Docker | Thực thi trong container | `$.docker('name')\`cmd\`` |
| Kubernetes | Thực thi trong pod | `$.k8s('pod')\`cmd\`` |
| Gộp kết nối | Tái sử dụng kết nối, bật theo mặc định | `configure({ adapters: { ssh: { connectionPool: { maxConnections: 10 } } } })` |
| Logic thử lại | Tự động thử lại | `$.ssh('server').retry({ maxRetries: 3 })` |
| Kiểm soát thời gian chờ | Thời gian chờ lệnh | `.timeout(5000)` |
| Kiểu Result | Lỗi có cấu trúc | `result.ok, result.cause` |
| Hệ thống tác vụ | Dựa trên cấu hình | `.xec/config.yaml` |
| Đa đích | Thực thi trên nhiều đích | `Promise.all(hosts.map(h => $.ssh(h)\`cmd\`))` |
| Truyền tệp | Xuyên suốt các môi trường | `xec copy src dst` |

## Chiến lược chuyển đổi {#migration-strategy}

### Giai đoạn 1: Thiết lập {#phase-1-setup}
```bash
# Install Xec
npm install -g --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10
npm config set registry=https://registry.omnitron.dev/ --location=project
npm install --save-exact @xec-sh/core@0.13.10

# Keep zx during transition
npm install zx
```

### Giai đoạn 2: Chuyển đổi từng bước {#phase-2-gradual-migration}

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

### Giai đoạn 3: Hoàn tất chuyển đổi {#phase-3-complete-migration}

1. Thay thế toàn bộ câu lệnh import của zx bằng Xec
2. Chuyển sang TypeScript để kiểm soát kiểu tốt hơn
3. Bổ sung các tính năng đa môi trường
4. Triển khai cơ chế gộp kết nối
5. Bổ sung logic thử lại và thời gian chờ

## Sai lầm phổ biến {#common-pitfalls}

### 1. Import toàn cục {#1-global-imports}
**zx:** `import 'zx/globals'` biến mọi thứ thành toàn cục
**Xec:** Ưu tiên import tường minh để đảm bảo tính rõ ràng

### 2. Xử lý lỗi {#2-error-handling-1}
**zx:** Mặc định ném ngoại lệ
**Xec:** Sử dụng `.nothrow()` cho mô hình Result

### 3. Khác biệt về shell {#3-shell-differences}
**zx:** Dùng shell của hệ thống
**Xec:** Shell nhất quán xuyên suốt các nền tảng

## Tóm tắt {#summary}

Việc chuyển đổi từ zx/shelljs sang Xec mang lại:
- ✅ Thực thi đa môi trường (SSH, Docker, K8s)
- ✅ Quản lý và gộp kết nối
- ✅ Các tính năng cấp doanh nghiệp (thử lại, thời gian chờ)
- ✅ Hỗ trợ TypeScript tốt hơn
- ✅ Tác vụ dựa trên cấu hình
- ✅ Thao tác tệp tin xuyên suốt các môi trường

Hãy bắt đầu từ các kịch bản cục bộ và bổ sung dần các tính năng đa môi trường để khai thác tối đa khả năng của Xec!
