---
title: "Bağlantı Yeniden Kullanımı"
description: "İşlem ömürlerini paylaşmadan tekrarlanan SSH el sıkışmalarından kaçının"
slug: "/tr/docs/core/execution-engine/performance/connection-reuse"
locale: "tr"
canonicalId: "core/execution-engine/performance/connection-reuse"
canonicalSha256: "8c7a48b1eb5a822a"
---

# Bağlantı Yeniden Kullanımı {#connection-reuse}

İlgili işlemler için kimliği doğrulanmış SSH bağlantılarını yeniden kullanın. İptal, çıktı ve tamamlanma kanıtlarını her komut için ayrı tutun.

## Genel Bakış {#overview}

Bağlantı yeniden kullanımı bağdaştırıcıya özgüdür:

- **SSH**, canlı bağlantıları tam kimlik doğrulama ve güven kimliklerine göre havuzlar.
- **Docker** ve **Kubernetes** her komut için yerel CLI araçlarını çağırır. Herhangi bir arka plan programı bağlantı yeniden kullanımı Xec havuzuna değil, bu araçlara aittir.
- **Yerel** yürütme bir işlem başlatır ve yeniden kullanılacak bir aktarım bağlantısına sahip değildir.

Yaklaşan 0.13 sürümü, SSH havuzlamasını `@xec-sh/ssh` içine taşır. Core, kendi yinelenen havuzunu tutmak yerine bu tek sahibi kullanır. Sürüm sınırları, varsayılanlar ve hata davranışları için [Bağlantı Havuzlama](/tr/docs/core/execution-engine/features/connection-pooling) sayfasına bakın.

## SSH Bağlantı Havuzlama {#ssh-connection-pooling}

### Otomatik Yeniden Kullanım {#automatic-reuse}

```typescript
import { $ } from '@xec-sh/core';

const target = {
  host: 'server.example.com', username: 'deploy',
  agent: process.env.SSH_AUTH_SOCK,
  hostKeyChecking: 'strict' as const,
};
if (!target.agent) throw new Error('Start an SSH agent and load the deployment key');

try {
  await $.ssh(target)`uptime`;
  await $.ssh(target)`df -h`;
} finally {
  await $.dispose();
}
```

Her iki bağlam da aynı motoru ve etkin bağlantı kimliğini paylaşır. Bağlam oluşturmak bağlantı kurmaz; ilk komut bir aktarım açar ve kimlik doğrulaması yapar. Farklı bir parola, anahtar, aracı (agent) veya güven ilkesi farklı bir bağlantı alır.

### Havuz Yapılandırması {#pool-configuration}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        maxConnections: 10,
        idleTimeout: 60_000,
        maxLifetime: 3_600_000,
        keepAliveInterval: 30_000,
      },
    },
  },
}));

try {
  // A bounded operation owns run and any target contexts derived from it.
} finally {
  await run.dispose();
}
```

Kapasite, bekleyen kimlik doğrulamalarını ve uzun ömürlü tünel kiralamalarını içerir. Meşgul bir havuz, etkin bir işlemi çıkarmak yerine yeni bir kimliği reddeder. Maksimum yaş ve boşta kalma temizliği, bir bağlantı artık kullanımda olmadığında uygulanır. Eski `multiplexing` ayarları OpenSSH kontrol soketlerini uygulamıyordu ve 0.13'te reddedilir.

### Havuzu Gözlemleme {#observing-the-pool}

```typescript
import { $ } from '@xec-sh/core';

$.on('ssh:pool-metrics', ({ metrics }) => {
  console.log({ active: metrics.activeConnections, idle: metrics.idleConnections,
    reused: metrics.reuseCount });
});
$.on('ssh:reconnect', ({ host, attempts }) => {
  console.log('retrying handshake', host, attempts);
});
```

`activeConnections` komutları değil bağlantıları sayar. Bir yeniden bağlanma olayı başarısını değil, bir denemeyi duyurur. Her iki olay da uzak bir mutasyonun tamamlandığının kanıtı değildir; komut sonucunu kullanın ve bilinmeyen sonuçları uzlaştırın.

## Docker ve Kubernetes {#docker-and-kubernetes}

Her komut ayrı bir `docker exec`/`docker run` veya `kubectl exec` çağrısıdır. Okunabilirlik ve ortak yapılandırma için hedef bağlamları koruyun; SSH tarzı kalıcı bir aktarım beklemeyin veya bu bağdaştırıcılar için var olmayan bir havuz yapılandırmayın.

## En İyi Uygulamalar {#best-practices}

İlgili işler boyunca bir motoru yeniden kullanın, bu iş bittikten sonra motoru elden çıkarın ve eşzamanlılığı sunucunun gerçek kapasitesiyle sınırlayın. Başarısız el sıkışmaları komut gecikmesinden ayrı olarak gözlemleyin. Isıtılmış bir bağlantıyı soğuk oturum açma olarak kıyaslamayın ve gecikmeyi azaltmak için ana bilgisayar doğrulamasını atlamayın. 0.13'te her havuzlanmış ödünç alma işlemi, kaydedilmiş ana bilgisayar anahtarını geçerli güven ilkesine göre yeniden denetler.

## Uygulama {#implementation}

- `packages/ssh/src/connection-pool.ts`: bağlantı ve dinleyici sahipliği.
- `packages/core/src/adapters/ssh/index.ts`: Core komut/akış/sonuç uyarlaması.

## Ayrıca Bakınız {#see-also}

- [Bağlantı Havuzlama](/tr/docs/core/execution-engine/features/connection-pooling)
- [Performans Optimizasyonu](/tr/docs/core/execution-engine/performance/optimization)
- [SSH Bağdaştırıcısı](/tr/docs/core/execution-engine/adapters/ssh-adapter)
- [Paralel Yürütme](/tr/docs/core/execution-engine/performance/parallel-execution)
