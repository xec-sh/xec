---
sidebar_position: 3
sidebar_label: "Pipeline"
title: "CI/CD İş Hattı Motoru"
description: "Pipeline sınıfı ile sıralı ve paralel adım yürütme"
slug: "/tr/docs/ops/pipeline"
locale: "tr"
canonicalId: "ops/pipeline"
canonicalSha256: "5a4ca4271de47010"
---

# Pipeline Motoru {#pipeline-engine}

Bağımlılık DAG'si, matris derlemeleri, koşullu yürütme ve yeniden deneme ile çok adımlı CI/CD iş hatları (pipelines) tanımlayın.

## Temel Pipeline {#basic-pipeline}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('ci')
  .env({ NODE_ENV: 'test' })
  .step('install', { run: 'pnpm install' })
  .step('lint', { run: 'pnpm lint', dependsOn: ['install'] })
  .step('test', { run: 'pnpm test', dependsOn: ['install'] })
  .step('build', { run: 'pnpm build', dependsOn: ['lint', 'test'] })
  .run();

console.log(result.summary); // { total: 4, passed: 4, failed: 0, skipped: 0 }
```

## Özellikler {#features}

### Bağımlılıklar {#dependencies}
Adımlar yalnızca bağımlılıkları tamamlandığında çalışır:

```typescript
import { Pipeline } from '@xec-sh/ops';

await Pipeline.create('build')
  .step('a', { run: 'echo a' })
  .step('b', { run: 'echo b', dependsOn: ['a'] })
  .step('c', { run: 'echo c', dependsOn: ['a'] })  // b and c can run in parallel
  .step('d', { run: 'echo d', dependsOn: ['b', 'c'] }) // waits for both
  .run({}, { concurrency: 2 });
```

### Matris Derlemeleri {#matrix-builds}
Her parametre birleşimi için aynı adımı çalıştırın. Matris değerleri ortam değişkenlerine dönüşür. Bir varyant farklı bir Node sürümü veya işletim sistemi gerektirdiğinde eşleşen çalışma zamanını veya uzak hedefi komutta açıkça seçin.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('test', {
    run: 'pnpm test',
    matrix: {
      node: ['22', '24'],
      os: ['linux', 'macos'],
    },
  })
  // Creates four parameter combinations on the current executor.
  .run();
```

### Komut ortamı {#command-environment}

Varsayılan olarak komutlar, sırasıyla pipeline, çalıştırma (run), matris varyantı, adım ve komut üzerinde tanımlanan değişkenleri alır. Bir SSH hedefine değer geçirmek için bir adımın `env` alanını kullanın. Yerel komutlar ayrıca yerel süreç ortamını da devralır. Koşullar ve fonksiyon adımları yerel olarak çalışır ve `ctx.env` üzerinden ana bilgisayar değişkenlerini okuyabilir.

**0.13.0 API'si**, yerel bir `Command` nesnesine `envMode: 'replace'` ekler. Alt sürece yalnızca o komutun `env` değeri geçirilir; `env` belirtilmemişse boş bir eşleme (map) anlamı taşır. Pipeline/run/matrix/step değişkenleri, motor varsayılanları, ortam değişkenleri ve `preferLocal` PATH eklemeleri hariç tutulur. Çalıştırılabilir dosyaları adıyla çözümlerken `PATH` değerini açıkça sağlayın. Bir kabuk veya başlatılan araç kendi değişkenlerini oluşturabilir; bu ayar bir işletim sistemi sanal alanı (sandbox) değil, süreç girdisini kontrol eder. Uzak adaptörler, bir SSH oturumunu, konteyneri veya pod'un ortamını temizlediğini iddia etmek yerine değiştirmeyi (replace) reddeder. Bu bir YAML görev alanı değil, kitaplık komut seçeneğidir. Varsayılan birleştirme davranışı değişmemiştir.

### Koşullu Çalıştırma {#conditional-execution}
Çalışma zamanı koşullarına göre adımları atlayın:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('deploy', {
    run: 'pnpm deploy',
    condition: (ctx) => ctx.branch === 'main',
  })
  .run({ branch: 'feature' }); // skipped
```

### Yeniden Deneme {#retry}

Güncel kaynak kodu çalıştırmaya başlamadan önce tüm adımları doğrular. Deneme sayısı için JavaScript’in güvenli tam sayı aralığında pozitif bir tam sayı, adımın zaman aşımı için milisaniye cinsinden pozitif bir tam sayı ve yeniden deneme gecikmesi için negatif olmayan bir değer kullanın. Komutun `run.timeout` ayarı adımın zaman aşımından önceliklidir ve `'1.5s'` gibi Core sürelerini kabul eder. Komutta 0 değeri zaman aşımını devre dışı bırakır. Zaman aşımı ve gecikme ayrı ayrı en fazla 2.147.483.647 ms olabilir.

Yalnızca etkilerinin tekrarlanması güvenli olan adımları yeniden deneyin. Bu politika başarısız olan bir adımı tekrarlar; belirsiz bir önceki uzak etkiyi uzlaştırmaz:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('e2e', {
    run: 'pnpm test:e2e',
    retry: { maxAttempts: 3, delay: 5000 },
  })
  .run();
```

### Hatada Devam Etme {#continue-on-error}
`continueOnError` seçeneğini yalnızca başarısızlık kabul edilebilir olduğunda kullanın. Bu seçeneğe sahip bir adım, başarısız olmuş bir bağımlılıktan sonra çalışabilir. Kendi denemeleri başarısız olursa, pipeline hatayla birlikte `continued: true` kaydeder ve adımı bağımlılık kontrolleri için başarılı kabul eder. İptal işlemi yürütmeyi yine de durdurur.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('lint', {
    run: 'pnpm lint',
    continueOnError: true,
  })
  .run();
```

### Fonksiyon Adımları {#function-steps}
Kabuk komutları yerine TypeScript fonksiyonları kullanın:

```typescript
import * as fs from 'node:fs/promises';
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('validate', {
    run: async (ctx) => {
      const config = JSON.parse(await fs.readFile('config.json', { encoding: 'utf8', signal: ctx.signal }));
      if (!config.version) throw new Error('Missing version');
    },
  })
  .run();
```

## Bağlam {#context}

Pipeline bağlamı, koşullarda ve fonksiyon adımlarında kullanılabilir:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('release')
  .env({ CI: 'true' })
  .step('deploy', {
    run: async (ctx) => {
      console.log(ctx.env['CI']);        // 'true'
      console.log(ctx.branch);        // from run() options
      console.log(ctx.outputs);       // step outputs
    },
    condition: (ctx) => ctx.branch === 'main',
  })
  .run({ branch: 'main', commit: 'abc123' });
```

## Gözlemlenebilir, iptal edilebilir çalıştırma {#observable-cancellable-execution}

Komutlar asenkron Xec motorunu kullanır. Bağımsız adım gruplarını paralel çalıştırmak için `concurrency` değerini açıkça ayarlayın; varsayılanı birdir. Matris varyantları gruplarının yuvasını (slot) paylaşır ve sırayla çalışır. Yürütmeden önce tüm grafik doğrulanır: yinelenen adlar, bilinmeyen bağımlılıklar ve döngüler hatadır.

```typescript
import { Pipeline } from '@xec-sh/ops';

const controller = new AbortController();
const result = await Pipeline.create('verify')
  .step('types', { run: 'pnpm typecheck' })
  .step('tests', { run: 'pnpm test' })
  .run({}, {
    concurrency: 2,
    signal: controller.signal,
    outputLimit: 64 * 1024,
    onEvent: async (event) => {
      // step-start, step-output and step-complete, with timestamps and attempts.
      // Await your journal here: observer failures cancel and reject the run.
      console.log(event);
    },
  });
console.log(result.status); // success | failed | cancelled
```

Her adım, akış başına sınırlı bir UTF-8 çıktı kuyruğu (tail) tutar; `outputTruncated` içeriğin atlanıp atlanmadığını belirtir. Akış gözlemcileri (observers) tüm parçaları geri basınç (backpressure) ile alır. Ayrıntılı çıktı veren bir komut, yalnızca tutulan günlüğü dolduğu için başarısız olmaz. Çıktıyı konak (host) içinde kendi politikasına göre kalıcı hale getirin veya gizleyin (redact).

**Mevcut kaynakta**, başarısız olan bir adım, kendisinden önce bildirilmiş bağımlı adımlara atlama (skip) durumunu yayar. Tutulan kuyruk yalnızca tam karakterleri içerir ve son karakter bayt sınırını aştığında boş olabilir. İki çıktı akışı gözlemcileri eşzamanlı olarak bilgilendirebilir. Adım tamamlanması, bir akış erken kapansa bile her iki akışı ve bekleyen geri çağırmalarını bekler. İlk gözlemci hatası çalıştırmayı reddeder.

Adım tamamlandığında gözlemciye anlık bir görüntü iletilir. Bu görüntüdeki değişiklikler kayıtlı çıktıyı veya bağımlılık denetimlerini etkilemez. `step-start` gözlemcisi beklenirken bağlam veya çalıştırma seçenekleri üzerinden iptal istenirse o deneme başlatılmaz.

Dize komutları bir kabuk kullanır. Bir `Command` nesnesi varsayılan olarak doğrudan yürütme kullanır; bu nedenle değerlerin veri olarak kalması gerektiğinde `{ command: process.execPath, args: ['script.mjs', userInput] }` kullanın. `execute`, konak tarafının mevcut Xec motorunu sağlayabilir.

Ana sistem tam bir Core sonucu döndürürse güncel kaynak kodu çıkış koduyla birlikte `ok`, `signal` ve `aborted` alanlarını denetler. Çıktı akışı erken kapansa bile sonlandırma sinyali adımda kayıtlı kalır. İptal bildiren bir komut yeniden denenmez ve başarılı bir adım sayılmaz. `Command` nesnesinin kendi `signal` alanı çalıştırma öncesinde, çalıştırma sırasında ve yeniden denemeler arasındaki bekleme sürelerinde geçerlidir. Bu sinyal üzerinden iptal etmek ilgili adımı durdurur. Bağımsız adımlar çalıştırılabilir.

İptal işlemi, yeni adımların kabulünü durdurur ve etkin yürütücüleri bekler. Fonksiyon adımları `ctx.signal` ile iş birliği yapmalıdır; bir JavaScript fonksiyonu kendi konağı içinde güvenli bir şekilde zorla sonlandırılamaz. Kullanıcı tarafından yazılan betikler için aşağıdaki ayrı süreç API'sini kullanın. Uzak iptal SSH kanalına sinyal gönderir; arka plan sürecine (daemon) dönüşen veya sinyalleri yok sayan bir uzak işin durduğunu garanti edemez. Etkileri yeniden denemeden önce durumunu doğrulayın. Yeniden denemeler idempotent adımlar gerektirir. `cache` ayrılmış bir alan olarak kalır ve yürütmeyi önbelleğe almaz.

## Ayrı bir süreçte TypeScript betikleri {#typescript-scripts-in-a-separate-process}

```typescript
import { Pipeline, prepareScript } from '@xec-sh/ops';

const script = await prepareScript(
  'const result = await $target`uname -s`; console.log(result.stdout);',
  { cwd: process.cwd(), params: { environment: 'staging' } },
);
try {
  const result = await Pipeline.create('inspect')
    .step('script', { run: script.command, timeout: 30_000 })
    .run();
  if (!result.success) throw new Error(result.steps[0]?.stderr);
} finally {
  await script.dispose();
}
```

`prepareScript`, TypeScript'i mevcut yükleyici aracılığıyla derler ve kaynağı çağıran tarafta değerlendirmeden Xec için bir komut sağlar. Betikler `$`, `$target`, `params`, `args`, `argv`, `__filename` ve `__dirname` alır.
`$` yerel ana bilgisayara adreslenir. `target: { type: 'ssh', host, username, hostKeyChecking: 'strict' }` ile `$target` o SSH ana bilgisayarına adreslenirken, betik orkestrasyonu ve JavaScript dosya sistemi işlemleri yerel kalır.

Kaynak, `cwd` altındaki özel bir geçici dizinde tutulur ve normal proje modül çözümlemesine izin verir. Bağımlılıklar önceden yüklenmiş olmalıdır. İptal dahil olmak üzere komut tamamlandıktan sonra her zaman `dispose()` çağırın; bir konak çökmesi yönetimsel temizlik için geçici dizinini geride bırakabilir. Parametreler ve SSH kimlik bilgileri komut argümanları üzerinden değil, stdin üzerinden taşınır. Hiçbir kimlik bilgisi dosyası oluşturulmaz. Bu bir süreç yalıtımıdır, **bir güvenlik sanal alanı değildir**: betik, çağıran işletim sistemi kullanıcısının yetkisine sahiptir. Ajan tarafından yazılan veya güvenilmeyen kod, harici bir sanal alan ve ayrı olarak yetkilendirilmiş bir çalıştırma sınırı gerektirir.
