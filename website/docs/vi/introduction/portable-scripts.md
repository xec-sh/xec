---
sidebar_position: 5
title: "Script di động"
description: "Định tuyến lệnh qua $target trong khi giữ rõ các yêu cầu về runtime và đích thực thi"
slug: "/vi/docs/introduction/portable-scripts"
locale: "vi"
canonicalId: "introduction/portable-scripts"
canonicalSha256: "232b17e9f2a015b3"
---

# Script di động {#portable-scripts}

Một script Xec di động giữ phần điều phối TypeScript trên máy đang chạy CLI và điều hướng các lệnh thông qua `$target`. Cùng một API thực thi có thể tiếp cận các đích cục bộ, SSH, Docker và Kubernetes. Tuy nhiên, tính di động vẫn đòi hỏi sự tương thích về câu lệnh, đường dẫn, quyền truy cập và cú pháp shell trên các đích đó.

## Khái niệm `$target` {#the-target-concept}

Khi bạn thực thi một script bằng các lệnh CLI của Xec (`xec run`, `xec on`, `xec in`), engine thực thi sẽ tiêm hai biến toàn cục vào ngữ cảnh script của bạn: `$target`, một engine thực thi được gắn với đích hiện tại — chạy lệnh qua nó và lệnh sẽ thực thi tại đích đó — và `$targetInfo`, một đối tượng thuần mô tả đích ấy. Biến `$` thông thường luôn thực thi cục bộ, bất kể đích là gì.

### Cách hoạt động {#how-it-works}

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

Chạy script này trong bất kỳ môi trường nào:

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

## Cơ chế tự động: Tiêm ngữ cảnh {#the-magic-automatic-context-injection}

Khi bạn dùng các lệnh CLI để chạy script, Xec sẽ:

1. **Tạo ngữ cảnh thực thi** dựa trên đích được chọn
2. **Tiêm `$target` và `$targetInfo` ở phạm vi toàn cục** vào script của bạn
3. **Định tuyến các lệnh qua `$target`** thông qua bộ điều hợp (adapter) tương ứng
4. **Duy trì hành vi nhất quán** trên mọi môi trường

### Ví dụ: Kiểm tra tình trạng đa môi trường {#example-universal-health-check}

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

## Các thuộc tính của `$targetInfo` {#targetinfo-properties}

Bản thân `$target` là một engine thực thi — hãy gọi nó bằng template literal. Phần siêu dữ liệu nằm trên `$targetInfo`:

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

### Truy cập thông tin đích {#accessing-target-information}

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

## Các trường hợp sử dụng thực tế {#real-world-use-cases}

### 1. Script build đa năng {#1-universal-build-script}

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

### 2. Sao lưu cơ sở dữ liệu đa môi trường {#2-multi-environment-database-backup}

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

### 3. Quản lý dịch vụ {#3-service-management}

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

## Các mẫu nâng cao {#advanced-patterns}

### Logic điều kiện dựa trên đích {#conditional-logic-based-on-target}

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

### Ghi nhật ký nhận biết đích {#target-aware-logging}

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

## Thực hành tốt nhất {#best-practices}

### 1. Thiết kế cho tính di động {#1-design-for-portability}

```javascript
// Good: Works everywhere
await $target`npm test`;

// Avoid: Environment-specific paths
await $target`/usr/local/bin/npm test`;  // May not exist everywhere
```

### 2. Xử lý linh hoạt sự khác biệt giữa các đích {#2-handle-target-variations-gracefully}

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

### 3. Sử dụng thông tin đích cho cấu hình {#3-use-target-information-for-configuration}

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

### 4. Tận dụng đích để gỡ lỗi {#4-leverage-target-for-debugging}

```javascript
// Good: Enhanced debugging in development
if ($targetInfo.type === 'local' || $targetInfo.name.includes('dev')) {
  console.log('Debug: Current environment:', $targetInfo);
  console.log('Debug: Environment variables:', process.env);
}
```

## Kiểm thử script di động {#testing-portable-scripts}

### Kiểm thử cục bộ {#local-testing}

```bash
# Test locally first — under `xec run` the script gets a local-bound
# $target, so target-aware code paths are exercised with type 'local'
xec run my-script.js
```

### Kiểm thử đa môi trường {#multi-environment-testing}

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

## So sánh với các cách tiếp cận truyền thống {#comparison-with-traditional-approaches}

### Truyền thống: Script riêng cho từng môi trường {#traditional-environment-specific-scripts}

```bash
# Different scripts for different environments
deploy-local.sh
deploy-ssh.sh
deploy-docker.sh
deploy-k8s.sh
```

### Xec: Một script di động duy nhất {#xec-one-portable-script}

```javascript
// deploy.js - Works everywhere
await $target`npm install`;
await $target`npm run build`;
await $target`npm run deploy:${$targetInfo.type}`;
```

## Tích hợp với cấu hình {#integration-with-configuration}

Kết hợp `$target` với hệ thống cấu hình của Xec:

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

## Tóm tắt {#summary}

Khái niệm `$target` mang lại:

- **Viết một lần, chạy mọi nơi**: Cùng một script hoạt động trên tất cả các môi trường
- **Nhận biết môi trường**: Script có thể thích ứng dựa trên ngữ cảnh thực thi
- **Đơn giản hóa bảo trì**: Một script thay cho nhiều script rời rạc
- **Hành vi nhất quán**: Cùng một câu lệnh trên các môi trường khác nhau
- **Trừu tượng hóa mạnh mẽ**: Tập trung vào logic nghiệp vụ thay vì chi tiết môi trường

Điều này giúp Xec trở thành lựa chọn lý tưởng cho:
- Tự động hóa DevOps
- Triển khai đa môi trường
- Kiểm thử đa nền tảng
- Quản lý hạ tầng
- Công cụ dùng chung đa năng

## Các bước tiếp theo {#next-steps}

- [Các khái niệm cốt lõi](./core-concepts.md) - Tìm hiểu kiến trúc của Xec
- [Cấu hình](../configuration/overview.md) - Cấu hình các đích thực thi
- [Lệnh CLI](../commands/overview.md) - Sử dụng CLI để thực thi di động
- [Hướng dẫn viết script](../scripting/basics/first-script.md) - Viết các script nâng cao
