---
sidebar_position: 5
title: "이식 가능한 스크립트"
description: "런타임과 대상 요구 사항을 명시적으로 유지하면서 $target을 통해 명령을 라우팅합니다"
slug: "/ko/docs/introduction/portable-scripts"
locale: "ko"
canonicalId: "introduction/portable-scripts"
canonicalSha256: "232b17e9f2a015b3"
---

# 이식 가능한 스크립트 {#portable-scripts}

이식 가능한 Xec 스크립트는 TypeScript 오케스트레이션을 CLI가 실행되는 머신에 유지하면서 `$target`을 통해 명령을 전달합니다. 동일한 실행 API로 로컬, SSH, Docker 및 Kubernetes 대상에 접근할 수 있습니다. 물론 이식성을 확보하려면 해당 대상에서도 호환되는 명령어, 경로, 권한 및 셸 구문이 필요합니다.

## `$target` 개념 {#the-target-concept}

Xec의 CLI 명령(`xec run`, `xec on`, `xec in`)으로 스크립트를 실행하면 실행 엔진이 스크립트의 컨텍스트에 두 개의 전역 변수를 주입합니다. 하나는 현재 대상에 바인딩된 실행 엔진인 `$target`으로, 이를 통해 명령을 실행하면 해당 대상에서 실행됩니다. 다른 하나는 해당 대상을 설명하는 일반 객체인 `$targetInfo`입니다. 일반 `$`는 대상과 무관하게 항상 로컬에서 실행됩니다.

### 동작 방식 {#how-it-works}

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

모든 환경에서 이 스크립트를 실행할 수 있습니다.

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

## 마법의 원리: 자동 컨텍스트 주입 {#the-magic-automatic-context-injection}

CLI 명령을 사용하여 스크립트를 실행하면 Xec는 다음을 수행합니다.

1. 대상에 기반한 **실행 컨텍스트를 생성합니다**
2. 스크립트에 **`$target` 및 `$targetInfo`를 전역으로 주입합니다**
3. 적절한 어댑터를 통해 **`$target` 명령을 라우팅합니다**
4. 환경 전반에 걸쳐 **일관된 동작을 유지합니다**

### 예제: 범용 헬스 체크 {#example-universal-health-check}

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

## `$targetInfo` 속성 {#targetinfo-properties}

`$target` 자체는 실행 엔진이므로 템플릿 리터럴로 호출합니다. 메타데이터는 `$targetInfo`에 들어 있습니다.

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

### 대상 정보 접근하기 {#accessing-target-information}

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

## 실제 활용 사례 {#real-world-use-cases}

### 1. 범용 빌드 스크립트 {#1-universal-build-script}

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

### 2. 다중 환경 데이터베이스 백업 {#2-multi-environment-database-backup}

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

### 3. 서비스 관리 {#3-service-management}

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

## 고급 패턴 {#advanced-patterns}

### 대상 기반 조건부 로직 {#conditional-logic-based-on-target}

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

### 대상 인식 로깅 {#target-aware-logging}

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

## 모범 사례 {#best-practices}

### 1. 이식성을 고려한 설계 {#1-design-for-portability}

```javascript
// Good: Works everywhere
await $target`npm test`;

// Avoid: Environment-specific paths
await $target`/usr/local/bin/npm test`;  // May not exist everywhere
```

### 2. 대상 간 차이를 우아하게 처리하기 {#2-handle-target-variations-gracefully}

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

### 3. 구성을 위해 대상 정보 활용하기 {#3-use-target-information-for-configuration}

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

### 4. 디버깅에 대상 활용하기 {#4-leverage-target-for-debugging}

```javascript
// Good: Enhanced debugging in development
if ($targetInfo.type === 'local' || $targetInfo.name.includes('dev')) {
  console.log('Debug: Current environment:', $targetInfo);
  console.log('Debug: Environment variables:', process.env);
}
```

## 이식 가능한 스크립트 테스트하기 {#testing-portable-scripts}

### 로컬 테스트 {#local-testing}

```bash
# Test locally first — under `xec run` the script gets a local-bound
# $target, so target-aware code paths are exercised with type 'local'
xec run my-script.js
```

### 다중 환경 테스트 {#multi-environment-testing}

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

## 기존 방식과의 비교 {#comparison-with-traditional-approaches}

### 기존 방식: 환경별 스크립트 {#traditional-environment-specific-scripts}

```bash
# Different scripts for different environments
deploy-local.sh
deploy-ssh.sh
deploy-docker.sh
deploy-k8s.sh
```

### Xec 방식: 하나의 이식 가능한 스크립트 {#xec-one-portable-script}

```javascript
// deploy.js - Works everywhere
await $target`npm install`;
await $target`npm run build`;
await $target`npm run deploy:${$targetInfo.type}`;
```

## 구성과의 통합 {#integration-with-configuration}

`$target`을 Xec의 구성 시스템과 결합할 수 있습니다.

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

## 요약 {#summary}

`$target` 개념을 통해 다음을 얻을 수 있습니다.

- **한 번 작성하고 어디서나 실행**: 동일한 스크립트가 모든 환경에서 동작합니다
- **환경 인식**: 실행 컨텍스트에 따라 스크립트가 동작을 조정할 수 있습니다
- **간소화된 유지보수**: 여러 개 대신 하나의 스크립트만 관리하면 됩니다
- **일관된 동작**: 동일한 명령, 서로 다른 환경
- **강력한 추상화**: 환경 세부 사항이 아닌 로직에 집중할 수 있습니다

이를 통해 Xec는 다음 작업에 이상적입니다.
- DevOps 자동화
- 다중 환경 배포
- 크로스 플랫폼 테스트
- 인프라 관리
- 범용 도구 제작

## 다음 단계 {#next-steps}

- [핵심 개념](./core-concepts.md) - Xec 아키텍처 이해하기
- [구성](../configuration/overview.md) - 대상 구성하기
- [CLI 명령어](../commands/overview.md) - 이식 가능한 실행에 CLI 사용하기
- [스크립팅 가이드](../scripting/basics/first-script.md) - 고급 스크립트 작성하기
