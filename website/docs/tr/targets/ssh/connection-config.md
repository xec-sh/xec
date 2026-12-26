---
sidebar_position: 3
title: "SSH Bağlantı Yapılandırması"
description: "Bağlantı havuzlama, zaman aşımları ve bağdaştırıcı genelinde SSH yapılandırması"
slug: "/tr/docs/targets/ssh/connection-config"
locale: "tr"
canonicalId: "targets/ssh/connection-config"
canonicalSha256: "b7b5df76bd0e91da"
---

# SSH Bağlantı Yapılandırması {#ssh-connection-configuration}

## Genel Bakış {#overview}

İki farklı yapılandırma düzeyi vardır. Komut bazlı seçenekler (`host`, `username`, `privateKey`, `hostKeyChecking`, ...) [Kimlik Doğrulama](./authentication.md) sayfasında ele alınmıştır ve her `$.ssh({...})` çağrısında yer alır. Bu sayfa ise diğer düzeyi kapsar: işlemin yaptığı her SSH bağlantısı için geçerli olan ve çağrı başına değil bir kez yapılandırılan bağdaştırıcı genelindeki ayarlar — bağlantı havuzu boyutlandırması, SFTP eşzamanlılığı, `sudo` varsayılanları.

## Bağlantı Havuzlama {#connection-pooling}

Havuzlama varsayılan olarak açıktır. Aynı `$.ssh(...)` bağlamı üzerinden aynı sunucuya yapılan çağrılar tek bir temel bağlantıyı yeniden kullanır:

```typescript
const web = $.ssh('deploy@web-1');
await web`uptime`;   // opens a connection
await web`df -h`;    // reuses it
```

Bağlantılar kullanıcı adına, sunucuya, porta **ve** kimlik bilgilerinin bir parmak izine (anahtar/parola cümlesi/parola, özetlenmiş — asla açık metin olarak saklanmaz veya günlüğe yazılmaz) göre havuzlanır. Aynı `user@host` için farklı kimlik bilgilerine sahip iki çağrı, sessizce birini paylaşmak yerine ayrı bağlantılar alır.

### Havuz Varsayılanları {#pool-defaults}

| Ayar | Varsayılan | Anlamı |
|---|---|---|
| `enabled` | `true` | Havuzlama açık/kapalı |
| `maxConnections` | `10` | Bağdaştırıcı örneği başına üst sınır |
| `idleTimeout` | `300000` (5 dk) | Boşta kalan bağlantılar bu süreden sonra kapatılır |
| `maxLifetime` | `3600000` (1 saat) | Boşta kalan bağlantılar bu süreden sonra geri dönüşüm için uygun hale gelir; etkin kiralamalar korunur |
| `keepAlive` | `true` | Belirli aralıklarla canlı tutma (keep-alive) sinyali gönderir |
| `keepAliveInterval` | `30000` (30 sn) | Gönderim sıklığı |
| `autoReconnect` | `true` | Kontrol sırasında ölü bulunan havuzlanmış bir bağlantıyı yeniden bağlar |
| `maxReconnectAttempts` | `3` | Vazgeçip yeni bir bağlantı açmadan önceki deneme sayısı |
| `reconnectDelay` | `1000` | Yeniden bağlanma denemeleri arasındaki temel gecikme (deneme sayısıyla çarpılır) |

Canlı tutma (keep-alive) SSH aktarım isteklerini kullanır. Uzak sunucuda kabuk komutları çalıştırmaz.

### Bağdaştırıcı Genelinde Yapılandırma Uygulama {#applying-adapter-wide-configuration}

`.xec/config.yaml` içinde hedef bazlı havuz yapılandırması yoktur — CLI'nın hedef çözümleyicisi (`apps/xec/src/utils/command-base.ts`) yapılandırılmış bir hedeften `$.ssh(...)` içine yalnızca `host`, `username`, `port`, `privateKey`, `password`, `passphrase`, `hostKeyChecking`, `knownHostsPath` ve `env` alanlarını iletir. Havuz, SFTP ve `sudo` ayarları kod içinde, tüm işlem için bir kez yapılandırılır:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 20,
        idleTimeout: 600_000,
      },
      sftp: { enabled: true, concurrency: 10 },
      hostKeyChecking: 'strict',
      sudo: { enabled: false, method: 'stdin' },
    },
  },
});
```

`configure()` varsayılan `$` örneğini değiştirir, bu nedenle herhangi bir `$.ssh(...)` kullanımından önce başlangıçta bir kez çağırın. Aynı işlemde birden fazla bağımsız yapılandırma için, bunun yerine bağdaştırıcıları doğrudan oluşturun ve kaydedin:

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const highTraffic = new SSHAdapter({
  connectionPool: { enabled: true, maxConnections: 50, idleTimeout: 600_000 },
});
$.registerAdapter('ssh', highTraffic);
```

### Havuz Davranışı {#pool-behavior}

1. Havuzdan alınan (checked-out) bir bağlantı `.isConnected()` ile test edilir; ölü ise ve `autoReconnect` açıksa, bağdaştırıcı yeni bir tane açmaya başvurmadan önce bağlantıyı yeniden dener (en fazla `maxReconnectAttempts` kez, her denemede gecikme artarak).
2. Komut gönderilmeden önceki bir bağlantı hatası yeniden denenebilir. Bir komut sunucuya ulaşmış olabileceğinde, çağıranın yeniden denemeden önce etkileri uzlaştırabilmesi için kesintiye uğrayan bir yanıt çağıran tarafa raporlanır.
3. Her 60 saniyede bir arka plan taraması çalışır; `idleTimeout` süresini aşan, `maxLifetime` süresinden eski veya ölü bulunan bağlantıları kapatır — devam eden bir komuta sahip bağlantılar asla kullanım ortasında çıkarılmaz.
4. Yeni bir bağlantıya ihtiyaç duyulduğunda havuz `maxConnections` sınırındaysa, yer açmak için en az yakın zamanda kullanılan boşta bağlantı çıkarılır.

### Metrikler {#metrics}

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const adapter = new SSHAdapter({ connectionPool: { enabled: true } });
$.registerAdapter('ssh', adapter);

await $.ssh('deploy@web-1')`uptime`;

const metrics = adapter.getConnectionPoolMetrics();
// { activeConnections, idleConnections, totalConnections, connectionsCreated,
//   connectionsDestroyed, connectionsFailed, reuseCount, averageIdleTime,
//   averageUseCount, lastCleanup }
```

## Zaman Aşımları {#timeouts}

İki bağımsız zaman aşımı vardır:

- **Komut çalıştırma zaman aşımı** — tek bir komutun sonlandırılmadan önce ne kadar süre çalışabileceği. SSH bağlamında `.timeout(ms)` ile çağrı bazında veya `configure({ defaultTimeout: 30_000 })` aracılığıyla genel olarak ayarlanır (30 sn yerleşik varsayılandır, SSH'ye özgü değil her bağdaştırıcı tarafından paylaşılır).

  ```typescript
  await $.ssh('deploy@web-1').timeout(300_000)`long-running-backup.sh`;
  ```

- **Bağlantı/el sıkışma zaman aşımı** — TCP+SSH el sıkışmasının kurulmasının ne kadar sürebileceği. SSH hedefinde `readyTimeout` ayarlayın veya paylaşılan bir varsayılan için bağdaştırıcıda `defaultConnectOptions` kullanın.

  ```typescript
  import { SSHAdapter } from '@xec-sh/core';

  const adapter = new SSHAdapter({ defaultConnectOptions: { readyTimeout: 30_000 } });
  $.registerAdapter('ssh', adapter);
  ```

Zaman aşımına uğrayan bir komut, bağlantıyı yeniden kullanım için havuza geri döndürmek yerine havuzdan çıkarır (çağıranın artık sahip olmadığı bir kanalda yazma ortasında olabilir).

## SFTP Eşzamanlılığı {#sftp-concurrency}

Dosya aktarımı (`uploadFile`, `downloadFile`, `uploadDirectory`), devre dışı bırakılabilen veya ayarlanabilen SFTP kullanır:

```typescript
import { SSHAdapter } from '@xec-sh/core';

const adapter = new SSHAdapter({ sftp: { enabled: true, concurrency: 5 } }); // 5 is the default
$.registerAdapter('ssh', adapter);
```

`sftp.enabled: false` ile `uploadFile`/`downloadFile`/`uploadDirectory` bağlanmak yerine bir `AdapterError` fırlatır.

## Sorun Giderme {#troubleshooting}

| Belirti | Olası neden | Değiştirilecek ayar |
|---|---|---|
| Bağlantı asılı kalıyor, ardından zaman aşımına uğruyor | Güvenlik duvarı veya yanlış port | `defaultConnectOptions.readyTimeout`, portu doğrulayın |
| `HOST KEY VERIFICATION FAILED` | Sunucu yeniden oluşturuldu veya bir şey bağlantıyı yakalıyor | Güvenilir bir kanal üzerinden yeni parmak izini doğrulayın, ardından sabitlenmiş anahtarı değiştirin |
| Havuz tükendi / komutlar kuyruğa giriyor | `maxConnections` dağıtım (fan-out) için çok düşük | `connectionPool.maxConnections` değerini artırın |
| Her komut yeni bir bağlantı açıyor | Havuzlama devre dışı, farklı bağlantı ayarları veya sağlıksız bir bağlantı | Havuz ayarlarını inceleyin ve kimlik doğrulama ile uç nokta seçeneklerini kararlı tutun |

## İlgili Belgelendirme {#related-documentation}

- [SSH Genel Bakış](./overview.md) - temeller ve komut çalıştırma
- [Kimlik Doğrulama](./authentication.md) - komut bazlı bağlantı ve kimlik doğrulama seçenekleri
- [Tünelleme](./tunneling.md) - havuzlanmış bir bağlantı üzerinden port yönlendirme
- [Toplu İşlemler](./batch-operations.md) - aynı anda birçok sunucuda çalıştırma
