---
sidebar_position: 2
title: "Konteyner Orkestrasyonu"
description: "Docker servislerini ve Kubernetes iş yüklerini Xec üzerinden yönetin"
slug: "/tr/docs/guides/infrastructure/container-orchestration"
locale: "tr"
canonicalId: "guides/infrastructure/container-orchestration"
canonicalSha256: "8d6935488d524f93"
---

# Konteyner Orkestrasyonu {#container-orchestration}

## Sorun {#problem}

Bir konteyner dağıtımı; yapıt (artifact) seçimini, servis yaşam döngüsünü ve uygulama hazırlığını bir araya getirir. Xec, betiklerin bu işlemleri açık tutabilmesi ve sonuçlarını doğrulayabilmesi için paylaşılan komut ve Docker servis API'leri sunar.

## Önkoşullar {#prerequisites}

- Xec CLI ve genel paketleri
- Docker örnekleri için çalışan bir Docker arka plan programı (daemon)
- Kubernetes örnekleri için `kubectl` ve yetkili bir `kubeconfig`
- Örneklerle eşleşen uygulama görüntüleri (images), bildirimler ve sağlık kontrolleri

## Çözüm {#solution}

### Adım 1: Docker Konteyner Yönetimi {#step-1-docker-container-management}

Aday konteyneri genel akıcı (fluent) API ile bildirin. Başlatmadan önce ona ayırt edici bir ad ve bir uygulama sağlık kontrolü verin. Bu örnek, görüntünün 3000 numaralı bağlantı noktasında HTTP sunduğunu ve `fetch` destekli Node.js içerdiğini varsayar.

```typescript
import { $ } from '@xec-sh/core';

const candidate = $.docker().ephemeral('registry.example.com/myapp:1.2.3')
  .name('myapp-candidate')
  .autoRemove(false)
  .ports(['127.0.0.1:8081:3000'])
  .env({ NODE_ENV: 'production' })
  .command(['node', 'dist/index.js'])
  .healthcheck(
    'node -e "fetch(\'http://127.0.0.1:3000/health\').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"',
    { interval: '5s', timeout: '3s', retries: 3 }
  );

await candidate.start();
await candidate.waitForReady(60_000);
const status = await candidate.status();
if (!status.running || status.healthy !== true) throw new Error('Candidate is not ready');
console.log(status.containers);
```

Aday konteyner hazırlık kontrolünden geçene ve bildirilen trafik geçişi başarılı olana kadar etkin servisi koruyun. Mevcut bir servisi aynı yaşam döngüsü arayüzü üzerinden incelemek veya denetlemek için `$.docker().container(name)` kullanın.

### Adım 2: Docker Compose İş Akışları {#step-2-docker-compose-workflows}

Bir Compose dosyası kendi servis bağımlılıklarına, birimlerine (volumes) ve sağlık kontrollerine sahiptir. Derleme, başlatma, komut yürütme ve günlükler genelinde tutarlı olarak tek bir proje adı seçin.

```typescript
import { $, retry } from '@xec-sh/core';

const compose = $.docker().compose('compose.yaml').withProject('myproject');
await compose.build();
await compose.up();
await retry(() => compose.exec('database', 'pg_isready -U postgres'), {
  maxRetries: 15,
  initialDelay: 1000,
  maxDelay: 1000,
  isRetryable: result => result.exitCode === 1 || result.exitCode === 2,
});
await compose.exec('app', 'npm run migrate');
await compose.exec('app', 'curl --fail --silent --show-error --max-time 5 http://localhost:3000/health');
console.log(await compose.ps());
```

Hazırlık komutu servisin kendisini test eder. `compose ps` çıktısında görünen bir ad, ne hazırlığı ne de dağıtılan uygulama sürümünü kanıtlar. Mavi-yeşil (blue-green) dağıtım için her tarafa kendi Compose projesini verin, adayı doğrulayın ve trafiği uygulamanın yapılandırılmış yönlendiricisi üzerinden geçirin.

### Adım 3: Kubernetes Dağıtımları {#step-3-kubernetes-deployments}

Küme işlemlerini açık bağlam (context) ve ad alanı (namespace) ile paylaşılan komut motoru üzerinden çalıştırın. `$.k8s()` pod yürütme, dosya aktarımı, günlükler ve bağlantı noktası yönlendirme (port forwarding) sağlar.

```typescript
import { $ } from '@xec-sh/core';

const cluster = ['--context', 'staging', '--namespace', 'myapp'];
await $.exec('kubectl', {
  args: [...cluster, 'apply', '-f', 'k8s/staging/'],
  shell: false,
  timeout: '2m',
});
await $.exec('kubectl', {
  args: [...cluster, 'rollout', 'status', 'deployment/myapp', '--timeout=120s'],
  shell: false,
  timeout: '130s',
});
const pods = await $.exec('kubectl', {
  args: [...cluster, 'get', 'pods', '-l', 'app=myapp', '-o', 'json'],
  shell: false,
}).json<{ items: { metadata: { name: string } }[] }>();
if (pods.items.length === 0) throw new Error('Deployment has no matching pods');
for (const pod of pods.items) {
  const target = $.k8s({ pod: pod.metadata.name, namespace: 'myapp', context: 'staging' });
  await target`node --version`;
}
```

Hazırlık (readiness) ve canlılık (liveness) yoklamaları sürümlenmiş bildirime aittir. Bir dağıtım (rollout) ayrıca önceki sürüm emekliye ayrılmadan önce uygulamanın kabul kontrollerinden de geçmelidir.

### Adım 4: Hibrit Orkestrasyon {#step-4-hybrid-orchestration}

Paylaşılan bir yoklama, yerel Docker ve Kubernetes hedefleri üzerinde çalışabilir. Operatörün başarısız olan bir iş yükünü bulabilmesi için hedef kimliğini sonuçta koruyun.

```typescript
import { $, parallel } from '@xec-sh/core';

const targets = [
  { name: 'local/myapp', exec: $.docker('myapp') },
  { name: 'staging/myapp-0', exec: $.k8s({ pod: 'myapp-0', namespace: 'myapp', context: 'staging' }) },
];
const result = await parallel(
  targets.map(target => target.exec`curl --fail --silent --show-error --max-time 5 http://localhost:3000/health`.nothrow()),
  { maxConcurrent: 2 }
);
for (const [index, observation] of result.results.entries()) {
  console.log(targets[index]?.name, observation instanceof Error ? observation.message : observation.exitCode);
}
if (result.failed.length) throw new AggregateError(result.failed, 'Workload checks failed');
```

Çevreleyen derleme grafiği için Xec görevlerini, uygulamaya özgü etkinleştirme ve geri alma için dağıtım kancalarını kullanın. [Görevler](../../configuration/tasks/overview.md), [Dağıtım işlemleri](../../ops/deploy.md)

### Adım 5: Konteyner Kayıt Defteri Yönetimi {#step-5-container-registry-management}

Standart girdi aracılığıyla kapsamı belirlenmiş bir kayıt defteri kimlik bilgisi kullanın. Yayımlamadan önce görüntüyü doğrulayın ve özet değerini (digest) sürüm kaydıyla birlikte saklayın.

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const registry = 'registry.example.com';
const image = `${registry}/myapp:1.2.3`;
const secrets = new SecretManager({ type: 'env' });
const token = await secrets.getRequired('registry-token');
if (!registerSecret(token)) throw new Error('Registry token is too short to register');
await $.exec('docker', {
  args: ['login', registry, '--username', 'automation', '--password-stdin'],
  shell: false,
  stdin: token,
});
await $.docker().build('.', image).execute();
await $`trivy image --exit-code 1 --severity CRITICAL ${image}`;
await $.docker().run`push ${image}`;
console.log(await $.docker().run`image inspect ${image} --format '{{json .RepoDigests}}'`.text());
```

Kayıt defteri saklama politikasını etkin ve geri alma referanslarına göre yapılandırın. Görüntüleri kullanımdan kaldırmak, yenisini yayımlamaktan ayrı bir işlemdir.

## En İyi Uygulamalar {#best-practices}

- Görüntü sürümlerini sabitleyin ve kayıt defteri özetlerini (digest) kaydedin.
- Her iş yüküyle birlikte kaynak sınırlarını ve hazırlık kontrollerini bildirin.
- Dış erişim gereksiz olduğunda yerel test bağlantı noktalarını geri döngü (loopback) adresine bağlayın.
- Kubernetes bağlamını ve ad alanını açık tutun.
- Kabul tamamlanana kadar önceki sürümü koruyun.
- Değişiklikleri yeniden denemeden önce komut hatalarını ve kısmi sonuçları inceleyin.

## Yaygın Tuzaklar {#common-pitfalls}

`unhealthy` (sağlıksız) durumu `healthy` metnini içerir. Yapılandırılmış sağlık değerlerini tam olarak karşılaştırın veya akıcı servisin `status()` ve `waitForReady()` yöntemlerini kullanın. Uygulama hazırlığını süreç varlığından ayrı tutun.

## Sorun Giderme {#troubleshooting}

### Sorun: Konteyner Başlatılamıyor {#issue-container-fails-to-start}

```typescript
import { $ } from '@xec-sh/core';

const container = $.docker().container('myapp-candidate');
console.log(await container.logs({ tail: 50 }));
console.log(await container.status());
```

### Sorun: Pod Pending Durumunda Takılı Kalıyor {#issue-pod-stuck-in-pending}

```bash
kubectl --context staging -n myapp describe pod myapp-0
kubectl --context staging -n myapp get events --sort-by=.lastTimestamp
kubectl --context staging -n myapp get pvc
```

### Sorun: Görüntü Çekme (Image Pull) Hataları {#issue-image-pull-errors}

```typescript
import { $ } from '@xec-sh/core';

const image = 'registry.example.com/myapp:1.2.3';
await $.docker().pull(image);
await $`kubectl --context staging -n myapp describe pod myapp-0`;
```

Pod olaylarını ve yapılandırılmış görüntü çekme gizli bilgisi (image-pull secret) referansını inceleyin. Kimlik bilgisi içeriklerini tanılama çıktısının dışında tutun.

### Sorun: Servis Keşfi Başarısız Oluyor {#issue-service-discovery-failing}

```bash
kubectl --context staging -n myapp get services
kubectl --context staging -n myapp get endpointslices
kubectl --context staging -n myapp get networkpolicies
```

## İlgili Rehberler {#related-guides}

- [Sunucu yönetimi](./server-management.md)
- [Ortamlar arasında çalışma](./multi-environment.md)
- [Hata yönetimi](../advanced/error-handling.md)
