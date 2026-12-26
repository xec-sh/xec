---
title: "Akış"
description: "Komut çıktısını geldiği anda akış olarak işleme"
slug: "/tr/docs/core/execution-engine/features/streaming"
locale: "tr"
canonicalId: "core/execution-engine/features/streaming"
canonicalSha256: "3c12b7b63fc80b2c"
---

# Akış {#streaming}

Xec yürütme motoru, komut çıktısını tamamlanana kadar arabelleğe almak yerine geldiği anda akış olarak iletir ve bu çıktıyı başka bir komuta, satır işleyen bir fonksiyona veya bir Node.js akışına yönlendirebilir (pipe).

## Genel Bakış {#overview}

Akış desteği (`packages/core/src/core/process-context.ts`,
`packages/core/src/core/pipe-implementation.ts`) şunları sağlar:

- `for await` ile **gerçek zamanlı satır yineleme**
- Başka bir komuta, satır fonksiyonuna, `Transform` veya `Writable` akışına **yönlendirme (pipe) işlemleri**
- stdout ve stderr geliş sırasını koruyan **birleşik çıktı** (`stdall`)
- Özel bir akış iş hattı oluşturmak için **canlı süreç erişimi** (`.spawned`/`.child`)

## Temel Akış {#basic-streaming}

### Satır Satır Yineleme {#line-by-line-iteration}

```typescript
import { $ } from '@xec-sh/core';

// Stream output in real time, as lines arrive — not buffered until the
// command finishes, which is what makes this useful for a follow like
// `tail -f`
for await (const line of $`tail -f /var/log/app.log`) {
  console.log('LOG:', line);
}
```

Bu yalnızca stdout çıktısını yineler.

### Satır Geri Çağrıları {#line-callbacks}

```typescript
import { $ } from '@xec-sh/core';

await $`long-running-process`.pipe((line: string) => {
  process.stdout.write(`[OUT] ${line}\n`);
});
```

`.stdout((line) => ...)` ve `.stderr((line) => ...)` bunu **yapmaz** —
`.stdout()` ve `.stderr()` bir hedef akış, bir akış modu veya bir parça (chunk) geri çağrısı kabul eder. `.pipe(fn)` ise stdout çıktısını satırlar halinde gruplar.

### Dosyaya Akış {#stream-to-file}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';

const output = createWriteStream('build.log', { flags: 'a' });
try {
  await $`pnpm build`.stdout(output).stderr(process.stderr);
} finally {
  output.end();
  await finished(output);
}
```

## Yönlendirme (Pipe) İşlemleri {#pipe-operations}

### Komut Yönlendirme {#command-piping}

```typescript
import { $ } from '@xec-sh/core';

const filtered = $`cat data.json`.pipe($`jq '.items[]'`);
const result = await filtered.pipe($`sort -n`);
console.log(result.stdout);
```

Bir yönlendirme hedefi gecikmeli (lazy) bir `ProcessPromise`, komut dizesi, komut nesnesi veya etiketli şablon olabilir. İş hattını yürütmeden önce her komutu yapılandırın. Tamamlanan sonuçlar çıktı ve üst verileri içerir.

### Ortamlar Arası Yönlendirme {#cross-environment-piping}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'web-1.example.com', username: 'deploy' });
await $`printf %s ${'configuration'}`.pipe(remote`cat > /srv/app/config.txt`);
```

Hedef, kendi bağdaştırıcısını ve seçeneklerini korur. Büyük veya ikili (binary) dosyalar için aktarım API'sini kullanın. Komut iş hatları, bağdaştırıcı ve iş hattı uygulamasına göre çıktıyı arabelleğe alabilir.

## Dönüşüm Akışları {#transform-streams}

### Veri Dönüştürme {#data-transformation}

```typescript
import { Transform } from 'stream';

const uppercase = new Transform({
  transform(chunk, encoding, callback) {
    callback(null, chunk.toString().toUpperCase());
  }
});

// Wire the transform's own output first — .stdout() hands it the raw
// output, it does not also arrange where the transformed output goes
uppercase.pipe(process.stdout);
await $`echo "hello world"`.stdout(uppercase);  // Outputs: HELLO WORLD
```

`@xec-sh/core` paketinden dışa aktarılan `pipeUtils`, bu iş için birkaç hazır dönüşüm sunar: `pipeUtils.toUpperCase()`, `pipeUtils.grep(pattern)`, `pipeUtils.replace(search, replacement)` ve `pipeUtils.tee(...destinations)` (her parçayı tüm hedeflere yazar, ardından akışa devam ettirir).

```typescript
import { pipeUtils } from '@xec-sh/core';

const grep = pipeUtils.grep(/ERROR/);
grep.pipe(process.stdout);
await $`cat app.log`.stdout(grep);
```

### Satır İşleme {#line-processing}

Satır odaklı işlemler için (yukarıda gösterilen) `.pipe(fn)` elle yazılmış bir `Transform` akışından daha basittir ve halihazırda satır arabelleklemesini doğru şekilde yapar — ham bir `Transform` içindeki `transform()` geri çağrısı rastgele boyutlu parçalar alır; bu nedenle içeride `\n` üzerinden bölme yapmak tek bir satırın iki çağrı arasına bölünmesine yol açabilir. `.pipe(fn)` yönteminde bu sorun yoktur:

```typescript
await $`tail -f app.log`.pipe((line: string) => {
  if (line.includes('ERROR')) {
    console.log(`[${new Date().toISOString()}] ${line}`);
  }
});
```

## Çoklu Akış Yönetimi {#multi-stream-management}

### Ayrı Akış İşleme {#separate-stream-handling}

```typescript
// Handle stdout and stderr with separate callbacks
await $`npm test`
  .pipe((line: string) => console.log(`✓ ${line}`));
  // .pipe() only attaches to stdout — see stdall below for a
  // stderr-inclusive view
```

stdout ve stderr çıktıları geldikçe her birine farklı tepki vermek için bunları doğrudan canlı süreç tutamacından okuyun:

```typescript
const p = $`npm test`;
const handle = await p.spawned;
handle.stdout?.on('data', (chunk) => console.log(`✓ ${chunk}`));
handle.stderr?.on('data', (chunk) => console.error(`✗ ${chunk}`));
await p;
```

### Birleşik Çıktı {#combined-output}

```typescript
// stdout and stderr merged in the order they actually arrived — the full
// picture of which step was running when something printed
const result = await $`build.sh`.nothrow();
console.log(result.stdall);
```

## Günlük Akışı {#log-streaming}

### Gerçek Zamanlı Günlükler {#real-time-logs}

```typescript
// Stream Docker logs (the docker CLI, piped through a line processor)
await $`docker logs -f --tail 100 --timestamps my-container`
  .pipe((line: string) => {
    const [timestamp, ...message] = line.split(' ');
    console.log({ timestamp, message: message.join(' ') });
  });

// Stream Kubernetes logs — K8sPod.follow, reached through .pod()
const stream = await $.k8s({ namespace: 'production' }).pod('my-pod').follow(line => {
  process.stdout.write(`[K8S] ${line}`);
}, { container: 'app' });
try { await stream.completion; } finally { await stream.stop(); }
```

### Çoklu Kaynaktan Günlük Toplama {#multi-source-log-aggregation}

```typescript
// Aggregate logs from multiple SSH hosts
async function aggregateLogs(sources: string[]) {
  await Promise.all(sources.map(source =>
    $.ssh(source)`tail -f /var/log/app.log`
      .pipe((line: string) => {
        console.log(`[${source}] ${line}`);
      })
  ));
}

await aggregateLogs(['server1', 'server2', 'server3']);
```

## Özel İş Hattı Oluşturma {#building-a-custom-pipeline}

`.spawned`, komut çalışmaya başladığında gerçek Node.js `stdout`/`stderr`/`stdin` akışlarına sahip canlı `ProcessHandle` nesnesine çözümlenir — `.pipe()`/`.stdout()` yöntemlerinin doğrudan kapsamadığı her şey için Node'un kendi akış API'lerine (`pause()`/`resume()`, `pipeline()`, özel `highWaterMark` vb.) erişmenin yolu budur:

```typescript
import { pipeline } from 'stream/promises';
import { createWriteStream } from 'fs';

const p = $`gunzip -c archive.tar.gz`;
const handle = await p.spawned;

await pipeline(
  handle.stdout!,
  createWriteStream('archive.tar')
);

await p;
```

```typescript
// Pause and resume a live stream
const p = $`tail -f /var/log/syslog`;
const handle = await p.spawned;

setTimeout(() => { handle.stdout?.pause(); console.log('paused'); }, 5000);
setTimeout(() => { handle.stdout?.resume(); console.log('resumed'); }, 10000);
```

## Akışlarda Hata Yönetimi {#error-handling-in-streams}

```typescript
import { $ } from '@xec-sh/core';

try {
  await $`journalctl --since '5 minutes ago'`.stdout(process.stdout);
} catch (error) {
  throw new Error('Journal stream failed', { cause: error });
}
```

## En İyi Uygulamalar {#best-practices}

### Yapılması Gerekenler ✅ {#dos-}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';

const destination = createWriteStream('output.txt');
try {
  await $`generate-data`.stdout(destination);
} finally {
  destination.end();
  await finished(destination);
}
```

### Yapılmaması Gerekenler ❌ {#donts-}

Yürütmeyi beklemeden (await) önce bir hedef seçin. Tamamlanma ve hedef hatalarını takip edin, sahip olunan akışları `finally` bloğunda serbest bırakın ve çıktı sınırlarını bağdaştırıcının arabelleğe alma davranışına uygun tutun. Döndürülen bir `ExecutionResult`, tamamlanmış bir komutu temsil eder.

## Uygulama Ayrıntıları {#implementation-details}

Akış özelliği şu dosyalarda uygulanmıştır:
- `packages/core/src/core/process-context.ts` - satır yineleme (`for await`), `.spawned`/`.child`
- `packages/core/src/core/pipe-implementation.ts` - `.pipe()` ve `pipeUtils`
- `packages/core/src/types/process-handle.ts` - tek tip canlı süreç tutamacı

## Ayrıca Bakınız {#see-also}

- [Yürütme API'si](/tr/docs/core/execution-engine/api/execution-api)
- [Yönlendirme İşlemleri](/tr/docs/core/execution-engine/api/chaining)
- [Dosya İşlemleri](/tr/docs/core/execution-engine/features/file-operations)
- [Performans Optimizasyonu](/tr/docs/core/execution-engine/performance/optimization)
