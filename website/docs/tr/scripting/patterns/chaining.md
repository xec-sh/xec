---
title: "Zincirleme Desenleri"
description: "Genel Xec API'leriyle yürütme ayarlarını, ardışık düzenleri ve sonuç dönüşümlerini birleştirin"
slug: "/tr/docs/scripting/patterns/chaining"
locale: "tr"
canonicalId: "scripting/patterns/chaining"
canonicalSha256: "6c9c56e2267498e4"
---

# Yöntem Zincirleme Desenleri {#method-chaining-patterns}

Bir komutu başlatmadan önce yapılandırın, sonucunu bekleyin (`await`), ardından çıktısını dönüştürün. Paylaşılan motorlar varsayılanları komutlar arasında taşır. Pipeline ve Workflow ise adımlar arasındaki bağımlılıkları tanımlar.

## Temel Yöntem Zincirleme {#basic-method-chaining}

### ProcessPromise Zincir Yöntemleri {#processpromise-chain-methods}

```typescript
import { $ } from '@xec-sh/core';

const result = await $`pnpm test`
  .cwd('./app')
  .env({ CI: 'true' })
  .timeout('2m')
  .quiet();
console.log(result.exitCode);
```

Her komut bir kez yürütülür. Aynı `ProcessPromise` nesnesini tekrar tekrar beklemek (`await`) aynı yürütmeyi gözlemler. Değiştiricileri `await` etmeden, `.spawned` okumadan veya sonucunu borulamadan (pipe) önce uygulayın.

### Koşullu Zincirleme {#conditional-chaining}

```typescript
import { $ } from '@xec-sh/core';

const command = $`pnpm test`.timeout(process.env.CI ? '5m' : '2m');
if (process.env.CI) command.env({ CI: 'true' });
await command;
```

## Oluşturucu Deseni Zincirleri {#builder-pattern-chains}

### Komut Oluşturucu {#command-builder}

`.cd()`, `.env()` ve `.timeout()` ile yapılandırılmış bir motor, yeniden kullanılabilir varsayılanlar sağlar. Komut başına değiştiriciler bunları geçersiz kılabilir.

```typescript
import { $ } from '@xec-sh/core';

const app = $.cd('./app').env({ NODE_ENV: 'test' }).timeout('2m');
await app`pnpm lint`;
await app`pnpm test`.timeout('5m');
```

### Ardışık Düzen Oluşturucu {#pipeline-builder}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('verify')
  .step('types', { run: 'pnpm typecheck', timeout: 120_000 })
  .step('test', { run: 'pnpm test', timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'test'] })
  .run({}, { concurrency: 2 });

if (!result.success) throw new Error('Verification failed');
```

Pipeline, yürütmeden önce bağımlılıkları doğrular. Sonucu başarısız, atlanan ve iptal edilen adımları içerir. Çağıran, devam etmeye karar verirken `success` alanını incelemelidir.

## İşlevsel Zincirleme {#functional-chaining}

### Pipe İşlev Bileşimi {#pipe-function-composition}

Tamamlanmış çıktıyı sıradan türlenmiş işlevlerle dönüştürün.

```typescript
import { $ } from '@xec-sh/core';

const branches = (await $`git branch --format=${'%(refname:short)'}`.lines())
  .map(branch => branch.trim())
  .filter(Boolean)
  .sort();
console.log(branches);
```

### Zincirlenebilir Sarmalayıcı {#chainable-wrapper}

Bir uygulama dizinini bir kez bağlamak için genel motoru kullanın. Küçük bir alan işlevi kendi `ProcessPromise` nesnesini döndürebilir; böylece çağıranlar için `.timeout()`, `.signal()` ve `.nothrow()` yöntemlerini korur.

```typescript
import { $ } from '@xec-sh/core';

function checkProject(directory: string) {
  return $.cd(directory)`pnpm typecheck`;
}
await checkProject('./app').timeout('2m');
```

## Karmaşık Zincir Desenleri {#complex-chain-patterns}

### Dallanan Zincirler {#branching-chains}

```typescript
import { $ } from '@xec-sh/core';

const branch = await $`git branch --show-current`.text();
if (branch.trim() === 'main') {
  await $`pnpm test`;
} else {
  await $`pnpm typecheck`;
}
```

### Zincir Yönlendirici {#chain-router}

Harici bir seçimi uygulamanızın izin verdiği komutlara karşı doğrulayın. Betik metninin sahipliğini uygulamada tutun.

```typescript
import { $ } from '@xec-sh/core';

const commands = new Map([
  ['test', 'pnpm test'],
  ['build', 'pnpm build'],
]);
const command = commands.get(process.argv[2] ?? 'test');
if (!command) throw new Error('Choose test or build');
await $.exec(command).timeout('5m');
```

## Asenkron Zincir Desenleri {#async-chain-patterns}

### Sıralı Zincir {#sequential-chain}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
await $`pnpm test`;
```

Varsayılan komut davranışı başarısız bir çıkışta hata fırlatır. Bu nedenle başarısız bir kurulum, bir sonraki ifadenin çalışmasını engeller.

### Paralel Zincir {#parallel-chain}

Her komutun ne zaman başlayacağını kontrol edebilmesi için zamanlayıcıya komut açıklamaları gönderin.

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(
  ['pnpm typecheck', 'pnpm lint', 'pnpm test'],
  { maxConcurrent: 2, timeout: 300_000 },
);
if (result.failed.length) throw new AggregateError(result.failed, 'Checks failed');
```

Halihazırda başlamış bir promise, zamanlayıcıya ulaşmadan önce kaynak tüketir. Eşzamanlılık sınırının dağıtımı (dispatch) kontrol etmesi gerektiğinde dizeler veya `Command` nesneleri geçirin.

## Dönüşüm Zincirleri {#transformation-chains}

### Sonuç Dönüştürücü Zinciri {#result-transformer-chain}

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git status --porcelain`.quiet();
const paths = result.stdout.split(/\r?\n/).filter(Boolean).map(line => line.slice(3));
console.log({ changedFiles: paths.length, paths });
```

`ProcessPromise.pipe()` tamamlandıktan sonra arabelleğe alınmış komut çıktısını dönüştürür. Canlı çıktı için `.stdout()`, `.stderr()` veya asenkron satır yineleyicisi kullanılır. Bkz. [akış işleme](./streaming.md).

## Tam Zincirleme Örneği {#complete-chaining-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('package')
  .env({ CI: 'true' })
  .step('install', { run: 'pnpm install --frozen-lockfile', timeout: 180_000 })
  .step('types', { run: 'pnpm typecheck', dependsOn: ['install'], timeout: 120_000 })
  .step('test', { run: 'pnpm test', dependsOn: ['install'], timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'test'], timeout: 180_000 })
  .run({}, {
    concurrency: 2,
    onEvent(event) {
      if (event.type === 'step-complete') console.log(event.step, event.result.success);
    },
  });

if (!result.success) process.exitCode = 1;
```
