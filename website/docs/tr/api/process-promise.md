---
title: "ProcessPromise API"
description: "Komut yürütme için zincirlenebilir promise arayüzü"
slug: "/tr/docs/api/process-promise"
locale: "tr"
canonicalId: "api/process-promise"
canonicalSha256: "01d047582c9d279c"
source_files:
  - packages/core/src/core/process-context.ts
  - packages/core/src/core/result.ts
  - packages/core/src/types/process.ts
---

# ProcessPromise API {#processpromise-api}

## Uygulama Referansı {#implementation-reference}

**Kaynak Dosyalar:**
- `packages/core/src/core/process-context.ts` - Tüm ProcessPromise yöntemlerini oluşturur ve ekler
- `packages/core/src/core/result.ts` - Bir ProcessPromise'in çözümlendiği `ExecutionResult` nesnesi
- `packages/core/src/types/process.ts` - `ProcessPromise` ve `ProcessHandle` tipleri

## Sınıf: ProcessPromise {#class-processpromise}

Bir komutu temsil eden zincirlenebilir, tembel (lazy) bir promise. `await` edilene, `for await` ile yinelenene veya `.start()` / `.spawned` / `.child` / `.pid` özelliklerinden biri okunana kadar hiçbir şey çalışmaz. `Promise<ExecutionResult>` arayüzünü uygular. Komutları `` $`cmd` `` veya `$.exec()` ile oluşturun ve sonucu `await` ile bekleyin.

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

const command: ProcessPromise = $`node --version`;
const result = await command;
console.log(result.text());
```

### Özellikler {#properties}

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessProperties = Pick<ProcessPromise, 'stdin' | 'pid' | 'spawned' | 'child' | 'exitCode'>;
```

`stdout` ve `stderr`, `ProcessPromise` üzerinde akış (stream) özellikleri **değildir** — bu adlar aşağıdaki yapılandırıcı yöntemler tarafından alınmıştır. Çıktıyı ulaştığı anda okumak için `.child.stdout` / `.child.stderr` özelliklerini (`.spawned` çözümlendikten sonra kullanılabilir) kullanın veya promise'in kendisini `for await` ile yineleyin.

## Zincirleme Yöntemleri {#chaining-methods}

### pipe() {#pipe}

Komutun çıktısını başka bir yere yönlendirin.

`pipe(target: PipeTarget, ...values: unknown[]): ProcessPromise`

**Parametreler:**
- `target` - Bir komut dizisi, başka bir `ProcessPromise`, bir `Command` nesnesi, bir `Transform`/`Writable` akışı, bir satır işleme fonksiyonu `(line: string) => void`, bir koşullu fonksiyon `(result: ExecutionResult) => Command | string | null` veya şablon değişmezi (template literal — `.pipe` yönteminin kendisini etiket olarak çağırarak)

**Döndürür:** Yönlendirilen komut için yeni `ProcessPromise`

**Örnek:**
```typescript
import { $ } from '@xec-sh/core';

// Simple pipe
await $`cat file.txt`.pipe('grep pattern');

// Multiple pipes
await $`printf 'b\na\nb\n'`
  .pipe('sort')
  .pipe('uniq');

// With template literals — .pipe itself is a tag
const pattern = 'error';
await $`journalctl -u app`.pipe`grep ${pattern}`;
```

Enterpole edilen değerler, tıpkı ana etikette olduğu gibi hedef kabuk için kaçış karakterleriyle (escaping) korunur: yukarıdaki `pattern`, içeriği ne olursa olsun `grep` komutuna tek bir argüman olarak ulaşır. Kabuğun yorumlamasını istediğiniz sözdizimini iletmek istediğinizde düz bir dize (string) kullanın.

:::caution 0.11.0 Sürümündeki Değişiklik
0.11.0 sürümünden önce etiketli biçim enterpolasyonlarını kaçış işlemine tabi **tutmuyor**, doğrudan birleştiriyordu; bu nedenle `;` veya `|` içeren bir değer kabuk sözdizimi olarak okunuyordu. Bir boru hattı (pipeline) kurmak için buna güveniyorsanız, bunun yerine komutu bir dize olarak iletin.
:::

### nothrow() {#nothrow}

Sıfır olmayan çıkış kodlarında hata fırlatılmasını önleyin.

`nothrow(): ProcessPromise`

**Döndürür:** Hata durumunda fırlatma yapmayacak ProcessPromise

**Örnek:**
```typescript
import { $ } from '@xec-sh/core';

// Check if file exists without throwing
const result = await $`test -f file.txt`.nothrow();
if (result.ok) {
  console.log('File exists');
} else {
  console.log('File does not exist');
}
```

### quiet() {#quiet}

Terminale giden stdout/stderr çıktısını bastırın (çıktı sonuç üzerinde yakalanmaya devam eder).

`quiet(): ProcessPromise`

**Döndürür:** Çıktısı bastırılmış ProcessPromise

**Örnek:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm install`.quiet();
```

`.verbose()` adında bir zincirleme yöntemi yoktur. Eşdeğeri, en üst düzeydeki `$` üzerinde bir ayarlayıcı olan `$.verbose = true` (her komutu çalıştırmadan önce gizli bilgileri maskeleyerek stderr'e yazdırır) veya herhangi bir motor örneğinde `.config.set({ verbose: true })` çağrısıdır.

### timeout() {#timeout}

Belirli bir sürenin ardından komutu başarısız sayın.

`timeout(duration: number | string, timeoutSignal?: string): ProcessPromise`

**Parametreler:**
- `duration` - Milisaniye veya `'30s'`, `'5m'` gibi bir süre dizesi
- `timeoutSignal` - Zaman aşımında gönderilecek sinyal (varsayılan: `'SIGTERM'`)

**Döndürür:** Zaman aşımına sahip ProcessPromise

Zaman aşımı komutu reddeder. Adaptörler genelinde sınıflandırılmış nedenini işlemek için `ExecutionError.kind` üzerinde dallanın. Node yerel adaptörü `TimeoutError` hatasını korur. İşlem sonlandırmanın doğrulanamaması kendi hatasına sahiptir.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`slow-command`.timeout('5s');
} catch (error) {
  if (error instanceof ExecutionError && error.kind === 'timeout') {
    console.log('Command timed out');
  }
}
```

**Örnek:**
```typescript
import { $ } from '@xec-sh/core';

// Timeout after 5 seconds
await $`slow-command`.timeout('5s');

// Custom signal on timeout
await $`server`.timeout('10s', 'SIGKILL');
```

## Ortam Yöntemleri {#environment-methods}

### cwd() {#cwd}

Çalışma dizinini ayarlayın.

`cwd(path: string): ProcessPromise`

**Parametreler:**
- `path` - Çalışma dizini yolu

**Döndürür:** Çalışma dizini ayarlanmış ProcessPromise

**Örnek:**
```typescript
import { $ } from '@xec-sh/core';

// Run in specific directory
await $`npm run build`.cwd('/project');

// Chain with other methods
await $`git pull`
  .cwd('/repo')
  .quiet()
  .timeout('30s');
```

### env() {#env}

Ortam değişkenlerini ayarlayın.

`env(variables: Record<string, string>): ProcessPromise`

**Parametreler:**
- `variables` - Ortam değişkenleri nesnesi

**Döndürür:** Ortam değişkenleri ayarlanmış ProcessPromise

**Örnek:**
```typescript
import { $ } from '@xec-sh/core';

// Set environment variables
await $`npm start`.env({
  NODE_ENV: 'production',
  PORT: '3000'
});

// Add a required value to the inherited process environment
const apiKey = process.env.API_KEY;
if (!apiKey) throw new Error('API_KEY is required');
await $`deploy`.env({ API_KEY: apiKey });
```

### shell() {#shell}

Yürütme için kabuğu ayarlayın.

`shell(shell: string | boolean): ProcessPromise`

**Parametreler:**
- `shell` - Kabuk yolu veya kabuk olmadan yürütmek için `false`

**Döndürür:** Kabuk yapılandırması ayarlanmış ProcessPromise

**Örnek:**
```typescript
import { $ } from '@xec-sh/core';

// Use specific shell
await $`echo $SHELL`.shell('/bin/zsh');

// Disable shell (direct execution)
await $`node script.js`.shell(false);
```

## Girdi/Çıktı Yöntemleri {#inputoutput-methods}

### stdin {#stdin}

Bir yöntem değil — hemen kullanılabilen yazılabilir bir akış özelliğidir. Yazma işlemleri arabelleğe alınır ve işlem gerçekten başlatıldığında iletilir; bu nedenle önce `.start()` çağırmaya gerek yoktur.

`readonly stdin: NodeJS.WritableStream`

**Örnek:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

// String input
const p = $`cat`;
p.stdin.write('Hello, World!\n');
p.stdin.end();
await p;

// Stream input
const sorted = $`sort`;
fs.createReadStream('input.txt').pipe(sorted.stdin);
console.log((await sorted).stdout);
```

Tüm girdiyi baştan sağlamak için bunun yerine `.exec()` / `execute()` aracılığıyla `Command` nesnesinin bir parçası olarak iletin veya yukarıdaki gibi yazıp sonlandırın; argüman olarak bir değer alan `.stdin(input)` zincirleme yöntemi yoktur.

### kill() {#kill}

İşlemi — ve başlattığı her şeyi — sonlandırın. Yerel, Docker ve Kubernetes için bu yalnızca doğrudan alt işleme değil, tüm işlem ağacına sinyal gönderir; böylece `sh -c 'node server.js'` sunucuyu yetim (orphan) bırakmaz.

`kill(signal?: NodeJS.Signals): void`

**Parametreler:**
- `signal` - Gönderilecek sinyal (varsayılan: `'SIGTERM'`)

**Örnek:**
```typescript
import { $ } from '@xec-sh/core';

const proc = $`node -e 'setInterval(() => {}, 1000)'`.nothrow().start();
await proc.spawned;
proc.kill('SIGTERM');
const result = await proc;
console.log(result.signal, result.exitCode);
```

### start() / spawned / child / pid {#start--spawned--child--pid}

Komutlar tembeldir (lazy) — promise `await` edilene, yinelenene veya bunlardan birine dokunulana kadar hiçbir şey çalışmaz.

`start(): ProcessPromise`

`readonly spawned: Promise<ProcessHandle>`

`readonly child?: ProcessHandle`

`readonly pid?: number`

`start()`, sonucu beklemeden yürütmeyi başlatır. `.spawned`, komut gerçekten çalışmaya başladığında çözümlenir (başlatma asenkrondur — bir SSH "işlemi" önce bir bağlantı gerektirir). `.child` ve `.pid`, dolaylı olarak `.start()` çağrısı yapan senkron okumalardır — bu nedenle her ikisine de dokunmak yan etki olarak yürütmeyi başlatır.

`ProcessHandle` (`.child` özelliğinin türü ve `.spawned` promise'inin çözümlendiği değer) ortamlar arasında tekdüzedir:

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessHandle = Awaited<ProcessPromise['spawned']>;

function reportHandle(handle: ProcessHandle) {
  console.log(handle.pid);
  handle.stdout?.on('data', chunk => console.log(chunk.toString()));
}
```

**Örnek:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`long-server-process`.start();
const handle = await p.spawned;
console.log('pid:', handle.pid);
handle.stdout?.on('data', chunk => console.log(chunk.toString()));
```

## Çıktı Yöntemleri {#output-methods}

### lines() {#lines}

Komut tamamlandığında çıktıyı satır dizisi olarak alın. Bu düz bir promise'dir, asenkron bir yinelenebilir (async iterable) değildir — `for await` dönüş değeri üzerinde doğrudan çalışmaz.

`lines(): Promise<string[]>`

**Örnek:**
```typescript
import { $ } from '@xec-sh/core';

const lines = await $`ls -la`.lines();
lines.forEach(line => console.log(line));
```

Bir satır `\n` veya `\r\n` ile biter ve sonlandırıcı hiçbir zaman satırın parçası değildir: Windows'ta çalıştırılan bir komut veya herhangi bir yerden çağrılan bir Windows aracı, POSIX eşdeğeriyle aynı diziyi döndürür. Tek başına bir `\r` olduğu gibi bırakılır — bu bir satır sonu değil, bir ilerleme çubuğunun satır başına dönmek için yazdığı karakterdir.

Satırları komut bittikten sonra değil geldikçe işlemek için `ProcessPromise`'in kendisini yineleyin — aşağıdaki [Asenkron Yineleme](#async-iteration) bölümüne bakın.

### json() {#json}

Kırpılmış (trimmed) çıktıyı JSON olarak ayrıştırın.

`json<T = any>(): Promise<T>`

**Tip Parametreleri:**
- `T` - Beklenen JSON tipi

**Döndürür:** Ayrıştırılmış JSON'a çözümlenen promise

**Örnek:**
```typescript
import { $ } from '@xec-sh/core';

// Parse JSON output
const data = await $`cat package.json`.json();
console.log(data.name, data.version);

// With type
interface Config {
  host: string;
  port: number;
}
const config = await $`cat config.json`.json<Config>();
```

### text() {#text}

Kırpılmış (trimmed) çıktıyı bir dize olarak alın.

`text(): Promise<string>`

**Döndürür:** Çıktı metnine çözümlenen promise

**Örnek:**
```typescript
import { $ } from '@xec-sh/core';

const content = await $`cat README.md`.text();
console.log(content);
```

### buffer() {#buffer}

Çıktıyı bir `Buffer` olarak alın. Bu şekilde — `await` etmeden önce doğrudan `ProcessPromise` üzerinde — çağrıldığında önceden çözümlenmiş `stdout` dizesini yeniden kodlar; bu nedenle ikili (binary) veriler için güvenli **değildir**.

`buffer(): Promise<Buffer>`

**Örnek:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

const lossy = await $`cat image.png`.buffer();          // corrupts binary output
const exact = (await $`cat image.png`).buffer();        // the awaited result's buffer() — binary-safe
fs.writeFileSync('copy.png', exact);
```

### cache() {#cache}

Bu tek komutun sonucunu önbelleğe alın. Komut + çalışma dizini + ortam + hedef (sunucu/konteyner/pod) ile anahtarlanır; böylece farklı makinelere karşı çalıştırılan özdeş komutlar asla çakışmaz.

`cache(options?: { key?: string; ttl?: number; invalidateOn?: string[] }): ProcessPromise`

**Parametreler:**
- `options.key` - Hesaplanan önbellek anahtarını geçersiz kılın
- `options.ttl` - Milisaniye cinsinden yaşam süresi (varsayılan: 60000)
- `options.invalidateOn` - Diğer önbellek anahtarlarıyla eşleştirilen ve başarılı bir çalıştırmada önbellekten çıkarılan glob tarzı desenler

**Örnek:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`curl https://api.example.com/data`.cache({ ttl: 5000 });
```

## Gelişmiş Yöntemler {#advanced-methods}

### retry {#retry}

`ProcessPromise` üzerinde `.retry()` yöntemi yoktur. Bunun yerine, her ikisi de aynı `RetryOptions` yapısını alan iki gerçek alternatif mevcuttur:

```typescript
import type { RetryOptions } from '@xec-sh/core';

const options = {
  maxRetries: 3,
  initialDelay: 100,
  maxDelay: 30_000,
  backoffMultiplier: 2,
  jitter: true,
  isRetryable: result => result.exitCode === 75,
  onRetry: (attempt, result, nextDelay) => console.log(attempt, result.exitCode, nextDelay),
} satisfies RetryOptions;
```

Tek başına dışa aktarılan `retry()`, tek bir çağrıyı sarmalar ve `CommandError` fırlattığı sürece yeniden dener (`CommandError` dışındaki bir fırlatma hata olarak kabul edilir ve hemen yayılır). Denemelerin tükenmesi, her denemenin sonucunu taşıyan `RetryError` fırlatır:

```typescript
import { $ } from '@xec-sh/core';

import { retry } from '@xec-sh/core';

const result = await retry(() => $`flaky-command`, { maxRetries: 5, initialDelay: 1000 });
```

`$.retry(options)` bir **motor** zincirleme yöntemidir — bir `ProcessPromise` yöntemi değil, kendisi üzerinden çalıştırılan her komuta yeniden deneme uygulayan yeni bir motor döndürür:

```typescript
import { $ } from '@xec-sh/core';

await $.retry({ maxRetries: 5 })`network-request`;
```

### signal() {#signal}

Bir iptal sinyali (abort signal) sağlayın.

`signal(signal: AbortSignal): ProcessPromise`

**Parametreler:**
- `signal` - İptal için AbortSignal

**Örnek:**
```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();

// Cancel after timeout
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  // Aborting kills the process, so this is a CommandError carrying the
  // signal it died from — not a generic AbortError.
  if (error instanceof CommandError && error.signal) {
    console.log('Cancelled:', error.signal);
  }
}
```

## Asenkron yineleme {#async-iteration}

Bir `ProcessPromise`'in kendisi asenkron olarak yinelenebilirdir; komutun bitmesini beklemek yerine satırları geldikçe akış halinde sunar — takip (follow) tarzı bir komut için çalışmasını sağlayan şey budur:

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f log.txt`) {
  console.log('Log:', line);
}
```

`.stdout(customWritable)`, çıktıyı o yazılabilir akışa yönlendirir. Metin parçalarını tüketirken bir geri çağırma (callback) kullanın veya işlemi yazılabilir bir hedefe bağlarken `.pipe(writable)` kullanın. Akış davranışını komutu başlatmadan önce ayarlayın. Komut sonucu, o hedefin yakalama politikasını yansıtır.

## Sonuç Özellikleri {#result-properties}

### ExecutionResult {#executionresult}

`await` edilen bir `ProcessPromise`'in çözümlendiği nesne:

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

const result: ExecutionResult = await $`node --version`;
console.log(result.text(), result.duration, result.startedAt, result.finishedAt);
const bytes: Buffer = result.buffer();
```

**Örnek:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`echo hello`.nothrow();

console.log(result.stdout);    // "hello\n"
console.log(result.stderr);    // ""
console.log(result.exitCode);  // 0
console.log(result.ok);        // true
console.log(result.duration);  // e.g. 15
```

`ExecutionResult`, genel tamamlanmış çıktı sözleşmesidir. `.buffer()` yöntemi yakalanan özgün baytları sunarken `.text()`, `.json()` ve `.lines()` çözümlenmiş görünümler sağlar.

## Hata İşleme {#error-handling}

### CommandError {#commanderror}

Bir komut sıfır olmayan bir çıkış koduyla sonlandığında fırlatılır (`nothrow()` kullanılmadığı sürece). `ProcessError` sınıfı yoktur — gerçek adı `CommandError`'dır ve temel `ExecutionError` sınıfından türer:

```typescript
import type { CommandError } from '@xec-sh/core';

type CommandFailure = Pick<CommandError,
  'command' | 'exitCode' | 'signal' | 'stdout' | 'stderr' | 'duration' | 'callSite'>;
```

**Örnek:**
```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Exit code:', error.exitCode);
    console.log('Error output:', error.stderr);
    console.log('Duration:', error.duration, 'ms');
  }
}
```

## Performans Özellikleri {#performance-characteristics}

Tembel (lazy) oluşturma, bir komutun yürütmeden önce yapılandırılmasına olanak tanır. İş yükünüzün kullandığı adaptörler ve yakalama politikasıyla aktarım hızını ve bellek kullanımını ölçün. Varsayılan `maxBuffer` sınırı, yapılandırılmadığı sürece `Command` düzeyinde ayarlanmamıştır (kırpma yapılmaz); ayarlandığında bu sınırın aşılması sessizce kırpmak yerine `MaxBufferExceededError` fırlatır.

## Kullanım Desenleri {#usage-patterns}

### Sıralı Yürütme {#sequential-execution}

```typescript
import { $ } from '@xec-sh/core';

// Chain commands sequentially
await $`npm install`;
await $`npm test`;
await $`npm run build`;
```

### Paralel Yürütme {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

// Install before starting independent checks
await $`npm install`.quiet();
const [build, lint, test] = await Promise.all([
  $`npm run build`.quiet(),
  $`npm run lint`.nothrow(),
  $`npm test`.timeout('60s')
]);
```

### Hata Kurtarma {#error-recovery}

```typescript
import { $ } from '@xec-sh/core';

// Try primary, fallback to secondary
const result = await $`primary-command`.nothrow();
if (!result.ok) {
  await $`fallback-command`;
}
```

### Akış İşleme {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

// Process a live stream of filenames as they're found
for await (const file of $`find . -name "*.log"`) {
  const { size } = await fs.promises.stat(file);
  console.log(`${file}: ${size} bytes`);
}
```

## İlgili Dokümantasyon {#related-documentation}

- [Yürütme Motoru](./execution-engine.md) - ProcessPromise oluşturan motor
- [Tipler](./types.md) - TypeScript tip tanımları
- [Hata İşleme](../guides/advanced/error-handling.md) - Hata işleme desenleri
- [Akış İşleme](../scripting/patterns/streaming.md) - Akış desenleri
