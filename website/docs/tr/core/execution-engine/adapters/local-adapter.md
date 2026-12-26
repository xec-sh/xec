---
sidebar_label: "Yerel Adaptör"
title: "LocalAdapter"
description: "child_process aracılığıyla yerel sistemde komut yürütme"
slug: "/tr/docs/core/execution-engine/adapters/local-adapter"
locale: "tr"
canonicalId: "core/execution-engine/adapters/local-adapter"
canonicalSha256: "500839bc9c6f2698"
---

# LocalAdapter - Yerel Yürütme {#localadapter---local-execution}

LocalAdapter, Node.js `child_process` API'si aracılığıyla yerel sistemde komut yürütme sağlar. Bu, temel ve en yüksek performanslı adaptördür.

## Temel Özellikler {#core-features}

- ✅ `spawn`/`spawnSync` üzerinden doğrudan yürütme
- ✅ Bun çalışma zamanı desteği
- ✅ Senkron ve asenkron yürütme
- ✅ Akış çıktısı işleme
- ✅ Tam işlem kontrolü
- ✅ Minimum ek yük

## Kullanım {#usage}

### Temel Yürütme {#basic-execution}

```typescript
import { $ } from '@xec-sh/core';

// LocalAdapter is used by default
await $`ls -la`;

// Explicit specification
const local = $.local();
await local`pwd`;
```

### Yapılandırma {#configuration}

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine({
  adapters: {
    local: {
      uid: 1000,                // Unix user ID
      gid: 1000,                // Unix group ID
      killSignal: 'SIGTERM',    // Signal for termination
      defaultShell: '/bin/bash' // Default shell
    }
  }
});
```

## Yürütme Modları {#execution-modes}

### Kabuk Modu {#shell-mode}

```typescript
// Automatic shell (true)
await $`echo $HOME && ls *.txt`;

// Specific shell
await $`echo $0`.shell('/bin/zsh');

// Without shell (false) - safer
await $`ls`.shell(false);
```

### Senkron Yürütme {#synchronous-execution}

```typescript
import { LocalAdapter } from '@xec-sh/core';

const adapter = new LocalAdapter();
const result = adapter.executeSync({ command: 'node', args: ['--version'], shell: false });
console.log(result.stdout);
```

## İşlem Yönetimi {#process-management}

### Sinyaller ve Sonlandırma {#signals-and-termination}

```typescript
// Graceful shutdown with timeout
const server = $`node server.js`;

setTimeout(() => {
  server.kill('SIGTERM');  // Graceful termination
  
  setTimeout(() => {
    server.kill('SIGKILL'); // Force termination
  }, 5000);
}, 30000);

await server;
```

### AbortController {#abortcontroller}

```typescript
const controller = new AbortController();

const longTask = $`sleep 100`.signal(controller.signal);

// Cancel after 5 seconds
setTimeout(() => controller.abort(), 5000);

try {
  await longTask;
} catch (error) {
  console.log('Task aborted');
}
```

Node tabanlı yerel adaptörde iptal işlemi, komutun yaşam süresiyle sınırlıdır. Önceden iptal edilmiş bir sinyal işlem oluşturulmasını engeller; tamamlanma, başarısızlık ve zaman aşımı iptal dinleyicisini kaldırır. Komut sonuçlandıktan sonra denetleyiciyi yeniden kullanmak veya iptal etmek önceki işleme sinyal göndermez. Zaman aşımı veya iptal işlemi yine de yapılandırılmış yerel sonlandırma sinyalini kullanır.

## Akış İşleme {#stream-handling}

### Stdin {#stdin}

```typescript
import { $ } from '@xec-sh/core';
import { createReadStream } from 'node:fs';

await $.with({ stdin: 'Hello, World!' })`cat`;
await $.with({ stdin: Buffer.from('binary data') })`cat`;
const input = createReadStream('input.txt');
try {
  await $.with({ stdin: input })`sort`;
} finally {
  input.destroy();
}
```

### Stdout/Stderr {#stdoutstderr}

```typescript
// Redirect to file
import { createWriteStream } from 'fs';
const output = createWriteStream('output.txt');
await $`ls -la`.stdout(output);

// Inherit - output to console
await $`npm install`.stdout('inherit').stderr('inherit');

// Ignore - ignore output
await $`noisy-command`.stdout('ignore');

// Pipe - default, collects output
const result = await $`echo test`.stdout('pipe');
console.log(result.stdout); // 'test\n'
```

## Ortam ve Bağlam {#environment-and-context}

### Çalışma Dizinleri {#working-directory}

```typescript
// Change directory
await $`pwd`.cwd('/tmp');  // Output: /tmp

// Chain with cd
const project = $.cd('/projects/my-app');
await project`npm install`;
await project`npm test`;
```

### Ortam Değişkenleri {#environment-variables}

```typescript
// Add variables
await $`node app.js`.env({
  NODE_ENV: 'production',
  PORT: '3000'
});

// Merge with existing
const withEnv = $.env({ API_KEY: 'secret' });
await withEnv`curl $API_URL`;

// Clear environment
await $`printenv`.env({});  // Empty environment
```

## Hata İşleme {#error-handling}

### Çıkış Kodları {#exit-codes}

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error({ exitCode: error.exitCode, stderr: error.stderr });
}
const result = await $`exit 1`.nothrow();
console.log(result.ok);
```

### Zaman Aşımları {#timeouts}

```typescript
// Execution timeout
try {
  await $`sleep 100`.timeout(1000);  // 1 second
} catch (error) {
  console.log('Command timed out');
}

// With custom signal
await $`server`.timeout(5000, 'SIGINT');
```

## Etkileşimli Mod {#interactive-mode}

```typescript
import { $ } from '@xec-sh/core';

await $`npm init`.interactive();
await $.with({ stdin: process.stdin })`cat`.stdout('inherit').stderr('inherit');
```

## Çalışma zamanı seçimi {#runtime-selection}

Betiği Node, Bun veya Deno ile başlatın. Yerel adaptör bunların ortak `node:child_process` API'sini kullanır; bu nedenle iptal, çıktı iletimi ve temizlik tek bir uygulamayı izler. `preferBun` ve `forceImplementation` seçenekleri Xec 0.12'de kaldırılmıştır; bunları adaptör yapılandırmasından çıkarın.

## Performans {#performance}

### Mod Karşılaştırması {#mode-comparison}

| Mod | Hız | Güvenlik | Kullanım |
|------|-------|----------|-------|
| shell: false | Hızlı | Yüksek | Basit komutlar |
| shell: true | Orta | Orta | Karmaşık boru hatları |
| shell: '/bin/sh' | Hızlı | Orta | POSIX uyumluluğu |
| sync | Çok hızlı | Yüksek | Betikler, CLI |

### Optimizasyonlar {#optimizations}

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
await $`wc -c ${files}`;
```

## Platforma Özgü Komutlar {#platform-specific-commands}

```typescript
import { platform } from 'os';

// Cross-platform commands
const isWindows = platform() === 'win32';
const listCmd = isWindows ? 'dir' : 'ls -la';
await $`${listCmd}`;

// Or through shell
if (isWindows) {
  await $`dir`.shell('cmd.exe');
} else {
  await $`ls -la`.shell('/bin/bash');
}
```

## Hata Ayıklama {#debugging}

### Komut Günlüğü {#command-logging}

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine();

$.on('command:start', ({ command, cwd }) => {
  console.log(`[LOCAL] Executing: ${command} in ${cwd}`);
});

$.on('command:complete', ({ exitCode, duration }) => {
  console.log(`[LOCAL] Completed: exit=${exitCode}, time=${duration}ms`);
});
```

### Ayrıntılı Çıktı {#detailed-output}

```typescript
// Verbose mode
const verbose = $.with({
  stdout: 'inherit',
  stderr: 'inherit'
});

await verbose`npm install`;  // Real-time output
```

## Güvenlik {#security}

### Enjeksiyon Önleme {#injection-prevention}

```typescript
// Dangerous - shell injection
const userInput = "'; rm -rf /";
await $.raw`echo ${userInput}`;  // DON'T DO THIS!

// Safe - automatic escaping
await $`echo ${userInput}`;  // Output: '; rm -rf /

// Even safer - without shell
await $.local().execute({
  command: 'echo',
  args: [userInput],
  shell: false
});
```

### Kaynak Sınırlama {#resource-limitation}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.with({ maxBuffer: 1024 * 1024 })`generate-report`.timeout('5s');
console.log(result.stdout);
```

## Kullanım Örnekleri {#usage-examples}

### Git İşlemleri {#git-operations}

```typescript
async function gitStatus() {
  const status = await $`git status --porcelain`.text();
  if (status) {
    const files = status.split('\n').filter(Boolean);
    console.log(`Changed files: ${files.length}`);
    
    for (const file of files) {
      const [status, path] = file.split(/\s+/);
      console.log(`  ${status}: ${path}`);
    }
  }
}
```

### Sistem İzleme {#system-monitoring}

```typescript
async function systemInfo() {
  const [cpu, memory, disk] = await Promise.all([
    $`top -bn1 | head -5`.text(),
    $`free -h`.text(),
    $`df -h`.text()
  ]);
  
  return { cpu, memory, disk };
}
```

### Derleme Boru Hattı {#build-pipeline}

```typescript
async function build() {
  // Clean
  await $`rm -rf dist`;
  
  // Install dependencies
  await $`npm ci`.stdout('inherit');
  
  // Linting
  const lintResult = await $`npm run lint`.nothrow();
  if (lintResult.exitCode !== 0) {
    console.warn('Lint warnings:', lintResult.stderr);
  }
  
  // Build
  await $`npm run build`;
  
  // Tests
  await $`npm test`;
}
```

## Sorun Giderme {#troubleshooting}

### PATH Sorunları {#path-issues}

```typescript
// Explicit path specification
await $`/usr/local/bin/node script.js`;

// Or through env
await $`node script.js`.env({
  PATH: '/usr/local/bin:/usr/bin:/bin'
});
```

### Kodlama Sorunları {#encoding-issues}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({ encoding: 'latin1' }));
try {
  const result = await run`cat file.txt`;
  console.log(result.stdout);
} finally {
  await run.dispose();
}
```

### Zombi İşlemler {#zombie-processes}

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  await engine.run`long-running-task`;
} finally {
  await engine.dispose();
}
```

## Sonuç {#conclusion}

LocalAdapter, yerel sistemde hızlı ve güvenli komut yürütmenin temelidir. Avantajları:

- **Performans**: minimum ek yük
- **Esneklik**: tam işlem kontrolü
- **Güvenlik**: otomatik kaçış işlemi (escaping)
- **Uyumluluk**: Node.js'in bulunduğu her yerde çalışır
- **Sadelik**: sezgisel API
