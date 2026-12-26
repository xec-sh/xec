---
title: "Execution API"
description: "Komut çalıştırmak için çekirdek arayüz"
slug: "/tr/docs/core/execution-engine/api/execution-api"
locale: "tr"
canonicalId: "core/execution-engine/api/execution-api"
canonicalSha256: "b173ab6b3b32d512"
---

# Execution API {#execution-api}

Çekirdek çalıştırma API'si, tüm ortamlarda tutarlı ve güçlü bir sözdizimiyle komut çalıştırmak için temel arayüzü sağlar.

## Genel Bakış {#overview}

Execution API (`packages/core/src/core/execution-engine.ts`) şunları sağlar:

- Doğal komut çalıştırma için **şablon dizgisi (template literal) sözdizimi**
- Birleştirilebilir işlemler için **metot zincirleme**
- Bağdaştırıcılar arasında **ortam geçişi**
- Varsayılanlarla **yapılandırma birleştirme**
- İzleme için **olay yayını**
- Tür güvenliğiyle **sonuç yönetimi**

## Çekirdek API {#core-api}

### Şablon Dizgisiyle Çalıştırma {#template-literal-execution}

```typescript
import { $ } from '@xec-sh/core';

// Basic execution
const listing = await $`ls -la`.text();
console.log(listing);

// With variables
const file = 'document.txt';
await $`cat ${file}`;

// Multi-line commands
await $`
  cd /app
  npm install
  npm run build
`;
```

### ExecutionEngine Sınıfı {#executionengine-class}

```typescript
import { ExecutionEngine } from '@xec-sh/core';

// Create custom instance
const engine = new ExecutionEngine({
  shell: '/bin/zsh',
  cwd: '/home/user',
  env: {
    NODE_ENV: 'production'
  }
});

// A raw ExecutionEngine instance isn't callable as a template tag itself —
// only $ and the contexts it returns (from .local(), .ssh(), ...) are.
// Use .run() directly:
await engine.run`command`;
```

Buradaki `shell` iki şeyi aynı anda belirler: komutu hangi kabuğun (shell) çalıştıracağını ve arasına yerleştirilen (interpolated) değerlerin hangi lehçeye göre kaçış karakterleriyle sarmalanacağını. Linux'tan `cmd.exe` ya da Windows'tan `bash` belirtildiğinde, komutu ayrıştıracak olan kabukla eşleşen kaçış uygulanır — ikisinin birbiriyle çelişmesine asla izin verilmez.

:::caution 0.11.0 Sürümünde Değişti
Yapıcıya (constructor) geçirilen `shell` önceden hiçbir şeyi yapılandırmıyordu: yalnızca `$.defaults({ shell })` ve komut bazlı `.shell(...)` etkili oluyordu. Oluşturma aşamasında ayarlayıp başka bir yerde geçici çözüme başvurduysanız, bu geçici çözümü kaldırın.
:::

### Bağdaştırıcı Seçimi {#adapter-selection}

```typescript
// Local execution (default)
await $`local-command`;
await $.local()`explicit-local`;

// SSH execution
await $.ssh({ host: 'server', username: 'user' })`remote-command`;

// Docker execution
await $.docker({ container: 'app' })`container-command`;

// Kubernetes execution
await $.k8s({ pod: 'worker', namespace: 'default' })`pod-command`;
```

## Komut Oluşturma {#command-building}

### Dizgi Enterpolasyonu {#string-interpolation}

```typescript
// Safe interpolation
const userInput = "'; rm -rf /";
await $`echo ${userInput}`;  // Automatically escaped

// Array expansion
const files = ['file1.txt', 'file2.txt', 'file3.txt'];
await $`cat ${files}`;  // Expands to: cat file1.txt file2.txt file3.txt
```

Nesneden bayrağa (object-to-flags) dönüşüm yoktur — bir nesneyi enterpole etmek onu JSON olarak dizgeleştirir, bu da genellikle istediğiniz şey değildir. Bayrak listesini kendiniz oluşturun:

```typescript
const options = { verbose: true, recursive: true };
const flags = [
  options.verbose && '--verbose',
  options.recursive && '--recursive',
].filter(Boolean);
await $`rsync ${flags} source/ dest/`;
```

### Komut Seçenekleri {#command-options}

Tek bir `.options()` çağrısı yoktur — her seçenek `ProcessPromise` üzerinde kendi zincirlenebilir metodudur ya da metot olarak sunulmayan seçenekler için (`maxBuffer` gibi) şablon etiketi çalışmadan önce motor üzerinde `.with()` içine geçirilen bir alandır:

```typescript
// Chainable per-command options
const result = await $`command`
  .timeout(5000)
  .shell('/bin/bash')
  .env({ CUSTOM_VAR: 'value' });

// maxBuffer is set on the engine, not on the ProcessPromise
const result2 = await $.with({ maxBuffer: 10 * 1024 * 1024 })`command`;  // 10MB
```

## Ortam Yapılandırması {#environment-configuration}

### Çalışma Dizini {#working-directory}

```typescript
// Change working directory
await $`pwd`.cwd('/tmp');  // Outputs: /tmp

// Chain with cd()
const project = $.cd('/project');
await project`npm install`;
await project`npm test`;

// Temporary directory change
import { within } from '@xec-sh/core';

await within('/tmp', async () => {
  await $`create-temp-files`;
});  // Returns to original directory
```

`within` bir motor metodu değil, bağımsız bir fonksiyondur — `$.within` yoktur. Ayrıca yalnızca bir `cwd` dizgisi yerine tam bir yapılandırma nesnesi (`within({ cwd: '/tmp', defaultEnv: {...} }, fn)`) ve eşzamanlı (asenkron olmayan) geri çağrılar için `withinSync` adlı eşzamanlı bir karşılık da kabul eder.

### Ortam Değişkenleri {#environment-variables}

```typescript
// Set environment variables
await $`node script.js`.env({
  NODE_ENV: 'production',
  API_KEY: 'secret'
});

// Merge with existing
const production = $.env({ NODE_ENV: 'production' });
await production`npm start`;
```

`.env()` yalnızca devralınan ortama birleştirme yapar — tek bir `Record<string, string>` argümanı alır, ikinci bir seçenek argümanı yoktur ve ortamı tamamen değiştirmenin ya da temizlemenin bir yolu yoktur.

### Kabuk Yapılandırması {#shell-configuration}

```typescript
// Use specific shell
await $`echo $0`.shell('/bin/zsh');

// Disable shell (direct execution)
await $`ls`.shell(false);
```

`.shell()` yalnızca bir dizgi (bir kabuk yolu veya adı) ya da mantıksal değer (boolean) kabul eder — ek kabuk bayrakları geçirmek için bir nesne biçimi yoktur. Bunun yerine bu bayrakları komutun kendisine koyun: `` await $`set -eo pipefail; complex-script` ``.

## İşlem Denetimi {#process-control}

### Sinyaller ve Sonlandırma {#signals-and-termination}

```typescript
// Handle signals
const longRunning = $`sleep 100`;

// Send signal
setTimeout(() => longRunning.kill('SIGTERM'), 5000);

// Graceful shutdown
const server = $`node server.js`;
process.on('SIGINT', async () => {
  await server.kill('SIGTERM');
  await new Promise(resolve => setTimeout(resolve, 5000));
  await server.kill('SIGKILL');
});
```

### Abort Controller {#abort-controller}

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), 10_000);
try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof Error && controller.signal.aborted) {
    console.log('Task cancelled');
  } else {
    throw error;
  }
} finally {
  clearTimeout(timer);
}
```

## Girdi/Çıktı Denetimi {#inputoutput-control}

### Standart Girdi {#standard-input}

`stdin` bir metot değil, canlı ve yazılabilir bir akış (stream) olan bir özelliktir. Veriye zaten sahip olup olmadığınıza veya akış olarak iletmek isteyip istemediğinize bağlı olarak bir komuta girdi sağlamanın iki yolu vardır.

Veriye zaten sahipseniz, şablon etiketi çalışmadan önce komut yapılandırmasının bir parçası olarak geçirin:

```typescript
// String input
await $.with({ stdin: 'Hello, World!' })`cat`;

// Buffer input
const data = Buffer.from([0x00, 0x01, 0x02]);
await $.with({ stdin: data })`process-binary`;

// Readable stream input
import { createReadStream } from 'fs';
await $.with({ stdin: createReadStream('input.txt') })`sort`;
```

Ya da doğrudan `.stdin` üzerine yazın — yazma işlemleri ara belleğe alınır ve komut başlar başlamaz iletilir, bu nedenle ayrı bir başlatma adımına gerek yoktur:

```typescript
const proc = $`cat`;
proc.stdin.write('Hello, ');
proc.stdin.write('World!');
proc.stdin.end();
await proc;

// Pipe from another command
await $`generate-data`.pipe($`process-data`);
```

### Standart Çıktı {#standard-output}

```typescript
// Capture output
const result = await $`echo "test"`;
console.log(result.stdout);  // "test\n"

// Stream to file
import { createWriteStream } from 'fs';
const output = createWriteStream('output.txt');
await $`ls -la`.stdout(output);

// Inherit parent process streams — .interactive() sets stdout, stderr and
// stdin to 'inherit' together; stdin specifically isn't settable through
// .stdout()/.stderr()-style chaining since it's a property, not a method
await $`interactive-command`.interactive();

// The same as an engine: $.interactive() returns a configured engine, so a
// command that owns the terminal — npm login, vim, an ssh session — runs
// attached to it. Output goes to the user, not into result.stdout, and a
// human flow deserves no deadline:
await $.interactive()`npm login`.timeout(0);

// Ignore output
await $`noisy-command`
  .stdout('ignore')
  .stderr('ignore');
```

### Standart Hata {#standard-error}

```typescript
// Capture stderr
const result = await $`command 2>&1`;
console.log('Errors:', result.stderr);

// Redirect stderr to stdout
await $`command 2>&1`.stdout(process.stdout);
```

`.stdout()`/`.stderr()` satır bazlı bir geri çağrı fonksiyonu değil, `'pipe' | 'ignore' | 'inherit'` veya bir `Writable` kabul eder. `stdout` ve `stderr` akışlarını satırlar geldikçe ayrı ayrı işlemek için çalışan işlem tanıtıcısından canlı akışları okuyun:

```typescript
const proc = $`test-command`;
const handle = await proc.spawned;
handle.stdout?.on('data', (chunk) => console.log('OUT:', chunk.toString()));
handle.stderr?.on('data', (chunk) => console.error('ERR:', chunk.toString()));
await proc;
```

Yalnızca `stdout` için daha basit seçenek eşzamansız yineleyicidir: `for await (const line of $\`test-command\`)` — yalnızca `stdout` kapsamıyla sınırlı olsa da satırları geldikçe akış halinde iletir.

## Sonuç Yönetimi {#result-handling}

### Sonuç Nesnesi {#result-object}

```typescript
// Result structure
interface ExecutionResult {
  stdout: string;
  stderr: string;
  stdall: string;       // stdout and stderr merged in arrival order
  exitCode: number;
  signal?: string;
  ok: boolean;          // exitCode === 0 && !signal
  cause?: string;        // set when !ok: 'signal: SIGTERM' or 'exitCode: 1'
  command: string;
  duration: number;
  startedAt: Date;
  finishedAt: Date;
  adapter: string;
  host?: string;         // set for SSH
  container?: string;    // set for Docker/Kubernetes
  text(): string;
  json<T = any>(): T;
  lines(): string[];
  buffer(): Buffer;      // exact bytes, binary-safe
  toMetadata(): object;
  throwIfFailed(): void;
}

const result = await $`echo "test"`;
console.log({
  output: result.stdout,
  errors: result.stderr,
  success: result.ok,
  time: result.duration
});
```

`killed` alanı yoktur — sinyalle sonlandırılan bir işlem `signal` ve `ok` üzerinden ayırt edilir (bir sinyal tetiklendiğinde `exitCode` `0` görünse bile `ok` değeri `false` olur).

### Hata Yönetimi {#error-handling}

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error('Command failed:', error.exitCode);
}

const result = await $`test -f config.json`.nothrow();
if (!result.ok) console.error('Configuration file is unavailable');

const checked = await $`test -s config.json`.nothrow();
switch (checked.exitCode) {
  case 0: console.log('Configuration contains data'); break;
  case 1: console.log('Configuration is missing or empty'); break;
  default: throw new Error(`Unexpected check status ${checked.exitCode}`);
}
```

## Olay Sistemi {#event-system}

### Komut Olayları {#command-events}

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine();

// Listen for execution events
$.on('command:start', ({ command, adapter }) => {
  console.log(`Starting: ${command} (${adapter})`);
});

$.on('command:complete', ({ command, exitCode, duration }) => {
  console.log(`Completed in ${duration}ms with code ${exitCode}`);
});

$.on('command:error', ({ command, error }) => {
  console.error(`Failed: ${command}`, error);
});
```

`command:output` olayı yoktur ve `command:start` bir `id` taşımaz — her olayın taşıdığı `timestamp`/`adapter` alanlarının yanında yalnızca `command`, `args`, `cwd`, `shell`, `envKeys` (yalnızca ortam değişkeni *adları*, asla değerleri değil) taşır.

### Özel Olaylar {#custom-events}

```typescript
import { EventEmitter } from 'node:events';
import { $ } from '@xec-sh/core';

const workflow = new EventEmitter<{ progress: [event: { phase: string }] }>();
const report = (event: { phase: string }) => console.log(event.phase);
workflow.on('progress', report);
try {
  workflow.emit('progress', { phase: 'build' });
  await $`pnpm build`;
  workflow.emit('progress', { phase: 'complete' });
} finally {
  workflow.off('progress', report);
}
```

## Yardımcı Metotlar {#utility-methods}

### Metin İşleme {#text-processing}

```typescript
// Get output as text (trimmed)
const text = await $`echo "  text  "`.text();
console.log(text);  // "text" (no whitespace)

// Get output lines
const lines = await $`ls -1`.lines();
lines.forEach(line => console.log(`File: ${line}`));

// Get as JSON
const json = await $`echo '{"key": "value"}'`.json();
console.log(json.key);  // "value"
```

### Mantıksal Kontroller {#boolean-checks}

`.succeeds()`/`.fails()` yoktur — `.nothrow()` kullanın ve `.ok` değerini kontrol edin:

```typescript
// Check if command succeeds
if ((await $`test -f file.txt`.nothrow()).ok) {
  console.log('File exists');
}

// Check if command fails
if (!(await $`test -f missing.txt`.nothrow()).ok) {
  console.log('File does not exist');
}

// Silent check (no output)
const exists = (await $`which node`.quiet().nothrow()).ok;
```

## Performans Seçenekleri {#performance-options}

### Zaman Aşımı Yönetimi {#timeout-management}

```typescript
// Simple timeout
await $`slow-command`.timeout(5000);  // 5 seconds

// Duration strings work too
await $`slow-command`.timeout('5s');

// Timeout with custom signal
await $`server`.timeout(10000, 'SIGTERM');
```

`.timeout()` bir süre (milisaniye veya `'30s'` gibi bir dizgi) ve isteğe bağlı bir sinyal alır — nesne biçimi yoktur. Aynı süre dizgileri, yalnızca `.timeout()` üzerinden değil, `Command` yapılandırmasının kabul edildiği her yerde düz bir `timeout` seçeneği olarak da çalışır: `` $.with({ timeout: '30s' })`server` ``.

### Ara Bellek Sınırları {#buffer-limits}

`maxBuffer` bir `ProcessPromise` metodu değil, bir `Command` yapılandırma alanıdır — şablon etiketi çalışmadan önce `.with()` aracılığıyla ayarlayın. Sınırın aşılması çıktıyı sessizce kırpmak yerine `MaxBufferExceededError` fırlatır.

```typescript
// Set max buffer size
await $.with({ maxBuffer: 100 * 1024 * 1024 })`generate-output`;  // 100MB

// Streaming avoids buffering altogether
await $`infinite-output`.stdout(process.stdout);
```

### Paralel Çalıştırma {#parallel-execution}

```typescript
// Execute commands in parallel
const results = await Promise.all([
  $`command1`,
  $`command2`,
  $`command3`
]);

// With a concurrency limit — parallel() is exported by @xec-sh/core, no
// extra dependency needed
import { parallel } from '@xec-sh/core';

const commands = ['cmd1', 'cmd2', 'cmd3', 'cmd4'];
const { succeeded, failed } = await parallel(commands, { maxConcurrent: 2 });
```

## En İyi Uygulamalar {#best-practices}

### Yapılması Gerekenler ✅ {#dos-}

```typescript
// ✅ Use template literals for safety
const userInput = "dangerous';rm -rf /";
await $`echo ${userInput}`;  // Safe

// ✅ Handle errors appropriately
const result = await $`risky-command`.nothrow();
if (!result.ok) {
  // Handle failure
}

// ✅ Set timeouts for network operations
await $`curl https://api.example.com`.timeout(10000);

// ✅ Use events for monitoring
$.on('command:error', (e) => console.error(e));
```

### Yapılmaması Gerekenler ❌ {#donts-}

Değerleri şablon etiketi üzerinden enterpole edin, komut promise'lerini tamamlanana kadar elde tutun ve ara belleğe alınan çıktıyı `maxBuffer` ile sınırlandırın. Kaynakları `finally` bloğunda kapatın ve başarısız bir işlemi raporlarken nedenini (`cause`) koruyun.

## Uygulama Ayrıntıları {#implementation-details}

Execution API şu dosyalarda uygulanmıştır:
- `packages/core/src/core/execution-engine.ts` - Ana motor, bağdaştırıcı seçimi, zincirleme metotları
- `packages/core/src/core/process-context.ts` - `ProcessPromise` oluşturma ve zincirlenebilir metotları
- `packages/core/src/core/result.ts` - `ExecutionResult`
- `packages/core/src/utils/shell-escape.ts` - Şablon dizgisi enterpolasyonu ve kaçış işleme

## Ayrıca Bakın {#see-also}

- [Şablon Dizgileri](/tr/docs/core/execution-engine/template-literals)
- [Zincirleme](/tr/docs/core/execution-engine/api/chaining)
- [Bileşim](/tr/docs/core/execution-engine/api/composition)
- [Hata Yönetimi](/tr/docs/core/execution-engine/features/error-handling)
