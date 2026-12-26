---
title: "Statik Site Dağıtımı"
description: "Hazırlanmış bir statik siteyi yayımlama ve gerçek sunum kaynağını doğrulama"
slug: "/tr/docs/recipes/deployment/static-site-deploy"
locale: "tr"
canonicalId: "recipes/deployment/static-site-deploy"
canonicalSha256: "cec61910572a5768"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Statik Site Dağıtımı {#static-site-deployment}

## Sorun {#problem}

Önceki sürümü kaybetmeden veya yükleme başarısını yeni içeriğin sunulmasıyla karıştırmadan, bilinen bir statik yapıtı (artifact) yayımlama.

## Çözüm {#solution}

Bir kez derleyin, çıktıyı ve sürüm kimliğini koruyun, ardından barındırma sağlayıcısının dağıtım yolunu kullanın. Xec bu yolu düzenler ve sonucunu kontrol eder. Önbellek geçersiz kılma ve kaynak (origin) etkinleştirme ayrı işlemlerdir.

## Hızlı Örnek {#quick-example}

Bu örnek, hazırlanmış bir derlemeyi değişmez bir S3 ön ekinde aşamalandırır. Geçerli siteyi bilerek silmez veya kaynağını değiştirmez:

```typescript
const bucket = process.env.SITE_BUCKET;
const commit = args[0];
if (!bucket || !/^[a-z0-9][a-z0-9.-]+$/.test(bucket)) throw new Error('Select SITE_BUCKET');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Pass the prepared source commit');
await $`npm run verify:site-artifact -- ${commit}`;
const destination = `s3://${bucket}/releases/${commit}/`;
await $`aws s3 cp dist/ ${destination} --recursive`;
console.log(`Staged ${destination}; origin activation and acceptance are still required`);
```

`verify:site-artifact`, projenin `dist/` dizininin bu commit'e ait olduğunu doğrulayan denetimidir. AWS kimlik bilgilerini betiğin dışında yapılandırın.

## Eksiksiz Dağıtım Tarifleri {#complete-deployment-recipes}

### Yapılandırma {#configuration}

```yaml
version: '1.0'
tasks:
  site:build:
    command: npm run build
  site:stage:
    params:
      - name: commit
        required: true
    command: xec run scripts/stage-site.ts ${params.commit}
  site:deploy:
    params:
      - name: commit
        required: true
    command: xec run scripts/deploy-site.ts ${params.commit}
```

Yeniden denemelerin sessizce farklı bir yapıt derlememesi için derleme ile yüklemeyi ayrı tutun.

### Çoklu Platform Dağıtım Betiği {#multi-platform-deployment-script}

Evrensel bir kaynak değiştirme uygulaması icat etmek yerine gözden geçirilmiş tek bir sağlayıcı giriş noktası kullanın. Bu proje betikleri, belirtilen ana bilgisayarın dağıtım ve kurtarma sözleşmelerini uygular:

```typescript
// scripts/deploy-site.ts
import { Deployer } from '@xec-sh/ops';
const provider = process.env.SITE_PROVIDER;
const commit = args[0];
if (provider !== 's3' && provider !== 'nginx') throw new Error('Select s3 or nginx');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Pass a full commit');
const result = await Deployer.create({
  name: 'static-site', targets: [provider], strategy: 'all-at-once', timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await ctx.exec`npm run site:prepare -- ${ctx.target} ${ctx.version}`; },
    deploy: async ctx => { await ctx.exec`npm run site:activate -- ${ctx.target} ${ctx.version}`; },
    verify: async ctx => (await ctx.exec`npm run site:verify -- ${ctx.target} ${ctx.version}`).ok,
    rollback: async ctx => { await ctx.exec`npm run site:restore-reviewed -- ${ctx.target}`; }
  }
}).deploy(commit);
console.log(result);
if (!result.success) throw new Error('Site activation or acceptance failed');
```

S3 için proje, bucket ön ekini ve CDN kaynağını kontrol eder. Nginx için değişmez dizini ve sunum seçicisini kontrol eder. `site:verify` genel kaynağı getirmeli ve beklenen sürüm işaretçisini karşılaştırmalıdır. Önceki seçiciyi ve yapıtı koruyun; kod geri alma işlemi harici verileri geri almaz.

### Optimizasyonlu CDN Dağıtımı {#cdn-deployment-with-optimization}

Kaynak başarıyla değiştirildikten sonra, yalnızca seçilen önbellek politikasının gerektirdiği yolları geçersiz kılın ve bu geçersiz kılma işleminin tamamlanmasını bekleyin:

```typescript
const distribution = process.env.CLOUDFRONT_DISTRIBUTION;
if (!distribution) throw new Error('CLOUDFRONT_DISTRIBUTION is required');
const id = (await $`aws cloudfront create-invalidation --distribution-id ${distribution} --paths ${'/*'} --query Invalidation.Id --output text`.text()).trim();
if (!id || id === 'None') throw new Error('CloudFront did not return an invalidation ID');
await $`aws cloudfront wait invalidation-completed --distribution-id ${distribution} --id ${id}`.timeout(660_000);
```

[AWS geçersiz kılma bekleyicisi](https://docs.aws.amazon.com/cli/latest/reference/cloudfront/wait/invalidation-completed.html) uygulama doğruluğunu değil, geçersiz kılmanın tamamlandığını onaylar. Sonrasında genel sürümü getirip doğrulayın.

## SSL Sertifika Yönetimi {#ssl-certificate-management}

Barındırma sağlayıcısının sertifika yaşam döngüsünü veya açıkça yönetilen bir ana bilgisayar için [sertifika yenileme tarifini](../maintenance/certificate-renewal.md) kullanın. Sertifika doğrulamasını sessizce devre dışı bırakan veya başka bir sitenin dinleyicisini değiştiren bir Nginx yapılandırması oluşturmayın.

## Performans Optimizasyonu {#performance-optimization}

Sıkıştırma, içerik özetleri (hash) ve kaynak haritalarının yönetimini sitenin paketleyicisine (bundler) bırakın. Değişmez varlıkları gözden geçirilmiş önbellek politikalarıyla yükleyin ve HTML/sürüm üstverilerini yeniden doğrulanabilir (revalidatable) tutun. Derleme aracı referansları da güncellemediği sürece, referanslar oluşturulduktan sonra dosyaları yeniden adlandırmayın veya gzip ile sıkıştırmayın.

## Kullanım Örnekleri {#usage-examples}

```bash
xec run scripts/stage-site.ts 0123456789abcdef0123456789abcdef01234567
SITE_PROVIDER=s3 xec run scripts/deploy-site.ts 0123456789abcdef0123456789abcdef01234567
```

Etkinleştirmeden önce gerçek bir hazırlanmış commit kullanın ve adlandırılmış sağlayıcı kancalarını (hook) uygulayın.

## En İyi Uygulamalar {#best-practices}

Göreli varlık yollarını, yönlendirmeleri, parça çapa bağlantılarını ve üretim temel URL'sini kontrol edin. Önceden kabul edilmiş bir yapıtı koruyun. Önbellek üstbilgileri dahil olmak üzere hem HTML'yi hem de temsili varlıkları gerçek genel kaynak üzerinden doğrulayın.

## Sorun Giderme {#troubleshooting}

### Önbellek Sorunları {#cache-issues}

```typescript
const origin = process.env.SITE_URL;
if (!origin || new URL(origin).protocol !== 'https:') throw new Error('Select an HTTPS SITE_URL');
const response = await fetch(origin, { signal: AbortSignal.timeout(5000) });
console.log({ status: response.status, cacheControl: response.headers.get('cache-control'), age: response.headers.get('age') });
if (!response.ok) throw new Error('Published site is not reachable');
```

Önbellekleri tekrar geçersiz kılmadan önce kaynak seçimini inceleyin.

### CORS Hataları {#cors-errors}

Yalnızca uygulamanın ihtiyaç duyduğu kaynakları, yöntemleri ve üstbilgileri yapılandırın. CORS bir tarayıcı politikasıdır; özel bir bucket'a erişim için kimlik doğrulaması yapmaz veya bir dosya yetkilendirme kontrolünün yerini almaz.

## İlgili Konular {#related-topics}

- [Docker Dağıtımı](docker-deploy.md)
- [GitHub Actions](../integration/github-actions.md)
- [Sertifika Yenileme](../maintenance/certificate-renewal.md)
