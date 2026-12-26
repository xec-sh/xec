---
title: "Yapılandırma Doğrulama"
description: "Bir dağıtım gerçekleştirmeden yapılandırmayı denetleyin, sonucu anlayın ve açık ön kontroller ekleyin."
slug: "/tr/docs/configuration/advanced/validation"
locale: "tr"
canonicalId: "configuration/advanced/validation"
canonicalSha256: "2ffc2465c3fd1ac8"
---

# Yapılandırma Doğrulama {#configuration-validation}

Bir işlemi çalıştırmadan önce yapılandırmayı denetleyin. Üç soruyu birbirinden
ayırın: belge yüklenebiliyor mu, yapılandırması destekleniyor mu ve hedeflenen
sistem işlemi gerçekleştirebiliyor mu? Başarılı bir yapılandırma denetimi yalnızca
fiilen çalıştırdığı kontrolleri yanıtlar; bir dağıtım belgesi değildir.

:::warning Xec 0.13.0 sınırlaması
CLI, hatalı biçimlendirilmiş bir YAML dosyası katı olmayan yükleyici tarafından
atlandıktan sonra geçerli bir varsayılan yapılandırma raporlayabilir. Güvenilmeyen
veya yeni düzenlenmiş bir dosya için tek başına `xec config validate` komutunu
hata durumunda reddeden (fail-closed) bir kabul kontrolü olarak kullanmayın.
Aşağıdaki açık katı kütüphane kontrolü yükleme hatalarını reddeder. Bu sınırlama
0.13.0 sürümünde devam etmektedir. Bir sonraki sürüm her yükleyici modunda hatalı
biçimlendirilmiş veya okunamayan yapılandırma dosyalarını ve açıkça seçilen eksik
bir dosyayı reddeder. İsteğe bağlı keşif yolları ise yine bulunmayabilir. O sürüm
kurulana kadar aşağıdaki katı kontrolü kullanın.
:::

## Neler denetlenir {#validation-levels}

| Katman | Kontroller | Neyi kanıtlamaz |
| --- | --- | --- |
| Yükleme | YAML ayrıştırma, kaynak seçimi, profil çözümlemesi ve değer interpolasyonu | Katı olmayan bir çağırıcı tarafından beklenen her dosyanın yüklendiğini |
| Yapılandırma | Sürüm söz dizimi, hedef alanları, görev tanımları, profil kalıtımı, desteklenen gizli bilgi sağlayıcıları ve CLI komut varsayılanları | Uzak bağlantıyı veya uygulama hazırlığını |
| İşlem ön kontrolü | Göreviniz veya uygulamanız tarafından açıkça uygulanan kontroller | Otomatik geri almayı, tam bir kez yürütmeyi veya bir hedefi değiştirme yetkisini |

Doğrulama, yapılandırmayı yükleyebilir. Yazılmış bir `${cmd:...}` çalıştırılabilir
koddur ve gizli bilgi sağlayıcıları harici durumları okuyabilir. Bu değerlendirmeleri
reddetmesi gereken bir kütüphane kontrolü için `evaluateCommands: false` kullanın.
Bir reddetme, söz konusu ilke altında değerin belirlenemediği anlamına gelir.

### Şema doğrulama {#1-schema-validation}
Doğrulayıcı desteklenen yapılandırma alanlarını denetler. `vars` altındaki her
keyfi değer için eksiksiz bir JSON Schema kontrolü vadetmez.

### Anlamsal doğrulama {#2-semantic-validation}
Görev ayrıştırma, profil kalıtımı ve komut varsayılanı şemaları farklı kontroller
sağlar. Eksik çalışma zamanı değerleri veya hedef çözümlemesi daha sonra yürütme
sırasında başarısız olabilir.

### Çalışma zamanı doğrulama {#3-runtime-validation}
Hedeflenen sisteme karşı açık, sınırlandırılmış yoklamalar çalıştırın. Yapılandırma
doğrulamanın kendisi uzak bir hazırlık testi yürütmez.

## Yapılandırma biçimi {#configuration-schema}

### Yapı {#schema-structure}
Bir yapılandırma bir `version` ile isteğe bağlı `vars`, `targets`, `tasks`,
`profiles`, `scripts`, `commands` ve `secrets` bölümlerinden oluşur. Desteklenen
her sözleşme için [yapılandırma başvurusuna](../config-file.md) bakın.

### Türler {#type-validation}
YAML'da sayıları ve mantıksal değerleri türleriyle koruyun. Ortam geçersiz kılmaları
dizedir; örtük dönüşüm varsaymak yerine uygulamaya özgü dönüşümleri doğrulayın.

## Bir yapılandırmayı inceleme {#validation-commands}

### Temel doğrulama {#basic-validation}

Bu komutları gözden geçirilmiş bir yapılandırmaya sahip bir projede çalıştırın:

```bash
pnpm exec xec config validate
pnpm exec xec config --output json validate
pnpm exec xec config --config .xec/config.yaml --profile staging validate
pnpm exec xec config tasks validate
```

`--config` dosyayı, `--profile` ise ortamı seçer. `tasks validate` görev
tanımlarını denetler; onları çalıştırmaz. `config validate` komutunun `--runtime`,
`--strict`, `--targets`, `--errors-only` veya `--report` seçeneği yoktur. Kurulu
komut şeması için `xec config --help` ve alt komut yardımını kullanın.

### Ayrıntılı doğrulama {#detailed-validation}
JSON sonucu hataları ve uyarıları ayırır. İnsan tarafından okunabilir çıktıyla
aynı doğrulama yolunu kullanır ve aynı sınırlamalara sahiptir.

Çözümlenmiş değerleri ayrı olarak inceleyin:

```bash
pnpm exec xec config list --path targets
pnpm exec xec config get vars.region
pnpm exec xec config --profile staging view
pnpm exec xec inspect tasks check --explain
```

Çözümlenmiş yapılandırma hassas değerler içerebilir. Tüm yapılandırmayı paylaşılan
bir CI günlüğünde toplamaktan kaçının; yalnızca tanılama için gereken alanları
seçin.

### Seçici doğrulama {#selective-validation}
`config tasks validate` görev tanımlarını denetler. Başka bir bölüm için onu
`config list --path` ile seçin ve sahip olan uygulamanın tür denetimli kontrolünü
ekleyin; genel bir `--targets` veya `--variables` doğrulama anahtarı yoktur.

## Yükleme hatalarını açıkça reddetme {#custom-validation}

### Doğrulama betikleri {#validation-scripts}

`@xec-sh/ops` paketini sabitlenmiş bir proje bağımlılığı olarak yükleyin. Bunu
`.xec/check-config.ts` olarak kaydedin ve `pnpm exec xec run .xec/check-config.ts`
komutunu çalıştırın:

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  projectRoot: process.cwd(),
  configFilePath: '.xec/config.yaml',
  strict: true,
  evaluateCommands: false,
});

await manager.load();
const diagnostics = await manager.validate();
if (diagnostics.length > 0) {
  throw new Error(diagnostics.map(item => `${item.path}: ${item.message}`).join('\n'));
}
console.log('Configuration loaded and validated');
```

Eksik veya hatalı biçimlendirilmiş bir seçili dosya reddedilir. Katı yükleme,
hataların yanı sıra doğrulama uyarılarını da reddeder. Bu Ops kontrolü, CLI'ın
yerleşik komut seçenekleri doğrulamasının yerini almaz; yapılandırma `commands`
bildiriyorsa her ikisini de kullanın. Doğrulamanın bir gizli bilgiye veya
çalıştırılabilir sağlayıcıya ihtiyacı varsa, boş bir değer yerine koymak yerine
izin verilen kapsamına açıkça karar verin.

### Yürütme öncesi doğrulama {#pre-execution-validation}

Bir YAML betik görevi o dosyaya başvurur; satır içi JavaScript içermez:

```yaml
version: "1.0"
tasks:
  check-config:
    script: .xec/check-config.ts
  check:
    steps:
      - task: check-config
      - command: pnpm typecheck
```

### Uygulama kuralları {#validation-rules}

Ön kontrol için açık bir ilk adım kullanın. Görevlerde `hooks`, `dependsOn`,
`schedule` ve keyfi `validation` kuralları uygulanmamıştır. Bağımlılık grafikleri
için [Pipeline API](../../ops/pipeline.md) kullanın; uygulamaya özgü kurallar
için görev tarafından çağrılan tür denetimli bir işlev yazın.

## Reddedilen bir yapılandırmayı tanılama {#common-validation-errors}

| Tanılama | Kontrol |
| --- | --- |
| YAML yükleme hatası | Söz dizimi ve `--config` ya da `configFilePath` ile seçilen tam dosya |
| Eksik veya geçersiz sürüm | `"1.0"` gibi bir yapılandırma `version` değeri; bu, Xec paket sürümünden ayrıdır |
| Geçersiz SSH portu | 1 ile 65535 arasında bir sayı |
| Eksik konteyner veya pod başvurusu | `container`/`image` veya `pod`/`selector` hedef alanları |
| Geçersiz görev | `command`, `script` veya `steps` alanlarından tam olarak biri ve desteklenen görev alanları |
| Profil kalıtımı hatası | Adlandırılmış temel profilin var olması ve kalıtımın döngüsüz olması |
| Desteklenmeyen gizli bilgi sağlayıcısı | Uygulanmış bir sağlayıcı: `local`, `env` veya `git` |
| Geçersiz komut varsayılanı | Seçeneğin o komutun gerçek CLI şemasındaki adı ve türü |

### Eksik zorunlu alanlar {#missing-required-fields}
Etkin yapılandırmayı doğrulayın ve amaçlanan kaynağın yüklendiğini onaylayın.
Varsayılanlar değer sağlayabilir; bunların varlığı dosyanın bunları bildirdiğini
kanıtlamaz.

### Geçersiz başvurular {#invalid-references}
Hedef veya iç içe görev tanımlayıcısını amaçlanan yapılandırmaya göre kontrol edin.
Geçerli bir biçim tek başına uzak bir kaynağın var olduğunu kanıtlamaz.

### Döngüsel bağımlılıklar {#circular-dependencies}
Profil kalıtımındaki ve iç içe görev çağrılarındaki döngüleri kaldırın. Bir
bağımlılık DAG'ı için, desteklenmeyen görev adımı `dependsOn` alanları yerine
Pipeline API'ını kullanın.

### Tür uyuşmazlıkları {#type-mismatches}
Bildirilen görev parametresi türünü kullanın ve harici girdiyi açıkça dönüştürün.
`"8080"` gibi bir dize otomatik olarak uygulama düzeyinde bir port değeri değildir.

Değişkenler bir şema bildirimi değil veridir: `vars.port` tanımlamak bir alt sınır,
üst sınır veya iş kuralı oluşturmaz. Uygun yerlerde görev parametre türlerini
bildirin ve alan kısıtlamalarını kod içinde doğrulayın. Tanımsız değerler için,
yalnızca geçerli bir operasyonel anlamı olduğunda bilinçli bir varsayılan kullanın.

## Değişkenler {#variable-validation}

### Tanımsız değişkenler {#undefined-variables}
Gerekli değerleri açıkça sağlayın. Bir varsayılan değer geçerli bir seçimi temsil
etmelidir; eksik bir kimlik bilgisini, hedefi veya sürüm kimliğini gizlememelidir.

### Çözümleme {#variable-resolution}
Seçilen bir değer için `config get vars.NAME` kullanın. Görev parametreleri
çağrı bağlamında çözümlenir; bir tanımı incelemek çalışma zamanı girdilerini sağlamaz.

### Döngüsel başvurular {#circular-references}
Yazılan değişken başvurularını döngüsüz tutun. Doğrulayıcının doğrudan kendi
kendine başvuru kontrolü, olası her interpolasyon grafiğinin çözümleneceğinin
kanıtı değildir.

## Hedefler {#target-validation}

### Bağlantı {#connectivity-testing}
Salt okunur bir yoklama ve zaman aşımını açıkça seçin. Başarılı bir yoklama
yalnızca o anda gözlemlenen yeteneği ve hedefi kanıtlar.

### SSH {#ssh-target-validation}
Şema ana bilgisayarı ve portu denetler. Kimlik doğrulama, ana bilgisayar anahtarı
güveni ve komut izinleri YAML doğrulamasıyla değil, SSH işlemi tarafından kurulur.

### Docker {#docker-target-validation}
Bir konteyner veya imaj ve doğru türde birim/port listeleri bildirin. Envanter,
daemon hataları ve hazırlık Docker bağdaştırıcısına aittir; doğrulama imaj çekmez.

### Kubernetes {#kubernetes-target-validation}
Bir pod veya seçici ile hedeflenen ad alanını/bağlamı bildirin. Küme erişimini,
kaynak seçimini ve izinleri Kubernetes işlemi kurar.

## Görevler {#task-validation}

### Yürütme biçimi {#task-structure}
Her görev tek bir biçim seçer: bir komut, bir betik yolu veya bir adım listesi.
Desteklenmeyen çalıştırılabilir alanlar yetenek olarak ele alınmak yerine reddedilir.

### Adım bağımlılıkları {#step-dependencies}
Sıralı adımları veya görevin sınırlı paralel modunu kullanın. Bir YAML adımının
`dependsOn` DAG sözleşmesi yoktur; ayrı olan Pipeline API'ının vardır.

### Parametreler {#parameter-validation}
`required`, `type` ve enum `values` ya da sayısal `min`/`max` gibi geçerli
kısıtlamaları bildirin. Alanlar arası iş kurallarını sahip olan işlevde denetleyin.

## Profiller {#profile-validation}

### Kalıtım {#inheritance-chain}
Temel profili tanımlı ve `extends` zincirini döngüsüz tutun. Ayrı profil
dosyaları da dahil olmak üzere, operatör tarafından gerçekten seçilen profili
doğrulayın.

### Birleştirme {#profile-merging}
Seçilen etkin görünümü incelemek için `config --profile staging view` kullanın.
Profiller bu yükleyicide proje ve ortamdan türetilen yapılandırmaları geçersiz
kılar; bkz. [kaynak önceliği](../../ops/config.md#config-sources-priority-order).

## Hedeflenen ortamı denetleme {#environment-validation}

### Ortam kontrolleri {#environment-checks}

Yapılandırma doğrulama SSH sunucularına bağlanmaz, Docker imajları çekmez,
Kubernetes'i sorgulamaz veya uygulama sağlığını incelemez. İşlemi gerçekleştirecek
aynı açık hedefi kullanarak salt okunur kontroller ekleyin. Örneğin, SSH ana
bilgisayar anahtarını inceleyip kaydettikten sonra:

```typescript
import { $, dispose } from '@xec-sh/core';

try {
  const server = $.ssh({ host: 'build.example.com', username: 'deploy' });
  const result = await server`node --version`.timeout('10s');
  console.log(result.stdout.trim());
} finally {
  await dispose();
}
```

Bu tek başına çalışan betik, varsayılan motorunu `finally` içinde serbest bırakır.
Paylaşılan bir uygulamada, o motorun sahibi imhasını kontrol eder. Yalnızca
işlemin ihtiyaç duyduğu yetenekleri yoklayın. Ulaşılabilir bir sunucu yeterli
disk alanı, yeterli izin veya sağlıklı bir servis olduğu anlamına gelmez; bunları
sahip olan uygulama API'ı üzerinden doğrulayın. Başarısız bir yoklama kesinlikle
yerel yürütmeye geri düşmemelidir.

### Kaynak kontrolleri {#resource-validation}
Gerekli disk, bellek veya servis kapasitesini hedefin olağan API'ı üzerinden ölçün.
Uzak bir hedef için yerel makinenin kapasitesini kanıt olarak kullanmayın.

## Otomasyon ve raporlar {#continuous-validation}

### Commit öncesi geri bildirim {#pre-commit-hooks}
Commit öncesi bir kontrol, düzenleme sonrası geri bildirimi kısaltabilir. Kapsamını
değişen girdilerle sınırlı tutun; başarısı sonraki bir dağıtıma yetki vermez.

### CI entegrasyonu {#cicd-integration}

Bir değişiklikten önce açık katı kontrolü ve etkilenen proje kontrollerini
çalıştırın. CLI ve kütüphaneleri kilit dosyasında sabitleyin, dondurulmuş
bağımlılıkları kurun ve başarılı sonuçları yalnızca denetledikleri tam girdiler
için yeniden kullanın. Commit öncesi bir kontrol yararlı bir geri bildirimdir;
kabul kararı yine dağıtım yoluna aittir.

### İşlem kabulü {#automated-testing}
Başarının yanı sıra hata yollarını da denetleyin: eksik dosyalar, hatalı
biçimlendirilmiş YAML, desteklenmeyen görev alanları, reddedilen güven ve
ulaşılamayan hedefler. Tek kullanımlık düzenekler (fixture) kullanın; yapılandırma
testleri yan etki olarak üretime dağıtım yapmamalıdır.

### Yapılandırılmış CLI sonucu {#validation-reports}

#### Rapor kaydetme {#generate-reports}

```bash
pnpm exec xec config --output json validate > validation.json
```

#### Sonuç alanları {#report-format}

Sonuç şu biçimdedir:

```json
{
  "valid": true,
  "errors": [],
  "warnings": []
}
```

CLI, raporlanan hatalar için sıfırdan farklı bir çıkış kodu ayarlar. Uyarılar
hatalardan ayrıdır. Çıkış durumunu ve tanılama bilgilerini koruyun; çıktı
dosyasının varlığından asla başarı çıkarmayın. Yukarıdaki 0.13.0 yükleyici
sınırlaması bu JSON sonucu için de geçerlidir. Yerleşik bir HTML raporu veya
örtük bir bağlantı testi yoktur.

## Doğrulama ilkesi {#best-practices}

### Girdi sınırında doğrulayın {#1-validate-early-and-often}
Bir etki başlatmadan önce geçersiz girdileri reddedin, ardından daha sonra farklı
verileri yeniden ayrıştırmak yerine doğrulanmış değerleri işleme taşıyın.

### Açık bir katı yükleyici kullanın {#2-use-strict-mode}
0.13.0 için, atlanan bir dosyanın kesin bir hata olması gerektiğinde yukarıdaki
kütüphane kontrolünü kullanın. CLI'da `config validate --strict` karşılığı yoktur.

### Kontrolleri yeniden üretilebilir tutun {#3-automate-validation}
Araç zincirini ve bağımlılıkları sabitleyin. Yeniden kullanılabilir kabul
sonuçlarını yalnızca bir zaman damgasına değil, gerçek yapılandırma ve yapıt
kimliklerine bağlayın.

### Her kuralı açıklayın {#4-document-validation-rules}
Hatayı ve düzeltici eylemi sahip olan görevin veya API'ın yanında açıklayın. Keyfi
`vars.validation` verilerini çalıştırılabilir bir ilke olarak bildirmeyin.

### Statik ve canlı kontrolleri ayırın {#5-progressive-validation}
Hazırlık sırasında statik kontrolleri çalıştırın. Değişmeyen derlemeleri veya
testleri tekrarlamadan, değişen hedef durumunu ona bağımlı olan işleme yakın bir
zamanda denetleyin.

## Sorun Giderme {#troubleshooting}

### Hatayı bulun {#validation-failures}

Önce kurulu sürümü, seçilen dosyayı ve etkin profili onaylayın. Bir hatayı sahip
olan katmana indirgeyin: YAML yükleme, yapılandırma doğrulama, hedef çözümleme,
ardından işlem yürütme. Bir önizleme işlemi çalıştırmaz ve çalışma zamanı sonucunu
kanıtlayamaz. Gizli bilgileri tanılama eklerinin dışında tutun.

### Sahip olan girdiyi düzeltin {#common-solutions}
Seçilen belgeyi, hedefi veya parametreyi düzeltin. Bir yapılandırma hatasının
kaybolup kaybolmadığını test etmek için bir değişikliği yeniden denemeyin ve yükleme
uyarılarını susturmayın.

## Sonucu uygulama {#next-steps}
Yalnızca gerekli girdiler ve hedef gözlemleri doğrulandığında devam edin. Bilinmeyen
işlem sonuçları için açık bir kurtarma kararı bulundurun; başarılı doğrulama,
onaylanmamış bir dağıtımı bilinen bir hataya dönüştüremez.

## Ayrıca Bakınız {#see-also}

- [Yapılandırma kaynakları ve alanları](../config-file.md)
- [CLI yapılandırma komutları](../../commands/built-in/config.md)
- [Görevler ve yürütme sınırları](../tasks/overview.md)
- [Ortam değerleri](../variables/environment.md)
- [Yapılandırma sorun giderme](./troubleshooting.md)
