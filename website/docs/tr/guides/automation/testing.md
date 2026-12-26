---
sidebar_position: 4
title: "Test Otomasyonu"
description: "Odaklı testleri Xec görevleriyle çalıştırın ve başarısız ön koşulların sonraki eylemleri engellediğini doğrulayın."
slug: "/tr/docs/guides/automation/testing"
locale: "tr"
canonicalId: "guides/automation/testing"
canonicalSha256: "99284f8027e99fdd"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
  - website/tests/cli-examples.test.js
---

# Test Otomasyonu {#test-automation}

İyi bir test komutu, bir hatayı yerelde yeniden üretmenize olanak tanır ve CI'a
ne zaman durması gerektiğini bildirir. Otomasyonun kendisini de test edin. Özellikle, başarısız
olan bir kontrol kendisine bağımlı olan eylemin çalışmasını engellemelidir.

## Genel Bakış {#overview}

Paket (suite) için uygun en küçük arayüzü seçin.

| İhtiyaç | Sahip |
| --- | --- |
| Doğrulamalar, test verileri (fixtures), anlık görüntüler ve test raporları | Mevcut test çalıştırıcısı |
| Adlandırılmış bir komut veya sıralı kontroller | `.xec/config.yaml` içindeki bir görev |
| Seçenekler, makine tarafından okunabilir plan veya bağımlılık grafiği | Ops kullanan `.xec/commands/` içindeki bir proje komutu |
| Çalışma zamanı sürümleri, servis konteynerleri ve rapor saklama | CI sağlayıcısı |

## Birim Testi Otomasyonu {#unit-testing-automation}

### Temel Test Çalıştırıcısı {#basic-test-runner}

[CI örneği](./ci-cd-pipelines.md#simple-build-pipeline), `ci:unit` görevini ve onu kapsayan
`ci` görevini tanımlar. Yayınlanmış CLI'ın kurulu olduğu bir projede, önce en küçük
başarısız paketi çalıştırın, ardından tam yolu sınayın.

```bash
pnpm exec xec run ci:unit
pnpm exec xec run ci
```

Bir paket zaten kendi birim testi komutunu tanımlıyorsa görevi o komuta
yönlendirin. Test çalıştırıcısı yapılandırmasını ve dosya seçimini tek bir yerde tutun.

### Test Paketi Yöneticisi {#test-suite-manager}

Bir bağımlılık grafiği için başarısızlığın gözlemlenebilir sonucunu test edin. Projenin
geliştirme bağımlılıklarında `@xec-sh/ops` varken bunu `.xec/tests/gate.test.mjs` olarak
kaydedin. Çıkış kodu 7 ile sonlanan gerçek bir Node süreci başlatır ve bağımlı
fonksiyonun hiçbir zaman çalışmadığını doğrular.

```javascript
import assert from 'node:assert/strict';
import test from 'node:test';
import { Pipeline } from '@xec-sh/ops/pipeline';

test('a failed check blocks acceptance', async () => {
  let accepted = false;
  const result = await Pipeline.create('candidate')
    .step('check', {
      run: { command: process.execPath, args: ['-e', 'process.exitCode = 7'], shell: false },
      timeout: 10_000,
    })
    .step('accept', {
      dependsOn: ['check'],
      run: async () => { accepted = true; },
    })
    .run();

  assert.equal(result.status, 'failed');
  assert.equal(result.steps.find(step => step.name === 'check')?.exitCode, 7);
  assert.equal(result.steps.find(step => step.name === 'accept')?.skipped, true);
  assert.equal(accepted, false);
});
```

`.xec/config.yaml` içindeki mevcut `tasks` eşlemesine bir görev ekleyin.

```yaml
version: '1.0'
tasks:
  test:automation:
    command: node --test .xec/tests/gate.test.mjs
    timeout: 1m
```

```bash
pnpm exec xec run test:automation
```

İçteki boru hattı beklenen şekilde başarısız olduğunda test geçer. Tek kullanımlık bir
kopyada `dependsOn` alanını kaldırın ve testin hatayı yakaladığını doğrulayın.
`ci` adımlarına `- task: test:automation` eklemeden önce bunu geri yükleyin.
Üretim kontrolleri için başarısız bir boru hattı sonucunu çağırana iletin.
[Pipeline API](../../ops/pipeline.md) belgesi ayrıca iptal ve gözlemcileri de belgeler.

## Entegrasyon Testleri {#integration-testing}

### API Testleri {#api-testing}

Benzersiz bir port üzerinde tek kullanımlık bir örnek başlatın. Zaman sınırıyla
beklenen servis kimliğini ve hazırlık durumunu bekleyin. Herkese açık bir isteği
çalıştırın, yanıtını doğrulayın ve kalıcı hale getirilen her türlü etkiyi ikinci bir
istekle kontrol edin. Bir portun bağlantıları kabul etmesi yalnızca orada bir şeyin
dinlediğini kanıtlar.

### Veritabanı Testleri {#database-testing}

Her çalışana (worker) kendine ait bir veritabanı veya şema verin. Gerçek geçişleri
(migrations) çalıştırın ve uygulama tarafından kullanılan aynı sürücü üzerinden bir
işlem (transaction) gerçekleştirin. Yeniden denenen bir yazma işlemi için son satır
sayısını ve değerlerini doğrulayın. İş entegrasyon kapsamı vaat ediyorsa, eksik bir
veritabanını karşılanmamış gereksinim olarak kaydedin.

## Uçtan Uca Testler {#end-to-end-testing}

### Playwright ile Tarayıcı Testleri {#browser-testing-with-playwright}

Bir kez derleyin, oluşturulan rotaları kontrol edin ve aynı çıktıyı tarayıcıya sunun.
Doğrudan bir URL'yi, yeniden yüklemeyi, istemci gezintisini ve klavye odağını test edin.
Ürün sunucu taraflı işlenmiş (server-rendered) içerik vaat ediyorsa hidrasyon öncesi
bir kontrol ekleyin.

Xec deposunun `docs:build` görevi Lumen'i ve rota kontrolünü çalıştırır.
Ardından web sitesi iş akışı belgelenmiş CLI örneklerini ve tarayıcı paketini
çalıştırır. Tarayıcı işi Chromium'u açıkça sağlar. Bir başarısızlık için iz (trace)
kaydı tutun ve paylaşmadan önce kimlik bilgilerini ve kişisel verileri kaldırın.

### Mobil Testler {#mobile-testing}

Küçük görüntü alanını dokunmatik giriş ve klavye gezintisiyle test edin. Açık bir
menüyü, rota değişikliğini ve önceki sayfaya dönüşü dahil edin. Fiziksel cihaz
kapsamını tarayıcı öykünmesinden ayrı olarak takip edin.

## Performans Testleri {#performance-testing}

### Yük Testleri {#load-testing}

Yapıyı (artifact), makineyi, veri kümesini ve istek karışımını sabit tutun. Bir temel
değer ölçün, servisi ısıtın, ardından aday üzerinde aynı iş yükünü çalıştırın. Soğuk
ve sıcak örnekleri ayırın. Örnek sayılarını, hata oranını, aktarım hızını ve gecikme
yüzdeliklerini birlikte raporlayın.

### Stres Testleri {#stress-testing}

Yalıtılmış bir ortam kullanın ve eşzamanlılığı artırmadan önce bir durdurma koşulu
belirleyin. Trafik normale döndüğünde servisin nasıl toparlandığını kontrol edin.
Daha düşük bir aktarım hızının gecikmede bir iyileşme gibi görünmemesi için kaynak
kullanımını ve tamamlanmamış istekleri yakalayın.

## Güvenlik Testleri {#security-testing}

### Güvenlik Açığı Taraması {#vulnerability-scanning}

Projenin bağımlılık denetimini kilitlenmiş grafik üzerinde çalıştırın. Denetim raporunu
kilit dosyası (lockfile) özetine bağlı tutun. Kullanılamayan danışma (advisory) verilerini
tamamlanmamış kontrol olarak kaydedin. Reddedilen erişime yönelik bir test, yanıtı kontrol
etmenin yanı sıra korunan kaydın değişmeden kaldığını da doğrulamalıdır.

## Test Verisi Yönetimi {#test-data-management}

### Test Verisi Üreteci {#test-data-generator}

Sentetik verileri çalıştırıcı fikstürlerinde saklayın. Her başarısızlıkla birlikte
tohum (seed) değerini ve çalışan tanımlayıcısını kaydedin. Bir testin zamanı ilerletmesi
gerekiyorsa bir saat enjekte edin veya çalıştırıcının zaman kontrollerini kullanın.
Zaman sınırı ve iptal testleri için gerçek saatleri koruyun.

## Sürekli Test {#continuous-testing}

### İzleme Modu Testleri {#watch-mode-testing}

Test çalıştırıcısının izleme (watch) komutu için ayrı bir yerel görev sunun. CI, zaman
sınırlı ve sonlu bir çağrı gerektirir. Başarılı sonuç yazdırmış bir izleme süreci,
çıkış yapana kadar kaynakları elinde tutmaya devam eder.

### Test Etki Analizi {#test-impact-analysis}

Etkilenen paketler için çalışma alanı aracının bağımlılık grafiğini kullanın. Değişen
genel arayüzlerin bağımlılarını dahil edin. Bir kilit dosyası, paylaşılan yapılandırma
veya otomasyon değişikliği birden fazla paketi etkileyebilir; bu nedenle etkilenen küme
belirsiz olduğunda daha geniş paketi çalıştırın.

## Test Raporlama {#test-reporting}

### Kapsamlı Test Raporlayıcı {#comprehensive-test-reporter}

Doğrulama ayrıntıları için test çalıştırıcısının raporunu koruyun ve hangi aşamaların
çalıştığını açıklamak için boru hattı sonucunu kullanın.

| Alan | Yorum |
| --- | --- |
| `status` | Genel `success`, `failed` veya `cancelled` durumu. |
| `steps[].skipped` | Koşulu veya başarısız ön koşulu inceleyin. Atlama, geçen test kanıtı sağlamaz. |
| `steps[].continued` | Başarısız bir adımın devam etmesine izin verildi. Sonucu kabul etmeden önce inceleyin. |
| `steps[].outputTruncated` | Tutulan çıktı kısmidir. Uygun bir çalıştırıcı raporunu saklayın. |

## En İyi Uygulamalar {#best-practices}

### 1. Test Yalıtımı {#1-test-isolation}

Çalıştırma başına kaynaklar oluşturun ve sahiplik bilinir bilinmez temizliği kaydedin.
Servislerini durdurmadan önce istemcileri kapatın. Temizlik hatalarını asıl test
hatasıyla birlikte görünür kılın.

### 2. Kararsız Test Yönetimi {#2-flaky-test-management}

İlk başarısızlığı, tohum değerini ve tam girdileri saklayın. Salt okunur bir hazırlık
kontrolünü kendi zaman sınırı içinde yeniden deneyin. Yanıtı kaybolmuş bir yazma işlemi
için başka bir istek göndermeden önce asıl işlemi uzlaştırın (reconcile).

### 3. Test Paralelleştirme {#3-test-parallelization}

Çalışanları katmanlar arasında bütçeleyin. Her biri dört çalışanlı üç paket çalıştıran
iki CI işi 24 çalışan kullanabilir. İşin zamanlandığı yerde sınırlar belirleyin ve
veritabanı bağlantılarını, bellek ile disk çekişmesini ölçün.

## Sorun Giderme {#troubleshooting}

### Yaygın Sorunlar {#common-issues}

| Belirti | Tanı |
| --- | --- |
| Başarısızlıktan sonra bağımlı bir eylem çalıştı | `dependsOn` adlarını ve herhangi bir `continueOnError` ayarını kontrol edin. |
| Testler geçtikten sonra görev askıda kalıyor | İzleme modunu, açık soketleri ve sonlandırma (teardown) kancalarını kontrol edin. |
| Süreli bir fonksiyon çalışmaya devam ediyor | Beklenen işleme `ctx.signal` iletin ve temizliği bekleyin. Fonksiyon adımları iş birliği gerektirir. |
| Tarayıcı eski çıktıya karşı geçiyor | Sunulan dizini ve derleme adımından gelen revizyonu kontrol edin. |

## Sonraki Adımlar {#next-steps}

- [Proje komutlarını test etme](../../commands/custom/command-testing.md)
- [GitHub Actions entegrasyonu](../../recipes/integration/github-actions.md)
- [Bir dağıtım başarısızlığının provasını yapma](./deployment.md#simple-file-based-deployment)

## Özet {#summary}

İyi bir test raporu başarısız olan doğrulamayı, atlanan işi ve hâlâ temizlik
gerektiren kaynakları açıkça belirtir. Bir dağıtımı kapılamak (gate) için güvenmeden
önce bu raporlama yolunu sınayın.
