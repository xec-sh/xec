---
title: "Bileşenler"
description: "Günlük çıktıları, notlar, kutular, döndürücüler, ilerleme çubukları ve görev çalıştırıcıları"
slug: "/tr/docs/kit/components"
locale: "tr"
canonicalId: "kit/components"
canonicalSha256: "705830610748e213"
---

# Bileşenler {#components}

Çıktı bileşenleri istem estetiğini paylaşır: solda bir kılavuz çubuğu, temalı semboller, ASCII geri dönüşümlü Unicode.

## log {#log}

Seviyeli tek satırlık çıktı.

```typescript
import { log } from '@xec-sh/kit';

log.info('Processing...');
log.success('Complete');
log.warn('Caution');
log.error('Failed');
log.step('Step 1');
log.message('Plain line');
```

Her seviye sembolünü temadan (`info`, `success`, `warning`, `error` rolleri) alır.

## intro / outro / cancel {#intro--outro--cancel}

Bir istem akışını açın ve kapatın:

```typescript
import { intro, outro, cancel } from '@xec-sh/kit';

intro('create-app');       // title at the top of the flow
// ... prompts ...
outro('Done');             // closing line
// or, on cancellation:
cancel('Operation cancelled.');
```

## note / box {#note--box}

Kenarlıklı mesaj blokları. Her ikisi de `(message, title?, opts?)` parametrelerini alır:

```typescript
import { note, box } from '@xec-sh/kit';

note('Remember to commit', 'Reminder');   // rounded, fits content
box('Boxed content', 'Title');            // full-width box
```

## spinner {#spinner}

```typescript
import { spinner } from '@xec-sh/kit';

const s = spinner();
s.start('Loading...');
// ... work ...
s.stop('Done');
```

Sonuç nesnesi: `start(msg)`, `stop(msg)`, `error(msg)`, `cancel(msg)`, çalışma sırasında metni güncellemek için `message(msg)`, `clear()` ve `isCancelled`.

Seçenekler:

```typescript
import { spinner } from '@xec-sh/kit';

const controller = new AbortController();
spinner({
  signal: controller.signal,
  enabled: !process.argv.includes('--json'),
  output: process.stderr,
  style: 'circle',        // braille (default) | circle | dots | line | arrow | binary | moon
  indicator: 'timer',     // 'dots' (default) animates dots; 'timer' shows elapsed time
  cancelMessage: 'Stopped',
  errorMessage: 'Failed',
  onCancel: () => controller.abort(),
});
```

`enabled: false`, gösterge yöntemlerini korurken işlemeyi, zamanlayıcıları, girdiyi ve işlem dinleyicilerini devre dışı bırakır. Bunu sessiz ve makine çıktılı komutlar için kullanın.

Özel animasyonlar doğrudan `frames: string[]` ve `delay: number` geçirir. Boru hattı (pipe) ve CI çıktısı, periyodik bir kalp atışıyla yalnızca eklemeli ilerleme kullanır. `accessible: true` ayrıca bir terminal için düz yalnızca eklemeli metni seçer. Göstergeyi sahip olduğu işleme bağlamak için `input`, `output` ve `signal` geçirin. `stop` başarıyı, `error` başarısızlığı ve `cancel` iptali bildirir. Her tamamlanma terminali geri yükler ve dinleyicilerini kaldırır.

## progress {#progress}

Döndürücü yaşam döngüsüne ek olarak `advance` içeren bir ilerleme çubuğu:

```typescript
import { progress } from '@xec-sh/kit';

const bar = progress({ max: 100, size: 40, style: 'heavy' });  // light | heavy | block
bar.start('Downloading');
bar.advance(30);                  // +30 of max
bar.advance(20, 'Still going');   // step and new message
bar.stop('Downloaded');
```

## tasks {#tasks}

Her biri kendi döndürücüsü arkasında bir işlev listesi çalıştırın:

```typescript
import { tasks } from '@xec-sh/kit';

await tasks([
  {
    title: 'Installing dependencies',
    task: async (message) => {
      // message('...') updates the spinner line
      await $`pnpm install --frozen-lockfile`.quiet();
      return 'Installed';          // becomes the completion message
    },
  },
  {
    title: 'Optional verification',
    enabled: false,
    task: async () => { await $`pnpm typecheck`.quiet(); },
  },
]);
```

## taskLog {#tasklog}

Görev tamamlandığında daralan bir başlık altındaki canlı günlük bloğu — çalışırken çıktı gösterilir, bittiğinde özet korunur:

```typescript
import { taskLog } from '@xec-sh/kit';

const t = taskLog({ title: 'Running tests', limit: 10 });  // show last 10 lines
t.message('test one passed');
t.message('test two passed');
t.success('Tests passed');       // collapses the log; pass { showLog: true } to keep it
// t.error('Tests failed');      // failure keeps the log visible by default
```

CI'da, bir boru hattında veya erişilebilir modda her mesaj hemen yayılır ve tamamlanma sonucunu bir kez ekler. `limit`, canlı terminal görünüm alanını sınırlar. `retainLog`, son terminal raporu için eski görünüm alanı satırlarını korur.

```typescript
import { taskLog } from '@xec-sh/kit';

const task = taskLog({ title: 'Build', output: process.stderr });
const compile = task.group('TypeScript');
compile.message('Compil', { raw: true });
compile.message('ed 12 modules\n', { raw: true });
compile.success('Types checked');
task.success('Build complete');
```

Ham parçalar kendi grupları içinde birleştirilir. Görüntüleme biçimlendirmesi korunurken başlıklardaki ve verilerdeki terminal komutları kaldırılır. Erişilebilir çıktı biçimlendirmeyi de temizler.

## stream {#stream}

Eşzamansız bir yinelenebilir nesneyi (async iterable) terminale istem biçimli çıktı olarak yazın — işlem çıktısını kit'in görünümü üzerinden borulamak için kullanışlıdır:

```typescript
import { stream } from '@xec-sh/kit';

async function* lines() {
  yield 'Build started\n';
  yield 'Build finished\n';
}

await stream.info(lines(), { output: process.stderr, withGuide: false, spacing: 0 });
```

`stream.message`, `info`, `success`, `step`, `warn`/`warning` ve `error`, `log` ile aynı çıktı, kılavuz, boşluk ve erişilebilirlik seçeneklerini kabul eder. Her parça metindir; bu nedenle yeni satır amaçlanan yerlere yeni satır karakterleri ekleyin. Çıktı ayrıca parçalar arasında bölünmüş Unicode grafemlerini ve biçimlendirmeyi koruyarak hedefin genişliğine göre satır kaydırır.

Döndürülen söz (promise) hedef yazma işlemlerini bekler ve kaynak veya hedef hatalarını reddeder. Erken bir çıkış kaynak yineleyiciyi kapatır. İptal işlemi girdi parçaları arasında kontrol edilir; bu nedenle G/Ç üzerinde bekleyebilecek üreticilere aynı `AbortSignal` nesnesini geçirin. Denetim dizesi yükleri sınırlı bellek kullanılarak artımlı olarak atılır.

## Ayrıca Bkz. {#see-also}

- [İstemler](./prompts.md)
- [Tablolar](./table.md)
- [Renkler ve Temalandırma](./theming.md)
