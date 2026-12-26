---
title: "Temel Kavramlar"
description: "Komutları, hedefleri, sonuçları ve orkestrasyon sınırlarını anlayın"
slug: "/tr/docs/introduction/core-concepts"
locale: "tr"
canonicalId: "introduction/core-concepts"
canonicalSha256: "ddb9962158af8204"
---

# Temel Kavramlar {#core-concepts}

Xec'in katmanlarını dört kavram birbirine bağlar: bir yürütme bağlamı hedefi
seçer, bir komut işi tanımlar, bir sonuç gözlemlenen çıktıyı bildirir ve bir
iş akışı bundan sonra ne yapılacağına karar verir.

## Yürütme bağlamları ve komutlar {#execution-engine}

`@xec-sh/core` içindeki `$` varsayılan yürütme bağlamıdır. Etiketli şablon
(tagged template) olarak çağrıldığında bir `ProcessPromise` döndürür;
beklenmesi (`await`) komutu çalıştırır ve bir yürütme sonucu üretir.

```typescript
import { $ } from '@xec-sh/core';

const file = 'report with spaces.txt';
const pending = $`git status --short -- ${file}`.timeout(5_000);
const result = await pending;
console.log(result.stdout, result.exitCode);
```

Araya yerleştirilen değerler seçilen kabuk için kaçış işleminden geçirilir.
Değişmez komutu güvenilir tutun. Kaçış işlemi bir işleme yetki veremez, bir
yolu doğrulayamaz veya bir değerin hedef programın seçeneği haline gelmesini
engelleyemez; uygun yerlerde programın `--` ayırıcısını kullanın.

`.cd()`, `.env()` ve `.timeout()` gibi yöntemler yürütmeyi yapılandırır.
Araç kurmaz veya uzak bir makineye dosya kopyalamazlar.

## Hedefler ve bağdaştırıcılar {#targets}

Bir bağdaştırıcı (adapter) tek bir ortam için yürütmeyi uygular:

| Hedef | Komutun çalıştığı yer | Ön koşullar |
| --- | --- | --- |
| Yerel | CLI/uygulama konağı | Çalıştırılabilir dosya ve uygun yerel izinler |
| SSH | Uzak bir konak | Bağlantı, kimlik bilgileri ve konak anahtarı doğrulaması |
| Docker | Mevcut veya açıkça istenen geçici bir konteynerin içi | Docker daemon/CLI ve konteyner veya imaj |
| Kubernetes | Bir pod'un içi | `kubectl`, küme bağlamı ve pod izinleri |

```typescript
import { $ } from '@xec-sh/core';

const server = $.ssh({ host: 'build.example.com', username: 'deploy' });
try {
  console.log(await server`node --version`.text());
} finally {
  await $.dispose();
}
```

SSH programatik API'de `username` kullanır. YAML konak tanımları ise `user`
kullanır. Bir Docker konteyner adı bir Docker konağı değildir ve bir
Kubernetes pod adı bir küme bağlamı değildir. Komutlar ve dosya sistemi yolları
seçilen hedefe aittir.

## Proje yapılandırması {#configuration-system}

Yapılandırma, hedeflere ve görevlere kararlı proje adları verir:

```yaml
version: "1.0"
name: example

targets:
  hosts:
    build:
      host: build.example.com
      user: deploy
      hostKeyChecking: strict

tasks:
  runtime-version:
    description: Inspect Node.js on the build host
    target: hosts.build
    command: node --version

profiles:
  staging:
    targets:
      hosts:
        build:
          host: staging-build.example.com
```

`xec run runtime-version` çalıştırın veya bir POSIX kabuğunda
`XEC_PROFILE=staging xec run runtime-version` ile profili seçin. Profiller
yapılandırmayı birleştirir; ayrı izin kapsamları değildirler.

Yürütme varsayılanları üst düzey bir `defaults` anahtarına değil,
`targets.defaults` altına aittir. Öncelik kuralları için
[yapılandırma referansı](../configuration/config-file.md) sayfasını ve
yayınlanan yürütücü sınırlamaları için
[görev referansı](../configuration/tasks/overview.md) sayfasını kullanın.

## Sonuçlar ve hatalar {#error-handling}

Başarılı bir komut `stdout`, `stderr`, `exitCode` ve `ok` alanlarını sağlar.
Komutlar normalde hatada reddeder (reject). Beklenen sıfır dışı bir komut
çıkışını incelemek için:

```typescript
import { $ } from '@xec-sh/core';

const result = await $`node -e "process.exit(3)"`.nothrow();
console.log({ ok: result.ok, exitCode: result.exitCode });
```

`.text()` kırpılmış stdout'u döndürür; `.json()` stdout'u JSON olarak
ayrıştırır. Boşlukların veya ayrı stderr'in önemli olduğu durumlarda tam
sonucu kullanın.

Yerel bir zaman aşımı veya kapanan bir ağ bağlantısı, uzak bir etkinin
tamamlanıp tamamlanmadığını kanıtlamaz. Bu belirsizliği bilinen bir komut
hatasından ayrı ele alın. Salt okunur bir gözlemi yeniden denemek ile bir
veritabanı taşımasını (migration) yeniden denemek farklı politikalardır.

Görev API'si de açık bir başarı değeri bildirir:

```typescript
import { tasks } from '@xec-sh/ops';

const result = await tasks.run('check');
if (!result.success) {
  throw result.error ?? new Error('Project check failed');
}
```

Burada `check` proje tarafından tanımlanmış olmalıdır. Tek başına
`tasks.run()` çağrısını beklemek başarıyı doğrulamaz: yürütme hataları sonuç
nesnesi içinde döndürülebilir.

## Diziler, akışlar ve eşzamanlılık {#parallel-execution}

Ayrı `await` ifadeleri sırayı belirler:

```typescript
import { $ } from '@xec-sh/core';

await $`npm run build`;
await $`npm test`;
```

Bir boru hattı (pipe) bir çıktıyı başka bir komutun girdisine bağlar;
ilişkisiz derleme komutları için bir bağımlılık kenarı değildir. Bağımsız işler
için sınırlı eşzamanlılık kullanın:

```typescript
import { $ } from '@xec-sh/core';

const results = await $.parallel.all([
  $`node --version`,
  $`git --version`,
], { maxConcurrency: 2 });
console.log(results.map(result => result.stdout.trim()));
```

Akış (streaming), çıktı sınırları ve geri basınç (backpressure) için
[yürütme motoru kılavuzunu](../core/execution-engine/overview.md) kullanın.
Çıktıyı akış olarak almak her tamponlama sınırının devre dışı bırakıldığı
anlamına gelmez.

## Kaynak sahipliği {#connection-pooling}

Yapılandırılmış bir motoru sahip olduğu işlem boyunca yeniden kullanın. İşlem
bittiğinde `finally` içinde bağlantılarını ve kaynaklarını kapatın. Paylaşılan
bir motoru, ilgisiz çağırıcılar hâlâ kullanırken bir yardımcı içinden elden
çıkarmayın.

İptal işlemi, işlemin kendi temizliğini geri sarmalıdır. Temizlik
doğrulanamadığında hatayı veya bilinmeyen sonucu koruyun; iptal edilmiş bir
istemci, uzak bir komutun durduğunun kanıtı değildir.

## İş akışı katmanını seçin {#architecture-overview}

- **Core**, komut yürütmeyi mevcut bir uygulamaya gömer.
- **Betikler**, TypeScript ile veri akışını, doğrulamayı ve temizliği ifade eder.
- **YAML görevleri**, basit proje komutlarını ve sıralı/paralel adımları adlandırır.
- **Dinamik komutlar**, argümanlar, seçenekler ve yardımla bir proje CLI'si sunar.
- **Ops işlem hatları/iş akışları/sürümleri**, kendi orkestrasyon sözleşmelerini yönetir.
- **Kit**, paylaşılan terminal arayüzünü sağlar.

CLI'nin enjekte ettiği globaller Xec ile çalıştırılan betikler için birer
kolaylıktır. Yalnızca Core'u içe aktaran bir programda ortam globalleri
değildirler. YAML görev enterpolasyonu da etiketli şablon argüman kaçışından
farklıdır.

## Ayrıca bakınız {#see-also}

- [Mimari](./architecture.md): uygulama ve paket sorumlulukları.
- [Xec Ne Zaman Kullanılır](./when-to-use.md): bir giriş noktası seçme.
- [Taşınabilir Betikler](./portable-scripts.md): çalışma zamanı ve kabuk sınırları.
- [Görevler](../configuration/tasks/overview.md): 0.13.0 sürümünde desteklenen davranışlar.
