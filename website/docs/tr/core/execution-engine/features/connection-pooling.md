---
title: "Bağlantı Havuzlama"
description: "Sınırlı SSH bağlantısı yeniden kullanımı, eşzamanlı kiralamalar ve kurtarma"
slug: "/tr/docs/core/execution-engine/features/connection-pooling"
locale: "tr"
canonicalId: "core/execution-engine/features/connection-pooling"
canonicalSha256: "1aab4f03ead03eef"
---

# Bağlantı Havuzlama {#connection-pooling}

SSH kimlik doğrulaması maliyetlidir. Her işlemin iptalini ve yaşam süresini ayrı tutarken, aynı kimlik bilgilerini ve güven politikasını paylaşan komutlar için kimliği doğrulanmış bir bağlantıyı yeniden kullanın.

> Aşağıdaki sahiplik ve katı güven sözleşmeleri yakında çıkacak olan 0.13 uygulamasını açıklamaktadır. Yayınlanan 0.12 sürümü, bağımsız `@xec-sh/ssh` paketini sağlamaz veya havuzdan her ödünç alma öncesinde `known_hosts` dosyasını yeniden kontrol etmez.

## Genel Bakış {#overview}

`@xec-sh/ssh` bağlantılara, sınırlı kabule (bounded admission), kiralamalara (lease) ve tünel dinleyicilerine sahiptir. Core'un SSH bağdaştırıcısı, komut çalıştırma ve dosya aktarımları için bu havuzu kullanır. Kabuk tırnaklamasından, sudo'dan ve çalıştırma sonuçlarından sorumludur; ikinci bir havuz tutmaz.

Bir havuz tek bir bağdaştırıcıya aittir. Aynı motor üzerinde başka bir hedef bağlamı oluşturmak düşük maliyetlidir ve bu havuzu yeniden kullanabilir. Farklı motorlar bağlantıları paylaşmaz.

## SSH Bağlantı Havuzlama {#ssh-connection-pooling}

### Temel Kullanım {#basic-usage}

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $ } from '@xec-sh/core';

const remote = $.ssh({
  host: 'server.example.com',
  username: 'deploy',
  privateKeyPath: join(homedir(), '.ssh', 'id_ed25519'),
  hostKeyChecking: 'strict',
});

try {
  await remote`uptime`;
  await remote`df -h`;
} finally {
  await $.dispose();
}
```

Önce seçilen `known_hosts` dosyasında sunucunun doğrulanmış anahtarına güvenin. Bir hedef mutlaka bir kimlik doğrulama yöntemi bildirmelidir; bağlam oluşturmak kimlik doğrulaması yapmaz.

### Havuz Yapılandırması {#pool-configuration}

Bağlantı sahipliğini her bir hedef yerine bağdaştırıcı üzerinde yapılandırın:

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 10,
        idleTimeout: 300_000,
        maxLifetime: 3_600_000,
        keepAlive: true,
        keepAliveInterval: 30_000,
        autoReconnect: true,
        maxReconnectAttempts: 3,
        reconnectDelay: 1_000,
      },
    },
  },
}));

try {
  // Use run.ssh(...) for this operation's remote work.
} finally {
  await run.dispose();
}
```

Bunlar varsayılan değerlerdir. Süreler milisaniye cinsindendir. `maxConnections` pozitif bir tamsayı olmalıdır ve bekleyen el sıkışmalarını (handshake), etkin bağlantıları ve boşta kalan bağlantıları içerir. Kapasite dolduğunda havuz boşta kalan bir bağlantıyı sonlandırabilir; yalnızca etkin bağlantılar kalmışsa kabulü `ENOBUFS` ile reddeder. Yer açmak için etkin bir komutu sonlandırmaz veya kapasite için sınırsız bir bekleme kuyruğu tutmaz.

`idleTimeout: 0` boşta kalma nedeniyle çıkarma işlemini devre dışı bırakır. `maxLifetime: 0` yaşa bağlı döndürmeyi (rotation) devre dışı bırakır. Periyodik temizlik her dakika çalışır ve etkin bir kiralamayı asla sonlandırmaz. Süresi dolan bir bağlantı, son kiralaması serbest bırakıldığında kapanır. `enabled: false` her işlem için ayrı bir bağlantı oluşturur ve serbest bırakıldığında kapatır; kapasite sınırı yine geçerlidir.

### Havuz Metrikleri {#pool-metrics}

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const adapter = $.getAdapter('ssh') as SSHAdapter;
const metrics = adapter.getConnectionPoolMetrics();
console.log(metrics.activeConnections, metrics.idleConnections, metrics.reuseCount);
```

`activeConnections`, komut sayısını değil bir veya daha fazla kiralamaya sahip bağlantıları sayar. `totalConnections` kurulmuş havuz girdilerini sayar; bekleyen el sıkışmaları kapasite tüketir ancak henüz kurulmuş girdi değildir. Anlık görüntü ayrıca `connectionsCreated`, `connectionsDestroyed`, `connectionsFailed`, `averageIdleTime`, `averageUseCount` ve `lastCleanup` alanlarını içerir.

Tüm kaynakları kapatmak için sahip olan motoru elden çıkarın (`dispose`). Bir hedef bağlamının ayrı bir `disconnect`, `warmPool` veya `drainPool` işlemi yoktur.

## Bağlantı Yaşam Döngüsü Olayları {#connection-lifecycle-events}

```typescript
import { $ } from '@xec-sh/core';

$.on('ssh:connect', ({ host, port }) => console.log('connected', host, port));
$.on('ssh:disconnect', ({ host, reason }) => console.log('disconnected', host, reason));
$.on('ssh:reconnect', ({ host, attempts }) => console.log('retrying handshake', host, attempts));
$.on('ssh:pool-metrics', ({ metrics }) => console.log(metrics));
$.on('ssh:pool-cleanup', ({ cleaned, remaining }) => console.log('cleanup', cleaned, remaining));
```

Yeniden bağlanma olayı bir sonraki el sıkışma denemesini duyurur; başarılı bir bağlantı alındısı değildir. Gözlemcileri (observer) hata fırlatmayacak şekilde tutun. Kabul gözlemcisindeki bir hata bu kabulü serbest bırakır ve `SSH_OBSERVER_ERROR` bildirir. Arka plan gözlem hataları, ilgisiz etkin işleri kesintiye uğratmadan elden çıkarma sırasında bildirilir.

### Sağlık Kontrolleri {#health-checks}

Protokol canlı tutma (keepalive) paketleri kopmuş aktarımları algılar. Canlı bir bağlantıyı yeniden kullanmadan önce istemci, kayıtlı ana bilgisayar anahtarını geçerli `known_hosts`, açık sabitleme (pin) veya doğrulayıcı ile karşılaştırır. İptal edilmiş veya reddedilmiş bir anahtar, yeniden bağlanmadan kabulü durdurur ve mevcut kiralamalar bittikten sonra bağlantıyı sonlandırır. Etkin uzak işler, daha sonraki bir güven dosyası düzenlemesiyle sessizce kesintiye uğratılmaz.

## Çoklu Ana Bilgisayar Havuzlama {#multi-host-pooling}

Kimlik, etkin bağlantı yapılandırmasını kapsar: ana bilgisayar, bağlantı noktası, hesap, kimlik doğrulama materyali, aracı (agent) kimliği, algoritmalar ve doğrulama politikası. Kimlik bilgileri dahili anahtarda özetlenir (hash) ve metriklerde açığa çıkarılmaz. Farklı parolalar, anahtar baytları veya güven politikaları aynı bağlantıyı paylaşamaz. Özel anahtar dosyası her edinimde boyut sınırıyla okunur; hem kimlik hem de kimlik doğrulama için tam olarak o baytlar kullanılır, bu nedenle dosyayı döndürmek bağlantı kimliğini değiştirir. İptal sinyalleri kimliğe değil işleme aittir.

Tek bir hedefe yönelik eşzamanlılık, o hedefin bağlantısını bağımsız kiralamalar aracılığıyla paylaşır. İlgisiz hedefler, havuzun kapasitesine kadar bağımsız olarak bağlantı edinir.

## Performans Optimizasyonu {#performance-optimization}

### Bağlantı Yeniden Kullanım Kalıpları {#connection-reuse-patterns}

İlişkili bir işlem dizisi için bir motoru canlı tutun. Her komut için motoru yeniden oluşturmak kimlik doğrulama maliyetinden sağlanan tasarrufu ortadan kaldırır. Tersine, motoru güvenilir bir `finally` temizliği ile bir sahibin kapsamına alın; bir işin çalışması bittikten sonra genel (global) soketleri açık bırakmayın.

Kapasiteyi yalnızca komut sayısına göre değil, eşzamanlı ayrı bağlantı kimliklerinin sayısına göre seçin. Tek bir SSH bağlantısı birden fazla komut kanalı taşıyabilir. SSH sunucusu kanal sınırları yine de geçerlidir.

## Bağlantı Çoklama {#connection-multiplexing}

SSH kanalları, komutları ve aktarımları havuzlanmış bağlantılar üzerinden çoklar. Bu işlem OpenSSH `ControlMaster` soketlerini kullanmaz. Eski `multiplexing` yapılandırmasının çalışma zamanı uygulaması yoktu; 0.13 sürümü bunu kaldırır ve sağlanan değerleri reddeder. Gerçek bağlantı yeniden kullanımı için `connectionPool` yapılandırmasını kullanın.

## Hata Yönetimi {#error-handling}

`autoReconnect`, yalnızca herhangi bir komut gönderilmeden önce yetkili bir `ECONNRESET` veya `EPIPE` ile başarısız olan bir el sıkışmasını yeniden dener. `maxReconnectAttempts` ek deneme sayısıdır; `3` değeri en fazla dört el sıkışmaya izin verir. İptal, kimlik doğrulama reddi ve ana bilgisayar anahtarı reddi asla yeniden denenmez.

Havuz, gönderilmiş bir komutu asla yeniden oynatmaz. Bir alındının (acknowledgement) kaybedilmesi, çalışan bir komutun iptal edilmesi veya son süresine ulaşması uzak sonucu bilinmez bırakabilir. Core `ExecutionOutcomeUnknownError` bildirir; `.nothrow()` bu belirsizliği tamamlanmış bir komut sonucuna dönüştürmez. Başka bir deneme düşünmeden önce uzak etkileri uzlaştırın (reconcile). Bkz. [SSH güvenilirliği](/tr/docs/targets/ssh/reliability).

## En İyi Uygulamalar {#best-practices}

### Yapılması Gerekenler ✅ {#dos-}

- Kimlik doğrulamayı ve doğrulanmış güveni açıkça bildirin.
- İlişkili işlemler için tek bir sahip motoru yeniden kullanın ve elden çıkarılmasını `await` ile bekleyin.
- Kapasiteyi ayrı eşzamanlı kimlikler ve uzun ömürlü tüneller için boyutlandırın.
- Kaynak baskısını hatadan ayırt etmek için metrikleri ve gerçek sonuçları kullanın.

### Yapılmaması Gerekenler ❌ {#donts-}

- Zaman aşımını veya kaybolan yanıtı, uzak bir değişikliğin başarısız olduğunun kanıtı olarak görmeyin.
- Havuzlanmış bir bağlantıyı yeniden kullanılabilir hale getirmek için ana bilgisayar doğrulamasını devre dışı bırakmayın.
- Sızdırılmış kiralamaları veya kapatılmamış tünel tanıtıcılarını gizlemek için kapasiteyi artırmayın.
- Sahip olan motor temizliği bitirmeden işlemden çıkmayın.

## Uygulama Ayrıntıları {#implementation-details}

- `packages/ssh/src/connection-pool.ts`: kabul, kiralamalar, sonlandırma ve tüneller.
- `packages/ssh/src/connection-identity.ts`: etkin kimlik doğrulama/güven kimliği.
- `packages/ssh/src/connection-pool-metrics.ts`: havuz anlık görüntüleri.
- `packages/core/src/adapters/ssh/index.ts`: komut ve sonuç uyarlaması.

## Ayrıca Bakınız {#see-also}

- [SSH Bağdaştırıcısı](/tr/docs/core/execution-engine/adapters/ssh-adapter)
- [Bağlantı Yeniden Kullanımı](/tr/docs/core/execution-engine/performance/connection-reuse)
- [SSH Tünelleme](/tr/docs/targets/ssh/tunneling)
- [Hata Yönetimi](/tr/docs/core/execution-engine/features/error-handling)
