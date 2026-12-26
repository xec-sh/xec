---
title: "Bileşim"
description: "Yürütme temel yapı taşlarını birleştirerek iş akışları oluşturma"
slug: "/tr/docs/core/execution-engine/api/composition"
locale: "tr"
canonicalId: "core/execution-engine/api/composition"
canonicalSha256: "938ff5fc2ee2c370"
---

# Bileşim {#composition}

Bileşim, basit ve yeniden kullanılabilir bileşenleri gelişmiş otomasyon kalıpları halinde bir araya getirerek karmaşık yürütme iş akışları oluşturmayı sağlar.

## Genel Bakış {#overview}

Tiplendirilmiş hedef bağlamlarını, tembel (lazy) komutları, boru hatlarını ve sınırlı paralel grupları birleştirin. Bağımlılıklara sahip iş akışları için Xec görevlerini yeniden kullanın. Aşağıdaki her örnek, kendi gerektirdiği girdileri tanımlar.

## Fonksiyon Bileşimi {#function-composition}

### Temel Bileşim {#basic-composition}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function production(engine: CallableExecutionEngine) {
  return engine.env({ NODE_ENV: 'production' }).timeout('2m');
}
await production($)`pnpm build`;
```

### Komut Fabrikaları {#command-factories}

```typescript
// Create reusable command factories
function createBuildCommand(env: string) {
  return $`npm run build`
    .env({ NODE_ENV: env })
    .timeout(60000)
    .cwd('/app');
}

// Use factories
await createBuildCommand('production');
await createBuildCommand('staging');

// Parameterized factories
function createDeployCommand(options: {
  environment: string;
  region: string;
  version: string;
}) {
  return $`deploy.sh`
    .env({
      ENVIRONMENT: options.environment,
      AWS_REGION: options.region,
      VERSION: options.version
    })
    .timeout(300000);
}
```

## Boru Hattı Bileşimi {#pipeline-composition}

### Doğrusal Boru Hatları {#linear-pipelines}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

async function runPipeline(input: string) {
  let pipeline: ProcessPromise = $.with({ stdin: input })`jq '.items[] | select(.active)'`;
  pipeline = pipeline.pipe($`jq -s length`);
  return pipeline.json<number>();
}

console.log(await runPipeline(JSON.stringify({ items: [{ active: true }] })));
```

### Dallanan Boru Hatları {#branching-pipelines}

```typescript
import { $ } from '@xec-sh/core';

const input = JSON.stringify({ items: [1, 2, 3] });
const [formatted, count] = await Promise.all([
  $.with({ stdin: input })`jq .`.text(),
  $.with({ stdin: input })`jq '.items | length'`.json<number>(),
]);
console.log(formatted, count);
```

## Paralel Bileşim {#parallel-composition}

### Eşzamanlı Yürütme {#concurrent-execution}

```typescript
import { $, parallel } from '@xec-sh/core';

const servers = ['web-1.example.com', 'web-2.example.com'];
const probes = servers.map(host => $.ssh({ host, username: 'deploy' })`systemctl is-active api`.nothrow());
const outcomes = await parallel(probes, { maxConcurrent: 3 });
outcomes.results.forEach((result, index) => console.log(servers[index], result));
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Service checks failed');
```

### Dağıtma ve Toplama (Fan-out/Fan-in) {#fan-outfan-in}

```typescript
import { $, parallel, type ProcessPromise } from '@xec-sh/core';

async function sumBatches(values: number[]) {
  const batches: ProcessPromise[] = [];
  for (let offset = 0; offset < values.length; offset += 10) {
    batches.push($.with({ stdin: JSON.stringify(values.slice(offset, offset + 10)) })`jq add`);
  }
  const outcomes = await parallel(batches, { maxConcurrent: 4 });
  if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Batch failed');
  return outcomes.succeeded.reduce((total, result) => total + result.json<number>(), 0);
}

console.log(await sumBatches([1, 2, 3]));
```

## Sıralı Bileşim {#sequential-composition}

### Sıralı İşlemler {#ordered-operations}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
await $`pnpm test`;
```

### Bağımlı İşlemler {#dependent-operations}

```typescript
import { $ } from '@xec-sh/core';

const revision = (await $`git rev-parse HEAD`.text()).trim();
await $`pnpm build`.env({ SOURCE_REVISION: revision });
await $`pnpm test`;
```

## Koşullu Bileşim {#conditional-composition}

### Çalışma Zamanı Dallanması {#runtime-branching}

```typescript
import { $ } from '@xec-sh/core';

async function check(options: { build: boolean; integration: boolean }) {
  if (options.build) await $`pnpm build`;
  await $`pnpm test:unit`;
  if (options.integration) await $`pnpm test:integration`;
}
await check({ build: true, integration: process.env.CI === 'true' });
```

### Strateji Deseni {#strategy-pattern}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type Target = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;
const inspect = (target: Target) => target`node --version`.text();

console.log(await inspect($.local()));
console.log(await inspect($.ssh({ host: 'worker.example.com', username: 'deploy' })));
console.log(await inspect($.docker('worker')));
```

## Üst Düzey Bileşimler {#higher-order-compositions}

### Komut Dekoratörleri {#command-decorators}

```typescript
import { $ } from '@xec-sh/core';

async function measure<T>(name: string, command: PromiseLike<T>): Promise<T> {
  const started = performance.now();
  try {
    return await command;
  } finally {
    console.log(name, performance.now() - started);
  }
}
await measure('build', $`pnpm build`);
```

### Monadik Bileşim {#monadic-composition}

```typescript
import { $ } from '@xec-sh/core';

const config = await $`cat config.json`.json<{ database: { host: string } }>();
console.log(config.database.host);
```

Çıktı yöntemi `then`, `catch` ve `finally` ile birleştirilebilen bir promise döndürür. Genel (generic) bir JSON tipi beklenen yapıyı tanımlar. Güvenilmeyen kaynaklardan gelen verileri kullanmadan önce doğrulayın.

## İş Akışı Bileşimi {#workflow-composition}

### Karmaşık İş Akışları {#complex-workflows}

```yaml
tasks:
  install:
    command: pnpm install --frozen-lockfile
  build:
    dependsOn: [install]
    command: pnpm build
  test:
    dependsOn: [build]
    command: pnpm test
  check:
    dependsOn: [test]
    command: pnpm lint
```

## En İyi Uygulamalar {#best-practices}

### Yapılması Gerekenler ✅ {#dos-}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function configureBuild(engine: CallableExecutionEngine, cwd: string) {
  return engine.cd(cwd).env({ NODE_ENV: 'production' }).timeout('2m');
}

await configureBuild($, '/srv/app')`pnpm build`;
```

### Kaçınılması Gerekenler ❌ {#donts-}

Bağımlılık sıralamasını Xec görevlerinde, veri dönüşümlerini ise küçük ve tiplendirilmiş fonksiyonlarda tutun. Komut hatalarını koruyun ve başarısız olan işlemi açıkça belirleyin. Bilinmeyen bir aktarım sonucunun ardından dağıtımı yinelemek için gerçek durumun kontrol edilmesi gerekir.

## Uygulama Ayrıntıları {#implementation-details}

Komut yapılandırması, boru hattı yürütmesi ve sonuç işleme çekirdek motor tarafından uygulanır. Bağımlılık zamanlaması Xec görevlerine aittir. Yukarıdaki görev grafiğini `xec run check` ile çalıştırın.

## Ayrıca Bakınız {#see-also}

- [Yürütme API'si](/tr/docs/core/execution-engine/api/execution-api)
- [Zincirleme](/tr/docs/core/execution-engine/api/chaining)
- [Paralel Yürütme](/tr/docs/core/execution-engine/performance/parallel-execution)
- [Hata Yönetimi](/tr/docs/core/execution-engine/features/error-handling)
