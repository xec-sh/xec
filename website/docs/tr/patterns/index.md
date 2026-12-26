---
title: "Yaygın Kalıplar ve En İyi Uygulamalar"
description: "Xec otomasyonu için tasarım kalıpları ve en iyi uygulamalar"
slug: "/tr/docs/patterns"
locale: "tr"
canonicalId: "patterns/index"
canonicalSha256: "137b490295cc5fa4"
---

# Yaygın Kalıplar ve En İyi Uygulamalar {#common-patterns--best-practices}

## Genel Bakış {#overview}

Bu bölüm, Xec ile sağlam otomasyonlar oluşturmaya yönelik yaygın kalıpları, en iyi uygulamaları ve tasarım yaklaşımlarını kapsar.

## Kalıp Kategorileri {#pattern-categories}

### Yürütme Kalıpları {#execution-patterns}
- [Hata Yönetimi](../guides/advanced/error-handling.md) - Sağlam hata yönetimi
- [Paralel Yürütme](../core/execution-engine/performance/parallel-execution.md) - Eşzamanlı komut yürütme
- [Asenkron Kalıplar](../scripting/patterns/async-patterns.md) - Async/await kullanımı

### Hedef Kalıpları {#target-patterns}
- [Çoklu Hedef Yürütme](../guides/infrastructure/multi-environment.md#running-one-step-against-many-targets) - Bir adımı birden fazla ana bilgisayarda çalıştırma
- [Hedef Hatalarını Yönetme](../guides/infrastructure/multi-environment.md#naming-which-target-failed) - Hataları dürüstçe okuma ve dağıtımı erken durdurma
- [Çok Aşamalı Boru Hatları](../guides/infrastructure/multi-environment.md#stages-that-depend-on-each-other) - Birbirine bağımlı aşamalar

### Veri Kalıpları {#data-patterns}
- [Akış İşleme](../scripting/patterns/streaming.md) - Gerçek zamanlı veri işleme
- [Dosya İşlemleri](../core/execution-engine/features/file-operations.md) - Ortamlar arası dosya yönetimi
- [Gizli Bilgi Yönetimi](../commands/built-in/secrets.md) - Güvenli kimlik bilgisi yönetimi

### İş Akışı Kalıpları {#workflow-patterns}
- [Komutları Zincirleme](../scripting/patterns/chaining.md) - Yöntem zincirleme kalıpları
- [Hata Yönetimi](../scripting/patterns/error-handling.md) - Try/catch kalıpları
- [Görev Otomasyonu](../guides/automation/first-automation.md) - Otomasyon iş akışları oluşturma

### Entegrasyon Kalıpları {#integration-patterns}
- [CI/CD Entegrasyonu](../guides/automation/ci-cd-pipelines.md) - Boru hattı otomasyonu
- [Veritabanı İşlemleri](../recipes/development/database-setup.md) - Veritabanı otomasyonu
- [Konteyner Orkestrasyonu](../guides/infrastructure/container-orchestration.md) - Docker/K8s kalıpları
- [Dağıtım Otomasyonu](../guides/automation/deployment.md) - Dağıtım kalıpları

## Hızlı Örnekler {#quick-examples}

### Hata Yönetimi Kalıbı {#error-handling-pattern}

```typescript
import { retry } from '@xec-sh/ops';

// Retry a read-only probe. A deployment retry needs its own idempotency contract.
async function probeWithRetry(host: string) {
  return retry(() => $.ssh({ host, username: 'deploy' })
    `curl --fail --silent http://localhost:3000/health`.timeout(5000), {
      maxAttempts: 3,
      initialDelay: 1000
    });
}
```

### Paralel Yürütme Kalıbı {#parallel-execution-pattern}

```typescript
// Execute commands across multiple targets in parallel
async function healthCheckAll(targets: string[]) {
  const results = await Promise.allSettled(
    targets.map(async target => {
      const result = await $.ssh(target)`
        echo "=== System Health ===" &&
        uptime &&
        df -h / &&
        free -m &&
        systemctl status app
      `.nothrow();

      return {
        target,
        healthy: result.exitCode === 0,
        output: result.stdout,
        error: result.stderr
      };
    })
  );

  // Process results
  const summary = results.map((result, i) => {
    if (result.status === 'fulfilled') {
      return result.value;
    } else {
      return {
        target: targets[i],
        healthy: false,
        error: result.reason
      };
    }
  });

  return summary;
}
```

### Boru Hattı Kalıbı {#pipeline-pattern}

```typescript
// Build a data processing pipeline
async function processLogs(logFile: string) {
  const lines = await $`
    cat ${logFile} |
    grep ERROR |
    awk '{print $1, $2, $NF}' |
    sort |
    uniq -c |
    sort -rn |
    head -20
  `.lines();

  return lines.map(line => {
    const [count, date, time, error] = line.trim().split(/\s+/);
    return { count: parseInt(count), date, time, error };
  });
}
```

### Durum Yönetimi Kalıbı {#state-management-pattern}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('validate')
  .step('types', { run: 'npm run typecheck' })
  .step('tests', { run: 'npm test', dependsOn: ['types'] })
  .step('build', { run: 'npm run build', dependsOn: ['tests'] })
  .run();
console.log(result.steps.map(({ name, success, duration }) => ({ name, success, duration })));
if (!result.success) throw new Error('Validation failed');
// This result is an in-memory report, not durable deployment or rollback state.
```

### Akış İşleme Kalıbı {#stream-processing-pattern}

```typescript
import { createInterface } from 'node:readline';
import { createReadStream } from 'node:fs';

async function inspectLogs(file: string) {
  const input = createReadStream(file, { encoding: 'utf8' });
  const lines = createInterface({ input, crlfDelay: Infinity });
  try {
    for await (const line of lines) {
      if (!line.trim()) continue;
      const entry: unknown = JSON.parse(line);
      if (typeof entry !== 'object' || entry === null || !('level' in entry)) {
        throw new Error('Invalid log entry');
      }
      if (entry.level === 'error') console.error(entry);
    }
  } finally {
    lines.close();
    input.destroy();
  }
}
```

## En İyi Uygulamalar {#best-practices}

### 1. Hata Yönetimi {#1-error-handling}

Beklenen hataları yönetin ve beklenmeyenleri koruyun:

```typescript
// Ordinary execution throws on a nonzero exit; preserve that failure.
try {
  await $`npm run deploy`;
} catch (error) {
  console.error('Deployment failed:', error instanceof Error ? error.message : String(error));
  // Invoke recovery only when its application-specific preconditions are known.
  throw error;
}

// Use nothrow only when the exit code is an expected decision input.
const test = await $`npm test`.nothrow();
if (!test.ok) throw new Error(`Tests exited ${test.exitCode}`);
```

### 2. Kaynak Yönetimi {#2-resource-management}

Kaynakları her zaman temizleyin:

```typescript
import { ExecutionEngine } from '@xec-sh/core';

// Dispose an engine that this function owns, not a derivative of shared global $.
const engine = new ExecutionEngine();
try {
  await engine.execute({ command: 'node --version' });
} finally {
  await engine.dispose();
}
```

### 3. Zaman Aşımı Yapılandırması {#3-timeout-configuration}

Uygun zaman aşımları ayarlayın:

```typescript
import { config } from '@xec-sh/ops';

await config.load();
const timeout = config.get<number>('vars.backupTimeoutMs') ?? 600_000;
if (!Number.isSafeInteger(timeout) || timeout < 1) throw new Error('Invalid backupTimeoutMs');
await $`npm run backup`.timeout(timeout);
```

### 4. Günlükleme ve İzleme {#4-logging-and-monitoring}

Kapsamlı günlükleme ekleyin:

```typescript
const environment = args[0];
if (environment !== 'staging' && environment !== 'production') throw new Error('Select an environment');
const startTime = Date.now();
try {
  await $`npm run ${`deploy:${environment}`}`;
  log.success(`Deployment completed in ${Date.now() - startTime} ms`);
} catch (error) {
  log.error(`Deployment failed after ${Date.now() - startTime} ms`);
  throw error;
}
```

### 5. Yapılandırma Yönetimi {#5-configuration-management}

Yapılandırmayı dışsallaştırın:

```typescript
import { targets } from '@xec-sh/ops';

// Resolve the exact configured target. An absent target is an error.
await targets.exec('hosts.production', 'cd /srv/app && npm run deploy');
```

## Kaçınılması Gereken Karşıt Kalıplar {#anti-patterns-to-avoid}

### 1. Çıkış Kodlarını Yok Sayma {#1-ignoring-exit-codes}

```typescript
// Ordinary execution already stops on failure.
await $`npm test`;
await $`npm run deploy`;

// If nothrow is necessary, test the returned result explicitly.
const result = await $`npm test`.nothrow();
if (!result.ok) throw new Error(`Tests failed: exit ${result.exitCode}`);
```

### 2. Uzun İşlemlerde Zaman Aşımı Olmaması {#2-no-timeout-on-long-operations}

```typescript
// ❌ Bad - No timeout
await $`long-running-task`;

// ✅ Good - Set timeout
await $`long-running-task`.timeout(300000);
```

### 3. Sorumlulukları Karıştırma {#3-mixing-concerns}

```typescript
async function build() { await $`npm run build`; }
async function test() { await $`npm test`; }
async function deploy() { await $`npm run deploy`; }
await test();
await build();
await deploy();
```

## Performans Kalıpları {#performance-patterns}

### Bağlantı Yeniden Kullanımı {#connection-reuse}

```typescript
// Derive both commands from the same SSH engine; the root manages the pool.
const server = $.ssh({ host: 'server.example.com', username: 'deploy' });
await server`node --version`;
await server`df -h`;
// The Xec CLI owns final disposal of its global engine.
```

### Toplu İşlemler {#batch-operations}

```typescript
async function inspectHosts(servers: string[]) {
  return $.parallel.map(servers,
    host => $.ssh({ host, username: 'deploy' })`node --version`.timeout(5000),
    { maxConcurrency: 4 }
  );
}
```

## Güvenlik Kalıpları {#security-patterns}

### Gizli Bilgi Yönetimi {#secret-management}

```typescript
const apiKey = process.env.API_KEY;
if (!apiKey) throw new Error('API_KEY is required');
// An environment variable keeps the value out of command arguments.
await $`npm run deploy`.env({ API_KEY: apiKey });
```

### Girdi Doğrulama {#input-validation}

```typescript
async function inspectHost(host: string) {
  if (!/^[a-zA-Z0-9.-]+$/.test(host)) throw new Error('Invalid hostname');
  // A fixed command is safer than accepting arbitrary shell text from a request.
  await $.ssh({ host, username: 'deploy' })`node --version`.timeout(5000);
}
```

## Test Kalıpları {#testing-patterns}

### Komutların Birim Testi {#unit-testing-commands}

```typescript
import { it, expect } from 'vitest';
import { $ } from '@xec-sh/core';

it('preserves arguments containing shell metacharacters', async () => {
  const value = 'a b; literal';
  const result = await $`${process.execPath} -e ${'console.log(process.argv[1])'} ${value}`;
  expect(result.stdout.trim()).toBe(value);
});
```

### Entegrasyon Testi {#integration-testing}

```typescript
import { it, expect } from 'vitest';
import { $ } from '@xec-sh/core';
import { isDockerAvailable } from '@xec-sh/testing';

// Requires Docker and the alpine:3.22 image; this test owns its disposable container.
it.skipIf(!isDockerAvailable())('executes inside the test image', async () => {
  const result = await $.docker({ image: 'alpine:3.22', autoRemove: true })`echo test`;
  expect(result.stdout.trim()).toBe('test');
});
```

## İlgili Belgeler {#related-documentation}

- [Hata Yönetimi](../guides/advanced/error-handling.md) - Ayrıntılı hata yönetimi kalıpları
- [Paralel Yürütme](../core/execution-engine/performance/parallel-execution.md) - Eşzamanlı yürütme stratejileri
- [Akış İşleme](../scripting/patterns/streaming.md) - Gerçek zamanlı veri işleme
- [API Referansı](../api/index.md) - Çekirdek API belgeleri
- [Örnekler](../recipes/index.md) - Pratik örnekler
