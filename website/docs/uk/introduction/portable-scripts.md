---
sidebar_position: 5
title: "Портативні скрипти"
description: "Маршрутизація команд через $target із явним контролем вимог середовища виконання та цілей"
slug: "/uk/docs/introduction/portable-scripts"
locale: "uk"
canonicalId: "introduction/portable-scripts"
canonicalSha256: "232b17e9f2a015b3"
---

# Портативні скрипти {#portable-scripts}

Портативний скрипт Xec утримує оркестрацію на TypeScript на машині, де запущено CLI, і спрямовує команди через `$target`. Один і той самий API виконання охоплює локальні цілі, SSH, Docker та Kubernetes. Для реальної портативності на цих цілях усе одно потрібні сумісні команди, шляхи, права доступу та синтаксис оболонки.

## Концепція `$target` {#the-target-concept}

Коли ви запускаєте скрипт через CLI-команди Xec (`xec run`, `xec on`, `xec in`), рушій виконання впроваджує в контекст скрипту дві глобальні змінні: `$target` — рушій виконання, прив'язаний до поточної цілі (запускайте команди через нього, і вони виконуватимуться саме там), та `$targetInfo` — простий об'єкт з описом цієї цілі. Звичайний `$` завжди виконується локально, якою б не була ціль.

### Як це працює {#how-it-works}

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

Запускайте цей скрипт у будь-якому середовищі:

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

## Магія: автоматичне впровадження контексту {#the-magic-automatic-context-injection}

Коли ви використовуєте CLI-команди для запуску скриптів, Xec:

1. **Створює контекст виконання** на основі цілі
2. **Глобально впроваджує `$target` і `$targetInfo`** у ваш скрипт
3. **Маршрутизує команди `$target`** через відповідний адаптер
4. **Зберігає узгоджену поведінку** в різних середовищах

### Приклад: універсальна перевірка працездатності {#example-universal-health-check}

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

## Властивості `$targetInfo` {#targetinfo-properties}

Сам `$target` є рушієм виконання — викликайте його за допомогою шаблонного літерала. Метадані містяться в `$targetInfo`:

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

### Доступ до інформації про ціль {#accessing-target-information}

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

## Практичні сценарії використання {#real-world-use-cases}

### 1. Універсальний скрипт збірки {#1-universal-build-script}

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

### 2. Резервне копіювання баз даних у різних середовищах {#2-multi-environment-database-backup}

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

### 3. Керування сервісами {#3-service-management}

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

## Розширені шаблони {#advanced-patterns}

### Умовна логіка залежно від цілі {#conditional-logic-based-on-target}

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

### Логування з урахуванням цілі {#target-aware-logging}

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

## Найкращі практики {#best-practices}

### 1. Проєктування з урахуванням портативності {#1-design-for-portability}

```javascript
// Good: Works everywhere
await $target`npm test`;

// Avoid: Environment-specific paths
await $target`/usr/local/bin/npm test`;  // May not exist everywhere
```

### 2. Коректна обробка відмінностей між цілями {#2-handle-target-variations-gracefully}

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

### 3. Використання інформації про ціль для конфігурації {#3-use-target-information-for-configuration}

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

### 4. Використання цілі для налагодження {#4-leverage-target-for-debugging}

```javascript
// Good: Enhanced debugging in development
if ($targetInfo.type === 'local' || $targetInfo.name.includes('dev')) {
  console.log('Debug: Current environment:', $targetInfo);
  console.log('Debug: Environment variables:', process.env);
}
```

## Тестування портативних скриптів {#testing-portable-scripts}

### Локальне тестування {#local-testing}

```bash
# Test locally first — under `xec run` the script gets a local-bound
# $target, so target-aware code paths are exercised with type 'local'
xec run my-script.js
```

### Тестування в кількох середовищах {#multi-environment-testing}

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

## Порівняння з традиційними підходами {#comparison-with-traditional-approaches}

### Традиційний підхід: скрипти для кожного середовища {#traditional-environment-specific-scripts}

```bash
# Different scripts for different environments
deploy-local.sh
deploy-ssh.sh
deploy-docker.sh
deploy-k8s.sh
```

### Xec: один портативний скрипт {#xec-one-portable-script}

```javascript
// deploy.js - Works everywhere
await $target`npm install`;
await $target`npm run build`;
await $target`npm run deploy:${$targetInfo.type}`;
```

## Інтеграція з конфігурацією {#integration-with-configuration}

Поєднуйте `$target` із системою конфігурації Xec:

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

## Підсумок {#summary}

Концепція `$target` забезпечує:

- **Напиши один раз — запускай будь-де**: один і той самий скрипт працює в усіх середовищах
- **Обізнаність про середовище**: скрипти можуть адаптуватися залежно від контексту виконання
- **Спрощена підтримка**: один скрипт замість багатьох
- **Узгоджена поведінка**: однакові команди для різних середовищ
- **Потужні абстракції**: зосередженість на логіці, а не на деталях середовища

Це робить Xec ідеальним для:
- Автоматизації DevOps
- Багатосередовищних розгортань
- Кросплатформеного тестування
- Керування інфраструктурою
- Універсальних інструментів

## Наступні кроки {#next-steps}

- [Основні концепції](./core-concepts.md) — ознайомтеся з архітектурою Xec
- [Конфігурація](../configuration/overview.md) — налаштуйте цілі
- [Команди CLI](../commands/overview.md) — використовуйте CLI для портативного виконання
- [Посібник зі скриптів](../scripting/basics/first-script.md) — створюйте розширені скрипти
