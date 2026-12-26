---
title: "Zincirleme"
description: "Çalıştırma motoru üzerinde akıcı yöntem zincirleme"
slug: "/tr/docs/core/execution-engine/api/chaining"
locale: "tr"
canonicalId: "core/execution-engine/api/chaining"
canonicalSha256: "93d82661ce44b847"
---

# Zincirleme {#chaining}

Yöntem zincirleme, birden fazla işlemi tek bir ifadede birbirine bağlayarak akıcı ve okunabilir komut bileşimi sağlar.

## Genel Bakış {#overview}

Zincirleme desteği (`packages/core/src/core/process-context.ts`) şunları sunar:

- Okunabilir kod için **akıcı arayüz**
- Yan etkileri önleyen **değişmez (immutable) işlemler**
- IntelliSense destekli **tip güvenli zincirleme**
- Çalışma zamanı değerlerine dayalı **koşullu zincirleme**
- Karmaşık akışlar için **boru hattı bileşimi**
- Zincir boyunca **hata yayılımı**

## Temel Zincirleme {#basic-chaining}

### Yöntem Zincirleme {#method-chaining}

```typescript
import { $ } from '@xec-sh/core';

// Chain multiple methods
await $`command`
  .cwd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(10000)
  .quiet();

// Each method returns a new instance
const base = $`npm install`;
const production = base.env({ NODE_ENV: 'production' });
const development = base.env({ NODE_ENV: 'development' });
```

`ProcessPromise` üzerinde `.retry()` yoktur — yeniden deneme, halihazırda oluşturulmuş bir komutu değil motoru yapılandırır; çünkü tüm çalıştırmayı yeniden denemek için `execute()` yöntemini sarmalaması gerekir. Bunu şablon etiketinden önce uygulayın: `` $.retry({ maxRetries: 3 })`command` ``.

### Yapılandırma Zincirleme {#configuration-chaining}

```typescript
// Build complex configurations. maxBuffer isn't a ProcessPromise method —
// set it on the engine with .with() before the template tag runs. There is
// no process-priority control (no .nice()).
const result = await $.with({ maxBuffer: 50 * 1024 * 1024 })`build.sh`
  .cwd('/project')
  .env({
    NODE_ENV: 'production',
    API_URL: 'https://api.example.com'
  })
  .timeout(60000)
  .shell('/bin/bash')
  .nothrow();
```

## Boru Zincirleme {#pipe-chaining}

### Komut Boruları {#command-pipes}

```typescript
// Pipe commands together
await $`cat data.json`
  .pipe($`jq '.items[]'`)
  .pipe($`grep "active"`)
  .pipe($`sort`)
  .pipe($`uniq -c`);

// Store intermediate results
const filtered = $`cat large-file.txt`
  .pipe($`grep ERROR`);

const sorted = filtered
  .pipe($`sort -k2`);

const result = await sorted
  .pipe($`head -100`);
```

### Ortamlar Arası Borular {#cross-environment-pipes}

```typescript
// Pipe across different adapters
await $.ssh('server')`cat remote-file.txt`
  .pipe($.docker({ container: 'processor' })`python process.py`)
  .pipe($`gzip > output.gz`);

// Complex pipeline
await $.k8s('pod')`kubectl logs -f`
  .pipe($`grep ERROR`)
  .pipe($.ssh('log-server')`cat >> /var/log/errors.log`);
```

## Akış Zincirleme {#stream-chaining}

### Çıktı Akışı Zincirleri {#output-stream-chains}

`.stdout(stream)` tek bir `Writable` alır — onu birden fazla kez çağırmak bir boru hattı oluşturmaz, yalnızca önceki hedefi değiştirir ve önceki akışlar hiçbir şey almaz. Çıktıyı birden fazla dönüşüm üzerinden yönlendirmek için önce Node akışlarını kendiniz birbirine bağlayın, ardından o zincirin başını tek bir `.stdout()` çağrısına verin:

```typescript
import { Transform } from 'stream';

const uppercase = new Transform({
  transform(chunk, encoding, callback) {
    callback(null, chunk.toString().toUpperCase());
  }
});

const addTimestamp = new Transform({
  transform(chunk, encoding, callback) {
    const timestamp = new Date().toISOString();
    callback(null, `[${timestamp}] ${chunk}`);
  }
});

uppercase.pipe(addTimestamp).pipe(process.stdout);
await $`tail -f app.log`.stdout(uppercase);
```

### Her İki Akışı İşleme {#handling-both-streams}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm test`
  .stdout(chunk => { process.stdout.write(chunk); })
  .stderr(chunk => { process.stderr.write(chunk); });
```

Bu geri çağırma işlevleri (callback) veri parçaları (chunk) alır. Standart çıktı satırları için `.pipe((line: string) => ...)` kullanın veya bir Node akış tüketicisi gerektiğinde süreç tanıtıcısını (process handle) kullanın.

## Koşullu Zincirleme {#conditional-chaining}

### Çalışma Zamanı Koşulları {#runtime-conditions}

```typescript
// Conditional method application
const isProduction = process.env.NODE_ENV === 'production';
const command = $`deploy.sh`;

const configured = isProduction
  ? command.env({ NODE_ENV: 'production' }).timeout(300000)
  : command.env({ NODE_ENV: 'development' }).timeout(60000);

await configured;

// Chain with conditionals
function buildCommand(options: any) {
  let cmd = $`build`;
  
  if (options.verbose) cmd = cmd.env({ VERBOSE: '1' });
  if (options.debug) cmd = cmd.env({ DEBUG: '1' });
  if (options.timeout) cmd = cmd.timeout(options.timeout);
  
  return cmd;
}
```

### Dinamik Zincirleme {#dynamic-chaining}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

let command: ProcessPromise = $`pnpm build`.env({ NODE_ENV: 'production' });
if (process.env.USE_CACHE === '1') command = command.env({ USE_CACHE: '1' });
if (process.env.VERBOSE === '1') command = command.env({ VERBOSE: '1' });
await command.timeout(60_000);
```

## Hata Zinciri İşleme {#error-chain-handling}

### Hata Kurtarma Zincirleri {#error-recovery-chains}

```typescript
// Chain error handlers
await $`primary-command`
  .catch(() => $`fallback-command`)
  .catch(() => $`emergency-command`)
  .catch(() => {
    console.error('All commands failed');
    process.exit(1);
  });

// With specific error handling — retry configures the engine, so it's
// applied before the template tag rather than chained after it
await $.retry({ maxRetries: 3 })`risky-operation`
  .timeout(5000)
  .nothrow()
  .then(result => {
    if (!result.ok) {
      return $`recovery-operation`;
    }
    return result;
  });
```

### Try-Zincir Kalıbı {#try-chain-pattern}

```typescript
// Try multiple approaches
async function executeWithFallbacks(target: string) {
  const attempts = [
    () => $.ssh(target)`command`,
    () => $.docker({ container: target })`command`,
    () => $`command`
  ];
  
  for (const attempt of attempts) {
    const result = await attempt().nothrow();
    if (result.ok) return result;
  }
  
  throw new Error('All attempts failed');
}
```

## Dönüşüm Zincirleri {#transformation-chains}

### Çıktı Dönüşümleri {#output-transformations}

```typescript
import { $ } from '@xec-sh/core';

type Item = { name: string; active: boolean };
const names = await $`cat data.json`
  .json<{ items: Item[] }>()
  .then(data => data.items.filter(item => item.active).map(item => item.name));
console.log(names);

const lines = await $`cat file.txt`.text()
  .then(text => text.split('\n').map(line => line.trim()).filter(Boolean));
console.log(lines);
```

### Veri İşleme Zincirleri {#data-processing-chains}

```typescript
import { $ } from '@xec-sh/core';

type RecordData = { name: string; active: boolean };
const records = await $`generate-csv`.pipe($`csvtojson`).json<RecordData[]>();
const names = records.filter(record => record.active).map(record => record.name.trim());
await $.writeFile('output.json', JSON.stringify(names, null, 2));
```

## Bileşim Kalıpları {#composition-patterns}

### Oluşturucu Kalıbı {#builder-pattern}

```typescript
import { $ } from '@xec-sh/core';

const build = $.cd('/app').env({ NODE_ENV: 'production' }).timeout('2m');
await build`pnpm build`;
```

### Boru Hattı Oluşturucu {#pipeline-builder}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

async function runPipeline(commands: ProcessPromise[]) {
  const [first, ...rest] = commands;
  if (!first) throw new Error('A pipeline needs an input command');
  return rest.reduce((pipeline, command) => pipeline.pipe(command), first);
}

await runPipeline([$`cat data.txt`, $`sort`, $`uniq`]);
```

## Eşzamansız Zincir İşlemleri {#async-chain-operations}

### Promise Zincirleri {#promise-chains}

```typescript
import { $ } from '@xec-sh/core';

await $`git log -5 --oneline`
  .then(result => $.writeFile('recent-commits.txt', result.stdout))
  .finally(() => console.log('History export finished'));
```

### Sıralı Çalıştırma {#sequential-execution}

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

const commands = ['pnpm install --frozen-lockfile', 'pnpm build', 'pnpm test'];
const results: ExecutionResult[] = [];
for (const command of commands) results.push(await $.exec(command));
console.log(results.map(result => result.exitCode));
```

## İleri Düzey Zincirleme {#advanced-chaining}

### Ara Katman Kalıbı {#middleware-pattern}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function configure(engine: CallableExecutionEngine) {
  return engine.timeout('10s').env({ LOG_LEVEL: 'debug' });
}
await configure($)`node --version`;
```

### Dekoratör Kalıbı {#decorator-pattern}

`ProcessPromise` üzerinde `.on()` yoktur — bir komutun örnek başına olay kancaları (event hooks) bulunmaz. Bunun yerine `ProcessPromise` nesnesinin kendisini değil, bir thunk'ı sarmalayarak komutu çalıştırma eylemini dekore edin:

```typescript
// Decorate commands with additional behavior
async function withLogging<T>(run: () => Promise<T>): Promise<T> {
  console.log('Starting...');
  const result = await run();
  console.log('Complete');
  return result;
}

function withTiming<T>(run: () => Promise<T>): () => Promise<T> {
  return async () => {
    const start = Date.now();
    try {
      return await run();
    } finally {
      console.log(`Took ${Date.now() - start}ms`);
    }
  };
}

// Apply decorators
const decorated = withTiming(() => withLogging(() => $`long-operation`));
await decorated();
```

## En İyi Uygulamalar {#best-practices}

### Yapılması Gerekenler ✅ {#dos-}

```typescript
import { $ } from '@xec-sh/core';

let command = $`pnpm build`.env({ NODE_ENV: 'production' });
if (process.env.CI) command = command.timeout('2m');
await command;
```

### Yapılmaması Gerekenler ❌ {#donts-}

Yapılandırmayı koşullu olarak uygularken döndürülen her zincir değerini saklayın. Son komutu veya çıktı yöntemini `await` ile bekleyin ve yalnızca etkileri güvenle tekrarlanabilen işlemler için yeniden denemeleri yapılandırın.

## Uygulama Ayrıntıları {#implementation-details}

Zincirleme şu dosyalarda uygulanmıştır:
- `packages/core/src/core/process-context.ts` - `ProcessPromise` oluşturma ve zincirlenebilir yöntemleri
- `packages/core/src/core/execution-engine.ts` - Motor düzeyinde zincirleme yöntemleri (`.with()`, `.retry()`, `.env()`, ...)
- `packages/core/src/core/pipe-implementation.ts` - `.pipe()`

## Ayrıca Bakınız {#see-also}

- [Çalıştırma API'si](/tr/docs/core/execution-engine/api/execution-api)
- [Bileşim](/tr/docs/core/execution-engine/api/composition)
- [Akış](/tr/docs/core/execution-engine/features/streaming)
- [Hata Yönetimi](/tr/docs/core/execution-engine/features/error-handling)
