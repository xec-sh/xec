---
title: "Bağlantılar ve başarısızlıklar"
description: "Belirsiz işlemleri yeniden oynatmadan SSH bağlantı kiralamalarına, iptale ve uzak sonuçlara sahip olun."
slug: "/tr/docs/ssh/connections"
locale: "tr"
canonicalId: "ssh/connections"
canonicalSha256: "95d4e8940bfb879f"
---

# Bağlantılar ve başarısızlıklar {#connections-and-failures}

Başarılı bir bağlantı kimliği doğrulanmış bir aktarım kurar. Sonraki komutları
işlemsel (transactional) hale getirmez. Bağlantı hatasını, açık uzak hatayı ve
hiç alınmamış bir yanıtı birbirinden ayırın.

## Bağlantı sahipliği {#connection-ownership}

Her `SSHClient` tek bir aktarımın sahibidir. Eşzamanlı `connect` çağrıları ve canlı
bir bağlantının değiştirilmesi reddedilir. İşiniz bittiğinde `dispose()` çağırın; bu,
sınırlı zorunlu temizlikle zarif yerel kapatmayı başlatır. Elden çıkarma (disposal),
uzak bir sürecin durduğunun kanıtı değildir.

Bağımsız işlemlerin kimliği doğrulanmış bağlantıları yeniden kullanması gerektiğinde bir havuz kullanın:

```typescript
import { SSHConnectionPool } from '@xec-sh/ssh';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const pool = new SSHConnectionPool({ maxConnections: 4 });
try {
  const lease = await pool.acquire({
    host: 'build.example.net',
    username: 'builder',
    agent,
    hostKeyChecking: 'strict',
  }, { signal: AbortSignal.timeout(10_000) });
  try {
    const result = await lease.client.exec('uname -s');
    if (result.code !== 0) throw new Error('Remote inspection failed');
    process.stdout.write(result.stdout);
  } catch (error) {
    lease.markFailed();
    throw error;
  } finally {
    lease.release();
  }
} finally {
  await pool.dispose();
}
```

Bir kiralama (lease) eşgüçlü (idempotent) bir `release()` yöntemine sahiptir: iki kez
çağırmak başka bir ödünç alanın sahipliğini serbest bırakamaz. Kapasite kurulmakta olan
bağlantıları da içerir. Emekliye ayırma etkin ödünç alanları bekler; boşta kalma
temizliği onların işini kesmez. Tüm kapasite etkin veya ayrılmış olduğunda ve eşleşen
hiçbir bağlantı yeniden kullanılamadığında `acquire`, `ENOBUFS` ile reddeder; etkin
kiralamaları çıkarmaz veya sınırsız bir küresel kuyrukta beklemez. Açıkça çağrılan
`pool.dispose()` havuzun kalan bağlantılarını ve tünellerini sonlandırır, bu nedenle
elden çıkarmadan önce etkin işlemleri bekleyip birleştirin.

Havuz kimliği; geri çağırma kimliği, algoritmalar ve özel anahtar baytları dahil olmak
üzere kimlik doğrulama ve güven politikasını kapsar. Bu nedenle bir anahtar dosyasını
döndürmek, eski içeriğiyle kimliği doğrulanmış bir bağlantıyı ödünç alamaz. Sağlanan
soketler münhasırdır. Önbelleğe alınmış bir bağlantı tekrar ödünç verilmeden önce
havuz geçerli ana bilgisayar güven politikasını yeniden kontrol eder. Mevcut etkin
işlemler geriye dönük olarak iptal edilmez.

## Zaman sınırları ve iptal {#deadlines-and-cancellation}

| Sınır | Kontrol | Anlam |
| --- | --- | --- |
| Bağlantı ve ana bilgisayar doğrulaması | `readyTimeout`, bağlantı `signal` | Kurulumu ve doğrulayıcı beklemesini sınırlar |
| Kuyruktaki veya çalışan komut | `exec(..., { signal })` | Kabulü veya sahip olunan kanalı iptal eder |
| Komut isteği onayı | `channelOpenTimeoutMs` | Sunucunun isteği kabul etmesini sınırlar |
| Kabuk, alt sistem veya yönlendirme isteği | `timeoutMs`, `signal` | Açılmayı sınırlar ve geç yanıtları güvenle sonuçlandırır |
| SFTP etkinliği | `operationTimeoutMs` | Etkinlik dışı kalmayı sınırlar; ilerleme süreyi yeniler |
| SFTP kabulü | `maxPendingRequests` | Bekleyen istekleri ve akışları sınırlar |

Bir onay zaman sınırı, komut süresi zaman aşımı değildir. İstediğiniz komut zaman
sınırıyla bir `AbortSignal` kullanın. Komut gönderilmeden önce iptal `ABORT_ERR`
bildirir. Gönderimden sonra tamamlanma kanıtının kaybedilmesi `SSHOutcomeUnknownError`
bildirir. Yerel kanalı kapatmak, uzak bir yazma işleminin veya sürecin geri alındığını
kanıtlayamaz.

## Sonuçları açıkça işleyin {#handle-outcomes-explicitly}

```typescript
import { SSHClient, SSHOutcomeUnknownError, SSHOutputLimitError } from '@xec-sh/ssh';

async function inspectHost(ssh: SSHClient): Promise<string> {
  try {
    const result = await ssh.exec('uname -s', {
      signal: AbortSignal.timeout(10_000),
      maxBuffer: 64 * 1024,
    });
    if (result.code !== 0) throw new Error('Remote inspection failed');
    return result.stdout;
  } catch (error) {
    if (error instanceof SSHOutcomeUnknownError || error instanceof SSHOutputLimitError) {
      // Reconcile the operation with its application before deciding to retry.
      console.error('Remote completion is unconfirmed', { code: error.code });
    }
    throw error;
  }
}
```

`SSHError.code` makine tarafından okunabilirdir. `SSHOutcomeUnknownError`,
`outcome: 'unknown'` taşır ve nedenini korur. `SSHOutputLimitError` da bilinmeyen bir
sonuç, akış ve bayt sınırı ile sınırlı kısmi stdout/stderr taşır. Kısmi çıktıyı
uygulama verisi olarak ele alın: gizli bilgiler içerebilir ve kısıtlanmamış
tanılama kayıtlarına ait değildir.

Havuz, bağlantı kurulumu sırasındaki `ECONNRESET` ve `EPIPE` hatalarını yeniden
deneyebilir. Varsayılanı bir saniyelik gecikmeyle üç ek denemedir; bunları yapılandırmak
için `autoReconnect`, `maxReconnectAttempts` ve `reconnectDelay` kullanın. Gönderilmiş
bir komutu hiçbir zaman yeniden oynatmaz. Kimlik doğrulama reddi, ana bilgisayar anahtarı
reddi ve iptal otomatik olarak yeniden denenecek geçici yetki hataları değildir.

## Kaynak sınırları {#resource-limits}

Varsayılan olarak bir istemci sekiz eşzamanlı komut kanalını ve en fazla 256 bekleyen
isteği kabul eder. Bu komut kabul sınırları bu sürümde sabittir; diğer kanal türleri de
sunucunun oturum kapasitesini tüketir. Komut çıktısı saklama varsayılan olarak akış başına
10 MiB'tır. İstek açma zaman sınırı varsayılan olarak 15 saniyedir; SFTP etkinlik dışı
kalma süresi alt sistem başına en fazla 256 bekleyen istek ve akışla varsayılan olarak
30 saniyedir. Büyük çıktılar için saklama devre dışı bırakılmış akış (streaming) kullanın
ve aşağı yönlü geri basıncı (backpressure) koruyun.

Havuz varsayılanları on bağlantı, beş dakika boşta kalma ömrü ve bir saat azami ömürdür.
Bunlar uzak süreç zaman sınırları değil, kabul ve yeniden kullanım politikalarıdır.
Sıfır ömür o belirli süre dolumunu devre dışı bırakır; kapasite sınırlarını devre dışı
bırakmaz.

## Ayrıca bakınız {#see-also}

- [Güven ve kriptografi](./security.md)
- [Kanallar ve dosyalar](./channels-and-files.md)
- [Core hata yönetimi](../core/execution-engine/features/error-handling.md)
- [SSH hedef güvenilirliği](../targets/ssh/reliability.md)
