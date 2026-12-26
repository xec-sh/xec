---
title: "SSH güvenliği ve kriptografi"
description: "Ana bilgisayar kimlik doğrulaması, yerel algoritmalar, sınırlı anahtar çözümleme ve yerel temizliğin sınırlarını anlayın."
slug: "/tr/docs/ssh/security"
locale: "tr"
canonicalId: "ssh/security"
canonicalSha256: "86b0473980dfb158"
---

# SSH güvenliği ve kriptografi {#ssh-trust-and-cryptography}

SSH şifrelemesi, bir sunucunun kimliğini yalnızca anahtarı güvenilir bir
kaynağa karşı denetlendiğinde doğrular. İstemci varsayılan olarak katı (strict)
ana bilgisayar doğrulaması kullanır; bilinmeyen bir sunucuya bağlanmak hatadır.

Bu sayfa yayınlanmış 0.13.0 uygulamasını açıklar. Bağımsız bir güvenlik
sertifikasyonu iddiası değil, teknik bir sözleşme ve inceleme kılavuzudur.

## Ana bilgisayar güveni {#host-trust}

| Politika | Davranış |
| --- | --- |
| `strict` (varsayılan) | Mevcut eşleşen güvenilir bir anahtar gerektirir |
| `accept-new` | Önceden bilinmeyen bir anahtarı kaydeder; değişen veya iptal edilen anahtarı reddeder |
| `off` | Ana bilgisayar kimlik doğrulamasını açıkça devre dışı bırakır |
| `expectedHostFingerprint` | Bağımsız olarak doğrulanmış bir SHA256 sabitlemesi (pin) gerektirir |
| `hostVerifier` | Kararı açık bir boolean/Promise doğrulayıcıya devreder |

Bir sabitleme ve özel doğrulayıcı birlikte kullanılamaz. İkisinden biri, o
bağlantı için `known_hosts` kararının yerini alır; iptal kontrolü için de o
dosyaya ayrıca danışmaz. Özel bir doğrulayıcı, anahtarı kabul etmek için tam
olarak `true` döndürmelidir. `accept-new` politikasını bağımsız bir doğrulama
olarak değil, ilk kullanımda güven (trust on first use) olarak ele alın. Ne
başarılı bir bağlantı ne de `SSHClient.probeHostKey` gözlemlenen bir parmak
izinin gerçekliğini kanıtlar. `off` yalnızca kasıtlı olarak kimlik doğrulamasız
tek kullanımlık bir test düzeneği için uygundur.

Varsayılan güven dosyası `~/.ssh/known_hosts` dosyasıdır; uygulamaya ait bir
dosya kullanmak için `knownHostsPath` ayarını yapın. Düz ve karma (hashed)
OpenSSH ana bilgisayar girdileri, ana bilgisayar adı kalıpları, olumsuzlama ve
`@revoked` girdileri tanınır. İptal girdisi, aksi halde eşleşen bir izin
verme girdisine göre üstün gelir. DNS ana bilgisayar adları büyük/küçük harf
ayrımı olmadan karşılaştırılır. Ana bilgisayar sertifikalarına ve
`@cert-authority` girdilerine örtülü olarak güvenilmez.

Her doğrulama güncel dosyayı okur. Bir havuz (pool), yeni bir kiralama
öncesinde bağlantıyı yeniden doğrular. Güvenin değiştirilmesi mevcut işlemleri
uzaktan sonlandırmaz; zaten etkin olan oturumların nasıl emekliye ayrılacağına
uygulama karar vermelidir.

### İlk kullanım yazmaları {#first-use-writes}

Bir `accept-new` yazıcısı `<knownHostsPath>.xec-lock` kilidinin sahibi olur,
güven dosyasını yeniden okur, kararını ekler ve dosyayı eşitler (sync). Diğer
doğrulayıcılar bu güncelleme etkinken veya çözümlenmemişken güven vermeyi
reddeder. Kaybolan bir yazma, eşitleme veya kapatma sonucu kilidi tutar ve
`EHOSTKEYSTORE` bildirir; hiçbir TTL veya PID sezgisel yöntemi bu kilidi çalmaz.

Çözümlenmemiş dosyayı ve kilidi kanıt olarak koruyun. Güvenli bir kurtarma yolu,
bağımsız olarak doğrulanmış anahtarlarla ayrı bir güven dosyası hazırlamak ve
ardından `knownHostsPath` ile bunu açıkça seçmektir. Orijinal dosyayı yeniden
kullanmak, yazıcının durduğunun kesinleştirilmesini ve o tam kilidi serbest
bırakmadan önce belirsiz girdinin uzlaştırılmasını gerektirir. Kütüphanenin
otomatik bir kilit açma veya uzlaştırma API'si yoktur. Aynı dosyaya yazan diğer
yazılımlar ayrı olarak koordine edilmelidir; Xec'in kilidi dosya sistemi çapında
bir işlem (transaction) değildir.

## Anahtarlar ve imzalama {#keys-and-signing}

Özel anahtarlar, metinleri PEM'e benzediği için kabul edilmez, çözümlenirler.
PEM asimetrik ayrıştırma, imzalama ve doğrulama işlemlerinde yerel `KeyObject`
kriptografisi kullanılır. Genel girdiler; şifrelenmemiş PEM, OpenSSH özel anahtar
kapsayıcıları, OpenSSH genel anahtar satırları ve ikili SSH genel anahtar
ikili veri bloklarını (blob) kabul eder; rastgele DER girdisi desteklenen bir
anahtar biçimi değildir. OpenSSH kapsayıcıları sınırlı alan uzunluklarına ve tek
bir özel anahtara sahiptir; genel ve özel kısımları birbiriyle uyuşmalıdır.

Şifrelenmiş PKCS8 ve eski şifrelenmiş PEM anahtarları, yerel anahtar
ayrıştırmadan önce reddedilir: gömülü KDF çalışmaları çalışma zamanı API'si
tarafından sınırlandırılmaz. Aşağıdaki sınırlar içinde şifrelenmiş bir OpenSSH
kapsayıcısı veya anahtar kilidini açma sorumluluğuna sahip bir SSH ajanı
kullanın. PEM, eşleşen tek bir genel/özel anahtar zarfı kabul eder ve yerel
ayrıştırmaya hiçbir zaman parola iletmez. Şifrelenmiş veriyi yeniden etiketlemek
yerel şifre çözmeyi etkinleştirmez. Aynı politika özel kimlik doğrulama
işleyicileri dahil olmak üzere doğrulama, anahtar dosyaları ve kimlik doğrulama
için de geçerlidir.

Desteklenen anahtarlar Ed25519, 2048–8192 bit RSA ve ECDSA P-256/P-384/P-521'dir.
Anahtar girdisi 1 MiB ile sınırlıdır. Şifrelenmiş OpenSSH kapsayıcıları ek
olarak parolaları, tuzu (salt) ve bcrypt turlarını sırasıyla 1024 bayt, 16–64
bayt ve en fazla 64 tur ile sınırlar. Bu sınırların dışındaki anahtarlar açıkça
hata verir. OpenSSH bcrypt anahtar türetmesi, yerel SHA512 ve yayınlanmış test
vektörleriyle sahiplenilmiş, atıflı bir uygulama kullanır: yerel çalışma zamanı
kriptografisi bu kapsayıcı ilkelini dışa sunmaz. Hiçbir harici kripto paketi
veya JavaScript SHA uygulaması yüklenmez.

ECDSA imzalama ve doğrulama işlemlerinde yerel IEEE-P1363 imzaları kullanılır.
Ayrıştırılmış bir anahtarın `sign`/`verify` yöntemleri sabit genişlikli `r || s`
kullanır: P-256, P-384 veya P-521 için 64, 96 veya 132 bayt. Protokol bunu tek
seferde kurallı SSH tamsayılarına dönüştürür ve geri çevirir. Ajan yanıtları
beyan edilen SSH tel biçimini (wire format) kullanır; istemci imzanın ilk
baytından biçim tahmini yapmaz.

Ajan soketleri ve tiplenmiş `SSHAgent` sözleşmesi harici imzalamayı destekler.
Yerleşik soket istemcisi çerçeveleri 1 MiB, kimlikleri 256 ve her soket isteğini
on saniye ile sınırlar; döndürülen imza algoritması istekle eşleşmelidir.
`SSHAgent`, genel bir yapıcı (constructor) değil, uygulama tarafından gerçeklenen
bir geri çağrı (callback) arayüzüdür. Özel imzalayıcılar kendi geri çağrılarına ve
istenen karma (hash) politikasına sahiptir; ajan yönlendirmesi ek olarak isteğe
bağlı `getStream` uygulamalarını gerektirir. Pageant/Cygwin köprüleri ve PuTTY
PPK ayrıştırması bu istemcinin parçası değildir. Bir Windows POSIX modu denetimi
ACL güvenliğini kanıtlayamaz; `checkKeyFilePermissions` bu kısıtlamayı bildirir.

## Müzakere {#negotiation}

| Katman | Politika |
| --- | --- |
| Anahtar değişimi | Curve25519-SHA256; ECDH P-256/P-384/P-521; kullanılabilir olduğunda sabit DH group14-SHA256/group16-SHA512 |
| Ana bilgisayar imzaları | Ed25519, ECDSA ve RSA-SHA256/SHA512 |
| Paket şifreleme | AES-128-GCM ve AES-256-GCM |
| İsteğe bağlı paket şifreleme | Yalnızca yerel yetenek ve bilinen yanıt denetiminden sonra OpenSSH ChaCha20-Poly1305 |
| Sıkıştırma | `none` |

İstemci; SHA1 imzaları, DSA, CBC, RC4, müzakere edilen AES-CTR veya zlib
sıkıştırması sunmaz. AES-CTR şifrelenmiş bir anahtar kapsayıcısını çözmek için
hâlâ kullanılabilir; aktarım şifresi (transport cipher) olarak sunulmaz. Karma
OpenSSH `known_hosts` girdileri, bir ağ imzası olarak değil, yerel ana
bilgisayar adı araması için belirtilen HMAC-SHA1 biçimini kullanır.

OpenSSH ChaCha20-Poly1305, IETF ChaCha20-Poly1305'ten farklı çerçeveleme ve
nonce kurallarına sahiptir. Uygulama yerel ham ChaCha20 ve Poly1305 gerektirir;
yerine IETF AEAD API'sini veya bir JavaScript kripto geri dönüşünü koymaz. Bu
nedenle kullanılabilirlik çalışma zamanına göre değişir. AES-GCM yaygın yol
olmaya devam eder.

Paketler teslim edilmeden önce doğrulanır. Geri çağrıların iç içe yazmalara yol
açabilmesinden önce sayaçlar rezerve edilir. Alma pencereleri, kanal paketi
boyutları ve yeniden anahtarlama (rekey) kuyrukları sınırlıdır. İstemci ömür
tabanlı yeniden anahtarlama gerçekleştirir ve onaylanmamış bir yeniden
anahtarlamayı süresi dolduğunda sonlandırır.

## Garantilerin kapsamı {#scope-of-the-guarantees}

Şifreleme, uzak çıktıyı güvenilir kılmaz veya bunun bir komut, yol ya da dağıtım
kararı olarak kullanılmasına yetki vermez. Yetkilendirmeyi tüketen uygulamada
uygulayın. SFTP onayları çoklu dosya işlemi (transaction) sağlamaz. Aktarım
kaybı, bir komutun veya yazma işleminin geri alındığını kanıtlamaz.

Yerel protokol regresyonları ve bağımsız eş (peer) testleri desteklenen yolları
çalıştırır. Her eşin, FIPS sağlayıcısının, işletim sisteminin veya kötü niyetli
girdinin güvenli olduğunu kanıtlamazlar. [Karşılaştırma](./comparison.md) sayfası
devralınan işlevselliği, yeni politikaları, kaldırılan uyumluluğu ve somut
regresyon denetimlerini ayırır.

## Ayrıca bakınız {#see-also}

- [Bağlantılar ve hatalar](./connections.md)
- [ssh2 ile karşılaştırma](./comparison.md)
- [Node.js kriptografisi](https://nodejs.org/api/crypto.html)
- [OpenSSH protokol uzantıları](https://www.openssh.com/specs.html)
