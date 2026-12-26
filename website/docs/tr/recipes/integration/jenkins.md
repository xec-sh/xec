---
title: "Jenkins Entegrasyon Reçetesi"
description: "Bildirimsel ve betikli Jenkins işlem hatlarında aynı Xec doğrulama görevini kullanın."
slug: "/tr/docs/recipes/integration/jenkins"
locale: "tr"
canonicalId: "recipes/integration/jenkins"
canonicalSha256: "eea4b669745d8c40"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Jenkins Entegrasyon Reçetesi {#jenkins-integration-recipe}

## Uygulama Referansı {#implementation-reference}

`apps/xec/src/commands/run.ts` betik giriş noktasını uygular; `packages/ops/src/pipeline/index.ts` paylaşılan adımları ve sonuçları sağlar.

## Genel Bakış {#overview}

Jenkins aracıları, kimlik bilgilerini ve iş sınırlarını seçer. Geliştiricilere ve Jenkins'e tek bir kontrol listesi sunmak için [paylaşılan ci görevini](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline) kullanın. Aşağıdaki işlem hattı stillerinden birini seçin.

## Bildirimsel İşlem Hattı {#declarative-pipeline}

### Temel Jenkins İşlem Hattı {#basic-jenkins-pipeline}

Node 24 ve gerekli araçlara sahip `node24` etiketli bir aracı sağlayın. Bu örnekler npm kullanır. [Proje kayıt defteri ayarlarını](../../introduction/installation.md#project-installation), sabitlenmiş bir `@xec-sh/cli` bağımlılığını ve npm kilit dosyasını işleyin (commit edin).

```groovy
pipeline {
  agent { label 'node24' }
  options {
    disableConcurrentBuilds()
    timeout(time: 30, unit: 'MINUTES')
  }
  stages {
    stage('Install') { steps { sh 'npm ci' } }
    stage('Verify') { steps { sh 'npx --no-install xec run ci' } }
  }
}
```

Bu örnek Unix aracı adımlarını kullanır. Bir Windows aracısında Jenkins'in `bat` veya `powershell` adımını kullanın. Kurulu yönergeler ve eklentiler için [Jenkins işlem hattı sözdizimine](https://www.jenkins.io/doc/book/pipeline/syntax/) bakın.

## Docker ile Gelişmiş İşlem Hattı {#advanced-pipeline-with-docker}

### Çok Aşamalı Docker İşlem Hattı {#multi-stage-docker-pipeline}

Uygulama gerçekten görüntü derlediğinde veya dağıttığında gözden geçirilmiş, Docker özellikli bir aracı kullanın. Görüntü özetini ve yapıt kabulünü uygulamanın Xec dağıtım betiğinde tutun. Xec'i bir kapsayıcı içinde çalıştırmak, ana bilgisayar Docker arka plan programına otomatik olarak güvenli erişim sağlamaz.

## Betikli İşlem Hattı {#scripted-pipeline}

### Dinamik İşlem Hattı Oluşturma {#dynamic-pipeline-generation}

```groovy
node('node24') {
  checkout scm
  stage('Install') { sh 'npm ci' }
  stage('Verify') { sh 'npx --no-install xec run ci' }
}
```

Dinamik olarak seçilen aşamaları gözden geçirilmiş proje verileriyle sınırlı tutun. Çekme isteği (pull-request) metninden kabuk kaynağı oluşturmayın.

## Jenkins Paylaşılan Kütüphanesi {#jenkins-shared-library}

### Xec İşlem Hattı Kütüphanesi {#xec-pipeline-library}

Aracı seçimini ve kimlik bilgisi bağlamayı paylaşılan kütüphanede tutun. Kullanıma alınan (checked-out) projeden `npx --no-install xec run ci` çağrısı yapın. Kontrolleri değiştirmek bu durumda proje deposunda tek bir inceleme gerektirir.

## Blue Ocean İşlem Hattı {#blue-ocean-pipeline}

### Görsel İşlem Hattı Yapılandırması {#visual-pipeline-configuration}

Jenkins aşamalarını kurulum, doğrulama ve etkinleştirme gibi anlamlı sınırlara göre adlandırın. Xec'in yapılandırılmış işlem hattı olayları, bir aşama içindeki adımları tanımlar. Bir görüntüleyici yürütme sözleşmesini değil, sunumu değiştirir.

## Kod Olarak Jenkins Yapılandırması {#jenkins-configuration-as-code}

### Xec İşleri ile JCasC {#jcasc-with-xec-jobs}

Aracı etiketlerini, kimlik bilgilerini ve iş yapılandırmasını kurulu Jenkins Configuration as Code ve iş eklentileri aracılığıyla yönetin. Xec ayrı bir JCasC şeması sağlamaz. Yapılandırmayı o denetleyicideki tam eklenti sürümlerine göre doğrulayın.

## Kimlik Bilgileri Yönetimi {#credentials-management}

### Jenkins Kimlik Bilgilerini Kullanma {#using-jenkins-credentials}

Ayrı bir korumalı işte, kimlik bilgilerini yalnızca onaylanmış [proje komutunu](../../commands/custom/creating-commands.md) çalıştırırken bağlayın. Bu örnek, gözden geçirilmiş bir hazırlık sürümünü doğrulayan proje tanımlı bir `activate` komutu varsayar. Bu işi asla güvenilmeyen bir çalışma kopyası (checkout) üzerinde çalıştırmayın.

```groovy
node('node24') {
  checkout scm
  sh 'npm ci'
  withCredentials([string(credentialsId: 'staging-deploy-token', variable: 'DEPLOY_TOKEN')]) {
    sh 'npx --no-install xec activate'
  }
}
```

Komut `process.env.DEPLOY_TOKEN` değerini okur ve bunu günlüklerden uzak tutmalıdır. Dağıtım izinleri hâlâ yapılandırılmış sağlayıcıya aittir.

## Performans İzleme {#performance-monitoring}

### İşlem Hattı Ölçümlerini Toplama {#pipeline-metrics-collection}

Doğrulama aşamasının süresini ve çıkış durumunu kaydedin. İş zaten bir [Ops işlem hattı](../../ops/pipeline.md) kullanıyorsa, çalıştırma sonucu `duration`, `status` ve adım bazında bir dökümü de içerir. Bunları özgün çağrıdan toplayın. Ölçüm yüklemesi başarılı olsa bile başarısız bir sonucu koruyun.

## Xec ile Jenkins Aracıları {#jenkins-agents-with-xec}

### Docker Aracı Yapılandırması {#docker-agent-configuration}

Aracı görüntüsünü gözden geçirilmiş bir Node 24 temelinden derleyin ve özetini Jenkins'te sabitleyin. İşteki proje bağımlılıklarını kilit dosyasıyla yükleyin. SSH, kayıt defteri ve bulut kimlik bilgilerini görüntünün dışında tutun.

### Kubernetes Aracısı {#kubernetes-agent}

Aracı pod'unun sahibi Jenkins Kubernetes eklentisidir. Hizmet hesabı işin gerektirdiği erişimle eşleşmeli ve kaynak sınırları bildirilen eşzamanlılığı yansıtmalıdır. Bir Kubernetes aracısı otomatik olarak bir dağıtım hedefi değildir.

## Jenkins için Xec Yapılandırması {#xec-configuration-for-jenkins}

Aracı yapılandırmasını değiştirmeden önce işi aynı Node sürümünde depo kökünden yeniden üretin.

```bash
npm ci
npx --no-install xec inspect tasks
npx --no-install xec run ci
```

`ci` eksikse görev bildirimini ve çalışma dizinini kontrol edin.

## Performans Özellikleri {#performance-characteristics}

### İşlem Hattı Performansı {#pipeline-performance}

Paket kurulumunu, derlemeyi, testleri ve aktarımı ayrı ayrı ölçün. Kimlik bilgilerini veya değiştirilebilir kurulum durumunu önbelleğe almadan doğrulanmış yapıtları ve paket indirme önbelleklerini yeniden kullanın.

### Optimizasyon İpuçları {#optimization-tips}

Bağımsız doğrulama işlerini aracı kapasitesi dahilinde paralelleştirin. Tek bir kuruluma yapılan değişiklikleri sıraya koyun. Aynı makine üzerinde hem bir Jenkins matrisi hem de sınırsız bir iç işçi havuzu çalıştırmayın.

## Sorun Giderme {#troubleshooting}

### Yaygın Sorunlar {#common-issues}

Aracı Node sürümünü, kilit dosyası kurulumunu, proje kökünü ve sağlayıcı kimlik bilgisi kapsamını doğrulayın. Bir iş kesintiye uğrarsa, sahip olunan temizliğin bitmesini bekleyin ve bir dağıtımı yeniden başlatmadan önce hedefin kayıtlı durumunu inceleyin.

## İlgili Reçeteler {#related-recipes}

- [GitHub Actions](github-actions.md)
- [GitLab CI](gitlab-ci.md)
- [Docker Dağıtımı](../deployment/docker-deploy.md)

## Ayrıca Bkz. {#see-also}

- [İşlem Hattı API'si](../../ops/pipeline.md)
- [CLI Run Komutu](../../commands/built-in/run.md)
