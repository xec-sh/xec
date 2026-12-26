---
sidebar_position: 5
title: "Przenośne skrypty"
description: "Kieruj polecenia przez $target, zachowując jawne wymagania środowiska uruchomieniowego i celu"
slug: "/pl/docs/introduction/portable-scripts"
locale: "pl"
canonicalId: "introduction/portable-scripts"
canonicalSha256: "232b17e9f2a015b3"
---

# Przenośne skrypty {#portable-scripts}

Przenośny skrypt Xec utrzymuje orkiestrację w TypeScript po stronie maszyny uruchamiającej CLI i kieruje polecenia przez `$target`. To samo API wykonawcze dociera do celów lokalnych, SSH, Docker oraz Kubernetes. Przenośność nadal wymaga zgodnych poleceń, ścieżek, uprawnień i składni powłoki na tych celach.

## Koncepcja `$target` {#the-target-concept}

Gdy wykonujesz skrypt za pomocą poleceń CLI Xec (`xec run`, `xec on`, `xec in`), silnik wykonawczy wstrzykuje do kontekstu skryptu dwie zmienne globalne: `$target`, czyli silnik wykonawczy powiązany z bieżącym celem — uruchamiaj przez niego polecenia, a wykonają się właśnie tam — oraz `$targetInfo`, zwykły obiekt opisujący ten cel. Zwykłe `$` zawsze wykonuje się lokalnie, niezależnie od wybranego celu.

### Jak to działa {#how-it-works}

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

Uruchom ten skrypt w dowolnym środowisku:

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

## Magia: automatyczne wstrzykiwanie kontekstu {#the-magic-automatic-context-injection}

Gdy używasz poleceń CLI do wykonywania skryptów, Xec:

1. **Tworzy kontekst wykonania** na podstawie celu
2. **Globalnie wstrzykuje `$target` i `$targetInfo`** do twojego skryptu
3. **Kieruje polecenia `$target`** przez odpowiedni adapter
4. **Zachowuje spójne zachowanie** między środowiskami

### Przykład: uniwersalne sprawdzenie kondycji {#example-universal-health-check}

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

## Właściwości `$targetInfo` {#targetinfo-properties}

Samo `$target` jest silnikiem wykonawczym — wywołuje się je za pomocą literału szablonowego. Metadane znajdują się w `$targetInfo`:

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

### Dostęp do informacji o celu {#accessing-target-information}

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

## Przykłady z życia {#real-world-use-cases}

### 1. Uniwersalny skrypt budowania {#1-universal-build-script}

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

### 2. Kopia zapasowa bazy danych w wielu środowiskach {#2-multi-environment-database-backup}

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

### 3. Zarządzanie usługami {#3-service-management}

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

## Zaawansowane wzorce {#advanced-patterns}

### Logika warunkowa zależna od celu {#conditional-logic-based-on-target}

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

### Logowanie świadome celu {#target-aware-logging}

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

## Dobre praktyki {#best-practices}

### 1. Projektuj z myślą o przenośności {#1-design-for-portability}

```javascript
// Good: Works everywhere
await $target`npm test`;

// Avoid: Environment-specific paths
await $target`/usr/local/bin/npm test`;  // May not exist everywhere
```

### 2. Elegancko obsługuj różnice między celami {#2-handle-target-variations-gracefully}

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

### 3. Wykorzystuj informacje o celu do konfiguracji {#3-use-target-information-for-configuration}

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

### 4. Wykorzystuj cel do debugowania {#4-leverage-target-for-debugging}

```javascript
// Good: Enhanced debugging in development
if ($targetInfo.type === 'local' || $targetInfo.name.includes('dev')) {
  console.log('Debug: Current environment:', $targetInfo);
  console.log('Debug: Environment variables:', process.env);
}
```

## Testowanie przenośnych skryptów {#testing-portable-scripts}

### Testowanie lokalne {#local-testing}

```bash
# Test locally first — under `xec run` the script gets a local-bound
# $target, so target-aware code paths are exercised with type 'local'
xec run my-script.js
```

### Testowanie wielośrodowiskowe {#multi-environment-testing}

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

## Porównanie z tradycyjnymi podejściami {#comparison-with-traditional-approaches}

### Tradycyjne: skrypty specyficzne dla środowiska {#traditional-environment-specific-scripts}

```bash
# Different scripts for different environments
deploy-local.sh
deploy-ssh.sh
deploy-docker.sh
deploy-k8s.sh
```

### Xec: jeden przenośny skrypt {#xec-one-portable-script}

```javascript
// deploy.js - Works everywhere
await $target`npm install`;
await $target`npm run build`;
await $target`npm run deploy:${$targetInfo.type}`;
```

## Integracja z konfiguracją {#integration-with-configuration}

Połącz `$target` z systemem konfiguracji Xec:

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

## Podsumowanie {#summary}

Koncepcja `$target` umożliwia:

- **Napisz raz, uruchamiaj wszędzie**: ten sam skrypt działa we wszystkich środowiskach
- **Świadomość środowiska**: skrypty mogą dostosowywać się do kontekstu wykonania
- **Uproszczone utrzymanie**: jeden skrypt zamiast wielu
- **Spójne zachowanie**: te same polecenia, różne środowiska
- **Potężne abstrakcje**: skupienie na logice, a nie na szczegółach środowiska

Dzięki temu Xec idealnie nadaje się do:
- Automatyzacji DevOps
- Wdrożeń wielośrodowiskowych
- Testowania wieloplatformowego
- Zarządzania infrastrukturą
- Uniwersalnych narzędzi

## Następne kroki {#next-steps}

- [Podstawowe pojęcia](./core-concepts.md) - Poznaj architekturę Xec
- [Konfiguracja](../configuration/overview.md) - Skonfiguruj cele
- [Polecenia CLI](../commands/overview.md) - Używaj CLI do przenośnego wykonywania
- [Przewodnik po skryptach](../scripting/basics/first-script.md) - Pisz zaawansowane skrypty
