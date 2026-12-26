---
sidebar_position: 3
title: "Docker Ağ İletişimi"
description: "Xec ile kapsayıcı ağ iletişimi yapılandırması ve yönetimi"
slug: "/tr/docs/targets/docker/networking"
locale: "tr"
canonicalId: "targets/docker/networking"
canonicalSha256: "0c2f10a6df9cbf8d"
---

# Docker Ağ İletişimi {#docker-networking}

Bağlantı noktası yayınlama ve ağ üyeliğinin her ikisi de `docker run` zamanı konularındandır, bu nedenle düz `$.docker({...})` exec/run kısayolu yerine geçici kapsayıcı oluşturucu (ephemeral container builder) üzerinde yer alırlar. Ağ yönetiminin kendisi (`create`/`connect`/`disconnect`/`inspect`) ise `$.docker()` üzerinden açılan kendi tanıtıcısıdır.

```typescript
import { $ } from '@xec-sh/core';

await $.docker().network('app-network').create({ driver: 'bridge' });

await $.docker()
  .ephemeral('nginx:alpine')
  .name('web')
  .network('app-network')
  .ports(['80:80'])
  .start();
```

## Bağlantı Noktaları {#ports}

Bağlantı noktalarını yalnızca geçici oluşturucu yayınlar:

```typescript
const web = $.docker().ephemeral('nginx:alpine').name('web');

web.ports(['80:80']);                        // host:container, raw -p syntax
web.ports(['127.0.0.1:8080:8080']);          // bind to one interface
web.ports(['9229:9229/udp']);                // protocol suffix
web.port(3000, 3000);                        // single mapping, same effect as ports(['3000:3000'])
web.port(5000, 5000, 'udp');
```

`.ports()` ham dizeleri doğrudan `-p` seçeneğine ekler, dolayısıyla `docker run -p` bayrağının kabul ettiği her şey, bağlantı noktası aralıkları (`'8000-8010:8000-8010'`) dahil çalışır. `.port(host, container, protocol?)` ise yaygın tek eşleme durumu için tipli bir kolaylık yöntemidir.

Düz nesne kısayolunun eşdeğeri yoktur — `$.docker({ image: 'nginx', ports: [...] })` tür düzeyinde (`DockerEphemeralOptions`) `ports` seçeneğini kabul eder ancak motor yöntemi bunu asla `docker run` komutuna iletmez. `image`/`volumes`/`workdir`/`user` dışındaki her şey için geçici oluşturucuyu kullanın.

## Ağ Oluşturma ve Yönetme {#creating-and-managing-networks}

```typescript
const network = $.docker().network('app-network');

await network.create({
  driver: 'bridge',        // 'bridge' | 'host' | 'overlay' | 'macvlan' | 'none'
  subnet: '172.20.0.0/16',
  gateway: '172.20.0.1',
  ipRange: '172.20.1.0/24',
  attachable: true,
  internal: false,
  labels: { app: 'myapp' },
});

await network.connect('my-app', { alias: ['app', 'web'] });  // note: `alias`, singular field, array value
await network.connect('my-app', { ip: '172.20.0.5' });
await network.disconnect('my-app');
await network.disconnect('my-app', true);  // force

console.log(await network.inspect());      // raw `docker network inspect` JSON
console.log(await network.exists());
await network.remove();
```

Alt düzey bağdaştırıcı, `labels` hariç aynı oluşturma/kaldırma/listeleme işlemlerine sahiptir:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createNetwork('backend', { driver: 'bridge', internal: true });
const names = await docker.listNetworks();
await docker.removeNetwork('backend');
```

`createNetwork` eşzamanlı tekrara dayanıklıdır (idempotent) — önce `listNetworks()` çağrısını kontrol eder ve ad zaten varsa sessizce döner; ayrıca bir yarış durumu (race) arasından sızarsa arka plan programının kendi "already exists" hatasını da yutar.

## Mevcut Bir Kapsayıcıyı Başka Bir Ağa Bağlama {#connecting-an-existing-container-to-another-network}

Geçici veya kalıcı bir kapsayıcı yalnızca `docker run` sırasında verilen ağ(lar)a katılır (veya halihazırda çalışan bir şey üzerindeki `docker exec` için varsayılan köprü dışında hiçbirine katılmaz). Çalışan bir kapsayıcıyı sonradan başka bir ağa eklemek için `network.connect()` kullanın:

```typescript
await $.docker().network('app-network').create();
await $.docker().network('app-network').connect('db', { alias: ['database'] });
await $.docker().network('app-network').connect('app');

// Containers sharing a network resolve each other by name or alias
await $.docker('app')`ping -c 1 database`;
```

## Bir Kapsayıcının Ağ Durumunu İnceleme {#inspecting-a-containers-network-state}

Her iki yaşam döngüsü oluşturucusu üzerindeki `.info()`, `ip` (varsayılan ağın adresi) ve `networks` (kapsayıcının bulunduğu her ağın adları) alanlarını döndürür:

```typescript
const info = await $.docker().container('app').info();
console.log(info?.ip, info?.networks);
```

## İlgili Konular {#related-topics}

- [Docker Genel Bakış](./overview.md) - Docker temelleri
- [Kapsayıcı Yaşam Döngüsü](./container-lifecycle.md) - Kapsayıcı yönetimi
- [Compose Entegrasyonu](./compose-integration.md) - Çoklu kapsayıcı ağ iletişimi
- [Birim Yönetimi](./volume-management.md) - Veri kalıcılığı
