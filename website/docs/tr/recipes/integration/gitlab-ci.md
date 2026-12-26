---
title: "GitLab CI Entegrasyon Tarifi"
description: "Kilitli bir Xec doğrulama görevini yeniden kullanın ve üretim erişimini ayrı bir GitLab işinde tutun."
slug: "/tr/docs/recipes/integration/gitlab-ci"
locale: "tr"
canonicalId: "recipes/integration/gitlab-ci"
canonicalSha256: "d3f5575cf9148cfa"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# GitLab CI Entegrasyon Tarifi {#gitlab-ci-integration-recipe}

## Uygulama Başvurusu {#implementation-reference}

Proje görevini [run komutu](../../commands/built-in/run.md) çalıştırır.
Bir iş içindeki işlemler arasında açık bağımlılıklar kurmak için [Pipeline API](../../ops/pipeline.md) kullanın.

## Genel Bakış {#overview}

`.xec/config.yaml` içinde [paylaşılan ci görevini](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline) bildirin. Bu örnek npm kullanır. [Proje kayıt defteri ayarlarını](../../introduction/installation.md#project-installation), tam CLI bağımlılığı içeren `package.json` dosyasını ve `package-lock.json` dosyasını commit'leyin. GitLab çalıştırıcıları (runners), iş yapıtlarını, korumalı değişkenleri ve zamanlamayı sağlar.

## Temel GitLab CI Yapılandırması {#basic-gitlab-ci-configuration}

### Xec ile Basit İşlem Hattı {#simple-pipeline-with-xec}

```yaml
image: node:24-bookworm-slim
stages: [verify, deploy]
variables:
  npm_config_cache: $CI_PROJECT_DIR/.npm
default:
  before_script:
    - npm ci
  cache:
    key:
      files: [package-lock.json]
    paths: [.npm/]
verify:
  stage: verify
  script:
    - npx --no-install xec run ci
```

Değişmez CI girdileri için seçilen çalıştırıcı imajının özetini (digest) sabitleyin. İş akışı değişikliklerini [GitLab CI yapılandırma araçları](https://docs.gitlab.com/ci/yaml/) ile doğrulayın.

## Gelişmiş İşlem Hattı Yapılandırması {#advanced-pipeline-configuration}

### Çoklu Ortam Dağıtımı {#multi-environment-deployment}

Aşağıdaki örnek, `activate` adlı korumalı bir proje komutunun varlığını varsayar.
Bunu yalnızca bir yapıt üreticisi onaylanmış sürümü ve özetini sağlayabildiğinde kaydedin. Yukarıdaki doğrulama görevi testleri çalıştırır ve herhangi bir sürüm oluşturmaz.

```yaml
# Additional job in the pipeline above.
deploy-production:
  stage: deploy
  needs: [verify]
  environment: production
  resource_group: production
  rules:
    - if: '$CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH'
      when: manual
  script:
    - npx --no-install xec activate
  variables:
    RELEASE_COMMIT: $CI_COMMIT_SHA
    DEPLOY_TARGET: production
```

Komut, eksik sürüm kanıtlarını reddetmeli ve etkinleştirmeden önce yapıtı doğrulamalıdır. İşi etkinleştirmeden önce korumalı kimlik bilgilerini ve dağıtım ortamını yapılandırın. Kaynak grubu (resource group), bu proje içindeki işleri sıraya koyar.

## GitLab Runner Yapılandırması {#gitlab-runner-configuration}

### Docker Yürütücü Kurulumu {#docker-executor-setup}

İşin gerektirdiği araçları içeren, bakımı yapılan bir Node 24 çalıştırıcı imajı seçin. Bir Node imajı otomatik olarak Docker, kubectl, Helm veya bulut CLI'larını içermez. Bunları her betik içinde değişken araçlar kurarak sağlamak yerine çalıştırıcının gözden geçirilmiş imajı aracılığıyla sağlayın.

### Kubernetes Yürütücüsü {#kubernetes-executor}

Çalıştırıcı kendi pod kimliğinin ve kaynak sınırlarının sahibidir. İşe yalnızca dağıtımının gerektirdiği ad alanı (namespace) erişimini verin. Yalnızca Xec çalıştırmak için kısıtlanmamış bir ana bilgisayar Docker soketi veya cluster-admin kubeconfig bağlamayın.

## Gizli Veri Yönetimi {#secret-management}

### GitLab CI Değişkenlerini Kullanma {#using-gitlab-ci-variables}

```typescript
// Inside the project's activation command
const commit = process.env.RELEASE_COMMIT;
const target = process.env.DEPLOY_TARGET;
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('A full release commit is required');
if (target !== 'staging' && target !== 'production') throw new Error('Select a declared deployment target');
console.log(`Prepared inputs for ${target} at ${commit}`);
```

Kimlik bilgileri için uygun şekilde korumalı, maskelenmiş veya dosya değişkenlerini kullanın; değerlerini yazdırmayın veya işlem ortamını dışa dökmeyin.

### Vault Entegrasyonu {#vault-integration}

Sınırlı bir kimlik bilgisini somutlaştırmak için çalıştırıcının yapılandırılmış harici gizli veri entegrasyonunu kullanın. Xec oluşan dosyayı veya ortam değişkenini tüketir. Belirteç değişimi, hedef kitle (audience) ve güven politikası bu entegrasyona aittir; bir betik kimlik doğrulaması olmayan bir Vault okuma yolu icat etmemelidir.

## İzleme ve Bildirimler {#monitoring-and-notifications}

### İşlem Hattı Durum Bildirimleri {#pipeline-status-notifications}

Sağlayıcının bildirim entegrasyonunu tercih edin. Özel bir webhook yanıtını kontrol etmeli ve URL'yi günlüklerin dışında tutmalıdır:

```typescript
const webhook = process.env.STATUS_WEBHOOK;
if (!webhook) throw new Error('STATUS_WEBHOOK is required');
const response = await fetch(webhook, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ project: process.env.CI_PROJECT_PATH, pipeline: process.env.CI_PIPELINE_ID, status: process.env.CI_JOB_STATUS }),
  signal: AbortSignal.timeout(5000)
});
if (!response.ok) throw new Error(`Notification failed (${response.status})`);
```

Bunu sağlayıcının sonlandırma aşamasında çalıştırın; başarılı bir bildirimin özgün iş hatasının yerini almasına izin vermeyin.

## Önbellekleme Stratejileri {#caching-strategies}

### Verimli Önbellekleme Yapılandırması {#efficient-caching-configuration}

Yukarıda olduğu gibi paket yöneticisi indirmelerini kilit dosyası anahtarıyla önbelleğe alın. Kimlik bilgilerini ve değişken dağıtım durumunu önbelleğin dışında tutun. Geri yüklenen bir önbellek, kilit dosyası kurulumunun veya yapıt doğrulamasının yerini almaz.

## Performans Optimizasyonu {#performance-optimization}

### Paralel İş Yürütme {#parallel-job-execution}

Bağımsız işletim sistemi/çalışma zamanı veya test parçaları (shards) için GitLab işlerini, tek bir iş içindeki adımlar için ise paylaşılan Xec `Pipeline` yapısını kullanın. Her iki eşzamanlılık düzeyini de çalıştırıcı kapasitesinin ötesine geçecek şekilde çarpmaktan kaçının.

## GitLab'a Özgü Özellikler {#gitlab-specific-features}

### Birleştirme İsteği İşlem Hatları {#merge-request-pipelines}

Üretim kimlik bilgilerini açığa çıkarmadan birleştirme isteklerinde (merge requests) doğrulamayı çalıştırın. Bir birleştirme isteği işlem hattı, kaynağını korumalı bir ortama dağıtma yetkisi değildir.

### Dinamik Alt İşlem Hatları {#dynamic-child-pipelines}

Alt yapılandırmayı yalnızca gözden geçirilmiş depo verilerinden üretin ve GitLab'ın ayrıştırıcısıyla doğrulayın. Xec görev yürütmesini alt işin açık betik giriş noktasında tutun; keyfi yapılandırmayı JavaScript olarak değerlendirmeyin.

## GitLab İçin Xec Yapılandırması {#xec-configuration-for-gitlab}

`npm ci` ile kurulum yaptıktan sonra aynı görevi proje kökünden önizleyin.

```bash
npx --no-install xec run ci --dry-run
npx --no-install xec run ci
```

Kontrollerin listesini görevde tutun. GitLab işi ise ne zaman çalışacağını ve sonuçlarını kimlerin tüketebileceğini tanımlar.

## Performans Özellikleri {#performance-characteristics}

### İşlem Hattı Performansı {#pipeline-performance}

Kurulum, derleme, test ve teslimat sürelerini ayrı ayrı ölçün. Yayımlama sırasında derlemeyi tekrarlamak yerine doğrulamadan sonra onaylanmış yapıtı yeniden kullanın.

### İş Yürütme {#job-execution}

Sağlayıcı iş süre sınırlarını ve işlem zaman aşımlarını ölçülen işe göre belirleyin. Başka bir iş aynı kurulumu yeniden kullanmadan önce iptal işlemi, sahip olunan süreç temizliğinin bitmesini beklemelidir.

## Sorun Giderme {#troubleshooting}

### Yaygın Sorunlar {#common-issues}

Eksik bir CLI, tamamlanmamış bir kilit dosyası kurulumuna işaret eder. Hedef çözümleme hatası, eksik proje yapılandırmasına işaret eder. Bulut yetkilendirme hatası, işin kimlik bilgisi sözleşmesine aittir. Tüm dağıtımı yeniden denemek yerine başarısız olan katmanı teşhis edin.

## İlgili Tarifler {#related-recipes}

- [GitHub Actions](github-actions.md)
- [Jenkins](jenkins.md)
- [Node.js Dağıtımı](../deployment/node-app-deploy.md)

## Ayrıca Bakınız {#see-also}

- [Pipeline API](../../ops/pipeline.md)
- [Yapılandırma](../../configuration/overview.md)
