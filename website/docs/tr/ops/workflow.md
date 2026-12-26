---
sidebar_position: 4
sidebar_label: "İş Akışı"
title: "DAG İş Akışı Motoru"
description: "Doğrulanmış bağımlılıklar, veri aktarımı ve iptal desteğiyle eşzamansız görevler"
slug: "/tr/docs/ops/workflow"
locale: "tr"
canonicalId: "ops/workflow"
canonicalSha256: "af01201b244c79c0"
---

# İş Akışı Motoru {#workflow-engine}

`Workflow` eşzamansız görevleri çalıştırır, dönüş değerlerini bağımlı görevlere aktarır ve her görevin sonucunu raporlar. Herhangi bir görevi çağırmadan önce yinelenen adları, bilinmeyen bağımlılıkları, döngüleri, zaman aşımlarını ve yeniden deneme politikalarını doğrular.

## Temel İş Akışı {#basic-workflow}

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('release')
  .task('build', async ctx => {
    await ctx.exec`pnpm build`;
    return { artifact: 'dist/' };
  })
  .task('test', async ctx => {
    await ctx.exec('pnpm test');
  }, { dependsOn: ['build'] })
  .task('deliver', async ctx => {
    const { artifact } = ctx.taskOutput('build') as { artifact: string };
    await ctx.exec`rsync -az -- ${artifact} deploy@example.com:/srv/app/`;
  }, { dependsOn: ['test'] })
  .run({ env: { NODE_ENV: 'production' } });

console.log(result.success, result.tasks);
```

`ctx.exec` çekirdek yürütme motorunu kullanır. Bir şablon dizgisi (template) yerine koyulan değerleri kaçış karakterleriyle güvenli hâle getirir; düz bir dizgi (string) ise güvenilir kabuk kaynağı olarak kabul edilir. Her ikisi de eşzamansızdır. Sıfırdan farklı çıkış kodu görevi başarısız kılar. 0.12.0 sürümünde `ctx.exec(command).stdout` gibi eşzamanlı okumaları `(await ctx.exec(command)).stdout` ile değiştirin.

Beklenen bir sıfırdan farklı çıkışı incelemek için `throwOnNonZeroExit: false` ile normal bir çekirdek `Command` nesnesi geçirin:

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('check')
  .task('revision', async ctx => {
    const answer = await ctx.exec({
      command: 'git', args: ['rev-parse', '--verify', 'HEAD'], shell: false,
      throwOnNonZeroExit: false,
    });
    return { initialized: answer.exitCode === 0 };
  }).run();
console.log(result.tasks);
```

`ctx.exec` ile başlatılan tüm komutlar o görev denemesine aittir. Tamamlanma, promise'i yanlışlıkla `await` edilmemiş bir komut da dahil olmak üzere tüm komutların bitmesini bekler. Beklenmeyen bir komut hatası o denemeyi geçersiz kılar; başarısızlığın beklenen bir sonuç olduğu durumlarda açıkça hata fırlatmayan bir komut kullanın.

## Veri Aktarımı {#data-passing}

`ctx.taskOutput(name)` başarılı bir görevin değerini `unknown` olarak döndürür. Bu değeri söz konusu görevler tarafından paylaşılan sözleşmeye göre daraltın. `ctx.vars` çalıştırmanın paylaşılan uygulama durumudur; `ctx.env` ortamı ve bildirilen geçersiz kılmaları sunar. Bunlar bağımlılık bildirimlerinin yerini almaz.

Başarısız olan bir görev alt görevlerini engeller. Bağımsız bir dal ise yine de tamamlanabilir. Yanlış (false) bir `when` koşulu, görevi başarısız saymadan atlanan bir görev üretir.

## Paralel Çalıştırma {#parallel-execution}

`parallel: true` olan hazır görevler eşzamanlı olarak çalışır; diğer hazır görevler sırayla çalışır. Bir bağımlılık bildirmek, bir görevin girdileri netleşmeden başlamasını önler.

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('checks')
  .task('install', async ctx => { await ctx.exec`pnpm install --frozen-lockfile`; })
  .task('tests', async ctx => { await ctx.exec`pnpm test`; }, { dependsOn: ['install'], parallel: true })
  .task('types', async ctx => { await ctx.exec`pnpm typecheck`; }, { dependsOn: ['install'], parallel: true })
  .task('build', async ctx => { await ctx.exec`pnpm build`; }, { dependsOn: ['tests', 'types'] })
  .run();
console.log(result.summary);
```

## Koşullu Çalıştırma {#conditional-execution}

```typescript
import { Workflow } from '@xec-sh/ops';

await Workflow.create('preview')
  .task('inspect', async ctx => { await ctx.exec`git status --short`; }, {
    when: ctx => ctx.env['INSPECT'] === 'true',
  }).run({ env: { INSPECT: 'true' } });
```

## Hata İşleme {#error-handling}

### Genel Hata İşleyicisi {#global-failure-handler}

Yapılandırılmış bir `onFailure` işleyicisi, görevler sonlandıktan sonra bir kez çalışır. Yeni ve sınırlı bir temizleme kapsamına sahiptir; bu nedenle özgün çalıştırmanın iptal edilmesi istenen temizliği engellemez. Bu işleyicide oluşan bir hata `failureHandlerError` olarak kaydedilir; özgün görev hatasının yerini almaz.

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('release')
  .task('build', async ctx => { await ctx.exec`pnpm build`; })
  .onFailure(async (ctx, error) => {
    ctx.log(`Build failed: ${error.message}`);
  }).run();
console.log(result.failureHandlerError);
```

### Hata Durumunda Devam Etme {#continue-on-error}

`continueOnError: true`, başarısız bir görevden sonra bağımlı görevlerin devam etmesine izin verir. Görevin sonucu `continued: true` ile `status: 'failed'` olarak kalır; özet yine de hatayı sayar. Bir çalıştırma, açıkça tolere edilen bu hatalarla başarılı sayılabilir. İptal hiçbir zaman tolere edilen bir hata olarak değerlendirilmez.

### Yeniden Deneme {#retry}

`retry`, ilk deneme dahil olmak üzere maksimum deneme sayısıdır. Yeniden deneme yalnızca önceki geri çağırma ve komutları tamamlandıktan sonra başlar. Bunu yalnızca tekrarlanması güvenli olan işlemler için ayarlayın.

```typescript
import { Workflow } from '@xec-sh/ops';

await Workflow.create('network-check')
  .task('probe', async ctx => {
    const response = await fetch('https://example.com/health', { signal: ctx.signal });
    await response.body?.cancel();
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  }, { timeout: 5000, retry: 3 })
  .run();
```

## İptal {#cancellation}

`run` yöntemine `signal` geçirin. Çekirdek komutlar bunu ve deneme süre sınırını devralır. İşlev görevleri kendi eşzamanlı işlerine `ctx.signal` geçirmeli ve dönmeden önce temizliklerini tamamlamalıdır. Zaman aşımı, tamamlanmamış JavaScript kodunu ortadan kaldırmaz: çalıştırıcı geri çağırmanın bitmesini bekler ve o hâlâ çalışırken yeniden deneme başlatmaz.
