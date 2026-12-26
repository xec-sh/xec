---
title: "Entegrasyonlar"
description: "CI/CD, bulut sağlayıcıları ve üçüncü taraf araçlar için entegrasyon kılavuzları"
slug: "/tr/docs/integrations"
locale: "tr"
canonicalId: "integrations/index"
canonicalSha256: "5cc807f5dfc4a5b2"
---

# Entegrasyonlar {#integrations}

## Genel Bakış {#overview}

Geliştirici makinesinde çalışan tek bir [doğrulama göreviyle](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline) başlayın. Sağlayıcı çalıştırıcıyı (runner) hazırlar, ilgili revizyonu alır ve kilitli bağımlılıkları kurar. Ortamları veya dağıtım kimlik bilgilerini eklemeden önce aynı görevi orada da çalıştırın.

## CI/CD Platformları {#cicd-platforms}

### Mevcut Entegrasyonlar {#available-integrations}
- [GitHub Actions](../recipes/integration/github-actions.md) - Xec ile GitHub Actions iş akışları
- [GitLab CI](../recipes/integration/gitlab-ci.md) - GitLab CI/CD iş hatları
- [Jenkins](../recipes/integration/jenkins.md) - Jenkins iş hattı entegrasyonu
- [AWS Entegrasyonu](../recipes/integration/aws-integration.md) - AWS hizmetleri entegrasyonu

Genel CI/CD rehberliği için:
- [CI/CD İş Hatları Kılavuzu](../guides/automation/ci-cd-pipelines.md) - Xec ile CI/CD iş hatları oluşturma

## Konteyner ve Orkestrasyon Platformları {#container--orchestration-platforms}

### Docker {#docker}
- [Docker Hedefleri](../targets/docker/overview.md) - Docker hedef kurulumu
- [Docker Compose](../targets/docker/compose-integration.md) - Docker Compose entegrasyonu
- [Konteyner Yaşam Döngüsü](../targets/docker/container-lifecycle.md) - Konteyner yönetimi
- [Docker Ağ Yapılandırması](../targets/docker/networking.md) - Ağ yapılandırması
- [Docker Birimleri (Volumes)](../targets/docker/volume-management.md) - Birim yönetimi

### Kubernetes {#kubernetes}
- [Kubernetes Hedefleri](../targets/kubernetes/overview.md) - K8s hedef yapılandırması
- [Pod Yürütme](../targets/kubernetes/pod-execution.md) - Pod'larda komut yürütme
- [Port Yönlendirme](../targets/kubernetes/port-forwarding.md) - Servis yönlendirme
- [Günlük Akışı](../targets/kubernetes/log-streaming.md) - Gerçek zamanlı günlükler
- [Çoklu Konteyner Pod'ları](../targets/kubernetes/multi-container.md) - Karmaşık pod kurulumları

## Geliştirme İş Akışları {#development-workflows}

### Dağıtım Tarifleri {#deployment-recipes}
- [Node.js Dağıtımı](../recipes/deployment/node-app-deploy.md) - Node.js uygulaması dağıtımı
- [Statik Site Dağıtımı](../recipes/deployment/static-site-deploy.md) - Statik web sitesi dağıtımı
- [Docker Dağıtımı](../recipes/deployment/docker-deploy.md) - Konteyner dağıtımı
- [Kubernetes Dağıtımı](../recipes/deployment/k8s-deploy.md) - K8s dağıtım otomasyonu

### Altyapı Yönetimi {#infrastructure-management}
- [Sunucu Yönetimi](../guides/infrastructure/server-management.md) - Birden fazla sunucuyu yönetme
- [Konteyner Orkestrasyonu](../guides/infrastructure/container-orchestration.md) - Docker/K8s iş akışları

## Hızlı Entegrasyon Örnekleri {#quick-integration-examples}

### GitHub Actions {#github-actions}

Node'u ve sabitlenmiş pnpm ikili dosyasını kurmak için [eksiksiz iş akışını](../recipes/integration/github-actions.md#complete-cicd-workflow) kullanın. Dondurulmuş kurulumdan (frozen install) sonra tek bir adım kontrolleri çalıştırır.

```yaml
- run: pnpm exec xec run ci
```

### Docker Entegrasyonu {#docker-integration}

```typescript
import { $ } from '@xec-sh/core';

// The remote compose.yaml owns ports, volumes and service configuration.
async function deployDocker(tag: string) {
  if (!/^[a-zA-Z0-9_.-]+$/.test(tag)) throw new Error('Invalid image tag');
  const image = `registry.example.com/myapp:${tag}`;
  await $`docker build -t ${image} .`;
  await $`docker push ${image}`;
  const remote = $.ssh({ host: 'prod.example.com', username: 'deploy' })
    .cd('/srv/myapp').env({ APP_IMAGE: image });
  // compose.yaml reads APP_IMAGE. up replaces the container; restart would not.
  await remote`docker compose pull`;
  await remote`docker compose up -d --wait`;
}
```

### AWS Entegrasyonu {#aws-integration}

```typescript
async function deployToECS(cluster: string, service: string) {
  const registry = process.env.ECR_REGISTRY;
  if (!registry) throw new Error('ECR_REGISTRY is required');
  await $`aws ecr get-login-password --region us-east-1`
    .pipe($`docker login --username AWS --password-stdin ${registry}`);
  const image = `${registry}/${service}:latest`;
  await $`docker build -t ${image} .`;
  await $`docker push ${image}`;
  // The service task definition must reference this image tag.
  await $`aws ecs update-service --cluster ${cluster} --service ${service} --force-new-deployment`;
  await $`aws ecs wait services-stable --cluster ${cluster} --services ${service}`.timeout(600_000);
}
```

### Kubernetes Dağıtımı {#kubernetes-deployment}

```typescript
async function deployToK8s(context: string, namespace: string, deployment: string, image: string) {
  // Use the same explicit context and namespace for change and acceptance.
  const kubeArgs = ['--context', context, '--namespace', namespace];
  await $`kubectl ${kubeArgs} set image ${`deployment/${deployment}`} ${`app=${image}`}`;
  await $`kubectl ${kubeArgs} rollout status ${`deployment/${deployment}`} --timeout=10m`.timeout(610_000);
}
```

### GitLab CI Entegrasyonu {#gitlab-ci-integration}

[GitLab tarifi](../recipes/integration/gitlab-ci.md) npm kullanır. Doğrulama işinde `npm ci` komutunun ardından `npx --no-install xec run ci` komutunu çalıştırın. Ortam kimlik bilgilerini ayrı ve korumalı bir işte tutun.

### Jenkins İş Hattı {#jenkins-pipeline}

Her iki [Jenkins iş hattı stili](../recipes/integration/jenkins.md) de kaynak kodu aldıktan ve kurulumu tamamladıktan sonra aynı görevi çalıştırır. Bir çalışma zamanı seçmek için aracı (agent) etiketlerini kullanın. Raporları işlemeden önce görevin çıkış durumunu yakalayın.

## Entegrasyon Desenleri {#integration-patterns}

### Webhook İşleyicileri {#webhook-handlers}

```typescript
// Invoke only after the HTTP boundary authenticates the sender, verifies the
// signature on raw bytes and authorizes this repository. Do not expose this as
// an unauthenticated endpoint. The checkout is an isolated, unprivileged CI workspace.
async function validateVerifiedCommit(commit: string) {
  if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit)) throw new Error('Expected a full Git object ID');
  const checkedOut = await $`git rev-parse HEAD`.text();
  if (checkedOut.trim() !== commit) throw new Error('Checkout does not match the verified event');
  await $`npm ci`;
  await $`npx --no-install xec run ci`;
}
```

### API Entegrasyonları {#api-integrations}

```typescript
async function createJiraIssue(title: string, description: string) {
  const { JIRA_URL, JIRA_USER, JIRA_TOKEN } = process.env;
  if (!JIRA_URL || !JIRA_USER || !JIRA_TOKEN) throw new Error('Jira credentials and URL are required');
  const response = await fetch(new URL('/rest/api/2/issue', JIRA_URL), {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    headers: {
      Authorization: `Basic ${Buffer.from(`${JIRA_USER}:${JIRA_TOKEN}`).toString('base64')}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ fields: {
      project: { key: 'PROJ' }, summary: title, description, issuetype: { name: 'Task' }
    } })
  });
  if (!response.ok) throw new Error(`Jira returned HTTP ${response.status}`);
  return response.json();
}
```

### Slack Bildirimleri {#slack-notifications}

```typescript
async function notifySlack(webhook: string, message: string) {
  const response = await fetch(webhook, {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: message })
  });
  if (!response.ok) throw new Error(`Notification failed with HTTP ${response.status}`);
}
```

### Olay Güdümlü Otomasyon {#event-driven-automation}

```typescript
import { Pipeline } from '@xec-sh/ops';

// The trusted event handler selects this versioned pipeline.
const result = await Pipeline.create('delivery')
  .step('tests', { run: 'npm test' })
  .step('build', { run: 'npm run build', dependsOn: ['tests'] })
  .step('deploy', { run: 'npm run deploy', dependsOn: ['build'] })
  .run({}, { onEvent: event => { console.log(event.type); } });
if (!result.success) throw new Error('Delivery failed');
```

## Güvenlik Hususları {#security-considerations}

### Gizli Bilgi Yönetimi {#secret-management}

1. **Gizli bilgileri asla sürüm kontrolüne göndermeyin**
2. **Ortam değişkenleri veya gizli bilgi yönetim hizmetleri kullanın**
3. **Kimlik bilgilerini düzenli olarak yenileyin**
4. **Gizli bilgi kapsamını gereken en düşük izinlerle sınırlayın**
5. **Günlükleme yoluyla gizli bilgi erişimini denetleyin**

Güvenli kimlik bilgisi yönetimi için bkz.:
- [Secrets Komutu](../commands/built-in/secrets.md) - Xec ile gizli bilgileri yönetme

### Ağ Güvenliği {#network-security}

1. **Parolalar yerine SSH anahtarları kullanın**
2. **Mümkün olan yerlerde IP beyaz listeleme uygulayın**
3. **Üretim ortamı erişimi için VPN veya bastion sunucuları kullanın**
4. **Tüm işlemler için denetim günlüğünü etkinleştirin**
5. **Tüm iletişimler için TLS/SSL kullanın**

## Performans Optimizasyonu {#performance-optimization}

### Bağlantı Havuzlama {#connection-pooling}

```typescript
// Engines derived from $ share its adapter pool. The CLI disposes it at exit.
const server = $.ssh({ host: 'prod.example.com', username: 'deploy' });
await server`node --version`;
await server`df -h`;
```

Bağlantı havuzlama hakkında daha fazla bilgi için:
- [Bağlantı Havuzlama](../core/execution-engine/features/connection-pooling.md) - SSH bağlantı yönetimi

### Önbellekleme Stratejileri {#caching-strategies}

```typescript
// Cache only observations whose staleness is acceptable; refresh before mutation.
const cache = new Map<string, { checkedAt: number; healthy: boolean }>();
async function getHealth(url: string) {
  const cached = cache.get(url);
  if (cached && Date.now() - cached.checkedAt < 5_000) return cached.healthy;
  const response = await fetch(url, { signal: AbortSignal.timeout(2_000) });
  const healthy = response.ok;
  cache.set(url, { checkedAt: Date.now(), healthy });
  return healthy;
}
```

## Sorun Giderme {#troubleshooting}

### Yaygın Sorunlar {#common-issues}

1. **Kimlik doğrulama hataları** - Kimlik bilgilerini ve izinleri kontrol edin
2. **Ağ zaman aşımları** - Zaman aşımı değerlerini ayarlayın ve bağlantıyı kontrol edin
3. **Hız sınırlama (Rate limiting)** - Geri çekilme (backoff) ve yeniden deneme mantığı uygulayın
4. **API değişiklikleri** - SDK'ları ve entegrasyonları güncel tutun
5. **Kaynak sınırları** - Uygun şekilde izleyin ve ölçeklendirin

### Hata Ayıklama Teknikleri {#debug-techniques}

```bash
# Enable debug output
xec --verbose run scripts/deploy.ts

# Test connectivity
xec on hosts.production echo test

# Verify credentials
xec inspect --validate

# Check API access
curl -H "Authorization: Bearer $TOKEN" https://api.example.com/status
```

## İlgili Belgeler {#related-documentation}

- [CI/CD İş Hatları](../guides/automation/ci-cd-pipelines.md) - CI/CD en iyi uygulamaları
- [API Başvurusu](../api/index.md) - Çekirdek API belgeleri
- [Yapılandırma](../configuration/overview.md) - Yapılandırma kılavuzu
- [Tarifler](../recipes/index.md) - Entegrasyon örnekleri
- [Desenler](../patterns/index.md) - Yaygın desenler ve en iyi uygulamalar
