---
sidebar_position: 6
title: "Güvenli Sudo Parola Yönetimi"
description: "SSH bağdaştırıcısının sudo parolalarını nasıl ilettiği ve her yöntemin gerçek güvenlik özellikleri"
slug: "/tr/docs/targets/ssh/sudo-security"
locale: "tr"
canonicalId: "targets/ssh/sudo-security"
canonicalSha256: "d11210b407d06d3a"
---

# Güvenli Sudo Parola Yönetimi {#secure-sudo-password-handling}

## Genel Bakış {#overview}

Bir SSH komutunda `sudo` ayarlamak *komutun tamamını* `sudo` (veya `sudo -u <user>`) içine sarar — komut dizesinin içine kendiniz `sudo` yazmayın ve komutu `$.ssh()` işlevine ayrı bir argüman olarak geçirmeyin: `$.ssh()` yalnızca hedefi argüman olarak alır ve komut etiketli şablon dizgisinden (tagged template) gelir.

```typescript
await $.ssh({
  host: 'server.example.com',
  username: 'user',
  sudo: {
    enabled: true,
    password: process.env['SUDO_PASSWORD'],
    passwordMethod: 'secure',
  },
})`apt-get update`;
```

`sudo` yalnızca ilk `$.ssh({...})` çağrısında (nesne biçiminde) ayarlanabilir — `.env()` veya `.timeout()` yöntemlerinin çalıştığı gibi sonradan eklemek için bir `.sudo(...)` zincir yöntemi yoktur ve dize kısayolunda (`$.ssh('user@host')`) da bunu koyacak bir yer yoktur.

## Parola Yöntemleri {#password-methods}

`sudo.passwordMethod`, parolanın uzak ana bilgisayardaki `sudo` komutuna nasıl ulaşacağını seçer. `packages/core/src/adapters/ssh/index.ts` dosyasına göre doğrulanmış gerçek davranış:

### `'secure'` (önerilen) {#secure-recommended}

Bir heredoc aracılığıyla **uzak** ana bilgisayarda `/tmp/.xec-askpass-<random>` konumuna tek kullanımlık bir askpass betiği yazar, izinlerini `chmod 700` yapar, komutu `SUDO_ASKPASS=<path> sudo -A` üzerinden çalıştırır, ardından betiği siler ve komutun gerçek çıkış kodunu korur — bunların hepsini tek bir gidiş-dönüşte (round trip) yapar. Parola, uzak ana bilgisayardaki `ps`/süreç listesi çıktısında asla görünmez.

```typescript
await $.ssh({ host: 'server.example.com', username: 'deploy', sudo: { enabled: true, password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' } })`systemctl restart nginx`;
```

### `'stdin'` (parola ayarlandığında varsayılan) {#stdin-default-when-a-password-is-set}

Parolayı `printf` ile `sudo -S` komutuna yönlendirir: `printf '%s\n' <password> | sudo -S sh -c '<command>'`. Bağdaştırıcı, bunun yerine `'secure'` kullanılmasını öneren bir `console.warn` günlüğü yazar. Parola uzak kabuk komutunun içine gömülür. Parola iletimi için `secure` yöntemini tercih edin.

### `'echo'` {#echo}

Mevcut uygulamada bu, `'stdin'` ile tamamen aynı `printf ... | sudo -S` yolunu yürütür — aralarında davranışsal bir fark yoktur. Yalnızca geriye dönük uyumluluk için kabul edilen bir değer olarak mevcuttur; `'stdin'` veya daha iyisi `'secure'` yöntemini tercih edin.

### `'askpass'` {#askpass}

`'secure'` ile aynı özel, rastgele adlandırılmış askpass betiğini ve temizleme yolunu kullanır.

### `password` ayarlanmadığında {#no-password-set}

`sudo.enabled` değeri `true` ise ancak `password` verilmemişse, komut hiçbir parola iletimi olmadan düz `sudo sh -c '<command>'` olarak çalışır. Bir SSH yürütme (exec) kanalında `sudo` komutunun istemde bulunabileceği etkileşimli bir terminal olmadığından, bu yalnızca hesabın hedefte `NOPASSWD` sudo haklarına sahip olması durumunda başarılı olur.

## Belirli Bir Kullanıcı Olarak Çalıştırma {#running-as-a-specific-user}

```typescript
await $.ssh({
  host: 'db.example.com', username: 'deploy',
  sudo: { enabled: true, user: 'postgres', password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' },
})`psql --version`;
```

ifadesi `sudo -u postgres sh -c '<command>'` komutunu üretir. Kullanıcı adı, uzak komut satırına ulaşmadan önce `[A-Za-z0-9._][A-Za-z0-9._-]*` (en fazla 32 karakter) kalıbına göre doğrulanır — `root; rm -rf /` gibi bir değer tırnak içine alınıp sessizce başarısız olmak yerine doğrudan reddedilir.

## Her Komut İçin Varsayılan Ayarlama {#setting-a-default-for-every-command}

Her çağrıda `sudo` bilgisini tekrarlamaktan kaçınmak için bunu komut başına değil, bağdaştırıcı üzerinde bir kez yapılandırın:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    ssh: {
      sudo: { enabled: false, method: 'secure-askpass' }, // per-command sudo.enabled still overrides this
    },
  },
});
```

Bu bağdaştırıcı yapılandırması düzeyinde alan adı `method` şeklindedir (`passwordMethod` değil) ve ek olarak `'secure'` için bir takma ad olarak `'secure-askpass'` değerini kabul eder — ikisi de yukarıda açıklanan aynı kod yolunu izler. Komut başına `sudo.passwordMethod` tipi yalnızca `'secure'` değerini dışa sunar.

## `SecurePasswordHandler` {#securepasswordhandler}

`SecurePasswordHandler` (`packages/core/src/adapters/ssh/secure-password.ts`) genel amaçlı, bellek içi bir kimlik bilgisi tutucudur: verdiğiniz değerleri AES-256-GCM ile şifreler, *yerel* bir askpass betiği yazabilir ve `dispose()` çağrısında tamponlarını sıfırlar. Yukarıda açıklanan `'secure'` SSH sudo yöntemi için uzak askpass betiğini oluşturan şey bu **değildir** — o yöntem betiğini doğrudan uzak ana bilgisayarda kabuk heredoc'u aracılığıyla oluşturur. `sudo.secureHandler` ileriye dönük uyumluluk için bir `SecurePasswordHandler` örneği kabul eder, ancak bir tane sağlamanın şu anda SSH sudo davranışı üzerinde hiçbir etkisi yoktur.

Gerçek, çalışan API'si:

```typescript
import { SecurePasswordHandler } from '@xec-sh/core';

const handler = new SecurePasswordHandler();
handler.storePassword('id', 'secret');
const value = handler.retrievePassword('id'); // 'secret'
await handler.cleanup(); // wipes memory and any local temp files it created
```

Ayrıca kullanılabilir: günlüklemeden önce bir dizeden parolayı temizlemek için statik `SecurePasswordHandler.maskPassword(command, password)` yöntemi ve statik `generatePassword(length?)` / `validatePassword(password)` yardımcıları. `getPassword(service)`, `promptPassword()` veya anahtarlık (keychain) entegrasyonu yoktur — etkileşimli bir oturumdan okumaz veya istemde bulunmaz.

## Güvenlik Değerlendirmeleri {#security-considerations}

1. Süreç listesi maruziyeti: `'stdin'`/`'echo'`, yönlendirme (pipe) sırasında uzak süreç tablosunu okuyabilen her şeye parolayı kısa süreliğine maruz bırakır; `'secure'` bırakmaz.
2. Kabuk geçmişi: bu yöntemlerin hiçbiri parolayı uzak kabuğun geçmiş dosyasına yazmaz; çünkü komut argümanı olarak yazılmak yerine pipe ile aktarılır veya bir betikten okunur.
3. Temizlik: `'secure'`, sarmalanan komut başarısız olduğunda bile geçici betiğini koşulsuz olarak kaldırır.
4. Tamamen otomatik senaryolar için herhangi bir sudo parolası geçirmek yerine SSH anahtarları ile birlikte `NOPASSWD` sudoers girdilerini tercih edin.

## Sorun Giderme {#troubleshooting}

- **"sudo: no askpass program specified"** — uzak hesabın özel geçici askpass betiğini oluşturabildiğini ve yürütebildiğini doğrulayın.
- **Komut başarılı olmuş gibi görünüyor ama hiçbir şey yapmadı** — komutun kendisinin `sudo` ile başlamadığından emin olun; zaten `sudo` ön ekine sahip bir komutu sarmalamak `sudo sh -c 'sudo …'` komutunu çalıştırır, bu genellikle yine çalışır ancak amaçlanan şey değildir ve parola istemi yolunu ikiye katlar.
- **`ssh` üzerinden etkileşimli çalışıyor ancak Xec üzerinden başarısız oluyor** — buradaki sudo komutları etkileşimli olmayan bir yürütme kanalı üzerinden çalışır; bir TTY'ye (etkileşimli parola istemi, bunu gerektiren `sudo` politikaları) dayanan her şey düz bir parola değil, `passwordMethod: 'secure'` veya bir `NOPASSWD` girdisi gerektirir.

## Ayrıca Bakınız {#see-also}

- [SSH Genel Bakış](./overview.md) - bağlam içinde `sudo` alanı
- [Kimlik Doğrulama](./authentication.md) - bağlantı düzeyinde kimlik bilgileri (sudo parolasından farklı bir konu)
- [Bağlantı Yapılandırması](./connection-config.md) - `configure()` üzerinden bağdaştırıcı çapında yapılandırma
