---
title: "Güvenlik ve gizlilik"
description: "Xec'in yürütme, veri, bağımlılıklar ve hata yönetimi konusundaki sorumluluğu."
slug: "/tr/docs/introduction/security-and-privacy"
locale: "tr"
canonicalId: "introduction/security-and-privacy"
canonicalSha256: "f18e06d9ec4e3acc"
---

# Güvenlik ve gizlilik {#security-and-privacy}

Xec, yanlış bir hedefin, sızdırılan bir kimlik bilgisinin veya belirsiz bir
yeniden denemenin gerçek sonuçlar doğurabileceği sistemleri işleten mühendisler
ve ajanlar için tasarlanmıştır. Güvenlik ve gizlilik; yürütme sözleşmesine,
paket mimarisine ve sürüm sürecine aittir.

Xec kendi kodundan, dağıtılan yapıtlarından ve davranışından sorumludur. Buna
seçtiği ağ hedefleri, yüklediği kod, yazdığı veya yaydığı veriler, kullandığı
yetki ve bildirdiği sonuçlar dahildir. Harici bir programı çağırmak, onun sonucunu
kaybetmeyi veya etkilerini yanlış temsil etmeyi mazur göstermez.

## Yürütme ve veri üzerindeki kontrol {#control-over-execution-and-data}

| Sınır | Xec'in sorumluluğu |
| --- | --- |
| Hedefler | Seçilen bağdaştırıcıda ve hedefte yürütme yapmak; uzak bir hatadan sonra asla yerel yürütmeye geçmemek. |
| Ana bilgisayar kimliği | Varsayılan olarak SSH ana bilgisayarlarını doğrulamak ve değişmiş veya bilinmeyen kimlikleri ortaya çıkarmak. |
| Modül yükleme | Yerel çözümlemeyi yerelde tutmak. Xec 0.13.0, yürütmeden önce uzak bağımlılık grafiklerini doğrular ve eşzamanlı yazıcılar altında değiştirilemez güven sabitlemelerini korur. |
| Ağ işlemleri | Çağrılan işlemde uzak hedefleri, modül kaynaklarını, kayıt defterlerini ve sürüm hedeflerini açık kılmak. |
| Kimlik bilgileri | Tanılama gizlemesini uygulama yüklerinden ayrı tutmak; API'ın vadettiği yerlerde tam yükü korumak. |
| Sonuçlar | Tamamlanmış sonuçları kayıp onaylardan, başarısız temizlikten ve bilinmeyen uzak etkilerden ayırmak. |
| Sürümler | Kabul edilen arşiv baytlarını yayınlamak; yayınlamayı sürdürmek bunları yeniden derlememelidir. |

Kaynakta Xec tarafından işletilen bir telemetri toplayıcısı veya otomatik kullanım
raporlama servisi yoktur. Motor olayları uygulamaya dönük kancalardır: aboneler,
betikler, eklentiler ve çağrılan araçlar veri iletebilir ve çağıranın yetkisiyle
çalışır. Belgeleme web sitesi ile kullanıcının kendi komutları ayrı dağıtım ve
veri sınırlarına sahiptir.

## Bağımlılıklar ürünün bir parçasıdır {#dependencies-are-part-of-the-product}

Mimari hedef, **dağıtılan Xec paketlerinde üçüncü taraf npm çalışma zamanı
bağımlılığının bulunmamasıdır**. Bir bağımlılığı pakete gömmek (bundle) bu hedefi
karşılamaz. Geliştirme ve niteliklendirme araçları ayrı olarak izlenir; sürümün
tedarik zinciri incelemesinden çıkarılmamalıdırlar.

Bu hedef henüz tam olarak uygulanmamıştır. Geliştirilmekte olan kaynak hâlâ
harici çalışma zamanı paketleri bildirmektedir:

| Sahip | Kalan harici çalışma zamanı paketleri |
| --- | --- |
| Loader | TypeScript/JavaScript dönüştürme |
| Ops | Ortam ayrıştırma, dosya sistemi yardımcıları, globbing, YAML, anlamsal sürümler ve şema doğrulama |
| CLI | Komut ayrıştırma, dosya sistemi yardımcıları, globbing, YAML ve şema doğrulama |

Kit ve SSH'nin artık harici çalışma zamanı bağımlılığı yoktur. Kit kendi terminal
denetimlerine sahiptir; SSH yerel kriptografi kullanır ve sınırlı OpenSSH anahtar
kod çözme işlemini kendi bünyesinde barındırır. Core, sahipli SSH paketine bağımlıdır.
Testing de kendi test çalıştırıcısı eş bağımlılığını bildirir; bir üretim yürütme
bileşeni değildir. Paket bildirimleri ve hazırlanmış arşiv bağımlılık grafiği
yetkilidir. Bu tablo çalışma alanlarını tanımlar; bir muafiyet veya bağımlılık
kaldırmanın zaten tamamlandığı yönünde bir iddia değildir.

Gerekli sözleşmeyi sağladıkları yerlerde çalışma zamanı ilkellerini kullanın.
Sahipli uygulamanın gerekli olduğu yerlerde kaynak kökenini ve lisanslarını koruyun,
kapsamını daraltın ve hata sınırlarını nitelendirin. Bir kütüphaneyi yalnızca
kopyalamak veya yeniden adlandırmak sahiplik kalitesi oluşturmaz. Kriptografik
biçimler birlikte çalışabilir kalmalı ve daha zayıf yedek algoritmalar edinmemelidir.

## Ajan ve operatör garantileri {#agent-and-operator-guarantees}

Bir ajanın ürettiği komut, uygulama işlemi yetkilendirene kadar güvenilmeyen girdidir.
Tür denetimli bir değer, başarılı bir SSH oturumu açma veya depo talimatı ek
yetki vermez. Göndermeden önce hedefi, argümanları, yapıtları ve kimlik bilgilerini
sınırlandırın.

Bir zaman aşımı veya bağlantısı kesilmiş bir soket, uzak bir yazma işleminin geri
alındığını kanıtlamaz. Xec bu belirsizliği korumalıdır. Yayınlanan 0.13.0 sürümünde
`.nothrow()`, tamamlanmış gerçek bir komut sonucunun incelenmesine olanak tanır;
aktarım veya sahiplik hataları için sahte bir çıkış kodu üretmez. Yeniden denemenin
güvenli olup olmadığına karar vermeden önce belirsiz etkileri uzlaştırın.

Xec betikleri ve eklentileri ana bilgisayar sürecinin ayrıcalıklarıyla yürütülür.
Kötü niyetli kodlar için bir yalıtım sınırı değildirler. Sınırlandırma gerektiren
dağıtımlar, hedeflenen yetkiye sahip bir hesap, konteyner veya işletim sistemi
ilkesi sağlamalıdır.

## Kanıtlar ve sınırlar {#evidence-and-limits}

Uygulanabilir bir garanti kapsamını, varsayılanını, hata davranışını ve testini
tanımlar. SSH için bu; düşmanca eş testlerini, güven değişikliklerini, sınırlı
ayrıştırmayı, iptali ve kurulu tam Core/SSH arşiv çiftinin kontrollerini içerir.
Yayınlanan iddialar tamamlanmamış bir kaynak değişikliğini değil, nitelendirilmiş
sürümü açıklamalıdır.

Çalışma zamanı, işletim sistemi ve operatör tarafından seçilen programlar Xec'in
uygulamasının dışındadır. Gerektirdikleri yetenekler açık ön koşullardır. Kendi
sınırı içinde Xec, bu yetenekleri doğrulamaktan ve hataları gizlemeden bildirmekten
sorumlu olmaya devam eder.

## Ayrıca bakınız {#see-also}

- [Güvenlik uygulamaları ve kimlik bilgisi yönetimi](../guides/advanced/security.md)
- [SSH güveni ve kriptografi](../ssh/security.md)
- [ssh2 ile karşılaştırılan SSH](../ssh/comparison.md)
- [Uzak modül bütünlüğü](../scripting/basics/typescript-setup.md#remote-module-integrity)
- [Doğrulanmış sürümler](../ops/release.md)
