---
title: "Docker Konteyner Dağıtımı"
description: "Değişmez konteyner görüntülerini açık hazırlık ve kurtarma ile dağıtın"
slug: "/tr/docs/recipes/deployment/docker-deploy"
locale: "tr"
canonicalId: "recipes/deployment/docker-deploy"
canonicalSha256: "906d0396dcf29228"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Docker Konteyner Dağıtımı {#docker-container-deployment}

## Problem {#problem}

Kalıcı verileri koruyarak ve kullanılabilir bir kurtarma görüntüsünü elde tutarak tam olarak belirli bir konteyner görüntüsünü dağıtmak.

## Çözüm {#solution}

Hizmet bildirimini Docker Compose'un, komut yürütmeyi ve kabulü ise Xec'in sahiplenmesini sağlayın. Kaydedilmiş bir görüntü özeti (digest), adlandırılmış bir Compose projesi ve gerçek bir uygulama sağlık kontrolü kullanın. Çalışan bir konteyner otomatik olarak sağlıklı değildir.

## Hızlı Örnek {#quick-example}

```typescript
const image = process.env.APP_IMAGE;
if (!image || !/@sha256:[a-f0-9]{64}$/.test(image)) throw new Error('APP_IMAGE must be a pinned image digest');
const docker = $.env({ APP_IMAGE: image });
await docker`docker compose --project-name myapp -f compose.production.yaml pull`;
await docker`docker compose --project-name myapp -f compose.production.yaml up -d --wait --wait-timeout 120`;
await docker`npm run verify:container-release -- ${image}`;
```

Proje, hizmet veren uygulamanın kimliğini ve davranışını kontrol eden `verify:container-release` betiğini sağlar. [Compose’un wait seçeneği](https://docs.docker.com/reference/cli/docker/compose/up/), hizmetin bildirilen sağlık sözleşmesini kullanır.

## Eksiksiz Docker Dağıtım Tarifleri {#complete-docker-deployment-recipes}

### Yapılandırma {#configuration}

```yaml
# compose.production.yaml — the Node application exposes /health.
services:
  app:
    image: ${APP_IMAGE:?Set the accepted image digest}
    ports:
      - 127.0.0.1:3000:3000
    restart: unless-stopped
    healthcheck:
      test:
        - CMD
        - node
        - --input-type=module
        - -e
        - "const r = await fetch('http://127.0.0.1:3000/health', {signal: AbortSignal.timeout(2000)}); if (!r.ok) process.exitCode = 1"
      interval: 5s
      timeout: 3s
      retries: 12
```

Projenin bildirimine gözden geçirilmiş birimleri (volume), sınırları ve uygulama gizli bilgilerini ekleyin. Yeniden kullanılabilir bir örneğin içine veritabanı parolası veya değişebilir bir `latest` görüntüsü koymayın.

### Çok Aşamalı Docker Derlemesi ve Dağıtımı {#multi-stage-docker-build-and-deploy}

Uygulamanın çok aşamalı Dockerfile'ı ile bir kez derleyin, ardından bu yapıyı yayımlayın. Kaynak commit, keşif için bir etiket olarak kullanılır; dağıtımdan önce kayıt defteri özetini (digest) çözümleyin ve kaydedin.

```typescript
const repository = process.env.IMAGE_REPOSITORY;
const commit = (await $`git rev-parse HEAD`.text()).trim();
if (!repository || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Repository and full commit are required');
const image = `${repository}:${commit}`;
await $`docker build --tag ${image} .`;
await $`docker push ${image}`;
console.log(`Published ${image}; resolve its registry digest for APP_IMAGE`);
```

Bağımlılık kurulumunu ve derleme girdilerini Dockerfile ile kilit dosyası (lockfile) sahiplenir. Xec ikinci bir uygulama derleme süreci oluşturmaz.

### Mavi-Yeşil Dağıtım {#blue-green-deployment}

Mavi-yeşil (blue-green) dağıtım, iki bağımsız hizmet yuvası (slot), gözden geçirilmiş bir trafik anahtarı ve boşaltma (draining) gerektirir. Bu tanımları uygulamanın orkestratöründe tutun. Aşağıdaki Deployer kancaları mevcut bir yuva protokolünü koordine eder; tek başına Xec'in strateji adı bir yük dengeleyici oluşturmaz.

```typescript
import { Deployer } from '@xec-sh/ops';
const image = process.env.APP_IMAGE;
if (!image || !/@sha256:[a-f0-9]{64}$/.test(image)) throw new Error('Pin APP_IMAGE');
const result = await Deployer.create({
  name: 'container-slots', targets: ['myapp'], strategy: 'blue-green', timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await ctx.exec`npm run slot:prepare -- ${ctx.version}`; },
    deploy: async ctx => { await ctx.exec`npm run slot:activate -- ${ctx.version}`; },
    verify: async ctx => (await ctx.exec`npm run slot:verify -- ${ctx.version}`).ok,
    rollback: async ctx => { await ctx.exec`npm run slot:restore-reviewed`; }
  }
}).deploy(image);
if (!result.success) throw new Error(JSON.stringify(result));
```

Adlandırılmış paket betikleri kalıcı yuva kimliğini, hazırlık durumunu, yönlendirmeyi, boşaltmayı ve kurtarmayı uygulamalıdır. Uygulama kabulü başarılı olana kadar önceki yuvayı koruyun.

### Docker Kayıt Defteri Yönetimi {#docker-registry-management}

CI çalıştırıcısının kimlik bilgisi mekanizmasını kullanarak kimlik doğrulaması yapın, ardından sabitlenmiş depo referansını kullanın. Parolaları ekrana yazdırmayın veya bir kabuk komutunun içine gömmeyin. Görüntü emekliye ayırma ayrı bir saklama politikasıdır; dağıtımın bir parçası olarak tüm konak görüntülerini budamayın veya kabul edilmiş önceki özeti silmeyin.

### Konteyner İzleme ve Günlükleme {#container-monitoring-and-logging}

```typescript
await $`docker compose --project-name myapp -f compose.production.yaml ps`;
await $`docker compose --project-name myapp -f compose.production.yaml logs --tail 100 app`;
```

Açık hazırlık kontrolü için [sağlık kontrolü tarifini](../maintenance/health-checks.md), kaynak ilişkilendirmesi için ise [günlükleme tarifini](../maintenance/log-aggregation.md) kullanın.

## Kullanım Örnekleri {#usage-examples}

```bash
APP_IMAGE=registry.example.com/myapp@sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef01234567 xec run scripts/deploy-container.ts
```

Hızlı örneği bu yolun altına kaydedin ve örnek özeti kabul edilen kayıt defteri özetiyle değiştirin.

## En İyi Uygulamalar {#best-practices}

Görüntü kimliğini, Compose proje adını ve birim sahipliğini açık tutun. Uygulamayı değiştirmeden önce şema uyumluluğunu kontrol edin. Önceki özeti koruyun. `up` konteynerleri değiştirebilir; doğası gereği kesintisiz bir işlem değildir.

## Sorun Giderme {#troubleshooting}

### Konteyner Başlamıyor {#container-wont-start}

```bash
docker compose --project-name myapp -f compose.production.yaml ps
docker compose --project-name myapp -f compose.production.yaml logs --tail 100 app
```

Yeniden başlatma politikasını değiştirmeden önce tam görüntü özetini, komutu, ortamı ve bildirilen sağlık kontrolünü doğrulayın.

### Yüksek Bellek Kullanımı {#high-memory-usage}

Hedef konteynerin metriklerini ve yapılandırılmış sınırlarını inceleyin. Bir testi geçirmek için başka bir projenin konteynerlerini sonlandırmayın.

### Ağ Sorunları {#network-issues}

Bildirilen ağları, loopback yayımlarını ve hedef dinleyiciyi kontrol edin. Bir Docker ağ bağlantısı ile bir HTTP sağlık yanıtı farklı koşulları doğrular.

## İlgili Konular {#related-topics}

- [Node.js Dağıtımı](node-app-deploy.md)
- [Kubernetes Dağıtımı](k8s-deploy.md)
- [Yedekleme ve Geri Yükleme](../maintenance/backup-restore.md)
