---
sidebar_position: 6
sidebar_label: "Keşif"
title: "Altyapı Keşfi"
description: "Docker konteynerlerinin, Kubernetes pod'larının ve TCP hedeflerinin sınırlı eşzamansız keşfi"
slug: "/tr/docs/ops/discovery"
locale: "tr"
canonicalId: "ops/discovery"
canonicalSha256: "c6dcf5c0891e3233"
---

# Altyapı Keşfi {#infrastructure-discovery}

`Discovery`, yapılandırılmış kaynakları okur ve tiplenmiş hedef açıklamaları döndürür. Ortak Xec yürütme motoru üzerinden değişmez argüman vektörleri kullanarak yerel Docker ve kubectl komutlarını çalıştırır. Kaynakları otomatik olarak dağıtmaz veya sonraki komutlar için hedefleri seçmez.

## Kullanım {#usage}

```typescript
import { Discovery } from '@xec-sh/ops';

const targets = await Discovery.create()
  .docker({ label: 'env=prod', status: 'running' })
  .kubernetes({ namespace: 'production', label: 'app=web', context: 'production' })
  .scan({ timeout: 30_000 });
console.log(targets);
```

## Kaynaklar {#sources}

### Docker {#docker}

Seçenekler `label`, `name`, `status` (`running`, `exited` veya `all`) ve `network` şeklindedir. Bunlar ayrı Docker filtre argümanlarına dönüşür. `exited` veya `all` konteynerleri istemek, durdurulmuş konteynerleri de sorguya dahil eder.

```typescript
import { Discovery } from '@xec-sh/ops';

const containers = await Discovery.create()
  .docker({ status: 'exited', label: 'managed-by=xec' })
  .scan();
console.log(containers.map(target => target.container));
```

### Kubernetes {#kubernetes}

Seçenekler `namespace`, `label`, `fieldSelector` ve `context` şeklindedir. Discovery pod listesi yanıtını ayrıştırır ve ad alanını, pod kimliğini, etiketleri, aşamayı, düğümü ve konteyner adlarını korur. Hatalı biçimlendirilmiş bir yanıt boş bir küme değil, bir hatadır.

```typescript
import { Discovery } from '@xec-sh/ops';

const pods = await Discovery.create().kubernetes({
  namespace: 'production', context: 'prod-cluster',
  label: 'app=api', fieldSelector: 'status.phase=Running',
}).scan();
console.log(pods);
```

### SSH {#ssh}

`ssh({ hosts, port, timeout })`, her açık ana bilgisayara TCP bağlantısını yoklar. Varsayılan port 22, ana bilgisayar başına zaman aşımı ise iki saniyedir. CIDR aralıklarını genişletmez, SSH el sıkışması gerçekleştirmez, kimlik doğrulamaz veya ana bilgisayar anahtarını doğrulamaz. Bu nedenle başarılı keşif, bir SSH komutunun yetkilendirileceğini kanıtlamaz.

```typescript
import { Discovery } from '@xec-sh/ops';

const hosts = await Discovery.create()
  .ssh({ hosts: ['10.0.1.1', '10.0.1.2'], port: 22, timeout: 2000 })
  .scan({ timeout: 10_000 });
console.log(hosts);
```

### Özel {#custom}

Özel bir kaynak, işlemin iptal sinyalini alır ve `DiscoveredTarget[]` döndürür. Dönmeden önce işini ve temizliğini tamamlamalıdır.

```typescript
import { Discovery, type DiscoveredTarget } from '@xec-sh/ops';

const discovery = Discovery.create().custom('inventory', async signal => {
  const response = await fetch('https://inventory.example.com/targets', { signal });
  if (!response.ok) { await response.body?.cancel(); throw new Error(`Inventory HTTP ${response.status}`); }
  const records = await response.json() as Array<{ id: string; host: string }>;
  return records.map((record): DiscoveredTarget => ({ id: record.id, type: 'custom', host: record.host }));
});
console.log(await discovery.scan());
```

## Gruplandırılmış Sonuçlar {#grouped-results}

```typescript
import { Discovery } from '@xec-sh/ops';

const grouped = await Discovery.create().docker({ status: 'running' }).scanGrouped();
console.log(grouped.docker ?? []);
```

## İptal ve Hatalar {#cancellation-and-failures}

`scan` ve `scanGrouped` yöntemleri `timeout` (varsayılan 30 saniye), `signal`, `env` ve `cwd` kabul eder. Ortam belirli bir araç kurulumunu seçebilir; Kubernetes `context` kümeyi açıkça seçer. Komutlar ve soketler işlem dönmeden önce tamamlanır.

Kaynaklar eşzamanlı çalışır. Herhangi bir kaynak başarısız olursa keşif başlatılan tüm kaynakları bekler ve reddeder; hatanın nedenlerini inceleyin. Boş bir başarılı sonuç, sorgulanan kaynakların eşleşen hedef döndürmediği anlamına gelir. Artık eksik ikili dosyaları, izin hatalarını, sıfır olmayan komut çıkışlarını veya hatalı biçimlendirilmiş JSON'ı gizlemez. Özel kaynaklar sağlanan sinyalle iş birliği yapmalıdır.

## Hedef Yapısı {#target-structure}

Her hedef `id` ve `type` (`docker`, `kubernetes`, `ssh` veya `custom`) içerir. Kaynağa bağlı olarak `host`, `port`, `container`, `pod`, `namespace`, `labels` ve `meta` alanlarını da içerebilir. Etiketler dahil olmak üzere protokol değerleri birebir korunur; hatalar ve tanılama olayları ayrı olarak temizlenir.
