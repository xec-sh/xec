---
sidebar_position: 3
sidebar_label: "Felsefe"
title: "Felsefe ve Tasarım İlkeleri"
description: "Bir testte, bir görevde veya bir komutta neyin yer alması gerektiğine ve yürütme hatalarının nasıl ele alınacağına karar verin."
slug: "/tr/docs/introduction/philosophy"
locale: "tr"
canonicalId: "introduction/philosophy"
canonicalSha256: "37defeb11d789f73"
---

# Felsefe ve Tasarım İlkeleri {#philosophy--design-principles}

Bir mağaza ücretsiz örnekleri kabul ediyor ancak kesirli kuruşları reddediyor. Bu kural nerede yaşamalı? Onu katalog testine koyun. Bir Xec göreviyle teste kararlı bir ad verin. Geliştiriciler ve CI artık kuralı yeniden uygulamadan `xec run check` komutunu çalıştırabilir.

## Temel felsefe {#core-philosophy}

### Bir kez yaz, her yerde yürüt {#write-once-execute-anywhere}

Xec; yerel, SSH, Docker ve Kubernetes komutlarına ortak bir yürütme API'si sunar. Hangi programların, dosyaların ve izinlerin kullanılabilir olduğunu yine hedef belirler. Bir sonucu yeniden üretebilmek için her hedefe aynı girdileri ve araçları taşıyın.

## Tasarım ilkeleri {#design-principles}

### 1. Küçük başlayın {#1-simplicity-without-sacrifice}

Bir testi çalıştırmak için tek bir `command` içeren adlandırılmış bir görev yeterlidir. Bir sonraki eylem sonuca bağlı olduğunda TypeScript'i devreye alın.

### 2. Veriyi komutlardan ayrı tutun {#2-safety-by-default}

Dosya adları gibi değerler için bir argüman dizisi kullanın. Bir programa iletmeden önce çağıranın hangi dosyaları seçebileceğini kontrol edin.

### 3. Mevcut araçları birleştirin {#3-composability}

Bırakın doğrulamaları test çalıştırıcısı raporlasın ve paketleri derleme aracı sıralasın. Xec bu sınırları aşan işlemleri koordine eder.

### 4. Çalıştırmaları yeniden üretilebilir yapın {#4-predictable-behavior}

Görevi, testi ve kilit dosyasını (lockfile) birlikte commit edin. Çalışma dizinini ve gerekli çalışma zamanını belgeleyin.

### 5. Bir sonraki adımı netleştirin {#5-developer-ergonomics}

Başarısız olan kuralı ve etkilenen öğeyi adlandırın. "Kupa için geçersiz fiyat" mesajı katalog editörüne nereye bakması gerektiğini söyler.

### 6. Gerektikçe yetenek ekleyin {#6-progressive-enhancement}

Mağaza ikinci bir katalog kazandığında bir görev parametresi ekleyin. Çağıranlar kendi bayraklarına ve yardım metnine ihtiyaç duyduğunda [özel bir komut](../commands/custom/creating-commands.md) ekleyin.

### 7. Gerekli hatalarda durun {#7-fail-fast-fail-clearly}

Başarısız bir katalog kontrolü yayımlamayı engellemelidir. İsteğe bağlı bir rapor farklı bir politikaya sahip olabilir. Bu seçimi çağrı noktasında görünür kılın.

### 8. Sahip olunan kaynakları temizleyin {#8-resource-management}

Bir kaynak edindiğinizde temizlik işlemini kaydedin. Komutları sonuçlandıktan sonra sahip olduğunuz motoru kapatın. Paylaşılan bir motoru sahibine bırakın.

### 9. Genel arayüzü yeniden kullanın {#9-extensibility}

Bir terminal seçicisi için [Kit](../kit/index.md) ve bağımlı adımlar için [Ops](../ops/pipeline.md) kullanın. Projeye özgü seçimleri projede tutun.

### 10. Eşzamanlılık eklemeden önce ölçün {#10-performance-consciousness}

Tek tek kontrollerin süresini ölçün. Bağımsız kontrolleri yalnızca yeterli belleğe ve ayrı çıktı yollarına sahip olduklarında birlikte çalıştırın.

## Xec yolu {#the-xec-way}

### Çalıştırılabilir dosyayı seçin {#think-in-commands-not-apis}

[İlk otomasyon](../guides/automation/first-automation.md) bir görev kullanır. Mevcut bir Node uygulamasının aynı testi çalıştırması gerektiğinde Core'u doğrudan çağırabilir. Bu bağımsız örnek, `@xec-sh/core` kurulu olarak proje kök dizininden çalışır.

```typescript
import { $ } from '@xec-sh/core';

try {
  const result = await $.execute({
    command: process.execPath,
    args: ['--test', 'test/catalog.test.mjs'],
    shell: false,
  });
  process.stdout.write(result.stdout);
} finally {
  await $.dispose();
}
```

### Her seferinde bir işlemi birleştirin {#compose-dont-complicate}

Örnek, geçerli Node çalıştırılabilir dosyasını ve aynı test dosyasını kullanır. İş kuralının tek bir uygulaması vardır.

### Varsayılanları bilin {#trust-the-defaults}

Sıfır olmayan bir çıkış varsayılan olarak komutu reddeder. Çağıran başarıyı şart koştuğunda bu reddedilmenin yayılmasına izin verin.

### Beklenen çıkışları ele alın {#handle-errors-explicitly}

Bir araç sıfır olmayan bir durumu beklenen bir yanıt olarak belgeliyorsa `.nothrow()` kullanın ve sonucu inceleyin. Diğer hataları ayrı olarak ele alın. Bkz. [hata işleme](../core/execution-engine/features/error-handling.md).

### Tipleri ve davranışı kontrol edin {#leverage-type-safety}

TypeScript, Core'a ilettiğiniz seçenekleri kontrol edebilir. Etrafında kurduğunuz politikayı test etmek için komutu bilinen bir başarısızlığa karşı çalıştırın.

## Yaygın hatalar {#anti-patterns-to-avoid}

### İki araca aynı işi vermek {#dont-fight-the-abstraction}

CI bir görevdeki komutları tekrarlarsa yerel bir düzeltme CI'ı geride bırakabilir. CI'ın doğrudan görevi çağırmasını sağlayın.

### Bir hatayı kaybetmek {#dont-ignore-errors}

Günlükleyip geri dönen bir `catch` bloğu, başarısız bir kontrolden sonra bir sürüm yayınının devam etmesine izin verebilir. Bağlam eklerken hatayı koruyun.

### Temizliğe çok erken başlamak {#dont-assume-synchronous-behavior}

Reddedilen bir promise diğer işleri çalışır durumda bırakabilir. Çalışma alanını silmeden önce her yazıcının (writer) tamamlanmasını bekleyin.

### Keyfi girdiye güvenmek {#dont-bypass-security-features}

Hiçbir kabuk çalışmadığında bile bir program `-` ile başlayan bir dosya adını seçenek olarak ele alabilir. Girdileri doğrulayın ve çalıştırılabilir dosyanın desteklediği yerlerde seçenek-sonu (end-of-options) işaretçisi kullanın.

## Sonuç {#conclusion}

[Çalışan bir kontrol](../guides/automation/first-automation.md) ile başlayın. Ne zaman bir hedef, derleme grafiği veya dağıtım adımı ekleneceğine karar vermek için [iş akışı kılavuzunu](../guides/automation/workflow-design.md) kullanın.
