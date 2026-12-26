---
sidebar_label: "Genel Bakış"
title: "Evrensel Yürütme Motoru"
description: "Xec'in evrensel komut yürütme motorunun mimarisi ve ilkeleri"
slug: "/tr/docs/core/execution-engine/overview"
locale: "tr"
canonicalId: "core/execution-engine/overview"
canonicalSha256: "838ffb2270b8891d"
---

# Evrensel Yürütme Motoru {#universal-execution-engine}

Yürütme Motoru (`ExecutionEngine`), çeşitli ortamlarda birleşik komut yürütme sağlayan Xec sisteminin çekirdeğidir. Yerel işlemler, SSH bağlantıları, Docker konteynerleri ve Kubernetes pod'ları ile çalışmak için evrensel bir API sunar.

## Temel Kavramlar {#core-concepts}

### Evrensel Yürütme {#universal-execution}

Motor, ortama özgü ayrıntıları soyutlayarak aynı kodun farklı hedef sistemlerde çalışmasını sağlar:

```typescript
import { $ } from '@xec-sh/core';

// Local execution
await $`ls -la`;

// SSH execution — string shorthand or options object
const remote = $.ssh('user@server.com');           // [user@]host[:port]
// const remote = $.ssh({ host: 'server.com', username: 'user' });
await remote`ls -la`;

// Docker execution
const container = $.docker({ container: 'my-app' });
await container`ls -la`;

// Kubernetes execution — string shorthand or options object
const pod = $.k8s('my-pod');                       // [namespace/]pod[:container]
// const pod = $.k8s({ pod: 'my-pod', namespace: 'default' });
await pod`ls -la`;

// The pod object API: $.k8s().pod(name) returns a K8sPod whose
// commands run via .exec (the pod object itself is not callable)
await $.k8s().pod('my-pod').exec`ls -la`;
```

### Motor Mimarisi {#engine-architecture}

Motor, şablon değişmezini (template literal) ayrıştırır, komutu oluşturup kaçışlar, ardından hedef ortam için uygun bağdaştırıcıya yönlendirir:

```mermaid
flowchart TD
    Engine["ExecutionEngine<br/>template literal API · escaping ·<br/>configuration · events"]

    subgraph Adapters["Adapters"]
        Local["Local"]
        SSH["SSH"]
        Docker["Docker"]
        K8s["Kubernetes"]
    end

    Engine --> Local
    Engine --> SSH
    Engine --> Docker
    Engine --> K8s
```

## Komut Yaşam Döngüsü {#command-lifecycle}

### 1. Komut Oluşturma {#1-command-building}

Komutlar otomatik kaçışlama ile şablon değişmezleri üzerinden oluşturulur:

```typescript
const file = "file with spaces.txt";
const dangerous = "'; rm -rf /";

// Safe escaping — each value becomes one POSIX-quoted argument
await $`cat ${file}`;        // cat 'file with spaces.txt'
await $`echo ${dangerous}`;  // echo ''\''; rm -rf /'
```

### 2. Bağlam Yapılandırması {#2-context-configuration}

Komutlar yürütme bağlamı ile zenginleştirilir:

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  defaultTimeout: 30_000,
  defaultCwd: '/app',
  defaultEnv: { NODE_ENV: 'production' },
}));
await run`pnpm build`.cwd('/projects/app').env({ DEBUG: 'true' }).timeout(60_000);
```

### 3. Bağdaştırıcı Seçimi {#3-adapter-selection}

Motor uygun bağdaştırıcıyı otomatik olarak seçer:

```typescript
// Explicit selection via method
const ssh = $.ssh({ host: 'server', username: 'deploy' });

// Automatic selection via options — adapterOptions.type must match adapter
await $.execute({
  command: 'ls',
  adapter: 'docker',
  adapterOptions: { type: 'docker', container: 'app' }
});
```

### 4. Yürütme ve Sonuç İşleme {#4-execution-and-result-processing}

```typescript
const result = await $`ls -la`;

// Result contains:
result.stdout;      // Standard output
result.stderr;      // Error output
result.exitCode;    // Exit code
result.ok;          // true when exitCode === 0
result.duration;    // Execution time (ms)
result.startedAt;   // Start time
result.finishedAt;  // Finish time
```

## ProcessPromise API'si {#processpromise-api}

`ProcessPromise`, yürütme kontrolü için ek metotlara sahip genişletilmiş bir Promise'dir:

### Akış Yönetimi {#stream-management}

```typescript
// Output redirection
await $`ls -la`
  .stdout(process.stdout)
  .stderr(process.stderr);

// Interactive mode
await $`npm init`.interactive();

// Quiet mode (no output)
await $`npm install`.quiet();
```

### Hata Yönetimi {#error-handling}

```typescript
// Don't throw on error
const result = await $`may-fail`.nothrow();
if (result.exitCode !== 0) {
  console.log('Command failed:', result.stderr);
}

// Retry on failure (engine-level: $.retry() returns a derived engine)
await $.retry({
  maxRetries: 3,
  initialDelay: 1000
})`flaky-command`;
```

### Yürütme Kontrolü {#execution-control}

```typescript
// Timeout
await $`long-running`.timeout(5000);

// Cancellation via AbortSignal
const controller = new AbortController();
const promise = $`sleep 100`.signal(controller.signal);
setTimeout(() => controller.abort(), 1000);

// Force termination
const proc = $`server`;
setTimeout(() => proc.kill(), 5000);
```

### Sonuç Dönüştürme {#result-transformation}

```typescript
// Get trimmed text
const text = await $`cat file.txt`.text();

// Parse JSON
const data = await $`cat config.json`.json();

// Array of lines
const lines = await $`ls`.lines();

// Buffer
const buffer = await $`cat binary.dat`.buffer();
```

## Boru Hattı (Piping) {#piping}

Motor, Unix benzeri boru hatlarını destekler:

```typescript
import { $ } from '@xec-sh/core';

await $`cat file.txt`.pipe($`grep pattern`).pipe($`wc -l`);
await $`ls -la`.pipe((line: string) => {
  if (line.includes('.txt')) console.log(line);
});
```

## Paralel Yürütme {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const commands = ['pnpm test:unit', 'pnpm test:integration', 'pnpm test:e2e'];
const outcomes = await $.batch(commands, {
  concurrency: 2,
  onProgress: (completed, total) => console.log(`${completed}/${total}`),
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Test batch failed');
```

## Olaylar ve İzleme {#events-and-monitoring}

Motor, izleme için bir olay sistemi sağlar:

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine();

$.on('command:start', ({ command, cwd }) => {
  console.log(`Starting: ${command} in ${cwd}`);
});

$.on('command:complete', ({ command, exitCode, duration }) => {
  console.log(`Completed: ${command} (${exitCode}) in ${duration}ms`);
});

$.on('command:error', ({ command, error }) => {
  console.error(`Failed: ${command}`, error);
});
```

## Sonuç Önbellekleme {#result-caching}

```typescript
// Cache command results
const data = await $`expensive-operation`.cache({
  ttl: 60000,  // 1 minute
  key: 'operation-result'
});

// Subsequent calls return cached result
const cached = await $`expensive-operation`.cache({
  key: 'operation-result'
});
```

## Bağlamsal Yürütme {#contextual-execution}

```typescript
// Create context with settings
const context = $.with({
  cwd: '/app',
  env: { NODE_ENV: 'production' },
  timeout: 30000
});

// All commands in context inherit settings
await context`npm install`;
await context`npm build`;
await context`npm test`;

// Nested contexts — within() is a standalone import, not a $ method
import { within } from '@xec-sh/core';

await within(async () => {
  // $.defaults() inside a within() scope writes to the scope instead of
  // the process-wide engine, so this cwd change doesn't leak outside the
  // callback. $.cd('/project') would not do this — it returns a new
  // engine rather than mutating $, so a bare $.cd(...) statement with a
  // discarded return value has no effect.
  $.defaults({ cwd: '/project' });
  await $`npm install`;
  await $`npm test`;
});
```

## Komut Şablonları {#command-templates}

```typescript
// Create a template
const gitClone = $.template('git clone {{repo}} {{dir}}', {
  defaults: { dir: '.' },
  validate: (params) => {
    if (!params.repo?.startsWith('http')) {
      throw new Error('Invalid repo URL');
    }
  }
});

// Use the template
await gitClone.execute($, {
  repo: 'https://github.com/user/repo.git',
  dir: '/projects/repo'
});
```

## Yardımcı Araçlar {#utilities-and-helpers}

### Geçici Dosyalar {#temporary-files}

`$.withTempDir` yeni ve özel bir dizin oluşturur (POSIX'te `0700` modu) ve geri çağrı tamamlandığında — hata fırlattığı durumlar dahil — onu temizler. Üst dizini seçmek için `dir` seçeneğini, dizini adlandırmak için `prefix` seçeneğini kullanın.

```typescript
import { $ } from '@xec-sh/core';

await $.withTempFile(async path => {
  await $.writeFile(path, 'temporary data');
  console.log(await $`wc -c ${path}`.text());
});

const repository = 'https://github.com/xec-sh/xec.git';
await $.withTempDir(async directory => {
  await $`git clone --depth 1 ${repository} ${directory}`;
});
```

### Yardımcı Fonksiyonlar {#helper-functions}

Paketten dışa aktarılan bağımsız yardımcılar:

```typescript
import { echo, glob, sleep, parseDuration } from '@xec-sh/core';

const files = await glob('src/**/*.ts');
echo`Found ${files.length} TypeScript sources`;
await sleep('100ms');
console.log(parseDuration('30s'));
```

### Dosya Aktarımı {#file-transfer}

```typescript
// Between environments: ssh://user@host/path, docker://container:/path
await $.transfer.copy(
  '/local/file.txt',
  'ssh://deploy@server/app/file.txt'
);

// With progress
await $.transfer.sync('/source', 'docker://app:/dest', {
  onProgress: (progress) => {
    console.log(`${progress.transferredBytes}/${progress.totalBytes} bytes`);
  }
});
```

### Etkileşimli İstemler {#interactive-prompts}

Etkileşimli istemler `@xec-sh/core` paketinin bir parçası değildir — ayrı TUI/CLI bileşenleri paketi olan `@xec-sh/kit` içinde yer alırlar:

```typescript
import { text, confirm, select, password } from '@xec-sh/kit';

const name = await text({ message: 'Enter name:' });
const proceed = await confirm({ message: 'Continue?' });
const option = await select({
  message: 'Choose:',
  options: [{ value: 'dev' }, { value: 'staging' }, { value: 'prod' }],
});
const secret = await password({ message: 'Password:' });
```

## Hata Yönetimi {#error-handling-1}

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error({ exitCode: error.exitCode, stderr: error.stderr });
}

const result = await $`test -f config.json`.nothrow();
if (!result.ok) console.log('Configuration check failed', result.exitCode);
```

## Çalışma Zamanı Desteği {#runtime-support}

`@xec-sh/core`, Node.js 20+, Bun ve Deno üzerinde aynı API ile çalışır. Yerel bağdaştırıcı, tek bir iptal, akış ve temizleme uygulamasıyla çalışma zamanlarının paylaştığı `node:child_process` API'sini kullanır. Paketi içe aktarmak yalnızca Node yerleşiklerini yükler — SSH, Docker ve Kubernetes bağdaştırıcıları ilk kullanımda tembel (lazy) olarak yüklenir.

```typescript
import { RuntimeDetector } from '@xec-sh/core';

RuntimeDetector.detect(); // 'node' | 'bun' | 'deno'
```

## Performans ve Optimizasyonlar {#performance-and-optimizations}

### Bağlantı Havuzlama {#connection-pooling}

SSH ve diğer bağdaştırıcılar bağlantı havuzlarını otomatik olarak yönetir:

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'server.example.com', username: 'deploy' });
for (const file of ['/srv/app/config.json', '/srv/app/package.json']) {
  await remote`test -r ${file}`;
}
```

### Tembel Başlatma {#lazy-initialization}

Bağdaştırıcılar yalnızca ilk kullanımda oluşturulur:

```typescript
// Docker adapter created only here
await $.docker({ container: 'app' })`ls`;
```

### Akış İşleme {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';

await $`generate-report`.stdout(process.stdout);
```

## Güvenlik {#security}

### Otomatik Kaçışlama {#automatic-escaping}

Tüm şablon değişmezi değerleri otomatik olarak kaçışlanır — her enterpole edilen değer tam olarak tek bir kabuk argümanına dönüşür:

```typescript
const userInput = "'; DROP TABLE users; --";
const sql = `SELECT * FROM data WHERE name = ${userInput}`; // plain JS string
await $`mysql -e ${sql}`;
// Safe: the whole -e argument is one escaped token
```

Şablon içinde bir enterpolasyonu kendi tırnaklarınızın içine sarmalamayın (`` $`mysql -e "... ${userInput} ..."` ``). Xec her değeri etrafında tırnak olmayan bir konum için kaçışlar; bu kaçışlanmış değeri kendi yazdığınız tırnakların içine yerleştirmek artık kaçışlandığı konum değildir ve `"` içeren bir değer tırnaklarınızı erken kapatıp kabuğa ulaşabilir — bunun yerine yukarıdaki gibi tüm argümanı tek bir enterpole edilen değer olarak oluşturun.

### Hassas Veri Maskeleme {#sensitive-data-masking}

Maskeleme her bağdaştırıcıda varsayılan olarak etkindir: yerleşik kalıplarla eşleşen parolalar, belirteçler (token) ve anahtarlar olaylarda ve hata mesajlarında `[REDACTED]` ile değiştirilir. Bağdaştırıcı başına yapılandırılır:

Her yerleşik kural, bir sansürlemenin geride ne bırakması gerektiğini bildirir; böylece bir kimlik bilgisinin etrafındaki yapı korunur — yalın bir `[REDACTED]` ya da eskiden olduğu gibi `:` ve `@` karakterlerinin yutulduğu `postgres://user[REDACTED]host` yerine `PGPASSWORD=[REDACTED]` ve `postgres://user:[REDACTED]@host/db` elde edilir. Burada sizin sağladığınız kalıpların bildirilmiş bir biçimi yoktur, bu yüzden neyi koruyacakları eşleşmeden çıkarılır.

Bir adın gizli bilgi olarak okunup okunmayacağına büyük/küçük harf durumuna göre karar verilir. Herhangi bir yerinde `PASSWORD`, `TOKEN`, `KEY`, `SECRET`, `PWD` veya `APIKEY` içeren **büyük harfli** bir tanımlayıcı — `PGPASSWORD`, `APIKEY`, `DB_PASSWORD`, `GOOGLE_API_KEY` — sansürlenir, çünkü büyük harfli bir tanımlayıcı bir ortam değişkenidir. **Küçük harfli** bir ad ise bileşik olmalıdır: `db_password` ve `stripe_api_key` sansürlenir, `monkey=banana` ve `whiskey=irish` sansürlenmez; çünkü "key" içeren küçük harfli bir sözcük genellikle normal bir kelimedir.

Büyük harfli yarının maliyeti kimsenin yazmayacağı `MONKEY=` olur. İki yarıdan birini yanlış ayarlamanın maliyeti her iki yönde de gerçektir: çok geniş tutmak çıktı yazdıran her komutta sıradan çıktıyı yeniden yazar, çok dar tutmak ise var olan en yaygın gizli bilgi adını kaçırır.

Yapılandırma her kullanımda okunur; bu nedenle `updateConfig` aracılığıyla `sensitiveDataMasking` değerini değiştirmek bir sonraki maskelenmiş dizeden itibaren geçerli olur.

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine({
  adapters: {
    local: {
      sensitiveDataMasking: {
        enabled: true,
        patterns: [/password=\w+/gi],
        replacement: '[REDACTED]'
      }
    }
  }
});
```

#### Zaten bildiğiniz değerler {#values-you-already-know}

Bir kalıp, kimlik bilgisini biçiminden tanır. Metin hakkında hiçbir şey bilinmediğinde mevcut en iyi tahmin budur ve her tahmin gibi ıskalayabilir: yanında hiçbir anahtar olmadan kendi satırında duran bir parola, tıpkı sıradan bir çıktı gibi görünür.

Değerin kendisine sahip olduğunuzda — bir gizli bilgi deposundan okunduğunda, kullanıcıdan istendiğinde, şifresi çözüldüğünde — `registerSecret` bunu kaydeder ve süreçteki her maskeleyici o andan itibaren onu kimliğine göre sansürler:

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops/secrets/index';

const secrets = new SecretManager();
const password = await secrets.getRequired('pg');
if (!registerSecret(password)) throw new Error('Database credential cannot be safely redacted');
await $`psql -c '\dt'`.env({ PGPASSWORD: password });
```

Kayıt defteri süreç genelindedir ve yalnızca ekleme yapılabilir. Garanti, dizenin bu sürecin yaydığı hiçbir şeyde görünmemesidir — gizli bilgi depolarından hiç haberi olmayan bir bağdaştırıcının derinliklerinden fırlatılan bir mesaj dahil — ve hiçbir şey kaldırılmaz, çünkü bir değerin sansürlenmesinin durduğu bir zaman aralığı, onun sızdığı bir aralıktır.

Dört karakterden kısa değerler reddedilir ve bunu belirtebilmeniz için `registerSecret` `false` döndürür: sansürleme birebir değiştirmedir ve `"ok"` değerini kaydetmek her akıştaki her `ok` ifadesini yeniden yazardı. Kayıtlı hiçbir gizli bilgi olmadığında kontrol tek bir özellik okuması maliyetindedir.

## async/await ile Entegrasyon {#integration-with-asyncawait}

Motor, async/await ve Promise API'leri ile tamamen uyumludur:

```typescript
// Promise chaining
$`npm test`
  .then(result => console.log('Tests passed'))
  .catch(error => console.error('Tests failed'));

// Promise.all
const [test, lint, build] = await Promise.all([
  $`npm test`,
  $`npm run lint`,
  $`npm run build`
]);

// Promise.race
const fastest = await Promise.race([
  $`fetch-from-cache`,
  $`fetch-from-api`
]);
```

## Genişletilebilirlik {#extensibility}

### Bağdaştırıcıları Kaydetme {#registering-adapters}

`$.registerAdapter(name, adapter)` gerçektir, ancak şu anda bağdaştırıcının kendisini yazmak mümkün değildir: her bağdaştırıcı `@xec-sh/core` paketinden dışa aktarılmayan ve yalnızca dahili birkaç başka sınıfa (`StreamHandler`, `ProgressReporter`, maskeleme akış filtresi) dayanan soyut `BaseAdapter` sınıfını genişletir. Bugün paketin dışında özel bir bağdaştırıcı uygulamanın desteklenen bir yolu yoktur — `registerAdapter` herkese açık bir genişletme noktası olarak değil, dört yerleşik bağdaştırıcının kendilerini kaydetmesi için vardır.

### Olay Dinleyicileri {#event-listeners}

```typescript
import { $ } from '@xec-sh/core';

$.on('command:start', event => console.log({ command: event.command }));
$.on('command:complete', event => console.log({ duration: event.duration, exitCode: event.exitCode }));
await $`node --version`;
```

## Kullanım Örnekleri {#usage-examples}

### CI/CD Ardışık Düzeni {#cicd-pipeline}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

async function build(projectDirectory: string) {
  const run = createCallableEngine(new ExecutionEngine({ defaultCwd: projectDirectory }));
  try {
    await run`pnpm install --frozen-lockfile`;
    await run`pnpm build`;
    await run`pnpm test`;
  } finally {
    await run.dispose();
  }
}
```

### Veri İşleme {#data-processing}

```typescript
async function processLogs() {
  // Get logs from different sources
  const [app1, app2, db] = await $.parallel.all([
    $.docker({ container: 'app1' })`tail -n 1000 /logs/app.log`,
    $.docker({ container: 'app2' })`tail -n 1000 /logs/app.log`,
    $.ssh({ host: 'db-server', username: 'deploy' })`tail -n 1000 /var/log/mysql/error.log`
  ]);
  
  // Process and aggregate
  const errors = [app1.stdout, app2.stdout, db.stdout]
    .flatMap(output => output.split('\n'))
    .filter(line => line.includes('ERROR'));
  
  // Save results
  await $`echo ${errors.join('\n')} > errors-report.txt`;
}
```

### Sistem İzleme {#system-monitoring}

`$.parallel.map()` öğe başına bir komut oluşturur ve bunları bir eşzamanlılık üst sınırıyla çalıştırır — geri çağrısı rastgele hesaplanmış bir değer değil `string`, `Command` veya `ProcessPromise` döndürmelidir ve metodun kendisi geri çağrınızın dönüş değerlerinden oluşan bir dizi yerine bir `ParallelResult` döndürür. Sunucu başına birkaç farklı metriği toplayıp bunları sunucu başına tek bir nesnede birleştirmek ise bunun yerine düz bir eşzamanlı eşleme problemidir:

```typescript
async function monitorSystem() {
  const servers = ['web1', 'web2', 'db1'];

  while (true) {
    const metrics = await Promise.all(
      servers.map(async (server) => {
        const ssh = $.ssh({ host: `${server}.local`, username: 'monitor' });

        const cpu = await ssh`top -bn1 | grep "Cpu(s)"`.text();
        const memory = await ssh`free -m | grep "Mem:"`.text();
        const disk = await ssh`df -h | grep "/dev/sda1"`.text();

        return { server, cpu, memory, disk };
      })
    );

    console.table(metrics);
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
}
```

## Sonuç {#conclusion}

ExecutionEngine, çeşitli ortamlarda komut yürütme için güçlü ve esnek bir API sunar. Başlıca avantajları:

- **Evrensellik**: Tüm ortamlar için tek API
- **Güvenlik**: Otomatik kaçışlama ve veri maskeleme
- **Performans**: Bağlantı havuzlama ve önbellekleme
- **Kullanışlılık**: Modern JavaScript destekli sezgisel API
- **Genişletilebilirlik**: Bağdaştırıcı ve olay sistemleri

Motor; karmaşık otomasyon sistemleri, CI/CD ardışık düzenleri ve altyapı yönetim araçları oluşturmak için bir temel görevi görür.
