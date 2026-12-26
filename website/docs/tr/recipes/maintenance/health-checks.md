---
title: "Servis Sağlığı İzleme"
description: "Birden fazla ortamda servis sağlığını ve kullanılabilirliğini izleyin"
slug: "/tr/docs/recipes/maintenance/health-checks"
locale: "tr"
canonicalId: "recipes/maintenance/health-checks"
canonicalSha256: "65a70c786eca0905"
source_files:
  - packages/ops/src/health/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Servis Sağlığı İzleme {#service-health-monitoring}

## Sorun {#problem}

Birden fazla ortamdaki (yerel, konteynerler, Kubernetes, uzak sunucular) servislerin sağlığını ve kullanılabilirliğini izlemek farklı araçlar ve yaklaşımlar gerektirir. Ekipler tutarlı sağlık denetimi, otomatik uyarı ve geçmiş izlemeye ihtiyaç duyar.

## Çözüm {#solution}

Xec, aynı API'yi kullanarak tüm hedef türlerinde sağlık denetimleri yürüterek sağlık izlemeye birleşik bir yaklaşım sunar ve dağıtım ortamından bağımsız olarak tutarlı izleme sağlar.

## Hızlı Örnek {#quick-example}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .http('http://127.0.0.1:3000/health', { timeout: 2000, status: 200 })
  .tcp('127.0.0.1', 5432, { timeout: 1000 })
  .run();
console.log(report);
if (!report.healthy) process.exitCode = 1;
```

## Eksiksiz Sağlık İzleme Sistemi {#complete-health-monitoring-system}

### 1. Çoklu Ortam Sağlık Denetimleri {#1-multi-environment-health-checks}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const checker = HealthChecker.create()
  .http('https://staging.example.com/health', { timeout: 5000 })
  .custom('production-service', async () => {
    const result = await $.ssh({ host: 'prod.example.com', username: 'observer' })
      `curl --fail --silent http://localhost:3000/health`.timeout(5000).nothrow();
    return result.ok;
  });
const report = await checker.run();
for (const check of report.checks) console.log(check.name, check.healthy, check.error ?? check.message);
if (!report.healthy) throw new Error('One or more services failed their declared check');
```

### 2. Docker Konteyneri Sağlık İzleme {#2-docker-container-health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const checker = HealthChecker.create().custom('app-container', async () => {
  const result = await $`docker inspect --format=${'{{.State.Health.Status}}'} app-container`.timeout(5000).nothrow();
  return result.ok && result.stdout.trim() === 'healthy';
});
const report = await checker.run();
console.log(report);
// Running without a declared healthcheck is not evidence of application health.
if (!report.healthy) process.exitCode = 1;
```

### 3. Kubernetes Pod Sağlık İzleme {#3-kubernetes-pod-health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .command('kubectl --context staging --namespace myapp wait --for=condition=Ready pod --all --timeout=10s', { timeout: 15_000 })
  .http('https://staging.example.com/health', { timeout: 3000 })
  .run();
console.log(report);
if (!report.healthy) process.exitCode = 1;
// Pod readiness and application health are separate observations.
```

### 4. Sürekli Sağlık İzleme {#4-continuous-health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
import { getExecutionSignal } from '@xec-sh/core';
import { setTimeout as delay } from 'node:timers/promises';
const signal = getExecutionSignal();
const checker = HealthChecker.create().http('http://127.0.0.1:3000/health', { timeout: 2000 });
while (true) {
  signal?.throwIfAborted();
  const report = await checker.run({ signal });
  console.log(JSON.stringify(report));
  await delay(10_000, undefined, { signal });
}
// A supervisor owns this process; alert routing belongs to the monitoring system.
```

### 5. Yapılandırma Dosyası {#5-configuration-file}

Hedefleri adlandırmak için sıradan Xec yapılandırmasını kullanın; gerçek yoklamaları tiplenmiş `HealthChecker` betiği tanımlar. Ayrı bir örtük sağlık YAML yükleyicisi yoktur.

```yaml
version: '1.0'
targets:
  hosts:
    production:
      type: ssh
      host: prod.example.com
      user: observer
```

Yukarıdaki özel SSH yoklaması ana bilgisayarı konusunda açıktır. Bunun yerine yapılandırılmış adı kullanmak için, [yapılandırma kılavuzunda](../../configuration/overview.md) gösterildiği gibi `ConfigurationManager` ve `TargetResolver` üzerinden çözümleyin.

### 6. Xec Görev Yapılandırması {#6-xec-task-configuration}

```yaml
version: '1.0'
tasks:
  health:check:
    description: Run the bounded health-check script once
    command: xec run scripts/health-check.ts
  health:monitor:
    description: Run the continuous monitor in the foreground
    command: xec run scripts/continuous-monitor.ts
```

İlgili örnekleri bu yolların altına kaydedin. Sürekli göreve harici bir denetleyici sahip olabilir; `daemon: true` bir Xec görev seçeneği değildir.

## En İyi Uygulamalar {#best-practices}

### 1. Sağlık Denetimi Tasarımı {#1-health-check-design}
- **Hızlı denetimler**: Sağlık denetimlerini 5 saniyenin altında tutun
- **Bağımlılık denetimleri**: Kritik bağımlılıkları doğrulayın (VT, önbellek vb.)
- **Zarif bozulma**: Kritik ve kritik olmayan hataları ayırt edin
- **Ayrıntılı yanıtlar**: Sürüm, çalışma süresi ve bağımlılık durumunu ekleyin

### 2. İzleme Stratejisi {#2-monitoring-strategy}
- **Çok düzeyli denetimler**: Uygulama, sistem ve altyapı sağlığı
- **Uygun aralıklar**: Güncellik ve yük arasında denge kurun
- **Geçmiş izleme**: Eğilim analizi için metrikleri saklayın
- **Otomatik kurtarma**: Mümkün olan yerlerde kendi kendini iyileştirme uygulayın

### 3. Uyarı Yönetimi {#3-alert-management}
- **Akıllı uyarılar**: Uygun eşiklerle uyarı yorgunluğundan kaçının
- **Üst kademeye iletme yolları**: Net üst kademeye iletme prosedürleri tanımlayın
- **Runbook entegrasyonu**: Uyarıları düzeltme kılavuzlarına bağlayın
- **İlişkilendirme**: Kök nedenleri belirlemek için ilgili uyarıları gruplandırın

## Yaygın Desenler {#common-patterns}

### Sağlık Uç Noktası Uygulaması {#health-endpoint-implementation}
```typescript
// The application owns /health and its DB/cache checks. Xec consumes that contract.
import { HealthChecker } from '@xec-sh/ops';
await HealthChecker.create().http('http://127.0.0.1:3000/health', { status: 200, timeout: 2000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 500 });
```

### Yük Dengeleyici Entegrasyonu {#load-balancer-integration}
```bash
# HAProxy health check
backend web_servers
    option httpchk GET /health
    http-check expect status 200
    server web1 10.0.1.10:3000 check
    server web2 10.0.1.11:3000 check
```

## Sorun Giderme {#troubleshooting}

### Yaygın Sorunlar {#common-issues}

1. **Yanlış pozitifler**: Sağlık denetimi geçiyor ancak servisin performansı düşük
   - Daha kapsamlı denetimler ekleyin
   - Yalnızca işlem varlığını değil, gerçek işlevselliği doğrulayın

2. **Dalgalanan servisler**: Servisler art arda başarısız oluyor ve kurtuluyor
   - Denetim aralıklarını artırın
   - Hızlı durum değişikliklerini önlemek için histerezis ekleyin

3. **Zincirleme hatalar**: Bir hata birden fazla uyarıyı tetikliyor
   - Bağımlılık eşlemesi uygulayın
   - Devre kesiciler (circuit breakers) kullanın

## İlgili Konular {#related-topics}

- [Günlük Toplama](./log-aggregation.md) - Merkezi günlük kaydı
- [Yedekleme ve Geri Yükleme](./backup-restore.md) - Veri koruma
- [Sertifika Yenileme](./certificate-renewal.md) - SSL yönetimi
- [GitHub Actions Entegrasyonu](../integration/github-actions.md) - CI/CD sağlık denetimleri
