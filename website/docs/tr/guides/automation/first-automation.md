---
sidebar_position: 1
title: "İlk Xec Otomasyonunuz"
description: "Bir katalog fiyat kuralını geliştiriciler ve CI için yinelenebilir tek bir denetime dönüştürün."
slug: "/tr/docs/guides/automation/first-automation"
locale: "tr"
canonicalId: "guides/automation/first-automation"
canonicalSha256: "3113e423af4c163b"
source_files:
  - .xec/tests/first-automation.test.js
  - apps/xec/src/commands/run.ts
---

# İlk Xec Otomasyonunuz {#your-first-xec-automation}

Bir mağaza fiyatları sent cinsinden içe aktarır. `12.50` değeri on iki buçuk sent anlamına geleceği için ekip, kataloğu yayımlamadan önce bu durumu yakalamak ister. Geliştiricilere ve CI'ya hatalı veride başarısız olan tek bir komut verin: `xec run check`.

## Ön Koşullar {#prerequisites}

Node.js 22.18 veya daha yeni bir sürümü, pnpm ve [yerel olarak yüklü CLI](../../introduction/installation.md#project-installation) içeren bir projede başlayın. Örnekleri `package.json` dosyasını içeren dizinden çalıştırın. `pnpm exec xec --version` komutunun sabitlediğiniz sürümü yazdırdığını doğrulayın.

`test` ve `.xec` adında iki dizin oluşturun. Aşağıdaki üç dosya denetimin tamamını oluşturur. Doğrulamaları Node çalıştırır ve Xec ekibe adlandırılmış tek bir görev sunar. Başlatılacak bir derleme veya servis yoktur.

## Katalog testini yazın {#your-first-script}

### 1. Küçük bir katalog oluşturun {#1-create-a-simple-script}

Bu listeyi `catalog.json` olarak kaydedin. Ücretsiz bir öğe geçerlidir.

```json
[
  { "sku": "mug", "priceCents": 1250 },
  { "sku": "sample", "priceCents": 0 }
]
```

### 2. Geçersiz verinin denetimi başarısız kılmasını sağlayın {#2-add-error-handling}

`test/catalog.test.mjs` dosyasını oluşturun. Fiyatlandırma kuralını testin içine koyun, böylece tam olarak hangi ürünün başarısız olduğunu açıklayabilir.

```javascript
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('catalog prices are whole, non-negative cents', async () => {
  const items = JSON.parse(await readFile('catalog.json', 'utf8'));
  assert.ok(Array.isArray(items) && items.length > 0, 'Empty catalog');
  for (const { sku, priceCents } of items) {
    assert.ok(Number.isSafeInteger(priceCents) && priceCents >= 0, `Invalid price for ${sku}`);
  }
});
```

### 3. Etkileşimin nereye ait olduğuna karar verin {#3-make-it-interactive}

Aynı dosya bir terminalde ve CI'da birebir aynı şekilde geçmeli veya başarısız olmalıdır. Testi katılımsız tutun. Bir düzenleyicinin katalog seçerken yardıma ihtiyacı varsa, bu seçimi denetimi başlatmadan önce ayrı bir [Kit istemine](../../kit/index.md) koyun.

## Yapılandırma dosyalarını kullanma {#using-configuration-files}

### `.xec/config.yaml` oluşturun {#create-xecconfigyaml}

Denetime bir ad ve bir son süre verin. Xec testi doğrudan çalıştırır.

```yaml
version: '1.0'
tasks:
  check:
    description: Validate catalog prices
    timeout: 30s
    command: node --test test/catalog.test.mjs
```

### Yapılandırılmış görevi çalıştırın {#use-configuration-in-scripts}

`pnpm exec xec inspect tasks` komutunu çalıştırın ve `check` görevini bulun. Görevi önizleyin, ardından çalıştırın.

```bash
pnpm exec xec run check --dry-run
pnpm exec xec run check
```

İlk komut planı gösterir. İkincisi testi çalıştırır ve örnek katalog için başarıyla çıkış yapar. Kupanın `priceCents` değerini `1250` yerine `12.50` yapın ve ikinci komutu tekrar çalıştırın. Sıfır olmayan bir çıkış bekleyin. Doğrulamayı doğrudan görmek için `node --test test/catalog.test.mjs` komutunu çalıştırın. `1250` değerini geri yükleyin ve denetimi tekrarlayın.

## Çoklu ortam otomasyonu {#multi-environment-automation}

### Yerel ve uzak yürütme {#local-and-remote-execution}

CI için aynı revizyonu alın ve `pnpm install --frozen-lockfile` komutunu çalıştırın. [GitHub Actions tarifinin](../../recipes/integration/github-actions.md#complete-cicd-workflow) doğrulama adımında `pnpm exec xec run check` kullanın. Tarif daha büyük bir paket için `ci` kullanır, bu nedenle bunun yerine bu projenin görev adını yazın.

Katalog başka bir ana bilgisayarda bulunuyorsa hangi kopyanın doğrulanacağına karar verin. Yerel bir `readFile`, bir betik aynı zamanda [SSH komutları](../../targets/ssh/overview.md) çalıştırsa bile yerel kopyayı okur.

### Docker konteyneri otomasyonu {#docker-container-automation}

Bir konteyner testi için aynı çalışma dizini düzeninde Node'u, testi ve kataloğu sağlayın. Denetimi o ortamın içinde çalıştırın. Yalnızca bir konteyner adı vermek dosyaları kopyalamaz veya araçları yüklemez.

## Paralel yürütme {#parallel-execution}

Bağımsız ikinci bir katalog denetimi aynı test paketinde yer alabilir. Yayımı her zorunlu denetim başarılı olduktan sonraya bırakın. Farklı ön koşullara sahip ayrı komutlar için bir [işlem hattı (pipeline)](../../ops/pipeline.md) kullanın.

## En iyi uygulamalar {#best-practices}

### 1. Hatayı koruyun {#1-always-handle-errors}

Yakalanmamış bir doğrulama (assertion) zaten çalıştırıcıyı başarısız kılar. Yalnızca yararlı bağlam eklemek için yakalayın, ardından hatayı iletin.

### 2. Ortamı sınırlayın {#2-use-environment-variables-safely}

Test herkese açık fikstür verilerini okur. Kayıt defteri veya dağıtım belirteci gerektirmez.

### 3. İlerleme geri bildirimini sağlayın {#3-provide-progress-feedback}

Her testi uyguladığı kuralla adlandırın. Bir düzenleyicinin doğru satırı düzeltebilmesi için hatalara ürün tanımlayıcısını ekleyin.

### 4. Yeniden çalıştırmaları güvenli hale getirin {#4-make-scripts-idempotent}

Denetim girdiyi değiştirmeden bırakır. CI'ya eklemeden önce aynı dosya üzerinde iki kez çalıştırın.

## Yaygın desenler {#common-patterns}

### Çıkışta temizlik {#cleanup-on-exit}

Sonraki bir test geçici bir kopya oluşturursa, kopya var olur olmaz test çalıştırıcısına temizliği kaydedin. Yalnızca o testin sahip olduğu kopyayı kaldırın.

### Koşullu yürütme {#conditional-execution}

Eksik bir kataloğun hata olup olmadığına karar verin. Burada zorunludur, dolayısıyla başarısız bir okuma denetimi durdurur.

### Değişkenlerle şablonlama {#template-with-variables}

İkinci bir katalog olana kadar dosya adını sabit tutun. Bir [görev parametresi](../../commands/built-in/run.md#task-parameters) eklediğinizde, seçilen kataloğu izin verilen bir kümeye göre doğrulayın.

## Sorun Giderme {#troubleshooting}

### Komut bulunamadı {#command-not-found}

`node --version` ve `pnpm exec xec --version` komutlarını kontrol edin. Xec'in `check` görevini bulduğunu doğrulamak için `pnpm exec xec inspect tasks` kullanın.

### İzin reddedildi {#permission-denied}

Çalıştırıcının her iki dosyaya da okuma erişimi olması gerekir. İzinleri değiştirmeden önce sahipliklerini ve çalışma dizinini kontrol edin.

### Betiklerde hata ayıklama {#debugging-scripts}

Node testini doğrudan proje kökünden çalıştırın. Orada geçerse görev önizlemesini az önce çalıştırdığınız komutla karşılaştırın.

## Özet {#summary}

Test tek bir iş kuralına sahiptir. Görev ona kararlı bir ad ve bir son süre verir. CI, göndermeyi amaçladığı revizyona karşı aynı denetimi çalıştırır.

## Sonraki adımlar {#next-steps}

- [Mevcut bir Ops denetimini kullanarak tiplenmiş bir proje komutu ekleyin](./workflow-design.md)
- [Birden fazla denetimi sırayla çalıştırın](./ci-cd-pipelines.md#simple-build-pipeline)
- [Mevcut bir npm betiğini taşıyın](../../migration/from-npm-scripts.md)
- [Bir paket sürümünü doğrulayın](../../ops/release.md)
