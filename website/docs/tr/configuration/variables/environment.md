---
title: "Ortam Değişkenleri"
description: "Örtülü yetki olmadan yapılandırma girdileri, alt süreç ortamları ve gizli bilgiler"
slug: "/tr/docs/configuration/variables/environment"
locale: "tr"
canonicalId: "configuration/variables/environment"
canonicalSha256: "5017ea94d93283dd"
---

# Ortam Değişkenleri {#environment-variables}

Bir iş istasyonu, CI çalıştırıcısı veya servis yöneticisi tarafından sağlanan
değerler için ortam değişkenlerini kullanın. İşlem tanımlarını, hedef seçimini
ve doğrulamayı gözden geçirilmiş proje yapılandırmasında tutun. Bir değer, bir
komutu yürütme izni değildir.

Üç ortam birbirinden ayrıdır: Xec'i çalıştıran süreç, Xec tarafından çözümlenen
yapılandırma ve alt süreç veya uzak hedef. Bir yapılandırma değişkeni ayarlamak,
onu otomatik olarak bir alt sürece veya uzak bir ana bilgisayara dışa aktarmaz.

:::note Sürüm kapsamı
Çalışma zamanı girdilerinin düz metin (literal) olarak ele alınması, güvenli görev
enterpolasyonu, komutsuzluk önizlemeleri ve `envMode: 'replace'` özellikleri
0.13.0 uygulamasını açıklar. Yayınlanmış Xec 0.12.0 sürümünde bu garantileri
varsaymayın. O sürümde güvenilmeyen değerleri yürütülebilir yapılandırmadan uzak
tutun; bu sınırlara güvenmeden önce yükseltme yapın. Yalnızca sıradan ortam
değerlerini okuyan örnekler değiştirme moduna ihtiyaç duymaz.
:::

## Ortam Değişkeni Türleri {#environment-variable-types}

### Xec ayarları {#1-xec-system-variables}

| Değişken | Amaç |
| --- | --- |
| `XEC_CONFIG` | Proje yapılandırmasının üzerine birleştirilen ek yapılandırma dosyası |
| `XEC_PROFILE` | Çağıran açıkça bir profil seçmediğinde kullanılan profil |
| `XEC_HOME_DIR` | Genel yapılandırma dizini; varsayılan olarak `~/.xec` |
| `XEC_COMMANDS_PATH` | Ek proje komutu dizinleri |
| `XEC_DEBUG` | Tanılama çıktısını etkinleştirir; normal çalışma için kaldırın |
| `NO_COLOR` | Renksiz terminal çıktısı ister |

Komut yolları geliştirme sürümünde platformun yol listesi ayırıcısını kullanır:
POSIX'te `:`, Windows'ta `;`. Xec 0.12.0 bu ayarı `:` karakterine göre böler;
bu da Windows sürücü harfi içeren yollar için uygun değildir. Komut dizinleri
yürütülebilir kod içerir; yalnızca güvenilen dizinleri ekleyin. `XEC_NO_INTERACTIVE`
iskele oluşturma (scaffolding) tarafından kullanılır; her komutun istemlerden
kaçınacağına dair evrensel bir garanti **değildir**. Her komutun açık
etkileşimsiz seçeneklerini ve belgelenmiş CI davranışını kullanın.

### Yapılandırma değişkenleri {#2-configuration-variables}

Yapılandırma verileri için `XEC_VARS_` kullanın. Her alt çizgi bir yol ayırıcısına
dönüşür ve değerler dize (string) olarak kalır:

```bash
XEC_VARS_DATABASE_HOST=db.example.com pnpm exec xec config get vars.database.host
```

Bu, `vars.database_host` yerine `vars.database.host` değerini geçersiz kılar.
Alt çizgi içeren bir anahtar için, anahtarı YAML içinde tanımlayın ve `${env.NAME}`
ile sıradan bir ortam değişkenine referans verin. Uygulama ayarları için keyfi
`XEC_` adları kullanmayın. Yükleyici, ön ekli adları yapılandırma yollarına eşler;
desteklenmeyen yollar doğrulamada başarısız olabilir. Geliştirme sürümü, ortam
geçersiz kılmaları aracılığıyla `tasks` veya `profiles` tanımlama girişimlerini
reddeder.

### Gizli Bilgiler {#3-secret-variables}

`env` gizli bilgi sağlayıcısı varsayılan olarak `SECRET_` ön ekini okur. Örneğin,
`${secrets.api-key}` ifadesi `SECRET_API_KEY` değişkenini okur: anahtar büyük
harfe dönüştürülür ve nokta/tire karakterleri alt çizgiye çevrilir. Değeri,
depoya işlenmiş bir dosya veya komut satırı argümanı aracılığıyla değil, Xec
sürecinin ortamı üzerinden sağlayın. Bkz. [gizli bilgi yönetimi](#secret-management).

### Uygulama değişkenleri {#4-user-environment-variables}

`APP_API_URL`, `NODE_ENV` ve `PATH` gibi adlar uygulamaya veya ana bilgisayara
aittir. Xec bunları yapılandırmada `${env.NAME}` veya yerel bir betikte
`process.env.NAME` aracılığıyla okur. Ayrılmış `XEC_` ön eki yerine bir uygulama
ön eki kullanın. İşlem açıkça farklı bir değer gerektirmediği sürece `HOME` ve
`PATH` gibi ana bilgisayar değişkenlerini koruyun.

## Ortam Değişkenlerini Kullanma {#using-environment-variables}

### Yapılandırma değerleri {#in-configuration-files}

```yaml
version: '1.0'
vars:
  apiUrl: ${env.APP_API_URL:http://localhost:3000}
  mode: ${env.NODE_ENV:development}
```

Varsayılan değeri olmayan atanmamış bir değer hatadır. Boş bir dize sağlanmış
bir değerdir; varsayılanı etkinleştirmez. Geliştirme enterpolatörü hem
`${env.NAME:default}` hem de `${env.NAME:-default}` biçimlerini aynı **yalnızca
atanmamışsa (unset-only)** semantiğiyle kabul eder; bu, kabuğun boş-veya-atanmamış
`:-` operatörü değildir.

Ortam değerleri, görev parametreleri, gizli bilgi sonuçları ve komut çıktıları
metinleri `${cmd:...}` içerse bile geliştirme sürümünde düz metin olarak kalır.
Gözden geçirilmiş yapılandırma şablonları diğer değişkenlere referans verebilir;
çalışma zamanı verileri özyinelemeli olarak yürütülebilir şablon metnine dönüşemez.
Bu, bir yapılandırma dosyasını korumalı alan (sandbox) yapmaz: yazılmış `${cmd:...}`
ifadeleri yürütülebilir koddur ve [yapılandırma güveni](../../commands/built-in/config.md)
gerektirir.

### Komut görevleri {#in-tasks}

```yaml
version: '1.0'
tasks:
  show-mode:
    command: node -e 'console.log(process.env.NODE_ENV)'
    env:
      NODE_ENV: ${env.APP_MODE:development}
```

`pnpm exec xec run show-mode` komutunu çalıştırın. Görevin `env` tanımı alt
sürece değerler sağlar; yerel devralınan ortamın yerini almaz. Çok adımlı bir
görevde adım değerleri görev değerlerini, açık yürütme seçenekleri ise her
ikisini de geçersiz kılar. Hedef varsayılanları görev/yürütme değerlerinden önce
uygulanır. Uzak bir hedef yalnızca kendisine tanımlanan değerleri alır; tüm
yerel ortamınızın iletildiğini varsaymayın.

Enterpolasyon yapılan komut argümanlarında kaçış (escaping) işlemini Xec'in
yönetmesine izin verin. Geliştirme sürümünde, sıradan POSIX/PowerShell tırnaklı
sözcüklerin içi dahil olmak üzere `${params.name}` veridir. Kabuk kaçışlarından
sonraki, yorumlardaki veya belirsiz iç içe kabuk programlarındaki referanslar
reddedilir; argüman dizileri tırnak içinde yer alamaz. Mümkün olduğunda
tırnaksız enterpolasyonu ve açık argv kullanımını tercih edin. Güvenilmeyen
dizelerden kabuk komut metni oluşturmayın.

### Betikler {#in-scripts}

Bir görevin `script` alanı satır içi bir JavaScript gövdesi değil, bir dosya
yoludur. Bu betik kimlik bilgilerini yazdırmadan varlık kontrolü yapar:

```ts
// verify-environment.ts
const required = ['APP_API_URL', 'SECRET_API_KEY'];
const missing = required.filter((name) => !process.env[name]);
if (missing.length) {
  throw new Error(`Missing environment variables: ${missing.join(', ')}`);
}
console.log('Required environment variables are present');
```

`pnpm exec xec run ./verify-environment.ts` komutunu çalıştırın. Betikler Xec
sürecinde yerel olarak yürütülür. Görev/hedef ortam varsayılanları kendi
`$target` komut motorlarına uygulanır; `process.env` nesnesini yeniden yazmaz,
betiği uzak bir makineye taşımaz veya içe aktarmalarını izole etmez. Ayrı bir
alt süreç sahipliği için komut görevi kullanın.

## Ortam Değişkeni Öncelik Sırası {#environment-variable-precedence}

Yapılandırma kaynakları en düşük öncelikten en yüksek önceliğe doğru birleşir:

1. Yerleşik varsayılanlar.
2. `XEC_HOME_DIR` içindeki genel yapılandırma (normalde `~/.xec`).
3. Proje yapılandırması.
4. `XEC_CONFIG` tarafından seçilen dosya.
5. `XEC_VARS_PORT` gibi ön ekli ortam geçersiz kılmaları.
6. Etkin profilin değişken ve hedef geçersiz kılmaları.

Bu nedenle profil değerleri `XEC_VARS_PORT` değerini geçersiz kılabilir. Bu,
alt süreç ortam birleştirmesinden ayrı bir yapılandırma önceliğidir. Gizli
olmayan bir değerin sonucunu `pnpm exec xec config get vars.port` ile inceleyin;
kimlik bilgilerini içeren çözümlenmiş yapılandırmayı CI günlüklerine dökmeyin.

## Ortam Değişkenlerini Ayarlama {#setting-environment-variables}

### Geçerli çağrı veya kabuk {#shell-export}

POSIX kabuklarında tek bir çağrının başına ekleyin:

```bash
APP_MODE=development pnpm exec xec run show-mode
```

PowerShell'de aynı komutu çağırmadan önce süreç ortamını ayarlayın:

```powershell
$env:APP_MODE = 'development'
pnpm exec xec run show-mode
```

Bu örnekler yukarıdaki `show-mode` görevini varsayar. Kalıcı bir ana bilgisayar
ayarı oluşturmazlar veya bir uygulama dağıtmazlar.

### `.env` dosyaları {#env-files}

Xec `.env` dosyalarını otomatik olarak yüklemez ve `dotenv` uygulanmış bir gizli
bilgi sağlayıcısı değildir. Xec'i başlatmadan önce CI/servis yöneticinizin ortam
enjekte etme mekanizmasını veya açık, güvenilen bir ortam dosyası yükleyicisini
kullanın. Kabuktaki `source` komutu bir dosyayı kod olarak yürütür; güvenli bir
dotenv ayrıştırıcısı değildir. Tırnakları kaybedebilen ve değerleri açığa
çıkarabilen `export $(cat .env | xargs)` kullanımından kaçının. Gerçek `.env`
dosyalarını sürüm denetimi dışında tutun; bir `.env.example` dosyası adları ve
zararsız varsayılanları içermelidir.

### CI işleri {#cicd-systems}

Gizli bilgileri CI sisteminin korumalı ortamını kullanarak yalnızca bunlara
ihtiyaç duyan adımla sınırlı olarak sağlayın. `pnpm exec xec run <task>`
komutundan önce sabitlenmiş (pinned) proje bağımlılıklarını kurun. Hangi iş
akışı revizyonlarının ve güvenilmeyen katkıların bu değerlere erişebileceğini
gözden geçirin. Xec yalnızca bir görev olduğu için CI izinlerini yapılandırmaz,
gizli bilgileri sağlamaz veya yinelenen bir dağıtımı güvenli hale getirmez.

### GitHub Actions {#github-actions}

Gizli olmayan girdileri iş/adım `env` haritasında ayarlayın ve kimlik bilgilerini
depo veya ortam gizli bilgi deposundan enjekte edin. Dağıtım ortamlarını ve
izinleri Xec'ten bağımsız olarak kısıtlayın. Bir checkout, bağımlılık kurulumu
ve açık bir `run` adımı gereklidir; tek başına bir `env` bloğu iş akışı değildir.

### GitLab CI {#gitlab-ci}

İstenen ortama ve işe kapsamlandırılmış korumalı CI değişkenleri kullanın.
Günlükleri maskelemek bir işin kendi ortamını okumasını engellemez; kimlik
bilgilerini sağlamadan önce işin kodunu ve çalıştırıcı güvenini gözden geçirin.

### Jenkins {#jenkins}

Kimlik bilgilerini ilgili ardışık düzen (pipeline) aşamasının içinde bağlayın.
Orada aynı sabitlenmiş Xec proje komutunu çağırın; kimlik bilgisi değerlerini
kabuk komut dizelerine koymayın veya oluşturulan proje yapılandırmasına
kaydetmeyin.

## Ortam Üzerinden Profil Seçimi {#profile-selection-via-environment}

### Oturum varsayılanı {#default-profile}

`XEC_PROFILE`, proje yapılandırmasını yükleyen komutlar için bildirilen bir
profili seçer. Yalnızca ayarlanmış olması bağımsız bir betiği etkilemez.
Kullanıcı adına, dal adına veya `CI` varlığına bakarak bir üretim profili tahmin
etmek yerine açık bir ortam veya gözden geçirilmiş CI işi kullanın.

### Tek çağrı {#override-profile}

```bash
XEC_PROFILE=staging pnpm exec xec run show-mode
```

Bu, bir `staging` profilinin var olduğunu varsayar. Bir API çağıranı tarafından
açıkça geçirilen profil, `XEC_PROFILE` değerine göre önceliklidir. Bildirimler
ve kalıtım için [profiller](../profiles/overview.md) sayfasına bakın.

### Otomasyonda açık seçim {#dynamic-profile-selection}

Bir CI işi, bildirilen ortam girdisinden gözden geçirilmiş bir profil seçebilir.
Xec'i çağırmadan önce bu seçimi doğrulayın ve bilinmeyen değerleri reddedin;
tanınmayan bir dal veya kullanıcı için üretimi geri dönüş (fallback) olarak
kullanmayın.

## Gizli Bilgi Yönetimi {#secret-management}

### Ortam sağlayıcısı {#environment-based-secrets}

```yaml
version: '1.0'
secrets:
  provider: env
  config:
    prefix: SECRET_
vars:
  apiKey: ${secrets.api-key}
```

Bu yapılandırmayı yüklemeden önce `SECRET_API_KEY` değerini sağlayın. Sağlayıcıdan
gelen boş bir değer eksik olarak değerlendirilir; boş bir gizli bilgiyi işaretçi
(sentinel) olarak kullanmayın. Uygulanan sağlayıcılar `local`, `env` ve `git`
sağlayıcılarıdır; Vault, AWS Secrets Manager, 1Password ve dotenv uygulanmamıştır.
Gizli bilgi araması ayrıca bir `SECRET_` ortam geri dönüşüne sahiptir; özel bir
sağlayıcı ön eki bir izolasyon sınırı değildir.

Sağlayıcının `env` üzerine yaptığı yazmalar yalnızca geçerli süreci değiştirir.
Çağrılar arasında kalıcı olmaz veya bir CI gizli bilgi deposunu güncellemezler.
Bir tüketici bu çözümlenmiş değere ihtiyaç duymadıkça `vars` içine gizli bilgi
koymayın ve hiçbir zaman tüm sonucu yazdırmayın.

## Ortam Değişkenlerinde Hata Ayıklama {#debugging-environment-variables}

### Gizli olmayan bir girdiyi izleme {#trace-variable-resolution}

Adlandırılmış girdiyi ana bilgisayar ortamı, yapılandırma referansı ve alt
süreç `env` ataması boyunca izleyin. Tüm ortam veya yapılandırma değerlerini
yazdırmak yerine her sınırda varlığı denetleyin. Hangi yazılmış profilin bunu
geçersiz kılabileceğini [öncelik listesi](#environment-variable-precedence) açıklar.

### Bir geçersiz kılmayı test etme {#test-variable-override}

```bash
XEC_VARS_PORT=3000 pnpm exec xec config get vars.port
```

Zararsız bir değer ve projenin amaçlanan profilini kullanın. Bu, uygulamanın
bu bağlantı noktasını kabul edip etmediğini veya uzak bir sürecin bunu alıp
almadığını değil, çözümlemeyi doğrular.

## Yaygın Örüntüler {#common-patterns}

### Geliştirme {#development-environment}

Yerel API adreslerini ve modlarını bir geliştirme profilinde veya gizli olmayan
varsayılanlarda tutun. Kimlik bilgilerini açıkça isteyin. Paylaşılan ortamlara
kopyalanabilecek örneklerde genel bir `DEBUG=*` kullanımından kaçının.

### Üretim {#production-environment}

Çalışma zamanı gizli bilgilerini servis yöneticisinin veya korumalı CI ortamının
sağlamasına izin verin. Dağıtım hedefini ve profilini açıkça seçin. Kimlik
bilgilerini içeren çözümlenmiş bir yapılandırmayı yeniden kullanılabilir bir sürüm
yapıtı (artifact) olarak kaydetmeyin.

### Docker {#docker-environment}

Kapsayıcı ortamını Docker hedefi veya ona sahip olan dağıtım yapılandırması
aracılığıyla bildirin. Gizli bilgileri Dockerfile `ENV` yönergelerine veya
imaj katmanlarına gömmeyin. Yerel `process.env`, kapsayıcının ortamı değildir.

### Kubernetes {#kubernetes-environment}

İş yükünün gözden geçirilmiş ortam/Secret referanslarını ve Kubernetes erişim
denetimlerini kullanın. Bir `kubectl exec` komutuna değer geçirmek, bir Deployment'ı
güncellemez veya pod'larını döndürmez. Xec bu yaşam döngüsü etkilerini örtülü
olarak sağlamaz.

## Güvenlik En İyi Uygulamaları {#security-best-practices}

### Kimlik bilgilerini kaynak koddan uzak tutma {#1-never-commit-secrets}

Kimlik bilgilerini, gerçek ortam dosyalarını ve çözümlenmiş yapılandırmayı Git
dışında tutun. Bir dosyayı işledikten sonra yoksaymak geçmişini silmez; açığa
çıkan kimlik bilgilerini sahipleri aracılığıyla değiştirin (rotate). Veriyi komut
metnine gömmeden sağlamak için [gizli bilgi sağlayıcılarını](#secret-management)
kullanın.

### Gizli bilgi sahibini seçme {#2-use-secret-management}

Erişimi işlemle sınırlandırılmış, kimlik bilgisine sahip olan sağlayıcıyı kullanın.
Bir ortam değişkeni şifreli bir depolama veya kalıcı bir gizli bilgi yönetim
hizmeti değil, bir değer için taşıma aracıdır.

### Etkilerden önce doğrulama {#3-validate-required-variables}

Bir değişiklik başlatmadan önce gerekli adları, değer biçimlerini ve seçilen
hedefi kontrol edin. Bu doğrulamaya bir görev bağımlılığı veya açık bir betik
kontrolü sahip olabilir; bir `hooks.before` görev sözleşmesi yoktur. Prova
çalıştırması (dry-run) bir önizlemedir; doğrulamayı atlama izni veya bir
dağıtımın başarılı olacağının kanıtı değildir.

### Çıktıyı sınırlandırma {#4-sanitize-output}

Eksik değişkenlerin değerlerini değil, adlarını bildirin. Tanılama maskelemesi
bir güvence katmanıdır, uygulamaya özgü her gizli bilginin tanınacağının
garantisi değildir. Ham API stdout/stderr çıktıları bilerek çağırana sunulur;
günlüklere veya raporlara yayımladığınız verileri temizleyin.

### Alt işlem girdilerini sınırlandırma {#5-use-minimal-exposure}

Bir `env` haritası normalde devralınan yerel değişkenlerle **birleşir**. Bir
izin listesi (allowlist) değildir. Geliştirme Core sürümü, Pipeline ve sürüm
işlemleri tarafından da iletilen açık yerel `envMode: 'replace'` modunu destekler.
Bu mod, gerektiğinde açık bir `PATH` dahil olmak üzere yalnızca sağlanan haritayı
iletir; atlanan bir harita boş bir ortam anlamına gelir. Uzak bağdaştırıcılar
yürütmeden önce değiştirme modunu reddeder. Bkz. [Pipeline ortamları](../../ops/pipeline.md)
ve [sürüm girdileri](../../ops/release.md).

Değiştirme modu süreç girdilerini sınırlar; dosya sistemini, ağı veya çekirdek
erişimini yalıtmaz. YAML görev `env` tanımı bunu etkinleştirmez. İşlem için uygun
yürütme API'sini ve en az ayrıcalıklı süreç/kapsayıcı kimliğini seçin.

## Sorun Giderme {#troubleshooting}

### Eksik değerler {#variable-not-found}

Değeri açığa çıkarmadan varlığı kontrol edin:

```bash
pnpm exec xec -e 'console.log("APP_API_URL present:", process.env.APP_API_URL !== undefined)'
```

Yapılandırma yükleme başarısız olursa değişkenin Xec sürecine dışa aktarıldığını
ve büyük/küçük harf eşleşmesini doğrulayın. Üst kabuk dosyasındaki veya uzak bir
servisteki bir değer yerel olarak otomatik erişilebilir değildir. Yalnızca
bilinen gizli olmayan yapılandırma anahtarlarını inceleyin.

### Beklenmeyen öncelik sırası {#variable-not-overriding}

Yukarıdaki etkin profil ve yapılandırma kaynak sırasını kontrol edin.
`XEC_VARS_APP_NAME`, `vars.app_name` değil `vars.app.name` anlamına gelir. Ortam
geçersiz kılmaları dizedir; sayısal veya mantıksal uygulama girdilerini kendi
sahip oldukları sınırda doğrulayın/dönüştürün. Tanılama sonrasında `XEC_DEBUG`
değişkenini kaldırın ve paylaşmadan önce her türlü hata ayıklama günlüğünü gözden
geçirin.

### Özel karakterler {#special-characters}

Xec başlamadan önce değerleri ana bilgisayar kabuğuna göre tırnak içine alın.
Örneğin POSIX tek tırnakları `$`, ters tırnak ve boşlukları düz metin olarak korur:

```bash
APP_LABEL='release $candidate with spaces' pnpm exec xec -e 'console.log(process.env.APP_LABEL)'
```

Xec enterpolasyonu ve kabuk ayrıştırması farklı aşamalardır. Çalışma zamanı
verilerinin ikinci kez kabuk tarafından ayrıştırılmasından kaçının; Core
aracılığıyla şablon argümanları veya açık argv kullanın.

## Platforma Özgü Notlar {#platform-specific-notes}

### Linux ve macOS {#linuxmacos}

Dışa aktarmalar geçerli kabuğu ve alt süreçlerini etkiler. Bir servis yöneticisi
etkileşimli bir kabuktan farklı bir ortam kullanabilir. Bir kabuk başlangıç
dosyasını düzenlemenin halihazırda çalışan bir servisi güncelleyeceğini varsaymayın.

### Windows {#windows}

PowerShell `$env:NAME` ve CMD `set NAME=value` geçerli süreç ağacını etkiler.
Kalıcı kullanıcı/makine ayarları çalışan bir Xec örneğini değil, gelecekteki
süreçleri etkiler. Geliştirme CLI'si ile komut dizini listeleri için `;` kullanın.

### WSL {#wsl}

Windows ve WSL süreçleri farklı ortam ve yol kurallarına sahiptir. Yalnızca
ihtiyaç duyduğunuz adlandırılmış değerleri iletin; gizli bilgi içeren tüm bir
ortamı paylaşmayın veya Windows komut yollarını Linux yollarıyla karıştırmayın.

## Sürdürülebilir Yapılandırma {#best-practices}

### Gerekli adları belgeleme {#1-document-required-variables}

Her girdi için sahibini, beklenen biçimini, zorunlu olup olmadığını ve
günlüklerde görünüp görünemeyeceğini belgeleyin. Bir README içindeki liste
belgelemedir, yürütülebilir doğrulama değildir; kontrolü görev veya uygulama
gerçekleştirmelidir.

### Zararsız örnekler sağlama {#2-provide-example-configuration}

Bir `.env.example` dosyası gizli olmayan yerel varsayılanları ve gerekli kimlik
bilgileri için boş yer tutucuları listeleyebilir. Seçilen çalışma zamanının bunu
nasıl yüklediğini açıklayın; Xec yalnızca bu ada sahip olduğu için dosyaları
örtülü olarak yüklemez.

### Ad alanlarını net tutma {#4-use-consistent-naming}

`XEC_` ön ekini Xec ayarları ve geçersiz kılmaları için ayırın. Sıradan değerler
için kararlı bir uygulama ön eki ve kimlik bilgileri için yapılandırılmış gizli
bilgi sağlayıcısı ön ekini kullanın.

### Yapılandırmayı bilinçli gruplama {#5-group-related-variables}

İlgili ayarlar için iç içe `vars` nesneleri kullanın ve bunları birlikte
doğrulayın. `XEC_VARS_DATABASE_HOST` ifadesinin iç içe bir yola adres verdiğini
unutmayın; bu geçersiz kılma sözdiziminde alt çizgiler düz karakterler değil,
ayırıcılardır.

## Ayrıca Bakınız {#see-also}

- [Değişkenler](./overview.md): referanslar ve enterpolasyon.
- [Profiller](../profiles/overview.md): gözden geçirilmiş ortama özgü yapılandırma.
- [Yapılandırma komutları](../../commands/built-in/config.md): inceleme ve güven.
- [Görevler](../tasks/overview.md): yürütülebilir işlemler ve bağımlılıklar.
