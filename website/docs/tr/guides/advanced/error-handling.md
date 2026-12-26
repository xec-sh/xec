---
sidebar_position: 2
title: "Hata Yönetimi"
description: "Komut hatalarını sınıflandırın, sonuçları koruyun ve kurtarmayı doğrulayın"
slug: "/tr/docs/guides/advanced/error-handling"
locale: "tr"
canonicalId: "guides/advanced/error-handling"
canonicalSha256: "fda8736b6c025667"
---

# Hata Yönetimi {#error-handling}

## Sorun {#problem}

Bir komut başlamadan önce başarısız olabilir, bir hatayla sonlanabilir, zaman aşımına uğrayabilir veya uzak durumu değiştirdikten sonra bağlantısını kaybedebilir. Gözlemlenen sonucu kaydedin ve hangi işlemlerin güvenle tekrarlanabileceğine uygulamanın karar vermesine izin verin.

CLI tanılamaları iç içe `Error.cause` açıklamalarını ve `AggregateError` kaynaklı paralel hataları korur. Metin çıktısı bunları ayrıntılı (verbose) mod gerektirmeden gösterir; JSON ve YAML bir `causes` dizisi içerir. Her ikisi de aynı kimlik bilgisi maskelemesini kullanır. Döngüsel referanslar tekilleştirilir; ek girişler atlandığında 32 neden sınırı açıkça bildirilir.

## Önkoşullar {#prerequisites}

- Xec CLI ve genel paketleri
- JavaScript promise'leri ve `async`/`await`
- Dağıtımlar için uygulamaya özgü bir sağlık kontrolü ve kurtarma prosedürü

## Çözüm {#solution}

### Adım 1: Temel Hata Yönetimi {#step-1-basic-error-handling}

Xec varsayılan olarak sıfır olmayan çıkışları reddeder. `CommandError` başarısız komutun sonucunu sunar. `ExecutionError.kind` ayrıca aktarım ve yaşam döngüsü hatalarını sınıflandırır.

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) {
    console.error(error.exitCode, error.stderr);
  } else if (error instanceof ExecutionError) {
    console.error(error.kind, error.message);
  }
  throw error;
}
```

Beklenen bir sıfır olmayan çıkış için sonucu açıkça inceleyin. `.nothrow()` yine de aktarım hatalarının reddedilmesine izin verir.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git diff --quiet`.nothrow();
if (result.exitCode === 1) {
  console.log('Working tree contains changes');
} else if (!result.ok) {
  throw new Error(`Git inspection failed with exit ${result.exitCode}`);
}
```

### Adım 2: Hata Bağlamı ve Zenginleştirme {#step-2-error-context-and-enrichment}

Özgün hatayı `cause` olarak ekleyin. Yapılandırılmış bağlamı operatörün ihtiyaç duyduğu işlem ve hedef tanımlayıcısı gibi alanlarla sınırlı tutun.

```typescript
import { $ } from '@xec-sh/core';

async function buildApplication(projectDirectory: string): Promise<void> {
  try {
    await $.cd(projectDirectory)`npm run build`;
  } catch (cause) {
    throw new Error(`Build failed in ${projectDirectory}`, { cause });
  }
}

await buildApplication(process.cwd());
```

`cause`, Xec'in hata türünü ve sınıflandırılmış sonucunu korur. Kimlik bilgilerini içerebileceğinden yapılandırmanın veya ortamın tamamını serileştirmekten kaçının.

### Adım 3: Uzak Yürütme Hata Yönetimi {#step-3-remote-execution-error-handling}

Komutun kendi zaman aşımını ve paylaşılan `parallel` yardımcısını kullanın. Sonuçlar, bir komut tamamlanmadan önce döndürülen hatalar dahil olmak üzere girdi sırasını korur.

```typescript
import { $, parallel, ExecutionError } from '@xec-sh/core';

const hosts = ['deploy@web-1', 'deploy@web-2'];
const result = await parallel(
  hosts.map(host => $.ssh(host)`systemctl is-active app`.timeout('10s').nothrow()),
  { maxConcurrent: 2 }
);

for (const [index, observation] of result.results.entries()) {
  if (observation instanceof ExecutionError) {
    console.error(hosts[index], observation.kind, observation.message);
  } else if (observation instanceof Error) {
    console.error(hosts[index], observation.message);
  } else {
    console.log(hosts[index], observation.exitCode, observation.stdout.trim());
  }
}
if (result.failed.length > 0) process.exitCode = 1;
```

Bir `outcome-unknown` (sonucu bilinmeyen) hatası, bir değişikliği yeniden denemeden önce uzak uygulamanın kalıcı durumunun okunmasını gerektirir. Tek başına bir bağlantı hatası, uzak işlemin gerçekleşip gerçekleşmediğini kanıtlayamaz.

### Adım 4: İşlem (Transaction) Tarzı Hata Kurtarma {#step-4-transaction-style-error-recovery}

Bunu destekleyen işlemler için veritabanının işlem mekanizmasını kullanın. Aşağıdaki PostgreSQL geçiş (migration) dosyaları işlemle uyumlu SQL içermelidir. `ON_ERROR_STOP` bir SQL hatasının komutu başarısız kılmasını sağlar ve `--single-transaction` her iki dosyayı tek bir işlemde tutar.

```typescript
import { $ } from '@xec-sh/core';

await $`psql --dbname app --set ON_ERROR_STOP=1 --single-transaction \
  --file migrations/schema.sql --file migrations/data.sql`;
```

Servisler arası işlemler açık kurtarma gerektirir. Uygulamanın dağıtım sözleşmesinde önceki sürümü, geri yükleme prosedürünü ve bir doğrulama adımını tanımlayın. Hem denenen işlemden hem de kurtarmadan kaynaklanan hataları koruyun. Bu sarmalayıcı bu prosedürleri çağırandan kabul eder.

```typescript
export async function withRecovery(
  apply: () => Promise<void>,
  restore: () => Promise<void>,
  verifyRestored: () => Promise<void>
): Promise<void> {
  try {
    await apply();
  } catch (failure) {
    try {
      await restore();
      await verifyRestored();
    } catch (recoveryFailure) {
      throw new AggregateError([failure, recoveryFailure], 'Operation and recovery failed');
    }
    throw new Error('Operation failed and the previous state was verified', { cause: failure });
  }
}
```

Bu sarmalayıcıyı yalnızca uygulama başarısız olan işlemin sonucunu belirleyebildiğinde ve bildirilen kurtarmayı desteklediğinde kullanın. Kalıcı dağıtım kaydını ve bu prosedürün gerektirdiği yedeklemeleri saklayın. Çoklu hedef stratejileri için paylaşılan dağıtım API'sini kullanın. [Dağıtım işlemleri](../../ops/deploy.md)

### Adım 5: Hata Toplama ve Raporlama {#step-5-error-aggregation-and-reporting}

Motor zaten yapılandırılmış komut olayları yayar. Bir kez abone olun ve yalnızca günlükleme arka ucunuzun gerektirdiği alanları iletin.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ defaultTimeout: '30s' });
engine.on('command:error', event => {
  console.error(JSON.stringify({
    type: 'command:error',
    at: event.timestamp,
    adapter: event.adapter,
    error: event.error,
  }));
});
engine.on('command:complete', event => {
  console.log(JSON.stringify({
    type: 'command:complete',
    at: event.timestamp,
    duration: event.duration,
    exitCode: event.exitCode,
  }));
});

try {
  await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
} finally {
  await engine.dispose();
}
```

## En İyi Uygulamalar {#best-practices}

- Betiği sonlandırmadan önce her işlemi ve temizliğini bekleyin (`await`).
- Nasıl kurtarma yapılacağına karar verirken çıkış kodlarını, sinyalleri ve `FailureKind` değerini kullanın.
- Salt okunur veya eşgüçlü (idempotent) komutları sınırlı bir politikayla yeniden deneyin.
- Kurtarmayı tamamlandı olarak kaydetmeden önce geri yüklenen durumu doğrulayın.
- Gizli bilgileri bağlam alanlarının dışında tutun ve paylaşılan sansürleme sınırını kullanın.

## Yaygın Tuzaklar {#common-pitfalls}

Bir değişkende tutulan komut dizesi `$.exec(command)` içine aittir. Etiketli bir değer yerleştirme bir argümanı temsil eder. Mümkün olan her yerde dinamik komutları güvenilir bir çalıştırılabilir dosyadan ve ayrı argümanlardan oluşturun.

```typescript
import { $ } from '@xec-sh/core';

const script = 'build';
await $.exec('npm', { args: ['run', script], shell: false });
```

## Sorun Giderme {#troubleshooting}

### Sorun: Hatanın Zaten Söylediğini Tekrar Etmek {#issue-restating-what-the-error-already-says}

Hata mesajı komut hatasını ve çağrı yerini içerir. Kararlar için tekil alanları inceleyin ve tanılama için mesajı yazdırın.

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) console.error(error.message);
  throw error;
}
```

### Sorun: Basit Paralel Dağıtım İçin Elle Yazılmış Eşzamanlılık {#issue-hand-rolled-concurrency-for-simple-fan-out}

`parallel()` yürütmeyi sınırlar ve başarı ile hata sonuçlarını toplar.

```typescript
import { parallel } from '@xec-sh/core';

const result = await parallel(['npm run lint', 'npm test'], { maxConcurrent: 2 });
if (result.failed.length > 0) throw new AggregateError(result.failed, 'Checks failed');
```

### Sorun: Bağlamsız Hatalar {#issue-errors-without-context}

Hataları beklenen (awaited) giriş noktasında yakalayın. Reddedilen bir üst düzey işlem, beklenen temizliğin ardından başarısız bir çıkış durumu bırakmalıdır.

```typescript
import { $, dispose } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  await dispose();
}
```

### Sorun: Kaybolan Hata Ayrıntıları {#issue-lost-error-details}

İşlem düzeyinde bir mesaj eklerken standart `cause` alanını kullanın.

```typescript
import { $ } from '@xec-sh/core';

try {
  await $`npm test`;
} catch (cause) {
  throw new Error('Release qualification failed', { cause });
}
```

### Sorun: Zaman Aşımı Yönetimi {#issue-timeout-handling}

Bağdaştırıcının sonlandırmaya ve onayına sahip olması için son tarihi komuta ekleyin. İlgisiz bir promise içindeki zaman aşımı, süreci çalışır durumda bırakır.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`npm test`.timeout('5m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### Sorun: Kaynak Sızıntıları {#issue-resource-leaks}

Sahip olunan motoru `finally` bloğunda elden çıkarın (`dispose`). Tüneller gibi hedef API'sinden elde edilen kaynakları oluşturuldukları kapsamda kapatın.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  console.log((await engine.execute({ command: 'node', args: ['--version'], shell: false })).text());
} finally {
  await engine.dispose();
}
```

## İlgili Rehberler {#related-guides}

- [Hata Ayıklama](../development/debugging.md)
- [Test Etme](../automation/testing.md)
- [Güvenlik](./security.md)
