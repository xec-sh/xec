---
sidebar_position: 4
title: "SSH Tünelleme"
description: "Yerel ve ters SSH port yönlendirme"
slug: "/tr/docs/targets/ssh/tunneling"
locale: "tr"
canonicalId: "targets/ssh/tunneling"
canonicalSha256: "5f30f99e6cf32c35"
---

# SSH Tünelleme {#ssh-tunneling}

## Genel Bakış {#overview}

SSH bağlamı iki tünel türü sunar: yerel bir yönlendirme (`ssh -L`) ve ters bir yönlendirme (`ssh -R`); her ikisinin de sahibi `@xec-sh/ssh` paketidir ve yaklaşan 0.13 sürümünde Core bağdaştırıcısı üzerinden sunulur. Dinamik/SOCKS yönlendirmesi ve yerleşik atlama ana makinesi (jump-host) zincirlemesi yoktur — bağdaştırıcının hiçbir yerinde ikisi de bulunmaz.

Örnekler doğru anahtara sahip çalışan bir SSH aracısı (agent) ve `known_hosts` içinde doğrulanmış bir girdi gerektirir; olmayan bir aracı örtük kimlik doğrulaması değildir. Her iki metot da gerektiğinde bağlantılarını kurar. Farklı hedefler eşzamanlı olarak tünel açtığında dahil olmak üzere her iki yönlendirme türü de doğrudan SSH bağlamının hedefine bağlanır; hazırlayıcı bir komut gerekmez.

## Yerel Yönlendirme {#local-forwarding}

Yerel bir portu uzak ana makineden erişilebilir bir hedefe yönlendirir:

```typescript
const tunnel = await $.ssh({ host: 'bastion', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({
  localPort: 5432,           // 0 picks a free port — read back tunnel.localPort
  localHost: '127.0.0.1',    // default; the bind address for the local listener
  remoteHost: 'db.internal', // reachable from bastion, not necessarily from you
  remotePort: 5432,
});

console.log(`listening on localhost:${tunnel.localPort}`);
// connect to localhost:5432 locally — it reaches db.internal:5432 via bastion

await tunnel.close();
```

`tunnel.isOpen` geçerli durumu yansıtır. `tunnel()` çözümlendiğinde tünel zaten dinlemektedir. Eski etkisiz `open()` metodu 0.13 sürümünde kaldırılmıştır; başka bir dinleyici oluşturmak için yeni bir tünel açın.

Aynı ana makine üzerinden birkaç tane dahil olmak üzere birden fazla tünel aynı anda açık olabilir:

```typescript
const [http, db] = await Promise.all([
  $.ssh({ host: 'host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({ localPort: 8080, remoteHost: 'localhost', remotePort: 80 }),
  $.ssh({ host: 'host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({ localPort: 5432, remoteHost: 'localhost', remotePort: 5432 }),
]);
```

## Yaşam süresi ve kurtarma {#lifetime-and-recovery}

Her yerel veya ters tünel, kapanana kadar havuzlanmış SSH bağlantısı üzerinde bir kira (lease) tutar. Boşta kalma ve azami yaş temizliği, tünel açıkken bu bağlantıyı çıkaramaz. `connectionPool.maxLifetime` varsayılan olarak bir saattir; yaş döndürmesini devre dışı bırakmak için `0` olarak ayarlayın. Döndürme, bir bağlantı artık kullanımda olmadığında uygulanır.

`await tunnel.close()` eşgüçlüdür (idempotent). İstemci kabul etmeyi durdurur, bekleyen yönlendirme isteklerini iptal eder ve mevcut yönlendirilmiş soketleri yok eder; yarı açık bir istemcinin kendi FIN paketini göndermesini beklemez. Bir tüneli terk ederken açıkça kapatın. Altta yatan SSH aktarımı başarısız olursa `closed` promise'i de çözümlenir ve `isOpen` false olur:

```typescript
const tunnel = await $.ssh({ host: 'bastion', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({
  localPort: 0, remoteHost: 'db.internal', remotePort: 5432,
});
await tunnel.closed;
// Stop using the old endpoint. Open and authenticate a new connection if needed.
```

Yönlendirilmiş her kanalı açmanın 15 saniyelik bir zaman sınırı vardır. Alt düzey `SSHClient.forwardOut` API'si isteğe bağlı bir `{ timeoutMs, signal }` argümanı kabul eder; iptal, zaman aşımı veya aktarım kapanması isteği reddeder ve iptalden sonra döndürülen herhangi bir kanalı serbest bırakır. Kapanan bir tünel sessizce yeniden oluşturulmaz: çağıranı yeniden bağlanma/geri çekilme (backoff) politikasının sahibidir ve hangi işlemlerin güvenle yeniden denenebileceğine karar verir.

## Ters Yönlendirme {#reverse-forwarding}

Yerel bir hizmeti uzak ana makineden erişilebilir hale getirir:

```typescript
const tunnel = await $.ssh({ host: 'public-host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).reverseTunnel({
  remotePort: 8080,        // 0 asks the server to pick a free port — read tunnel.remotePort
  remoteHost: '127.0.0.1', // default; binds loopback-only on the remote side
  localHost: 'localhost',  // default; where the remote's connections are forwarded to
  localPort: 3000,
});

console.log(`remote :${tunnel.remotePort} now reaches local :3000`);

await tunnel.close();
```

`remoteHost` varsayılan olarak `0.0.0.0` değil `127.0.0.1` olur — siz açıkça daha geniş bağlamadıkça uzak dinleyici yalnızca geri döngüdür (loopback-only). Yerel bir hizmeti tüm uzak ağa açmak varsayılan değil, sizin tercih ettiğiniz bir şeydir.

Ters tüneller SSH bağlamlarının hedefine bağlıdır. Eşzamanlı açıldıklarında bile farklı sunuculardaki aynı uzak portlar ayrı kaynaklar olarak kalır. Önce hiçbir komutun çalışması gerekmez. Bir ters tünel özel bir bağlantı kirasına sahiptir, bu nedenle belirsiz bir genel tahsis başka bir komutun aktarımını geçersiz kılamaz. Tıpkı yerel bir yönlendirme gibi `closed` sunar.

Ters yönlendirme için `close()`, sunucu dinleyicinin kaldırıldığını onayladıktan sonra çözümlenir. Ayrıca yerel köprüleme soketlerini de yok eder. Başarısız bir onay `isOpen` değerini true olarak bırakır ve bağlantı kirasını korur; aynı tutamacı yeniden deneyin. Yanıtsız bir kapatma, sonuç onaylanmadığı için 15 saniye sonra `ETIMEDOUT` ile reddeder. Geç gelen başarılı bir onay yine de `closed` promise'ini tamamlar. SSH aktarımını kaybetmek yerel kaynakları serbest bırakır ve `closed` promise'ini çözümler; bu, yerel tünelin kullanılamaz olduğunun kanıtıdır, bağlantısı kesilmiş bir sunucunun kaybı ne zaman fark ettiğinin kanıtı değildir. Xec asla bir ters dinleyiciyi sessizce yeniden bağlamaz.

Alt düzey TCP ve Unix uzak yönlendirmeleri (`SSHClient.forwardIn` ve `forwardInStreamLocal`) aynı `dispose()`/`closed` sözleşmesini kullanır. Yerel yönlendirme kapanışı yerel dinleyicisinin kapatılmasıyla onaylanır; başarısız bir kapatma benzer şekilde başarılı yeniden denemeye veya aktarım kapanmasına kadar kirayı korur.

## İlgili Belgeler {#related-documentation}

- [SSH Genel Bakış](./overview.md) - temeller ve komut yürütme
- [Bağlantı Yapılandırması](./connection-config.md) - tünellerin üzerinde çalıştığı havuzlanmış bağlantı
- [Kimlik Doğrulama](./authentication.md) - bir tünelin geçtiği ana makineye bağlanma
