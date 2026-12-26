---
title: "ExecutionEngine API"
description: "Çekirdek yürütme motoru (execution engine) API referansı"
slug: "/tr/docs/api/execution-engine"
locale: "tr"
canonicalId: "api/execution-engine"
canonicalSha256: "582ba6f24a78bca2"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/core/process-context.ts
  - packages/core/src/adapters/base-adapter.ts
---

# ExecutionEngine API {#execution-engine-api}

## Uygulama Referansı {#implementation-reference}

**Kaynak Dosyalar:**
- `packages/core/src/core/execution-engine.ts` - Ana motor uygulaması
- `packages/core/src/core/process-context.ts` - ProcessPromise oluşturma ve durum yönetimi
- `packages/core/src/adapters/base-adapter.ts` - Temel bağdaştırıcı (adapter) arayüzü (dahili — dışa aktarılmaz)

## Sınıf: ExecutionEngine {#class-executionengine}

Yürütme motoru (execution engine) komutları yerel, SSH, Docker ve Kubernetes bağdaştırıcıları üzerinden çalıştırır. `$` çağrılabilir bir motordur. `new ExecutionEngine(config)` şablon etiketi olarak `.run` ve komut nesneleri için `.execute()` sağlar. `createCallableEngine()` aynı örneği çağrılabilir bir etiket olarak sunar.

### Yapıcı Metot {#constructor}

```typescript
import { createCallableEngine, ExecutionEngine, type ExecutionEngineConfig } from '@xec-sh/core';

const config = {
  defaultCwd: process.cwd(),
  defaultTimeout: '30s',
  defaultEnv: { NODE_ENV: 'development' },
  captureCallSite: true,
  maxBuffer: 4 * 1024 * 1024,
} satisfies ExecutionEngineConfig;

const engine = createCallableEngine(new ExecutionEngine(config));
try {
  console.log(await engine`node --version`.text());
} finally {
  await engine.dispose();
}
```

İkinci yapıcı parametre, türetilmiş bir motorun yeni bağdaştırıcılar oluşturmak yerine mevcut bir bağdaştırıcı eşlemini (ve bunların etkin bağlantı havuzlarını) yeniden kullanmasını sağlar — `.with()`, `.cd()`, `.env()` ve benzerlerinin maliyetsiz kalmasının ve bir zincir boyunca SSH bağlantılarının açık tutulmasının yolu budur.

### Yapılandırma Güncellemeleri {#configuration-updates}

Yapıcı metot ve `engine.config.set()` aynı takma adları kabul eder: `env` / `defaultEnv`, `cwd` / `defaultCwd`, `shell` / `defaultShell` ve `timeout` / `defaultTimeout`. Süreler milisaniyeye normalleştirilir. Her iki yazım da sağlandığında `default*` değeri öncelik kazanır; ortam değişkeni eşlemleri birleştirilir ve çakışan anahtarlarda `defaultEnv` geçerli olur.

`config.set()` durumu değiştirmeden önce güncellemenin tamamını doğrular, ortam anahtarlarını birleştirir ve çağıranın nesnesini değiştirmeden bırakır. `config.get()` düz yapılandırma verilerinin bir anlık görüntüsünü döndürür. Sonraki komutlar `encoding`, `maxBuffer` ve sıfır olmayan çıkış politikası dahil olmak üzere kendi çözümlenmiş varsayılanlarını alır. Çalışmakta olan bir komut özgün anlık görüntüsünü korur ve türetilmiş motorlar bağlantıları paylaşırken kendi varsayılanlarını muhafaza eder.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ timeout: '30s', env: { APP_ENV: 'development' } });
try {
  engine.config.set({ timeout: '10s', encoding: 'utf8', maxBuffer: 1024 * 1024 });
  const result = await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
  console.log(result.stdout);
} finally {
  await engine.dispose();
}
```

Bağdaştırıcı yapılandırması motor oluşturulduğunda sabitlenir. `config.set({ adapters: ... })` güncellemenin herhangi bir bölümünü uygulamadan önce reddeder. Bağlantı havuzlarını, küme kimliğini veya aktarım politikasını değiştirmek için gerekli bağdaştırıcı ayarlarıyla yeni bir motor oluşturun; `config.set()` paylaşılan bağlantıları sessizce yeniden yapılandırmaz. Komut bazlı ayarlar `.with()` ve `execute()` üzerinden kullanılabilir olmaya devam eder.

### Tam API yükleri {#exact-api-payloads}

Yakalanan çıktı varsayılan olarak sansürlenir (redacted). Yapılandırılmış API verileri için komut bazında bir `redactOutput: false` anlık görüntüsü kullanın. Bu ayar `stdout`, `stderr`, `stdall` çıktılarını ve çözümlenmiş JSON verilerini olduğu gibi korur. Hata nesneleri, tanılama olayları ve ilerleme iletileri kimlik bilgisi maskelemesini sürdürür. Üst motor mevcut varsayılanlarını korur. Yerel süreç akışları ve çağıran tarafından sağlanan yazılabilir hedefler özgün baytlarını taşır.

```typescript
import { $ } from '@xec-sh/core';

const response = await $.with({ redactOutput: false })`docker inspect my-app`;
const containers = response.json<unknown[]>();
console.log(containers.length);
```

Sansürleme bir şema doğrulayıcısı değil, bir tanılama dönüşümüdür. Örneğin `token` adlı bir JSON alanı bir kimlik bilgisi olabileceği gibi uygulama verisi de olabilir; Xec bunun anlamını çıkaramaz. Makine kararları için tam yük modunu kullanın, çözümlenmiş değeri API sınırınızda doğrulayın ve yalnızca tanılama için gereken alanları günlüğe kaydedin. Sansürlenmemiş bir Docker incelemesinin tamamını yazdırmayın: ortam kimlik bilgilerini içerebilir.

### Metotlar {#methods}

#### execute() {#execute}

Tam olarak belirtilmiş bir `Command` nesnesini doğrudan çalıştırın — en alt düzey giriş noktasıdır ve diğer tüm yürütme metotları eninde sonunda bunu çağırır.

`execute(command: Command): Promise<ExecutionResult>`

**Parametreler:**
- `command` - Bir `Command` nesnesi (bkz. [Türler](./types.md)). En azından `command: string` gerektirir.

**Dönüş Değeri:** `Promise<ExecutionResult>` — düz bir promise; bir `ProcessPromise` değildir. Burada `.nothrow()`/`.pipe()`/`.timeout()` zinciri yoktur; bunlar aşağıdaki etiketli şablon ve `.exec()` biçimlerine aittir.

**Örnek:**
```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
const result = await engine.execute({ command: 'ls -la' });
console.log(result.stdout);
```

`Command` nesnesi yerine çıplak bir dize geçmek çalışmaz — bağdaştırıcı `command.command` özelliğini okur, bu da bir dize için `undefined` olur ve çağrı başarısız olur. Elinizde zaten dize olarak bulunan bir komut için bunun yerine tam bir `ProcessPromise` döndüren `$.exec(command, options)` kullanın:

```typescript
import { $ } from '@xec-sh/core';

const result = await $.exec('ls -la').nothrow();
```

#### ssh() {#ssh}

Bir SSH ana makinesini hedefleyin. Çıplak bir `ExecutionEngine` değil, bir `SSHExecutionContext` döndürür — aşağıdaki tam motor yüzeyine ek olarak yalnızca SSH'a özgü üyeler taşır (`.tunnel()`, `.reverseTunnel()`, `.uploadFile()`, `.downloadFile()`, `.uploadDirectory()`).

`ssh(target: string | Omit<SSHAdapterOptions, 'type'>): SSHExecutionContext`

**Parametreler:**
- `target` - `[user@]host[:port]` kısayolu veya bir seçenekler nesnesi (alan adının `user` değil `username` olduğuna dikkat edin)

**Dönüş Değeri:** `SSHExecutionContext`

**Örnek:**
```typescript
import { $ as engine } from '@xec-sh/core';

const sshEngine = engine.ssh('deploy@server.example.com');
await sshEngine`uptime`;

// With detailed target
const sshEngine2 = engine.ssh({
  host: 'server.example.com',
  username: 'deploy',
  port: 2222,
  privateKey: '/path/to/key'
});
```

#### docker() {#docker}

Bir Docker kapsayıcısını hedefleyin veya akıcı (fluent) API ile bir tane oluşturun.

`docker(container: string): ExecutionEngine;`

`docker(options: Omit<DockerAdapterOptions, 'type'>): ExecutionEngine;`

`docker(): DockerFluentAPI;`

**Parametreler:**
- `container` - Kapsayıcı adı/kimliği veya bir seçenekler nesnesi. Akıcı API (`.compose()`, `.network()`, `.volume()`, `.swarm()`, `.pull()`, `.ps()`, …) için tamamen boş bırakın.

**Dönüş Değeri:** Bir kapsayıcı belirtildiğinde `ExecutionEngine`; argümansız çağrıldığında `DockerFluentAPI`.

**Örnek:**
```typescript
import { $ as engine } from '@xec-sh/core';

const dockerEngine = engine.docker('my-app');
await dockerEngine`npm test`;

// With detailed target (field is `workdir`, not `workingDir`)
const dockerEngine2 = engine.docker({
  container: 'my-app',
  user: 'node',
  workdir: '/app'
});
```

#### k8s() {#k8s}

Bir Kubernetes podunu hedefleyin veya `.pod(name)` ile bir tane oluşturun. `kubernetes()` takma adı yoktur — `k8s()` tek geçerli yazımdır.

`k8s(target?: string | Omit<KubernetesAdapterOptions, 'type'>): K8sExecutionContext`

**Parametreler:**
- `target` - `[namespace/]pod[:container]` kısayolu, bir seçenekler nesnesi veya hedefi `.pod(name)` aracılığıyla akıcı şekilde oluşturmak için boş bırakılır

**Dönüş Değeri:** `K8sExecutionContext`

**Örnek:**
```typescript
import { $ as engine } from '@xec-sh/core';

const k8sEngine = engine.k8s('app-pod');
await k8sEngine`ls /app`;

// With detailed target
const k8sEngine2 = engine.k8s({
  pod: 'app-pod',
  container: 'main',
  namespace: 'production',
  context: 'prod-cluster'
});

// Or reach a pod's extras (portForward, logs, copyTo/copyFrom) explicitly:
const pod = engine.k8s({ pod: 'app-pod', namespace: 'production', context: 'prod-cluster' }).pod('app-pod');
```

#### local() {#local}

Yerel bir yürütme bağlamı oluşturun.

`local(): ExecutionEngine`

**Dönüş Değeri:** `ExecutionEngine` - Yerel bağlama sahip yeni motor

**Örnek:**
```typescript
import { $ as engine } from '@xec-sh/core';

const localEngine = engine.local();
await localEngine`npm install`;
```

#### cd() {#cd}

Yeni bir çalışma dizinine sahip bir motor türetin. `~` ve göreli yolları mevcut olana göre çözümler; `engine` nesnesini değiştirmez.

`cd(path: string): ExecutionEngine`

**Parametreler:**
- `path` - Mutlak, göreli veya `~` ön ekli dizin yolu

**Dönüş Değeri:** `ExecutionEngine` - Çözümlenmiş çalışma dizinine sahip yeni motor

**Örnek:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine.cd('/project')`npm run build`;
```

#### env() {#env}

Ortam değişkenlerini ayarlayın.

`env(variables: Record<string, string>): ExecutionEngine`

**Parametreler:**
- `variables` - Ortam değişkenleri nesnesi

**Dönüş Değeri:** `ExecutionEngine` - Ortam değişkenlerine sahip motor

**Örnek:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine
  .env({ NODE_ENV: 'production' })`npm start`;
```

#### timeout() {#timeout}

Yürütme zaman aşımını ayarlayın.

`timeout(duration: number | string): ExecutionEngine`

**Parametreler:**
- `duration` - Milisaniye veya `'30s'`, `'5m'` gibi bir süre dizesi

**Dönüş Değeri:** `ExecutionEngine` - Zaman aşımına sahip motor

**Örnek:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine
  .timeout('60s')`long-running-task`;
```

#### parallel {#parallel}

Birden fazla komutu eşzamanlılık sınırıyla çalıştırın. Bu bir **özelliktir**, çağrılabilir bir metot değildir — `engine.parallel(...)` hata fırlatır; bunun yerine metotlarından birini çağırın.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
type ParallelOptions = Parameters<typeof engine.parallel.settled>[1];
const options = { maxConcurrent: 2 } satisfies ParallelOptions;
const results = await engine.parallel.settled(['npm test', 'npm run lint'], options);
console.log(results.succeeded.length, results.failed.length);
```

| Metot | Sonuç |
| --- | --- |
| `all(commands, options?)` | Başarılı sonuçlar; başarısız bir komutta reddeder |
| `settled(commands, options?)` | `succeeded` ve `failed` olarak gruplanmış sonuçlar |
| `race(commands)` | İlk sonuçlanan komut |
| `map(items, fn, options?)` | Eşlenen komutlardan elde edilen gruplanmış sonuçlar |
| `filter(items, fn, options?)` | Komutu başarılı olan öğeler |
| `some(commands, options?)` | En az bir komutun başarılı olup olmadığı |
| `every(commands, options?)` | Her komutun başarılı olup olmadığı |

`ParallelOptions.maxConcurrent` aynı anda kaç komutun çalışacağını sınırlar (ayarlanmazsa sınırsızdır). `ParallelResult` komutları çıkış koduna göre `succeeded` ve `failed` içine sıralar — sıfır olmayan çıkış koduyla sonlanan `.nothrow()` uygulanmış bir komut fırlatılmaz, bir `ExecutionResult` tutarak `failed` içine düşer.

**Örnek:**
```typescript
import { $ as engine } from '@xec-sh/core';

const { succeeded, failed } = await engine.parallel.settled(
  ['npm test', 'npm run lint', 'npm run type-check'],
  { maxConcurrent: 2 }
);
```

Komut kümesini varsayılan `$` motoruna karşı çalıştırmanın yaygın durumu için bağımsız `parallel()` dışa aktarımı daha kısadır:

```typescript
import { $, parallel } from '@xec-sh/core';

const results = await parallel(['npm test', 'npm run lint'], { maxConcurrent: 2 });
```

### Yürütülebilir dosya arama {#executable-lookup}

`await $.which(name)` seçilen hedefteki ilk yürütülebilir dosya yolunu döndürür veya arama yokluğunu doğruladığında `null` döndürür. `await $.isCommandAvailable(name)` aynı gözlemi kullanır ve bir mantıksal değer döndürür. Her ikisi de iptalleri, zaman aşımlarını, kimlik doğrulama hatalarını ve kullanılamayan aktarımları iletir; kullanılamayan bir hedef, komutunun eksik olduğunun kanıtı değildir. Yerel Windows `where.exe` kullanır; POSIX hedefleri kabukları aracılığıyla `which` sonucunu doğrular. Ad her iki durumda da hazır bilgi (literal) argümanı olarak geçirilir; başarısız olan bir uzak aktarım, eksik bir yürütülebilir dosyaya dönüşemez.

## ProcessPromise API {#processpromise-api}

`` $`cmd` `` ve `.exec()` tarafından döndürülen zincirlenebilir, tembel (lazy) promise. Bekletilene (awaited), yinelenene (iterated) veya `.start()`/`.spawned`/`.child`/`.pid` öğelerinden biri okunana kadar hiçbir şey çalışmaz.

### Özellikler {#properties}

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessProperties = Pick<ProcessPromise, 'stdin' | 'pid' | 'spawned' | 'child' | 'exitCode'>;
type ProcessHandle = Awaited<ProcessPromise['spawned']>;
```

`stdout`/`stderr` burada özellik **değildir** — çıktının nereye gideceğini ayarlayan yapılandırıcı metotlardır (`.stdout(stream)`, aşağıya bakın). Çalışan bir komutun canlı akışlarını okumak için `.child.stdout` / `.child.stderr` kullanın veya önce `.spawned` öğesini bekleyin.

### Tam API yükleri {#exact-api-payloads-1}

Bir `ProcessPromise` beklerken aynı [komut bazlı yük politikasını](#exact-api-payloads) kullanın. Çözümlenmiş sonucu yakalanan baytların sahibidir; tembel promise yürütmeyi ve akış hedeflerini yapılandırır.

### Metotlar {#methods-1}

#### pipe() {#pipe}

Komutun çıktısını başka bir yere — başka bir komuta, bir akışa veya bir işleve — yönlendirin.

`pipe(target: PipeTarget, ...args: unknown[]): ProcessPromise`

`PipeTarget` bir şablon değişmezi, komut dizesi, `Command` nesnesi, başka bir `ProcessPromise`, bir `Transform` veya `Writable` akışı, bir satır işleme işlevi `(line: string) => void` veya bir koşullu işlev `(result: ExecutionResult) => Command | string | null` kabul eder.

**Örnek:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

await $`cat file.txt`.pipe($`grep pattern`);
await $`cat file.txt`.pipe(fs.createWriteStream('out.txt'));
```

#### nothrow() {#nothrow}

Sıfır olmayan çıkış kodunda hata fırlatma.

`nothrow(): ProcessPromise`

**Örnek:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`test -f file.txt`.nothrow();
if (!result.ok) {
  console.log('File does not exist');
}
```

#### quiet() {#quiet}

Çıktıyı bastır.

`quiet(): ProcessPromise`

**Örnek:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm install`.quiet();
```

#### timeout() {#timeout-1}

Belirli bir sürenin ardından komutu başarısızlığa uğrat.

`timeout(duration: number | string, timeoutSignal?: string): ProcessPromise`

**Örnek:**
```typescript
import { $ } from '@xec-sh/core';

await $`slow-command`.timeout('5s');
```

#### signal() {#signal}

Bir `AbortSignal` ekleyin. İptal etme işlemi süreci sonlandırır; beklenen çağrı genel bir `AbortError` ile değil, bir `CommandError` (sinyalli çıkış) ile reddeder.

`signal(signal: AbortSignal): ProcessPromise`

**Örnek:**
```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof CommandError && error.signal) {
    console.log('Operation cancelled:', error.signal);
  }
}
```

#### cwd() {#cwd}

Bu yürütme için çalışma dizinini ayarlayın.

`cwd(path: string): ProcessPromise`

**Örnek:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm build`.cwd('/project');
```

#### env() {#env-1}

Bu yürütme için ortam değişkenlerini ayarlayın.

`env(variables: Record<string, string>): ProcessPromise`

**Örnek:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm start`.env({ PORT: '3000' });
```

#### start() {#start}

Beklemeden yürütmeyi başlatın. Komut bitmeden `.child`/`.spawned`/`.pid` değerlerine ihtiyaç duyduğunuzda kullanışlıdır.

`start(): ProcessPromise`

**Örnek:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`long-server-process`.start();
const handle = await p.spawned;
console.log('pid:', handle.pid);
```

#### cache() {#cache}

Bu tek komutun sonucunu önbelleğe alın. Komut + cwd + env + hedef ile anahtarlanır, böylece farklı ana makinelere veya kapsayıcılara karşı çalışan aynı komut asla çakışmaz.

`cache(options?: { key?: string; ttl?: number; invalidateOn?: string[] }): ProcessPromise`

**Örnek:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`curl https://api.example.com/data`.cache({ ttl: 5000 });
```

#### kill() {#kill}

Süreci ve başlattığı her şeyi sonlandırın (yalnızca doğrudan alt süreci değil, tüm süreç ağacını).

`kill(signal?: NodeJS.Signals): void`

#### stdin {#stdin}

Bir metot değil — yazılabilir bir akış özelliğidir. Yazılanlar arabelleğe alınır ve süreç başlatıldığında iletilir, bu nedenle önce `.start()` çağırmaya gerek yoktur.

`readonly stdin: NodeJS.WritableStream`

**Örnek:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`cat`;
p.stdin.write('Hello, World!\n');
p.stdin.end();
const result = await p;
```

#### lines() {#lines}

Çıktıyı satır dizisi olarak alın.

`lines(): Promise<string[]>`

**Örnek:**
```typescript
import { $ } from '@xec-sh/core';

const lines = await $`ls -la`.lines();
lines.forEach(line => console.log(line));
```

#### json() {#json}

Kırpılmış çıktıyı JSON olarak ayrıştırın.

`json<T = any>(): Promise<T>`

**Örnek:**
```typescript
import { $ } from '@xec-sh/core';

const data = await $`cat package.json`.json();
console.log(data.name, data.version);
```

#### text() {#text}

Kırpılmış çıktıyı dize olarak alın.

`text(): Promise<string>`

**Örnek:**
```typescript
import { $ } from '@xec-sh/core';

const content = await $`cat README.md`.text();
```

#### buffer() {#buffer}

Çıktıyı bir `Buffer` olarak alın. Bu şekilde — doğrudan beklenmemiş `ProcessPromise` üzerinde — çağrıldığında önceden çözülmüş `stdout` dizesini yeniden kodlar, bu nedenle ikili çıktı için güvenli **değildir**. Bir komutun yazdığı tam baytları almak için bunun yerine beklenen `ExecutionResult` üzerinde `.buffer()` çağırın:

`buffer(): Promise<Buffer>`

**Örnek:**
```typescript
import { $ } from '@xec-sh/core';

const lossyBuffer = await $`cat image.png`.buffer();       // not binary-safe
const exactBuffer = (await $`cat image.png`).buffer();     // binary-safe
```

### Asenkron yineleme {#async-iteration}

Yineleme, tüketici bir satırı işlerken geri basınç (backpressure) uygular. Yakalanan komut çıktısı yine `maxBuffer` sınırına tabidir. `.nothrow()` istenmedikçe, normal bir sıfır olmayan çıkış tüm çıktı satırları teslim edildikten sonra bildirilir. Döngüden çıkmak (`break`) o komutu durdurur ve tamamlanmasını bekler; temizlemenin doğrulanamaması, başarılı bir durdurma bildirmek yerine yine reddeder. Yerel iptal, süreç çıkışı ve çıktı temizliği onaylandıktan sonra sonuçta ve `CommandError` üzerinde `aborted: true` olarak kaydedilir. Bu durum, bir süreç ağacını durdurmanın POSIX sinyali olmadan çıkış kodu 1 üretebildiği Windows'taki sıradan bir hatadan ayrı kalır. Yerel çıkış kodları ve sinyaller değişmeden kalır; kapatma işleyicisi sıfırla çıksa bile iptal edilmiş bir komut için `ok` değeri false olur.

Bir `ProcessPromise` asenkron olarak yinelenebilir; komutun bitmesini beklemek yerine satırları geldikçe akışa alır — takip tarzı (follow-style) bir komut için doğru araçtır:

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Line:', line);
}
```

## Yürütme Sonucu {#execution-result}

Beklenen bir `ProcessPromise` (veya `execute()`) çağrısının çözümlendiği sonuç nesnesi.

```typescript
import type { ExecutionResult } from '@xec-sh/core';

function summarize(result: ExecutionResult) {
  return {
    succeeded: result.ok,
    exitCode: result.exitCode,
    signal: result.signal,
    output: result.stdall,
    durationMs: result.duration,
    metadata: result.toMetadata(),
  };
}
```

## Hata Yönetimi {#error-handling}

### ExecutionError ve CommandError {#executionerror-and-commanderror}

`ExecutionError`, yürütme ve bağdaştırıcı hataları için temel sınıftır. İleti metni yerine bir şeyin *neden* başarısız olduğuna göre dallanma yapmak için kararlı bir `kind: FailureKind` alanı ve bir `recoverable` alıcısı (getter) taşır.

```typescript
import type { ExecutionError } from '@xec-sh/core';

type FailureDetails = Pick<ExecutionError, 'kind' | 'code' | 'details' | 'recoverable'>;
```

`CommandError`, bir komut sıfır olmayan bir kodla çıktığında fiilen fırlatılan hatadır — `ExecutionError` sınıfını genişletir ve çoğu çağıranın başvurduğu alanları ekler:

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
    console.log('Stderr:', error.stderr);
  }
}
```

Tam `FailureKind` listesi ve diğer hata sınıfları (`TimeoutError`, `MaxBufferExceededError`, `RetryError`, `AdapterError`, `ConnectionError`, `DockerError`, `KubernetesError`) için [Türler](./types.md) sayfasına bakın.

## Gelişmiş Özellikler {#advanced-features}

### Bağlantı Havuzlama {#connection-pooling}

SSH bağlantıları bağdaştırıcı başına havuzlanır ve otomatik olarak yeniden kullanılır. Havuzu ince ayarlamak için SSH bağdaştırıcısını doğrudan yapılandırın:

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 10,
        idleTimeout: 300000,     // 5 minutes
        keepAlive: true,
        autoReconnect: true
      }
    }
  }
});

// Connections are reused automatically
for (let i = 0; i < 100; i++) {
  await engine.ssh('server')`echo test`;
}
```

### Akış İşleme {#stream-processing}

Komutun bitmesini bekleyip bir dizi döndüren `.lines()` yerine asenkron yineleyici aracılığıyla çıktıyı geldikçe işleyin:

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Log:', line);
}
```

Canlı akışlara daha alt düzey erişim için komut başladıktan sonra `.child` kullanın:

```typescript
import { $ } from '@xec-sh/core';

const p = $`tail -f /var/log/app.log`.start();
const handle = await p.spawned;
handle.stdout?.on('data', chunk => console.log('Log:', chunk.toString()));
```

### İptal Sinyali {#abort-signal}

Uzun süren işlemleri iptal edin. Komut ortaya çıkan sinyalden dolayı sonlanır, bu nedenle reddetme düz bir `AbortError` değil bir `CommandError` olur:

```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();

// Cancel after 5 seconds
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof CommandError && error.signal) {
    console.log('Operation cancelled:', error.signal);
  }
}
```

## Performans Özellikleri {#performance-characteristics}

Komut oluşturma tembeldir (lazy). Türetilmiş motorlar bağdaştırıcı örneklerini ve SSH bağlantı havuzlarını paylaşır. `maxBuffer` yakalanan çıktıyı sınırlar ve `parallel` bir eşzamanlılık sınırı sağlar. Yürütme ek yükünü uygulamanız tarafından kullanılan derlenmiş paket, hedef kabuk ve aktarım ile ölçün. Bağlantı gecikmesi ve alt süreç belleği bu ortama bağlıdır.

## İlgili Belgeler {#related-documentation}

- [Process Promise](./process-promise.md) - Ayrıntılı ProcessPromise API
- [Türler](./types.md) - TypeScript tür tanımları
- [Yapılandırma](../configuration/overview.md) - Yapılandırma sistemi
- [Komutlar](../commands/overview.md) - Komut referansı
- [Örnekler](../scripting/basics/command-execution.md) - Kullanım örnekleri
