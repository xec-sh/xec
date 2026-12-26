---
title: "Node.js Uygulaması Dağıtımı"
description: "Açık sürüm ve kabul sözleşmeleriyle Node.js servislerini dağıtma"
slug: "/tr/docs/recipes/deployment/node-app-deploy"
locale: "tr"
canonicalId: "recipes/deployment/node-app-deploy"
canonicalSha256: "e0c36e193119b77b"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Node.js Uygulaması Dağıtımı {#nodejs-application-deployment}

## Sorun {#problem}

Kaynak kod güncellemesi, bağımlılık kurulumu, süreç geçişi ve sağlıklı bir uygulama farklı durumlardır. Dağıtım bu ayrımı korumalı ve bilinen bir kurtarma yolu sunmalıdır.

## Çözüm {#solution}

Hedefleri koordine etmek için paylaşılan `Deployer` sınıfını kullanın. Sürüm kurulumu, süreç yöneticisi, veritabanı uyumluluğu ve kalıcı önceki sürüm kaydı uygulamaya aittir. Xec kancaları (hooks) koordine eder ve her hedefin sonucunu raporlar; bu protokolü `git pull` veya bir süreç adından çıkarsamaz.

## Hızlı Örnek {#quick-example}

Hedef halihazırda gözden geçirilmiş `deploy:release` ve `verify:release` paket betiklerini içerir. `latest` yerine değişmez bir sürüm tanımlayıcısı iletin.

```typescript
const version = args[0];
if (!version || !/^[a-f0-9]{40}$/.test(version)) throw new Error('Pass a full release commit');
const server = $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app');
await server`npm run deploy:release -- ${version}`;
await server`npm run verify:release -- ${version}`;
```

Bu iki paket betiği söz konusu sürümü gerçekten kurmalı/etkinleştirmeli ve doğrulamalıdır. Xec bu uygulamaya özgü adlara sahip komutlar sağlamaz.

## Eksiksiz Dağıtım Tarifi {#complete-deployment-recipe}

### Yapılandırma {#configuration}

```yaml
version: '1.0'
targets:
  hosts:
    staging:
      type: ssh
      host: staging.example.com
      user: deploy
      hostKeyChecking: strict
    production:
      type: ssh
      host: production.example.com
      user: deploy
      hostKeyChecking: strict
tasks:
  deploy:
    description: Deploy and verify a prepared release
    params:
      - name: commit
        required: true
    command: xec run scripts/deploy.ts ${params.commit}
```

Çalıştırmadan önce beklenen ana bilgisayar anahtarını ve kimlik bilgilerini sağlayın. Uygulamanın dağıtım giriş noktası, aynı kuruluma yönelik çakışan güncellemeleri sıralamalıdır (serialize).

### Dağıtım Betiği {#deployment-script}

```typescript
// scripts/deploy.ts
import { ConfigurationManager, TargetResolver, createTargetEngine, Deployer } from '@xec-sh/ops';
const version = args[0] ?? process.env.RELEASE_COMMIT;
const environment = process.env.DEPLOY_TARGET ?? 'staging';
if (environment !== 'staging' && environment !== 'production') throw new Error('Select staging or production');
if (!version || !/^[a-f0-9]{40}$/.test(version)) throw new Error('Pass a full release commit');
const config = new ConfigurationManager();
await config.load();
const target = await new TargetResolver(config.getConfig()).resolve(`hosts.${environment}`);
const server = (await createTargetEngine(target)).cd('/srv/app');
const result = await Deployer.create({
  name: 'node-service',
  targets: [target.id],
  strategy: 'rolling',
  maxConcurrent: 1,
  abortOnFirstFailure: true,
  timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await server`npm run deploy:prepare -- ${ctx.version}`.signal(ctx.signal); },
    deploy: async ctx => { await server`npm run deploy:activate -- ${ctx.version}`.signal(ctx.signal); },
    verify: async ctx => (await server`npm run verify:release -- ${ctx.version}`.signal(ctx.signal).nothrow()).ok,
    rollback: async ctx => { await server`npm run deploy:restore-reviewed`.signal(ctx.signal); }
  }
}).deploy(version);
console.log(result);
if (!result.success) throw new Error('Deployment failed; inspect target and rollback results');
```

`deploy:prepare` süreçleri değiştirmeden arşivi, uyumluluğu ve kullanılabilir kurtarma sürümünü denetler. `deploy:activate` kurulumu değiştirir. `verify:release` hem kimliği hem de davranışı denetler. `deploy:restore-reviewed` kalıcı olarak önceden kabul edilmiş durumu geri yükler ve doğrular; etkinleştirme öncesinde hazırlık başarısız olduğunda da güvenli olmalıdır. Bu betikleri hedef projede tanımlayın. Bellek içi `Deployer` sonucu kalıcı bir sürüm defteri değildir.

### Dağıtım Öncesi Kontroller {#pre-deployment-checks}

İlk değişiklikten önce hedef kimliğini, kullanılabilir disk alanını, tam çıktı özetini (digest), şema uyumluluğunu ve kurtarma çıktısını doğrulayın. Projenin bildirilen kontrollerini çalıştırın:

```typescript
const server = $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app');
await server`node --version`;
await server`npm run deploy:preflight`;
```

Ön kontrol yoklaması olarak etkin dizindeki üretim bağımlılıklarını yeniden kurmayın.

### Dağıtım Sonrası Doğrulama {#post-deployment-validation}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const expected = args[0];
if (!expected) throw new Error('Pass the expected release identity');
await HealthChecker.create().http('https://staging.example.com/health', { status: 200, timeout: 3000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 1000 });
await $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app')
  `npm run verify:release -- ${expected}`;
```

Tek başına HTTP 200, yeni sürümü hâlâ trafik sunan eski süreçten ayıramaz.

## Kesintisiz Dağıtım {#zero-downtime-deployment}

Kullanılabilirlik uygulamanın hazırlık sözleşmesine, yedek kapasiteye, bağlantı boşaltmaya (connection draining) ve uyumlu durum geçişlerine bağlıdır. Sıralı (rolling) strateji yalnızca hedef sırasını kontrol eder; tek bir süreci veya uyumsuz bir geçişi (migration) kesintisiz bir güncellemeye dönüştüremez. Bu garantiyi vermeden önce gerçek geçişi ve kurtarmayı test edin.

## Docker Tabanlı Dağıtım {#docker-based-deployment}

Değişmez bir görüntü ve açık bir Compose projesi için [Docker dağıtım tarifini](docker-deploy.md) kullanın. Her üretim sunucusunda derleme yapmaktan veya bilinmeyen bir görüntüyü önceki sürüm olarak yeniden etiketlemekten kaçının.

## Kullanım Örnekleri {#usage-examples}

```bash
xec run scripts/deploy.ts 0123456789abcdef0123456789abcdef01234567
```

Örnek tanımlayıcı, hedefin erişebildiği gerçek ve hazırlanmış bir sürümle değiştirilmelidir.

## En İyi Uygulamalar {#best-practices}

Hazırlık, etkinleştirme ve kabul aşamalarını ayrı tutun. Önceki çıktıyı ve veri kurtarma politikasını koruyun. Kurulum başına bir kilit, sınırlı işlemler ve açık uygulama kimliği kontrolleri kullanın. Sonucu bilinmeyene kadar kısmen tamamlanmış bir değişikliği yeniden denemeyin.

## Yaygın Desenler {#common-patterns}

### Ortama Özel Yapılandırma {#environment-specific-configuration}

Ortam adını bir ana bilgisayar adı (hostname) olarak yorumlamak yerine bildirilen yapılandırmayı çözümleyin:

```typescript
import { ConfigurationManager, TargetResolver, createTargetEngine } from '@xec-sh/ops';
const environment = args[0];
if (environment !== 'staging' && environment !== 'production') throw new Error('Select staging or production');
const config = new ConfigurationManager();
await config.load();
const target = await new TargetResolver(config.getConfig()).resolve(`hosts.${environment}`);
const engine = await createTargetEngine(target);
await engine`hostname`;
```

Eksik bir üretim hedefi başarısız olur; asla sessizce yerel makineyi seçmez.

### Paralel Dağıtım {#parallel-deployment}

Bağımsız kurulumlar için `Deployer` sınıfını `strategy: 'rolling'` ve gözden geçirilmiş bir `maxConcurrent` sınırıyla yapılandırın. Kancalar `ctx.target` değerini o kurulumun motoruna çözümlemelidir. Halihazırda yönetilen bir dağıtımın etrafında ikinci bir sınırsız `Promise.all` kullanmaktan kaçının.

### Doğrulamalı Sıralı Dağıtım {#sequential-deployment-with-validation}

`maxConcurrent: 1` ve `abortOnFirstFailure: true` kullanın. Sonraki hedef yalnızca önceki hedefin kancaları ve doğrulaması tamamlandıktan sonra başlar; başarısız olan bir hedef ve atlanan hedefler sonuçta görünür kalır.

## Sorun Giderme {#troubleshooting}

### Dağıtım Başarısız Olursa {#deployment-fails}

Yeniden denemeden önce sonucu ve adlandırılmış hedefi inceleyin:

```typescript
await $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app')`npm run deploy:status`;
```

Uygulamanın `deploy:status` komutu seçilen sürümü ve tamamlanmamış geçişleri tanımlamalıdır.

### Geri Alma Prosedürü {#rollback-procedure}

Tahmin edilen bir Git revizyonunu değil, kaydedilmiş kurtarma sürümünü ve doğrulanmış çıktısını kullanın. Geri alma kancasının kendi sınırlı kurtarma kapsamı vardır ve başarısızlığı ayrıca raporlanır. Kodu geri yüklemek veritabanı değişikliklerini geri almaz; uyumsuz veri geçişleri kendi kurtarma planını gerektirir.

## İlgili Konular {#related-topics}

- [Docker Dağıtımı](docker-deploy.md)
- [Sağlık Kontrolleri](../maintenance/health-checks.md)
- [Yedekleme ve Geri Yükleme](../maintenance/backup-restore.md)
- [Dağıtım API'si](../../ops/deploy.md)
