---
sidebar_position: 5
title: "可移植脚本"
description: "通过 $target 路由命令，同时保持运行时和目标环境要求的显式声明"
slug: "/zh/docs/introduction/portable-scripts"
locale: "zh"
canonicalId: "introduction/portable-scripts"
canonicalSha256: "232b17e9f2a015b3"
---

# 可移植脚本 {#portable-scripts}

可移植的 Xec 脚本将 TypeScript 编排逻辑保留在运行 CLI 的本地机器上，并通过 `$target` 定向发送命令。同一套执行 API 可以连接本地、SSH、Docker 和 Kubernetes 目标。不过，可移植性仍要求目标环境具备兼容的命令、路径、权限和 Shell 语法。

## `$target` 概念 {#the-target-concept}

当你使用 Xec 的 CLI 命令（`xec run`、`xec on`、`xec in`）执行脚本时，执行引擎会向脚本上下文中注入两个全局变量：`$target`，即绑定到当前目标的执行引擎——通过它运行命令就会在该目标上执行；以及 `$targetInfo`，一个描述该目标的普通对象。无论当前目标是什么，普通的 `$` 始终在本地执行。

### 工作原理 {#how-it-works}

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

在任意环境中运行该脚本：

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

## 自动上下文注入机制 {#the-magic-automatic-context-injection}

使用 CLI 命令执行脚本时，Xec 会执行以下操作：

1. **根据目标创建执行上下文**
2. **向脚本全局注入 `$target` 和 `$targetInfo`**
3. **通过对应的适配器路由 `$target` 命令**
4. **跨环境保持一致的行为**

### 示例：通用健康检查 {#example-universal-health-check}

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

## `$targetInfo` 属性 {#targetinfo-properties}

`$target` 本身是一个执行引擎——使用模板字面量来调用它。元数据则保存在 `$targetInfo` 上：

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

### 访问目标信息 {#accessing-target-information}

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

## 实际用例 {#real-world-use-cases}

### 1. 通用构建脚本 {#1-universal-build-script}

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

### 2. 多环境数据库备份 {#2-multi-environment-database-backup}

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

### 3. 服务管理 {#3-service-management}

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

## 高级模式 {#advanced-patterns}

### 基于目标的条件逻辑 {#conditional-logic-based-on-target}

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

### 感知目标的日志记录 {#target-aware-logging}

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

## 最佳实践 {#best-practices}

### 1. 面向可移植性设计 {#1-design-for-portability}

```javascript
// Good: Works everywhere
await $target`npm test`;

// Avoid: Environment-specific paths
await $target`/usr/local/bin/npm test`;  // May not exist everywhere
```

### 2. 优雅地处理目标差异 {#2-handle-target-variations-gracefully}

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

### 3. 使用目标信息进行配置 {#3-use-target-information-for-configuration}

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

### 4. 利用目标信息进行调试 {#4-leverage-target-for-debugging}

```javascript
// Good: Enhanced debugging in development
if ($targetInfo.type === 'local' || $targetInfo.name.includes('dev')) {
  console.log('Debug: Current environment:', $targetInfo);
  console.log('Debug: Environment variables:', process.env);
}
```

## 测试可移植脚本 {#testing-portable-scripts}

### 本地测试 {#local-testing}

```bash
# Test locally first — under `xec run` the script gets a local-bound
# $target, so target-aware code paths are exercised with type 'local'
xec run my-script.js
```

### 多环境测试 {#multi-environment-testing}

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

## 与传统方式的对比 {#comparison-with-traditional-approaches}

### 传统方式：环境专用脚本 {#traditional-environment-specific-scripts}

```bash
# Different scripts for different environments
deploy-local.sh
deploy-ssh.sh
deploy-docker.sh
deploy-k8s.sh
```

### Xec 方式：单一可移植脚本 {#xec-one-portable-script}

```javascript
// deploy.js - Works everywhere
await $target`npm install`;
await $target`npm run build`;
await $target`npm run deploy:${$targetInfo.type}`;
```

## 与配置系统集成 {#integration-with-configuration}

将 `$target` 与 Xec 的配置系统结合使用：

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

## 总结 {#summary}

`$target` 概念带来了以下能力：

- **一次编写，随处运行**：同一脚本可在所有环境中运行
- **环境感知**：脚本可根据执行上下文自适应
- **简化维护**：用单一脚本替代多个脚本
- **一致的行为**：相同的命令，不同的环境
- **强大的抽象**：专注于业务逻辑，而非环境细节

这使得 Xec 非常适合：
- DevOps 自动化
- 多环境部署
- 跨平台测试
- 基础设施管理
- 通用工具链

## 下一步 {#next-steps}

- [核心概念](./core-concepts.md) - 了解 Xec 的架构
- [配置](../configuration/overview.md) - 配置目标
- [CLI 命令](../commands/overview.md) - 使用 CLI 实现可移植执行
- [脚本编写指南](../scripting/basics/first-script.md) - 编写高级脚本
