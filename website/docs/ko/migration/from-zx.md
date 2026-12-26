---
title: "zx/shelljs에서 마이그레이션"
description: "Google의 zx 또는 shelljs에서 Xec로 마이그레이션하기 위한 가이드"
slug: "/ko/docs/migration/from-zx"
locale: "ko"
canonicalId: "migration/from-zx"
canonicalSha256: "192551befea31725"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/core/process-context.ts
  - apps/xec/src/commands/run.ts
---

# zx/shelljs에서 마이그레이션 {#migrating-from-zxshelljs-to-xec}

## 개요 {#overview}

이 가이드는 Google의 zx 또는 shelljs에서 Xec로 마이그레이션하는 데 도움을 줍니다. zx가 셸 스크립팅에 현대적인 JavaScript를 도입했다면, Xec는 다중 환경 실행, 더 나은 TypeScript 지원, 그리고 SSH/Docker/Kubernetes 통합과 같은 엔터프라이즈 기능으로 이 개념을 확장합니다.

## 왜 Xec로 마이그레이션해야 할까요? {#why-migrate-to-xec}

### zx 예제 {#zx-example}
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

### shelljs 예제 {#shelljs-example}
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

### Xec의 장점 {#xec-advantages}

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

**zx/shelljs 대비 장점:**
- 다중 환경 실행 (SSH, Docker, K8s)
- 연결 풀링 및 관리
- Result 타입을 활용한 더 나은 오류 처리
- 완전한 타입 정의를 갖춘 완벽한 TypeScript 지원
- 여러 환경에 걸친 병렬 실행
- 엔터프라이즈 기능 (재시도, 타임아웃, 풀링)

## 핵심 API 매핑 {#core-api-mapping}

### zx → Xec {#zx--xec}

| zx 기능 | Xec 대응 기능 | 비고 |
|------------|----------------|-------|
| `$\`command\`` | `$\`command\`` | 동일한 구문, 더 많은 기능 |
| `cd()` | `$.cd()` 또는 `process.chdir()` | 전역이 아님: `$.cd()`는 `$`를 변경하지 않고 스코프가 지정된 새 엔진을 반환함 |
| `fetch()` | `fetch()` | 동일 (네이티브 fetch) |
| `question()` | `@xec-sh/kit`의 `question()` | `@xec-sh/core`의 일부가 아님 |
| `sleep()` | `sleep()` | 동일한 동작 |
| `glob()` | `glob()` | 동일한 동작 |
| `fs` | `node:fs/promises` | 다시 내보내지 않음; Node 자체 모듈을 가져오기 |
| `chalk` | `@xec-sh/kit`의 `prism` | 내장 터미널 스타일링; 추가 Chalk 종속성 없음 |
| `argv` | `argv` / `args` | zx의 `argv`는 minimist로 파싱됨; Xec의 `argv`는 원시 배열이며 `args`에는 스크립트의 인자만 담김 — 플래그에는 `parseArgs(args)` 사용 |
| `$.verbose` | `$.verbose` | 동일한 동작 |
| `$.shell` | `$.shell()` | 할당 가능한 속성이 아니라 메서드임 |
| `nothrow()` | `nothrow()` | Result 타입 반환 |
| `pipe()` | `pipe()` | 향상된 파이핑 |
| `quiet()` | `quiet()` | 동일한 동작 |

### shelljs → Xec {#shelljs--xec}

아래의 `fs`는 Node 자체의 `node:fs/promises`입니다. Xec는 파일시스템 모듈을 다시 내보내지 않습니다.

| shelljs 메서드 | Xec 대응 기능 | 예제 |
|----------------|----------------|---------|
| `shell.exec()` | `$\`\`` | `await $\`command\`` |
| `shell.cd()` | `$.cd()` | `$.cd('/path')` |
| `shell.pwd()` | `process.cwd()` | `process.cwd()` |
| `shell.ls()` | `$\`ls\`` 또는 `fs.readdir()` | `await fs.readdir('.')` |
| `shell.cp()` | `$\`cp\`` 또는 `fs.cp()` | `await fs.cp(src, dest)` |
| `shell.mv()` | `$\`mv\`` 또는 `fs.rename()` | `await fs.rename(old, new)` |
| `shell.rm()` | `$\`rm\`` 또는 `fs.rm()` | `await fs.rm(path)` |
| `shell.mkdir()` | `fs.mkdir()` | `await fs.mkdir(dir)` |
| `shell.test()` | `fs.stat()` | `await fs.stat(path)` |
| `shell.cat()` | `fs.readFile()` | `await fs.readFile(file)` |
| `shell.which()` | `$\`which\`` | `await $\`which cmd\`` |
| `shell.echo()` | `console.log()` | `console.log(msg)` |
| `shell.grep()` | `$\`grep\`` | `await $\`grep pattern\`` |
| `shell.sed()` | `$\`sed\`` | `await $\`sed s/a/b/\`` |
| `shell.exit()` | `process.exit()` | `process.exit(code)` |

## 일반적인 패턴 마이그레이션 {#common-pattern-migrations}

### 1. 기본 명령 실행 {#1-basic-command-execution}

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

### 2. 오류 처리 {#2-error-handling}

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

### 3. 파일 작업 {#3-file-operations}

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

### 4. 작업 디렉터리 {#4-working-directory}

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

### 5. 환경 변수 {#5-environment-variables}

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

### 6. 파이핑 및 스트림 {#6-piping-and-streams}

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

## 고급 마이그레이션 패턴 {#advanced-migration-patterns}

### 1. 병렬 실행 {#1-parallel-execution}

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

### 2. 원격 실행 {#2-remote-execution}

**zx (제한적):**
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

### 3. 설정 및 작업 {#3-configuration-and-tasks}

**zx (수동):**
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

위의 YAML 형식과 달리 프로그래밍 방식의 작업 정의는 `@xec-sh/core`가 아니라 `@xec-sh/ops`에서 제공합니다.

## 복잡한 스크립트 마이그레이션 {#complex-script-migration}

### 원본 zx 스크립트 {#original-zx-script}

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

### Xec로 마이그레이션된 스크립트 {#migrated-to-xec}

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

## 기능 비교 {#feature-comparison}

### 양쪽 모두에서 사용 가능한 기능 {#features-available-in-both}

- 템플릿 리터럴 명령 실행
- 파일 시스템 작업
- Glob 패턴 매칭
- 프로세스 제어 (`cd`, `env`)
- Promise 기반 비동기 작업
- 색상 출력 (`chalk`)
- HTTP 요청 (`fetch`)

### Xec 전용 기능 {#xec-exclusive-features}

| 기능 | 설명 | 예제 |
|---------|-------------|---------|
| SSH 실행 | 풀링을 지원하는 네이티브 SSH | `$.ssh('server')\`command\`` |
| Docker 지원 | 컨테이너 실행 | `$.docker('name')\`cmd\`` |
| Kubernetes | 파드 실행 | `$.k8s('pod')\`cmd\`` |
| 연결 풀링 | 연결 재사용, 기본 활성화 | `configure({ adapters: { ssh: { connectionPool: { maxConnections: 10 } } } })` |
| 재시도 로직 | 자동 재시도 | `$.ssh('server').retry({ maxRetries: 3 })` |
| 타임아웃 제어 | 명령 타임아웃 | `.timeout(5000)` |
| Result 타입 | 구조화된 오류 | `result.ok, result.cause` |
| 작업 시스템 | 설정 기반 작업 | `.xec/config.yaml` |
| 다중 대상 | 여러 대상에서 실행 | `Promise.all(hosts.map(h => $.ssh(h)\`cmd\`))` |
| 파일 전송 | 환경 간 전송 | `xec copy src dst` |

## 마이그레이션 전략 {#migration-strategy}

### 1단계: 설정 {#phase-1-setup}
```bash
# Install Xec
npm install -g --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10
npm config set registry=https://registry.omnitron.dev/ --location=project
npm install --save-exact @xec-sh/core@0.13.10

# Keep zx during transition
npm install zx
```

### 2단계: 점진적 마이그레이션 {#phase-2-gradual-migration}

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

### 3단계: 완전한 마이그레이션 {#phase-3-complete-migration}

1. 모든 zx 가져오기를 Xec로 교체합니다
2. 더 나은 타입 지원을 위해 TypeScript로 변환합니다
3. 다중 환경 기능을 추가합니다
4. 연결 풀링을 구현합니다
5. 재시도 및 타임아웃 로직을 추가합니다

## 흔한 함정 {#common-pitfalls}

### 1. 전역 가져오기 {#1-global-imports}
**zx:** `import 'zx/globals'`는 모든 것을 전역으로 만듭니다
**Xec:** 명확성을 위해 명시적 가져오기를 권장합니다

### 2. 오류 처리 {#2-error-handling-1}
**zx:** 기본적으로 예외를 던집니다(throws)
**Xec:** Result 패턴을 사용하려면 `.nothrow()`를 사용하세요

### 3. 셸 차이점 {#3-shell-differences}
**zx:** 시스템 셸을 사용합니다
**Xec:** 일관된 크로스 플랫폼 셸을 제공합니다

## 요약 {#summary}

zx/shelljs에서 Xec로 마이그레이션하면 다음과 같은 이점을 얻을 수 있습니다:
- ✅ 다중 환경 실행 (SSH, Docker, K8s)
- ✅ 연결 풀링 및 관리
- ✅ 엔터프라이즈 기능 (재시도, 타임아웃)
- ✅ 더 나은 TypeScript 지원
- ✅ 설정 기반 작업
- ✅ 환경 간 파일 작업

로컬 스크립트로 시작해 점진적으로 다중 환경 기능을 추가하여 Xec의 모든 기능을 활용해 보세요!
