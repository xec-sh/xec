---
title: "npm Betiklerinden Geçiş"
description: "Komut sırasını, hataları ve mevcut çağırıcıları koruyarak bir npm kontrolünü Xec'e taşıyın."
slug: "/tr/docs/migration/from-npm-scripts"
locale: "tr"
canonicalId: "migration/from-npm-scripts"
canonicalSha256: "47547b11547d092e"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/config/task-manager.ts
  - packages/ops/src/config/task-executor.ts
---

# npm Betiklerinden Xec'e Geçiş {#migrating-from-npm-scripts-to-xec}

## Genel Bakış {#overview}

Bir mağaza, ödeme akışını test etmeden önce katalog fiyatlarını kontrol eder.
Hatalı bir fiyat çalışmayı durdurmalıdır. Bu kararı tek bir Xec görevine
taşıyın ve her iki iş kuralını mevcut testlerde koruyun.

## Neden geçiş yapmalı? {#why-migrate-to-xec}

### npm betiklerinin bakımının zorlaştığı yerler {#limitations-of-npm-scripts}

`package.json` dosyasının bu betiği içerdiğini ve her iki dosyanın da var
olduğunu varsayın.

```json
{
  "scripts": {
    "check": "node --test test/catalog.test.mjs && node --test test/checkout.test.mjs"
  }
}
```

Zincir çalışır. Sorun, CI bunu farklı bayraklarla tekrarladığında veya başka
bir geliştirici çıkış durumunu gizleyen bir temizlik komutu eklediğinde başlar.

### Xec ne ekler? {#xec-advantages}

Bir görev her adıma bir ad, bir sıra ve bir hata politikası verir. CI ve
geliştiriciler bu görevi aynı proje kök dizininden inceleyebilir ve
çalıştırabilir.

## Bir geçiş stratejisi seçin {#migration-strategies}

### Mevcut çağırıcıları koruyun {#strategy-1-gradual-migration}

[CLI'yi yerelde kurun](../introduction/installation.md#project-installation)
ve kilit dosyasını commit edin. Eski ve yeni komutları hem başarılı hem de
başarısız girdilerde karşılaştırın. Ardından eski uygulamayı
[uyumluluk takma adı](#compatibility-bridge) ile değiştirin.

### Tüm çağırıcıları tek seferde değiştirin {#strategy-2-full-migration}

Proje tüm çağırıcıların sahibiyse CI'yi, geliştirici talimatlarını ve düzenleyici
görevlerini birlikte güncelleyin. Eski betiği aynı değişiklik içinde kaldırın.

## Yaygın örüntüleri taşıyın {#common-patterns-migration}

### Tek komut {#1-simple-commands}

Tek bir çalıştırılabilir dosya görevin `command` alanına sığar.
[İlk otomasyonunuz](../guides/automation/first-automation.md), boş bir
projeden çalıştırabileceğiniz eksiksiz bir katalog testi içerir.

### Sıralı komutlar {#2-sequential-commands}

Mağaza için her iki adımı da `.xec/config.yaml` içine kaydedin. Varsayılan
davranış, hatanın kalan sıradan adımları durdurduğu sıralı yürütmedir.

```yaml
version: '1.0'
tasks:
  check:
    description: Check catalog and checkout
    steps:
      - name: Catalog prices
        command: node --test test/catalog.test.mjs
      - name: Checkout rules
        command: node --test test/checkout.test.mjs
```

Yerel olarak kurulmuş CLI'yi kullanın. Adım sırasını önizleyin, ardından
testleri çalıştırın.

```bash
npm exec -- xec run check --dry-run
npm exec -- xec run check
```

Bir katalog fiyatını geçersiz yapın. İkinci komut, ödeme testi başlamadan
önce başarısız olmalıdır. Fiyatı geri yükleyin ve her iki testin de geçtiğini
doğrulayın.

### Bağımsız komutlar {#3-parallel-commands}

Bağımsız adımlar için görev üzerinde `parallel: true` ve `maxConcurrent`
ayarlayın. Ödeme adımı geçerli fiyatlara bağlı olduğu için mağazanın
kontrollerini sıralı tutun.

### Ortam değişkenleri {#4-environment-variables}

Paylaşılan ayarları görev `env` alanına taşıyın. Tek bir komut için adım
`env` alanını kullanın, örneğin `env: { NODE_ENV: test }`. Gizli bilgileri
çalıştırıcı aracılığıyla sağlayın.

### Yaşam döngüsü kancaları {#5-prepost-hooks}

Çağırıcıları değiştirmeden önce `precheck` ve `postcheck` olup olmadığını
kontrol edin. Doğrudan bir Xec çağrısı npm'in yaşam döngüsü kancalarını atlar.
Gerekli kurulumu daha önceki bir adıma taşıyın. Hatadan sonra da çalışması
gereken temizlik için `alwaysRun: true` kullanın. Bu temizlik adımı eksik
kuruluma dayanıklı olmalıdır.

### Çapraz platform komutları {#6-cross-platform-commands}

Desteklenen her çalıştırıcıda aynı çalıştırılabilir dosyayı ve argümanları
kullanın. `cp` veya `export` gibi kabuğa özel komutları ayrıca kontrol edin.

## Karmaşık iş akışları {#complex-workflows}

### Derleme ve dağıtım {#build-and-deploy-pipeline}

Birden fazla kontrol tek bir derlemeye bağlı olduğunda bir
[işlem hattı](../ops/pipeline.md) kullanın. Dağıtımdan önce ortaya çıkan
yapıtı doğrulayın. Paketler için, doğrulamadan geçen aynı arşivlerin
yayınlanmasını sürdürmek üzere [sürüm iş akışını](../ops/release.md) izleyin.

## Monorepolarla çalışma {#working-with-monorepos}

Görevi çalışma alanı kök dizininden çalıştırın. Önce hangi paketlerin
derlenmesi gerektiğini Turbo zaten belirliyorsa, onun grafiğini bir kez
çağırın. Bu bağımlılık sırasını `turbo.json` içinde tutun.

## Geçiş kontrol listesi {#migration-checklist}

### 1. Temel çizgiyi kaydedin {#phase-1-setup}

Çalışma dizinini, araçları, girdileri, çıktıları ve çıkış kodlarını kaydedin.

### 2. Tek bir komutu kontrol edin {#phase-2-migrate-simple-scripts}

Bilinen bir başarısızlığı ve başarıyı özgün npm betiğiyle karşılaştırın.

### 3. Sıralamayı kontrol edin {#phase-3-migrate-complex-workflows}

Erken bir adımı başarısızlığa uğratın. Bağımlı işin durduğunu ve temizliğin
çalıştığını doğrulayın.

### 4. Her ortamı kontrol edin {#phase-4-migrate-environment-specific-scripts}

Temiz bir kopyadan `npm ci` ve CI ile aynı Node sürümünü kullanarak test edin.

### 5. Çağırıcıları değiştirin {#phase-5-complete-migration}

Kalan `npm run check` çağrılarını arayın. Yalnızca bir çağırıcının hâlâ
ihtiyacı olduğu sürece bir takma ad koruyun.

## Uyumluluk köprüsü {#compatibility-bridge}

Başka projeler `npm run check` çağırıyorsa, kancaları taşıdıktan sonra özgün
betiği bu takma adla değiştirin.

```json
{
  "scripts": {
    "check": "xec run check"
  }
}
```

Test komutlarını Xec içinde tutun. Xec görevinin içinden `npm run check`
çağırmak sonsuz özyinelemeye yol açar.

## Sırada ne var? {#advanced-features-after-migration}

### Birden fazla hedef {#1-multi-target-deployment}

Adlandırılmış [hedefler](../configuration/overview.md) tanımlayın. Bir komutu
başka bir konağa taşımadan önce girdi dosyalarının nerede bulunduğunu
doğrulayın.

### Koşullu yürütme {#2-conditional-execution}

İsteğe bağlı işler için bir adımın `when` özelliğini kullanın. Zorunlu
kontrolleri koşulsuz tutun.

### Etkileşimli istemler {#3-interactive-prompts}

Yerel seçimleri toplamak için [Kit](../kit/index.md) kullanın. Kimsenin bir
isteme yanıt veremeyeceği CI ortamında açık girdiler kabul edin.

### İlerleme takibi {#4-progress-tracking}

Her adımı gözlemlenebilir sonucuna göre adlandırın. Başarısız bir kontrol,
operatöre doğrudan hangi testi çalıştıracağını söylemelidir.

## Sorun Giderme {#common-gotchas}

### Yollar {#1-path-differences}

Bir dosya eksikse, özgün paket dizinini Xec'i çağırdığınız dizinle
karşılaştırın.

### Kabuklar {#2-shell-differences}

Tırnaklama argümanları değiştiriyorsa,
[kabuksuz doğrudan argüman API'sini](../core/execution-engine/template-literals.md#direct-arguments-without-a-shell)
kullanın.

### Ortam {#3-environment-variables}

Bir komut `npm_package_*` veya `npm_lifecycle_event` değişkenlerine
dayanıyorsa, gerekli değeri açıkça sağlayın. İçeriğini günlüğe kaydetmeden
değişken adını kontrol edin.

## Yardım alma {#getting-help}

Keşfi kontrol etmek için `npm exec -- xec inspect tasks` ve seçenekleri
kontrol etmek için [run referansı](../commands/built-in/run.md) sayfasını
kullanın.

## Özet {#summary}

Yerel ve CI çalışmaları girdiler, sonuç ve bir hatadan sonra atlanan adımlar
konusunda hemfikir olduğunda geçiş tamamlanmıştır. Her ikisi de aynı görevi
kullanır.
