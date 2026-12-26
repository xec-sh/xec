---
title: "Port Yönlendirme"
description: "Sahip olunan SSH ve Kubernetes yönlendirmeleri aracılığıyla uzak servislere erişin"
slug: "/tr/docs/core/execution-engine/features/port-forwarding"
locale: "tr"
canonicalId: "core/execution-engine/features/port-forwarding"
canonicalSha256: "1cd23a91a5313b68"
---

# Port Yönlendirme {#port-forwarding}

Bir yönlendirme, tek bir uzak servisi yerel bir dinleyici üzerinden erişime
açar. Bir SSH ters yönlendirmesi ise yerel bir servisi SSH sunucusundaki bir
dinleyici üzerinden erişime açar. Tutamacı (handle) tüm işlem boyunca saklayın
ve `finally` bloğunda kapatın.

## Genel Bakış {#overview}

- SSH yerel tünelleri uzak bir konağa ve porta yönlendirir.
- SSH ters tünelleri uzak bir dinleyiciyi yerel bir konağa ve porta yönlendirir.
- Kubernetes yönlendirmeleri kubectl üzerinden belirli bir pod portunu açar.

Çağırıcı döndürülen adresi kullanabiliyorsa işletim sistemi tarafından atanan
portları tercih edin. Yönlendirmeyi kullanan uygulama, servis kimlik
doğrulaması ve hazırlık kontrolünden sorumlu olmaya devam eder.

## SSH Port Yönlendirme {#ssh-port-forwarding}

### Yerel Port Yönlendirme {#local-port-forwarding}

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.tunnel({
  localHost: '127.0.0.1',
  remoteHost: 'api.internal',
  remotePort: 8080,
});
try {
  const response = await fetch(`http://127.0.0.1:${tunnel.localPort}/health`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await tunnel.close();
  await dispose();
}
```

Döndürülen tutamaç `localPort`, `localHost`, `remoteHost`, `remotePort`,
`isOpen` ve `closed` özelliklerini sunar. `open()`, kapalı bir yerel tüneli
yeniden açar.

### Ters Port Yönlendirme {#reverse-port-forwarding}

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.reverseTunnel({
  remoteHost: '127.0.0.1', remotePort: 8080,
  localHost: '127.0.0.1', localPort: 3000,
});
try {
  await remote`curl --fail --silent --show-error --max-time 5 http://127.0.0.1:${tunnel.remotePort}/health`;
} finally {
  await tunnel.close();
  await dispose();
}
```

Yerel servis zaten çalışıyor olmalıdır. Uzak dinleyici varsayılan olarak
loopback arayüzüne bağlanır. Yalnızca dağıtımın erişim politikası böyle bir
erişimi gerektirdiğinde başka bir adrese bağlayın.

## Kubernetes Port Yönlendirme {#kubernetes-port-forwarding}

Pod API'si tutamacı döndürmeden önce kubectl'in hazır olduğunu bildirmesini
bekler. Dinamik bir port seçerken bile döndürülen portu kullanın.

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ pod: 'api-0', namespace: 'staging', context: 'staging' }).pod('api-0');
const forward = await pod.portForwardDynamic(3000, { timeout: 10_000 });
try {
  const response = await fetch(`http://127.0.0.1:${forward.localPort}/health`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await forward.close();
}
```

Sabit bir yerel port için `pod.portForward(8080, 3000, options)` çağrısını
kullanın. Yönlendirme `localPort`, `remotePort`, `isOpen`, `open()` ve
`close()` üyelerini sunar.

## Birden Fazla Yönlendirme {#multiple-forwards}

Bir grup yönlendirme açarken, başka bir açma işlemi başarısız olsa bile
başarılı tutamaçları saklayın. Geç tamamlanan bir açma işleminin de
kapatılabilmesi için temizlikten önce tüm açma sonuçlarını bekleyin.

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const opened = await Promise.allSettled([
  remote.tunnel({ remoteHost: 'api.internal', remotePort: 8080 }),
  remote.tunnel({ remoteHost: 'metrics.internal', remotePort: 9090 }),
]);
const handles = opened.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
try {
  const failures = opened.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
  if (failures.length) throw new AggregateError(failures, 'Forward setup failed');
  console.log(handles.map(handle => handle.localPort));
} finally {
  const closed = await Promise.allSettled(handles.map(handle => handle.close()));
  await dispose();
  const failures = closed.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
  if (failures.length) throw new AggregateError(failures, 'Forward cleanup failed');
}
```

Aynı sahiplik kuralı birden fazla pod yönlendirmesi için de geçerlidir.

## Güvenlik Değerlendirmeleri {#security-considerations}

Dinleyicileri loopback'e bağlayın, SSH konak kimliklerini doğrulayın ve
Kubernetes bağlamı ile ad alanını (namespace) sabitleyin. Yönlendirme, SSH
veya Kubernetes hesabının yetkisi üzerinden erişim sağlar. Hedef servisin
kendi kimlik doğrulama ve yetkilendirme politikasını da uygulayın.

## Kullanım Senaryoları {#use-cases}

### Veritabanı Erişimi {#database-access}

Döndürülen dinleyici üzerinden veritabanı istemcisini kullanın. Bu örnek,
onaylı bir parola dosyası veya kimlik bilgisi ortamı aracılığıyla `psql`
için PostgreSQL kimlik doğrulamasının yapılandırıldığını varsayar.

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.tunnel({ remoteHost: 'postgres.internal', remotePort: 5432 });
try {
  await $.exec('psql', {
    args: ['--host', '127.0.0.1', '--port', String(tunnel.localPort),
      '--dbname', 'app', '--set', 'ON_ERROR_STOP=1', '--command', 'SELECT 1'],
    shell: false,
    timeout: '10s',
  });
} finally {
  await tunnel.close();
  await dispose();
}
```

### Uzak Bir Pod'da Hata Ayıklama {#debugging-a-remote-pod}

Pod'un hata ayıklama denetçisini (inspector) dinamik bir yerel portta açın
ve operatör bitirene kadar açık tutun. Uygulamanın denetçiyi önceden
etkinleştirmiş olması gerekir.

```typescript
import { $ } from '@xec-sh/core';
import { confirm } from '@xec-sh/kit';

const pod = $.k8s({ pod: 'api-0', namespace: 'staging', context: 'staging' }).pod('api-0');
const inspector = await pod.portForwardDynamic(9229, { timeout: 10_000 });
try {
  console.log(`Inspector is available at 127.0.0.1:${inspector.localPort}`);
  await confirm({ message: 'Close the inspector forward?' });
} finally {
  await inspector.close();
}
```

## Desteklenmeyenler {#what-isnt-supported}

Bu API'ler tekil sabit hedefli yönlendirmeleri tanımlar. SOCKS vekil sunucusu
(proxy), Kubernetes Service seçimi ve otomatik yeniden bağlanma ek sözleşmeler
gerektirir. Yeniden bağlanma aktarımı değiştirir ve etkin istemci oturumlarını
geçersiz kılabilir; bu nedenle uygulamalar çalışmalarını sürdürmeden önce
işlemdeki isteklerin sonucunu incelemelidir.

## Hata Yönetimi {#error-handling}

Kurulum hatası açma çağrısını reddeder. Kurulumdan sonra hatalar istemci
isteği veya kapanan bir aktarım yoluyla yüzeye çıkabilir. Servis işlemini ve
temizliği tek bir beklenen (awaited) kapsamda tutun ve hatalarını uygulama
tanılamalarında (diagnostics) koruyun.

### Otomatik Port Seçimi {#automatic-port-selection}

Dinleyiciyi işletim sisteminin seçmesi için SSH `localPort` değerini atlayın
veya `pod.portForwardDynamic(remotePort)` yöntemini çağırın. Açma sözü (promise)
çözümlendikten sonra döndürülen gerçek portu okuyun. İstenen sabit bir port
kullanımdaysa başarısız olabilir.

## En İyi Uygulamalar {#best-practices}

### Yapılması Gerekenler ✅ {#dos-}

- Her tutamacı saklayın ve `finally` içinde `close()` çağrısını bekleyin.
- Dinleyiciyi açtıktan sonra hedef servisi doğrulayın.
- İstemci yapılandırmasında döndürülen portları kullanın.
- Kurulum ve istemci isteklerini açık zaman sınırlarıyla (deadline) sınırlayın.
- Eşzamanlı olarak birden fazla yönlendirme açarken başarılı tutamaçları izleyin.

### Yapılmaması Gerekenler ❌ {#donts-}

- Hazır bir dinleyici, veritabanı veya uygulama sağlığını kanıtlamaz.
- Bir aktarım hatası, işlemdeki bir değişikliğin (mutation) reddedildiğini kanıtlamaz.
- Başarısız olan bir toplu açma işlemi, halihazırda başarılı olmuş tutamaçları kapatmaz.

## Uygulama Ayrıntıları {#implementation-details}

SSH bağlamı paylaşılan SSH bağdaştırıcısını kullanır. Kubernetes ise kubectl
için ortak yerel süreç yaşam döngüsünü kullanır ve yönlendirme hazırlığını
çıktısından doğrular. Her tutamaç oluşturduğu dinleyicinin veya sürecin
sahibidir.

## Ayrıca Bakınız {#see-also}

- [SSH Bağdaştırıcısı](/tr/docs/core/execution-engine/adapters/ssh-adapter)
- [Kubernetes Bağdaştırıcısı](/tr/docs/core/execution-engine/adapters/k8s-adapter)
- [Bağlantı Havuzlama](/tr/docs/core/execution-engine/features/connection-pooling)
