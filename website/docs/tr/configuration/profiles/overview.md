---
title: "Profillere Genel Bakış"
description: "Profillerle ortama özgü yapılandırmaları yönetme"
slug: "/tr/docs/configuration/profiles/overview"
locale: "tr"
canonicalId: "configuration/profiles/overview"
canonicalSha256: "e633c896158edf3b"
---

# Profillere Genel Bakış {#profiles-overview}

Profiller, çeşitli ortamlar (geliştirme, ön üretim, üretim) veya senaryolar için farklı yapılandırmaları yönetmenizi sağlar. Tüm yapılandırma dosyalarını kopyalamadan temel yapılandırma değerlerini geçersiz kılmanın temiz bir yolunu sunarlar.

## Profiller Nedir? {#what-are-profiles}

Profiller şunları yapabilen adlandırılmış yapılandırma kümeleridir:
- Genel değişkenleri geçersiz kılma
- Hedef yapılandırmalarını değiştirme
- Ortama özgü değerler belirleme
- Diğer profillerden kalıtım alma
- Komut satırı veya ortam değişkenleri aracılığıyla etkinleştirilme

## Temel Profil Yapısı {#basic-profile-structure}

```yaml
profiles:
  development:
    vars:
      environment: dev
      debug: true
      logLevel: debug
    
  production:
    vars:
      environment: prod
      debug: false
      logLevel: error
```

## Profil Etkinleştirme {#profile-activation}

### Ortam Değişkeni {#environment-variable}

```bash
# Set profile via environment
export XEC_PROFILE=production
xec run deploy
```

### Komut Başına Bayrak {#per-command-flag}

Bazı komutlar (`on`, `in`, `copy`, `logs`, `watch`, `forward`, `inspect`) doğrudan bir profil bayrağı kabul eder:

```bash
xec on -p production hosts.web "systemctl restart app"
```

Genel bir `--profile` bayrağı ve `defaultProfile` yapılandırma anahtarı yoktur; tüm oturum boyunca bir profil seçmek için `XEC_PROFILE` kullanın.

## Değişken Geçersiz Kılmaları {#variable-overrides}

Profiller, ana yapılandırmada tanımlanan herhangi bir değişkeni geçersiz kılabilir:

```yaml
# Base configuration
vars:
  appName: myapp
  version: "1.0.0"
  replicas: 1

profiles:
  production:
    vars:
      replicas: 3      # Override replicas
      version: stable  # Override version
      # appName inherited as "myapp"
```

## Hedef Geçersiz Kılmaları {#target-overrides}

Ortam başına hedef yapılandırmalarını değiştirin:

```yaml
# Base targets
targets:
  hosts:
    app-server:
      host: localhost
      port: 2222

profiles:
  production:
    targets:
      hosts:
        app-server:
          host: prod.example.com
          port: 22
          username: deploy
```

## Profil Kalıtımı {#profile-inheritance}

Profiller başka profilleri genişletebilir:

```yaml
profiles:
  base:
    vars:
      region: us-east-1
      monitoring: enabled
  
  staging:
    extends: base
    vars:
      environment: staging
      replicas: 2
  
  production:
    extends: base
    vars:
      environment: production
      replicas: 5
      highAvailability: true
```

## Kalıtım Zincirleri {#inheritance-chains}

`extends` tek bir üst profil kabul eder (çoklu üst kalıtım desteklenmez). Bunun yerine katmanlı yapılandırmaları bir zincir olarak oluşturun:

```yaml
profiles:
  base:
    vars:
      encryption: true
      auditLog: enabled
  
  hardened:
    extends: base
    vars:
      caching: true
      compression: true
  
  production:
    extends: hardened
    vars:
      environment: production
```

## Profillerde Ortam Değişkenleri {#environment-variables-in-profiles}

Komut çalıştırma için ortam değişkenleri ayarlayın:

```yaml
profiles:
  development:
    env:
      NODE_ENV: development
      DEBUG: "*"
      API_URL: http://localhost:3000
  
  production:
    env:
      NODE_ENV: production
      DEBUG: ""
      API_URL: https://api.example.com
```

## Koşullu Yapılandırma {#conditional-configuration}

### Profile Özgü Görevler {#profile-specific-tasks}

```yaml
tasks:
  deploy:
    command: |
      if [ "${profile}" = "production" ]; then
        ./deploy-prod.sh
      else
        ./deploy-dev.sh
      fi
```

### Betiklerde Profil Algılama {#profile-detection-in-scripts}

Etkin profil, betiklere ortam üzerinden sunulur:

```yaml
tasks:
  smart-deploy:
    script: |
      const profile = process.env.XEC_PROFILE;
      if (profile === 'production') {
        await $`./production-checks.sh`;
      }
      await $`./deploy.sh`;
```

## Profil Dosyaları {#profile-files}

`config.yaml` içinde satır içi tanımlanmamış profiller otomatik olarak `.xec/profiles/<name>.yaml` içinde aranır:

```yaml
# .xec/profiles/prod.yaml
extends: base
vars:
  environment: production
  replicas: 5
targets:
  hosts:
    web:
      host: prod-web.example.com
```

```bash
# Activates .xec/profiles/prod.yaml
XEC_PROFILE=prod xec run deploy
```

## Dinamik Profil Seçimi {#dynamic-profile-selection}

Xec'i çağırmadan önce kabukta profili seçin:

```bash
# Based on git branch
branch=$(git branch --show-current)
XEC_PROFILE=$([ "$branch" = "main" ] && echo production || echo staging) xec run deploy

# Based on CI environment
XEC_PROFILE=${CI:+ci} xec run test
```

## Profil Doğrulama {#profile-validation}

Profil yapılandırmalarının geçerli olduğundan emin olun:

```bash
# Validate configuration (including the active profile)
XEC_PROFILE=production xec config validate

# Show a profile definition
xec config get profiles.staging
```

## Yaygın Desenler {#common-patterns}

### Geliştirme Profili {#development-profile}

```yaml
profiles:
  development:
    vars:
      environment: dev
      debug: true
      logLevel: debug
      replicas: 1
      cache: false
    
    targets:
      hosts:
        app:
          host: localhost
          port: 2222
      containers:
        db:
          image: postgres:15
          ports: ["5432:5432"]
    
    env:
      NODE_ENV: development
      DEBUG: "*"
```

### Ön Üretim (Staging) Profili {#staging-profile}

```yaml
profiles:
  staging:
    extends: development
    vars:
      environment: staging
      debug: false
      logLevel: info
      replicas: 2
      cache: true
    
    targets:
      hosts:
        app:
          host: staging.example.com
          port: 22
```

### Üretim Profili {#production-profile}

```yaml
profiles:
  production:
    vars:
      environment: prod
      debug: false
      logLevel: error
      replicas: 5
      cache: true
      monitoring: enabled
      alerting: enabled
    
    targets:
      hosts:
        app:
          host: prod.example.com
          username: deploy
          privateKey: ~/.ssh/prod_key
      
      kubernetes:
        context: production-cluster
        namespace: production
    
    env:
      NODE_ENV: production
      LOG_LEVEL: error
```

## Bölgeye Özgü Profiller {#region-specific-profiles}

```yaml
profiles:
  us-east:
    vars:
      region: us-east-1
      availability_zones:
        - us-east-1a
        - us-east-1b
    targets:
      hosts:
        api:
          host: api-us-east.example.com
  
  eu-west:
    vars:
      region: eu-west-1
      availability_zones:
        - eu-west-1a
        - eu-west-1b
    targets:
      hosts:
        api:
          host: api-eu-west.example.com
```

## Özellik Bayrakları {#feature-flags}

```yaml
profiles:
  feature-x-enabled:
    vars:
      features:
        x: true
        y: false
    
  feature-y-enabled:
    vars:
      features:
        x: false
        y: true
  
  all-features:
    vars:
      features:
        x: true
        y: true
```

## Profil Bileşimi {#profile-composition}

`extends` tek bir üst profil alır; bu nedenle temelleri bir zincir olarak oluşturun — her katman bir öncekini genişletir:

```yaml
profiles:
  # Security baseline
  secure:
    vars:
      tls: true
      authentication: required
      encryption: aes256
  
  # Performance layer on top of the security baseline
  secure-fast:
    extends: secure
    vars:
      caching: true
      compression: gzip
      connectionPool: 10
  
  # Final profile
  production:
    extends: secure-fast
    vars:
      environment: production
```

## Profil Önceliği {#profile-priority}

Yapılandırma kaynakları şu sırayla birleştirilir (sonraki öncekini geçersiz kılar):

1. Yerleşik varsayılanlar
2. Genel yapılandırma (`~/.xec/config.yaml`)
3. Proje yapılandırması (`.xec/config.yaml`)
4. `XEC_CONFIG` dosyası ve `XEC_*` ortam değişkenleri
5. Etkin profil (kalıtım zinciri önce üstten çözülür)

Etkin profil en yüksek öncelikli kaynaktır — değerleri diğer tüm kaynaklara baskın gelir.

```yaml
# Base
vars:
  value: "base"

profiles:
  parent:
    vars:
      value: "parent"
  
  child:
    extends: parent
    vars:
      value: "child"  # This wins when child profile is active
```

## Profillerle Test Etme {#testing-with-profiles}

```yaml
profiles:
  test:
    vars:
      environment: test
      database: test_db
      mockServices: true
    
    targets:
      containers:
        test-db:
          image: postgres:15
          env:
            POSTGRES_DB: test_db
    
    env:
      NODE_ENV: test
      MOCK_EXTERNAL_APIS: true
```

## CI/CD Profilleri {#cicd-profiles}

```yaml
profiles:
  ci:
    vars:
      environment: ci
      parallel: true
      failFast: true
    
    env:
      CI: true
      TERM: dumb
      NO_COLOR: true
```

## En İyi Uygulamalar {#best-practices}

### 1. Açıklayıcı Adlar Kullanın {#1-use-descriptive-names}

```yaml
# Good
profiles:
  production-us-east:
  staging-eu-west:
  development-local:

# Bad
profiles:
  p1:
  s2:
  d3:
```

### 2. Ortak Ayarları Kalıtım Alın {#2-inherit-common-settings}

```yaml
profiles:
  base:
    vars:
      company: acme
      team: platform
  
  production:
    extends: base
    vars:
      environment: production
```

### 3. Gizli Verileri Ayrı Tutun {#3-keep-secrets-separate}

```yaml
profiles:
  production:
    vars:
      apiKey: ${secrets.prod_api_key}  # Good
      # apiKey: "sk-12345"             # Bad
```

### 4. Profilleri Belgeleyin {#4-document-profiles}

```yaml
profiles:
  # Production environment profile.
  # Requires: VPN connection, prod credentials
  # Region: us-east-1
  production:
    vars:
      environment: production
```

### 5. Profil Değişikliklerini Doğrulayın {#5-validate-profile-changes}

```bash
# Before switching profiles
XEC_PROFILE=new-profile xec config validate
XEC_PROFILE=new-profile xec run smoke-test
```

## Sorun Giderme {#troubleshooting}

### Profil Bulunamadı {#profile-not-found}

```bash
# List profile definitions
xec config list --path profiles

# Check the profile definition
xec config get profiles.correct-name
```

### Değişken Geçersiz Kılınmadı {#variable-not-overridden}

```yaml
# Check inheritance chain
profiles:
  child:
    extends: parent  # Check parent profile
    vars:
      myVar: value  # Ensure correct path
```

### Döngüsel Kalıtım {#circular-inheritance}

```yaml
# Avoid circular references
profiles:
  a:
    extends: b  # Error if b extends a
  b:
    extends: a
```

## Ayrıca Bakınız {#see-also}

- [Yapılandırma Komutu](../../commands/built-in/config.md) - Profil yönetimi
- [Değişkenler](../variables/overview.md) - Değişken sistemi
- [Ortam Değişkenleri](../variables/environment.md) - Ortam yapılandırması
