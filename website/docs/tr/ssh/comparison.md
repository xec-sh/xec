---
title: "ssh2 ile Karşılaştırma"
description: "Güvenlik düzeltmeleri, API değişiklikleri ve bilinçli sınırlar dahil olmak üzere @xec-sh/ssh ve ssh2 1.17.0'ın kanıta dayalı karşılaştırması."
slug: "/tr/docs/ssh/comparison"
locale: "tr"
canonicalId: "ssh/comparison"
canonicalSha256: "9d5d07f6483f149a"
---

# ssh2 ile Karşılaştırma {#compared-with-ssh2}

`@xec-sh/ssh`, özel tel (wire) uygulamasını
[ssh2 1.17.0](https://github.com/mscdex/ssh2/tree/v1.17.0) sürümünden türetir.
Bu protokol kökenini, daha önce Xec Core içinde sürdürülen bağlantı, güven,
akış ve sahiplik mekanizmalarıyla birleştirir. Üst düzey istemci ayrıca
[node-ssh kökeni](https://github.com/steelbrain/node-ssh) için MIT atfını da korur.

Aşağıdaki karşılaştırma, sabitlenen o üst akış (upstream) sürümünü ve Xec'in
gelişmekte olan 0.13.0 kaynağını ilgilendirir. Üst akışın terk edildiğini, sonraki
her üst akış işlemesinin (commit) aynı kusurlara sahip olduğunu veya Xec'in
birebir yerine geçecek bir seçenek olduğunu iddia etmez.
[PROVENANCE.json](https://github.com/xec-sh/xec/blob/main/packages/ssh/PROVENANCE.json),
kaynağı ve gözden geçirilmiş yama kökenini kaydeder; üst akış bildirimleri pakette kalır.

## Mimari farklılıklar {#architectural-differences}

| Alan | ssh2 1.17.0 | @xec-sh/ssh |
| --- | --- | --- |
| Kapsam | İstemci, sunucu ve yardımcı aracılar | İstemci bağlantıları, kanallar, SFTP, havuzlama ve yönlendirme |
| Genel API | Olay/geri çağırma (event/callback) aktarım API'si; harici TypeScript bildirimleri | ESM, sahiplenilmiş TypeScript sözleşmeleri, Promise işlemleri ve türlendirilmiş akışlar |
| Ana bilgisayar güveni | Doğrulama politikasını çağıran sağlar | Varsayılan olarak katı `known_hosts`; açık sabitleme (pin) veya özel doğrulayıcı |
| Bağlantılar | Yeniden kullanımı ve emekliye ayırmayı çağıran yönetir | Kiralamalar (leases), kapasite rezervasyonları, güncel güven ve anahtar kimliği |
| Uzak etkiler | Uygulama aktarım olaylarını yorumlar | Açık belirsiz sonuçlar; otomatik komut tekrarı yok |
| Kripto dağıtımı | İsteğe bağlı yerel bağlamalar (bindings) ve JavaScript yolları | Çalışma zamanı kriptografisi; sahiplenilmiş OpenSSH anahtar türetme; eklenti veya kurulum derlemesi yok |
| Algoritmalar | Uyumluluk algoritmaları ve sıkıştırma içerir | Dar, yetenek denetimli politika; bkz. [müzakere](./security.md#negotiation) |
| Entegrasyon | Tüketiciler kendi sahiplik katmanlarını oluşturur | Core, SSH mekaniklerini aynı bağımsız pakete devreder |

Üst akış zaten gerçek SSH çoklama (multiplexing), PTY'ler, SFTP, yönlendirme ve
geri basınç (backpressure) sağlar. Bu yetenekler bu çatalın icatları değil,
devralınmış ve uyarlanmış yeteneklerdir. Değişiklik; sahipliklerinde, desteklenen
politikada, genel sözleşmede ve nitelendirmededir. Üst akışın [API](https://github.com/mscdex/ssh2/tree/v1.17.0#api)
ve [kriptografik uygulama](https://github.com/mscdex/ssh2/blob/v1.17.0/lib/protocol/crypto.js)
belgelerine bakın.

## Somut düzeltmeler ve kontroller {#concrete-fixes-and-checks}

Aşağıdaki durumların belirli regresyon kahinleri (oracles) vardır. Bir üst akış
raporu bağlamdır; geçen bir kontrol, adayın gerçek uygulamasını çalıştırmalıdır.

| Sınır | Ele alınan hata | Gerekli davranış |
| --- | --- | --- |
| Kanal açma | Sıfır paket boyutu gönderme ilerlemesini engelleyebilir ([1504](https://github.com/mscdex/ssh2/issues/1504)) | Eşin geçersiz kanal parametrelerini reddedin |
| Alma kredisi | Fazla veri pencereyi negatife düşürebilir ([1505](https://github.com/mscdex/ssh2/issues/1505)) | Teslimattan önce fazla baytları reddedin; geçerli krediyi koruyun |
| Gönderme kredisi | Pencere ayarlaması protokol aralığını taşırabilir | Taşmayı reddedin; kullanılabilir krediyi şişirmeyin |
| Park edilmiş yazmalar | Bir kanalı kapatmak sıradaki bir yazıcıyı çözümlenmemiş bırakabilir ([1509](https://github.com/mscdex/ssh2/pull/1509)) | Sonlandırıcı kapanışta sahiplenilen yazmaları sonuçlandırın |
| Paket şifreleme | İç içe yazmalar değiştirilebilir nonce durumunu yeniden kullanabilir ([1523](https://github.com/mscdex/ssh2/pull/1523)) | Geri çağırmalardan önce nonce/sayaç durumunu ayırın |
| SFTP kapanışı | Sunucu tarafından başlatılan kapanışta onay eksik kalabilir ([1522](https://github.com/mscdex/ssh2/issues/1522)) | Bir kez yanıtlayın ve bekleyen işlemleri sonuçlandırın |
| SFTP akışları | Bekleyen OPEN/CLOSE ve iptal işlemleri tutamaçları çözümlenmemiş bırakabilir | Onay ve temizlik sahipliğini koruyun |
| Ana bilgisayar güveni | Önbelleğe alınmış kararlar, iptal edilmiş girdiler ve ilk kullanım yarışları | Güncel iptali gözlemleyin; ilk kullanım yazmalarını serileştirin ve onaylayın |
| Ana bilgisayar desenleri | Geri izlemeli (backtracking) düzenli ifadeler CPU'yu tekeline alabilir | Sınırlı joker karakter eşleştirme |
| Anahtar çözme | PEM biçimli metin geçerli bir anahtar sanılabilir | Gerçek anahtar materyalini çözün ve doğrulayın |
| Aracı imzalama | Aşırı büyük çerçeveler veya uyumsuz döndürülen algoritmalar | Girdiyi sınırlayın ve imza sözleşmesini doğrulayın |
| Gönderim | Kayıp tamamlama güvenli hata sanılabilir | Bilinmeyen sonucu bildirin ve körü körüne tekrarı yasaklayın |

Tüm satırlar üst akış kusurları değildir. Ana bilgisayar güveni, bağlantı kiralamaları,
anahtar dosyası erişimi ve sonuç sınıflandırması ayrıca Xec'in eski sarmalayıcısını
düzeltir veya birleştirir. Hem kökeni hem de etkiyi değerlendirirken bu ayrım önemlidir.

## Bilinçli uyumluluk değişiklikleri {#intentional-compatibility-changes}

Pakette genel bir `Server`, `HTTPAgent`, `HTTPSAgent`, Pageant köprüsü veya
Cygwin köprüsü yoktur. Eski Node uyumluluk dallarını, PuTTY PPK, SHA1 imzalarını,
DSA, CBC/RC4 veya sıkıştırmayı korumaz. Tel motoruna genel bir içe aktarma yolu yoktur.

Bazı üst akış özel protokol dosyaları JavaScript olarak kalır; genel API
bildirimleri TypeScript içinde sürdürülür. Paket, tam bir TypeScript yeniden
yazımı olarak tanımlanmaz. Harici npm çalışma zamanı bağımlılığı yoktur. Yerel
IEEE-P1363 imzaları ASN.1 bağımlılığını ortadan kaldırır; dar, atıflı OpenSSH
bcrypt uygulaması TweetNaCl yerine yerel SHA512 kullanır. Devralınan kaynak,
lisans ve köken dosyalarında belgelenmiş olarak kalır.

Kaldırılan bir algoritmayı gerektiren bir sunucu müzakereyi başarısızlığa uğratır.
O sunucunun politikasını düzeltin veya açıkça onaylanmış başka bir istemci seçin;
sessiz bir uyumluluk geri dönüşü yoktur.

## Bir uygulamayı taşıma {#migrating-an-application}

| Önceki kullanım | Güncel API |
| --- | --- |
| `new ssh2.Client()` ve `ready` geri çağırması | `await new SSHClient().connect(config)` |
| `@xec-sh/core/ssh` içinden Xec `NodeSSH` | `@xec-sh/ssh` içinden `SSHClient` |
| `execCommand(command)` | `exec(command, options)` |
| Düşük düzey `cwd` veya argv birleştirme | Core `$.ssh(target).cd(path)` ve etiketli şablonlar |
| Ham aktarım tutamacı | Türlendirilmiş kanal/alt sistem/yönlendirme yöntemleri |
| Uygulama başına bağlantı haritası | `SSHConnectionPool` ve açık kiralamalar |
| Yalnızca kök pnpm yaması | Sahiplenilmiş kaynak ve normal yayınlanan SSH arşivi |
| Bağlantı kesildikten sonra çıkarımsal başarı | Sonucu inceleyin, uzak durumu uzlaştırın, sonra karar verin |

Özel ana bilgisayar doğrulayıcıları ham anahtar baytlarını alır ve bir boolean
veya Promise döndürür. Hash seçimi ve aktarım geri çağırma aşırı yüklemeleri
kaldırılmıştır. Kolaylık olsun diye `hostVerifier: () => true` kodunu taşımayın:
bilinen ana bilgisayarları veya bağımsız olarak doğrulanmış bir sabitlemeyi (pin)
sağlayın.

Karşılaştırılabilir ölçümler olmadan hiçbir aktarım hızı veya başlangıç üstünlüğü
iddia edilmez. Daha az sahiplik katmanı ve yerel kurulum derlemesi olmaması
yapısal değişikliklerdir; gerçek gecikme çalışma zamanına, sunucuya ve iş yüküne bağlıdır.

## Doğrulama sınırları {#verification-boundaries}

Kaynak; yerel kripto/anahtar/aracı/protokol testlerini, bağımsız bir ssh2 sunucu
fikstürünü, bağlantı ve iptal regresyonlarını ve paketlenmiş tüketici (packed-consumer)
kapısını içerir. Sonuncusu, nitelendirilmemiş bir varyantı yeniden paketlemek
yerine yayınlanmakta olan tam Core ve SSH arşivlerini kurmalıdır.

Çalışma zamanı birlikte çalışabilirlik kontrolleri ve kaynak testleri, Linux/Windows
CI'ının veya kurulu yapıt kabulünün yerini almaz. Başarılı bir sürüm kapısı,
olası her eşi veya bir üretim filosunu değil, yalnızca o tam baytları ve senaryoları nitelendirir.

## Ayrıca bakınız {#see-also}

- [SSH kütüphanesi](./overview.md)
- [Güven ve kriptografi](./security.md)
- [Kanallar ve dosyalar](./channels-and-files.md)
- [Doğrulanmış sürümler](../ops/release.md)
