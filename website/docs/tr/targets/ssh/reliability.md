---
sidebar_position: 8
title: "SSH güvenilirliği ve sahipliği"
description: "Xec bağlantı ilkesine, sınırlı işlemlere ve kesin hata raporlamasına sahiptir."
slug: "/tr/docs/targets/ssh/reliability"
locale: "tr"
canonicalId: "targets/ssh/reliability"
canonicalSha256: "bc489996c07a4235"
---

# SSH güvenilirliği ve sahipliği {#ssh-reliability-and-ownership}

Hedef odaklı işlemler için `@xec-sh/core` ve bir uygulama etkileşimli kanallara veya tam SFTP istemcisine ihtiyaç duyduğunda `@xec-sh/ssh` kullanın. Genel türler, kimlik doğrulama bağdaştırıcıları ve işlem yaşam döngüleri Xec'e aittir. Uygulamalar sahip olunan SSH paketini ve sözleşmelerini içe aktarır; özel protokolü ssh2'den türetilmiştir. Sistem SSH yürütülebilir dosyası veya ayrı aktarım türleri gerekmez. Bu sayfa yayımlanan 0.13.0 API'sini açıklamaktadır.

## Komutlar ve belirsiz sonuçlar {#commands-and-uncertain-outcomes}

Başarılı bir komut, bir çıkış durumu veya sinyal ve tamamlanmış kanal teslimatı gerektirir. Her ikisi de olmadan kapanan bir kanal `EXECUTION_OUTCOME_UNKNOWN`, `kind: 'outcome-unknown'` ve `recoverable: false` ile başarısız olur. Aynısı, komut gönderildikten sonra bağlantı veya onay kaybolduğunda da geçerlidir. Ne bağdaştırıcı ne de `.retry()` bu işlemi yeniden oynatır. Bu, yalnızca yanıtı kaybolduğu için bir dağıtımın veya veritabanı değişikliğinin iki kez yürütülmesini önler.

Bağlantı kurma, gönderimden önce yeniden denenebilir. Açık bir kanal açma reddi, komut henüz başlamadığı için sınırlı bir bütçe dahilinde yeniden denenebilir. Yürütme başlamış olabileceğinde, kurtarma işlemi etkilerini incelemeyi veya uygulama düzeyinde bir işlem kimliği ve kalıcı alındı belgesi kullanmayı gerektirir.

`SSHClient.exec` varsayılan olarak tutulan çıktıyı akış başına 10 MiB ile sınırlar. `maxBuffer` yapılandırın veya akış tüketicileriyle `collectStdout: false` / `collectStderr: false` kullanın. UTF-8 çıktısı paket birleştirmeden sonra çözülür; `Buffer` girdisi baytlarını korur. `AbortSignal` hem kuyruktaki hem de çalışan işi iptal eder. Uzak bir işlemin veya alt işlemlerinin sonlandığını garanti etmez.

## Yönetilen dosya aktarımları {#managed-file-transfers}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'storage.example.com', username: 'deploy', hostKeyChecking: 'strict' });
const controller = new AbortController();
await remote.downloadDirectory('/srv/assets', './assets', {
  signal: controller.signal,
  timeoutMs: 15_000,
  operationTimeoutMs: 30_000,
  maxPendingRequests: 64,
  concurrency: 4,
  validate: path => !path.endsWith('.tmp'),
});
```

Aynı istek seçenekleri `uploadFile`, `downloadFile` ve `uploadDirectory` için de geçerlidir. `timeoutMs` alt sistem açılışını sınırlar; `operationTimeoutMs` istek hareketsizliğini ölçer. Aktarım ilerlemesi hareketsizlik son teslim tarihini yeniler. İptal veya durmuş bir istek, ilgisiz SSH kanallarını kapatmadan o SFTP alt sistemini kapatır ve bekleyen tüm işlemlerini sonlandırır. Akışlar tüketici geri basıncına (backpressure) saygı duyar; açılmış boşta bir yazıcı, yalnızca çağıran daha fazla veri sağlamadığı için zaman aşımına uğramaz.

Varsayılanlar alt sistem açmak için 15 saniye, istek ilerlemesi olmadan 30 saniye ve alt sistem başına 256 bekleyen istek/akıştır. Bir dosya işlemi, temizlenene kadar havuzlanmış bağlantıyı elinde tutar; boşta havuz tahliyesi onu kesintiye uğratamaz. Başarısız bir toplu iş yeni iş göndermeyi durdurur ve alt sistemini serbest bırakmadan önce halihazırda gönderilmiş işleri boşaltır. Üst düzey dizin aktarımları, kısmi bir kopyayı sessizce başarılı saymak yerine eksik aktarımlarda reddeder.

Kesintiye uğramış yazmalar bilinmeyen bir sonuç bildirir: hedefte baytlar halihazırda mevcut olabilir. Aktarımlar atomik değiştirmeler, anlık görüntüler, devam ettirilebilir işlemler veya otomatik sunucular arası çoğaltma değildir. Yeniden denemeden önce uygulamanın ilkesine göre kısmi hedefleri doğrulayın veya kaldırın. Gizli dosyalar ve boş dizinler dahildir; sembolik bağlantılar ve özel dosyalar kopyalanmaz. Yol ayırıcıları içeren indirilen dizin adları reddedilir. Çağıran yine de güvenilir bir yerel hedef seçmelidir: bu yardımcılar bir dosya sistemi korumalı alanı (sandbox) değildir ve eşzamanlı olarak değiştirilen bir yerel dizini sembolik bağlantı değişiminden korumaz.

## Bağlantılar ve ters dinleyiciler {#connections-and-reverse-listeners}

`connectionPool.maxConnections` hazır bağlantıları **ve devam eden el sıkışmaları** sınırlar (varsayılan 10). Komutlar, aktarımlar ve yerel tüneller bağlantı çıkarılmadan önce bir kiralama alır. Kapasite dolduğunda Xec boşta bir bağlantıyı değiştirebilir; tüm yuvalar meşgulse yeni işlem `ENOBUFS` ile başarısız olur. İşi iptal edin veya bitirin ya da bütçeyi açıkça artırın. Yeniden kullanımı devre dışı bırakmak yine de bağlantıları izler, bütçeyi uygular ve son işlemlerinden sonra onları kapatır. `dispose()` sonlandırıcıdır ve bekleyen el sıkışmaları iptal eder; yeni bir yaşam döngüsü için yeni bir bağdaştırıcı oluşturun.

Havuz tanılamaları, etkin kiralamaları olan bağlantıları etkin ve kiralanmamış bağlantıları boşta olarak sayar. SSH protokolü canlı tutma (keepalive) sinyalleri, hedefte komut çalıştırmadan canlılığı denetler. Süresi dolan boşta bağlantılar ve hedef başına kilitleme durumları geri kazanılır; temizleme, etkin bir kilit kuyruğunu ayıramaz.

Bir ters tünel, diğer işlemlerle aynı hedefi, kimlik bilgilerini, ana bilgisayar doğrulamasını ve bağlantı bütçesini kullanarak **özel bir bağlantıya** sahip olur. Bu, belirsiz genel SSH isteklerini komutlardan ve aktarımlardan izole eder. `reverseTunnel({ remotePort: 0, localPort: 3000, timeoutMs: 15_000, signal })` sunucu onaylı bir bağlantı noktası bekler. `timeoutMs` kimlik doğrulamadan sonra ayırma onayını sınırlar; bağlantının `readyTimeout` değeri kimlik doğrulamayı sınırlar. İptal, halihazırda döndürülmüş bir tünele değil, bağlantı kurma ve ayırmaya uygulanır; bu tüneli açıkça kapatın.

`SSHClient.forwardIn(address, port, onConnection, request)` ve `forwardInStreamLocal(path, onConnection, request)` aynı 15 saniyelik varsayılan onay son teslim tarihini kullanır. Açık bir sunucu reddi, düşük düzey bağlantıyı yeniden kullanılabilir bırakır. Gönderimden sonraki bir zaman aşımı, bağlantı kesilmesi veya iptal, `SSH_OUTCOME_UNKNOWN` (Core tarafından `EXECUTION_OUTCOME_UNKNOWN` olarak eşlenir) bildirir ve bu bağlantıyı geçersiz kılar; çünkü dinleyici uzaktan halihazırda mevcut olabilir ve SSH genel yanıtlarının istek kimlikleri yoktur. Geç gelen bir yanıt dinleyiciyi canlandıramaz. Bir istemciyi paylaşan düşük düzey çağıranlar bu bağlantı çapındaki hatayı hesaba katmalıdır; ters dinleyiciler için özel bir istemci kullanın.

Başarılı bir `close()`, bağlamayı kaldırma onayını bekler. Bağlamayı kaldırma reddedilirse veya zaman aşımına uğrarsa tutamaç sahip olunmaya devam eder ve kapatma yeniden denenebilir. `closed` aktarım kaybolduğunda da çözümlenir; bu, bir ağ bölünmesi sırasında acil uzaktan temizlemenin kanıtını değil, **yerel sahipliği** serbest bırakır. Bilinmeyen bir sonuca sahip bir ayırmayı körü körüne tekrarlamayın.

## Etkileşimli ve gelişmiş istemciler {#interactive-and-advanced-clients}

```typescript
import { SSHClient, type SFTPClient, type SSHChannel } from '@xec-sh/ssh';

const ssh = await new SSHClient().connect({
  host: 'storage.example.com', username: 'deploy',
  agent: process.env['SSH_AUTH_SOCK'], hostKeyChecking: 'strict',
});
try {
  ssh.connection?.once('close', () => console.error('SSH connection closed'));
  await ssh.withSFTP(async (sftp: SFTPClient) => {
    await new Promise<void>((resolve, reject) => sftp.stat('/srv/assets', error => error ? reject(error) : resolve()));
  }, { operationTimeoutMs: 10_000 });
  await ssh.withShell(async (channel: SSHChannel) => {
    channel.setWindow(40, 120, 0, 0);
    await new Promise<void>((resolve, reject) => {
      channel.once('close', () => resolve()); channel.once('error', reject);
      channel.end('exit\n');
    });
  }, { term: 'xterm-256color' });
} finally { ssh.dispose(); }
```

İstemci; kabuk, exec, alt sistem, TCP ve Unix soket yönlendirme, ters yönlendirme, SFTP akışları/tutamaçları/meta verileri/uzantıları, klavye-etkileşimli kimlik doğrulama, ana bilgisayar anahtarı sabitlemeleri ve özel aracılar (agent) sağlar. Donanım destekli veya uygulama kontrollü bir imzalayıcı uygulamak için `SSHAgent` içe aktarın; Xec bunu aktarımına uyarlar. `connection` yalnızca yaşam döngüsü olaylarını sunar. Doğrudan aktarım çağrılarını `requestSubsystem`, `setNoDelay`, `denyNewSessions`, `requestSFTP`, yönlendirme veya komut yöntemleriyle değiştirin. Başka bir ana bilgisayara bağlamadan önce mevcut bir istemciyi elden çıkarın. Doğrudan `SSHAdapter.tunnel` ve `reverseTunnel` çağrıları açık bir hedef argümanı gerektirir; otomatik hedef bağlama için `$.ssh(target).tunnel(...)` kullanın. Önceden bir komut yürütmek artık bir yönlendirme hedefi seçmez.

Eksik bir dosyayı bir bağlantı hatasından ayırt etmek için `stat` kullanın. Uyumluluk `exists` geri çağrısı ayrıca ikinci argümanı olarak isteğe bağlı bir hata sağlar. Yalnızca negatif bir boole değeri bir dosyanın yokluğunu kanıtlayamaz.

## Tek bağlantı sözleşmesi {#one-connection-contract}

`$.ssh(...)`, `SSHAdapter` hedefleri ve `SSHClient.connect(...)`, Xec'in `SSHConnectionConfig` yapılandırmasını paylaşır. Aracı soketleri ve düz `SSHAgent` nesneleri, klavye-etkileşimli işleyiciler, açık ana bilgisayar parmak izleri, algoritmalar ve el sıkışma iptali aktarım kütüphanesi içe aktarmaları gerektirmez. Bağdaştırıcı varsayılanları ortak bir ilke sağlar; tanımlanmış hedef seçenekleri bunu geçersiz kılar.

```typescript
import { $ } from '@xec-sh/core';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const host = $.ssh({
  host: 'build.example.net',
  username: 'builder',
  agent,
  expectedHostFingerprint: 'SHA256:replace-with-an-independently-verified-pin',
  readyTimeout: 10_000,
});
await host`uname -s`;
```

Havuz kimlikleri, aracı/geri çağrı kimliği ve algoritma kısıtlamaları dahil olmak üzere etkin bağlantı ilkesini kapsar. Anahtar dosyaları edinmeden önce okunur, bu nedenle döndürülmüş anahtar baytları önceki bağlantıyı ödünç alamaz. Sağlanan soketler özel kalır. İptal edilmiş bir ödünç alma, mevcut kimliği doğrulanmış bir soketi edinemez. Komut zaman aşımları kanallarını iptal eder; tekrarlanan hatalar, kalan kullanıcıları bittikten sonra bir bağlantıyı emekliye ayırır. Geçerli ana bilgisayar güveni her yeniden kullanımdan önce yeniden doğrulanır; bir aracıyı veya yetkiyi iptal etmek etkin işlemleri geriye dönük olarak durdurmaz. Bu oturumları uygulama ilkesine göre elden çıkarın.

## Sahip olunan aktarım ve sürüm yapıtları {#transport-patches-and-release-artifacts}

Protokol ve düşük düzey yaşam döngüsü @xec-sh/ssh paketine aittir. Core bu pakete devreder; yalnızca kök düzey bağımlılık yamaları, aktarım paketleme ve özel paketleme öncesi kopyalar kaldırılmıştır. Kaynak kökeni, belirli düzeltmeler ve kasıtlı uyumluluk değişiklikleri için [karşılaştırmaya](../../ssh/comparison.md) bakın.

SSH sürüm kapısı, yayınlanmak üzere kabul edilen tam Core ve SSH arşivlerini kurar ve genel API'lerini, katı bildirimlerini ve düşman eş (hostile-peer) davranışlarını denetler. Bir geliştirme kontrolünde (checkout), aynı komut mevcut derlemeleri bir kez paketleyebilir. Sürüm hazırlığı halihazırda paketlenmiş dosyalarını sağlar; kabul aşaması bunları yeniden derlemez veya yeniden paketlemez. Sentetik ağ denetimleri, Docker veya çalışan uygulama kimlik bilgileri olmadan loopback ve harici son teslim tarihleri kullanır.

## Doğrulama ve sınırlar {#verification-and-limits}

Yerel protokol testleri kriptografi, anahtarlar, aracı çerçeveleme, yeniden anahtarlama, kanal kredisi ve SFTP onaylarını dener. Yaşam döngüsü testleri eksik geri çağrıları, iptali, kayıp yanıtları, sınırlı kuyrukları ve dosya sistemi yollarını kapsar. OpenSSH birlikte çalışabilirlik fikstürleri ayrı bir pakettir; kullanılamayan gerekli bir fikstür başarılı bir test değil, bir kurulum hatasıdır.

Bunlar senaryoya özgü denetimlerdir; olası tüm protokol kusurlarının ortadan kaldırıldığı iddiası değildir. Yayınlama ve filo etkinleştirme ayrı kanıt ve yetkilendirme sınırlarına sahiptir.

## Ayrıca bakınız {#see-also}

- [SSH kütüphanesi](../../ssh/overview.md)
- [Güven ve kriptografi](../../ssh/security.md)
- [ssh2 ile karşılaştırma](../../ssh/comparison.md)
