---
title: "Ikhtisar Profil"
description: "Mengelola konfigurasi khusus lingkungan dengan profil"
slug: "/id/docs/configuration/profiles/overview"
locale: "id"
canonicalId: "configuration/profiles/overview"
canonicalSha256: "e633c896158edf3b"
---

# Ikhtisar Profil {#profiles-overview}

Profil memungkinkan Anda mengelola konfigurasi yang berbeda untuk berbagai lingkungan (pengembangan, staging, produksi) atau skenario. Profil menyediakan cara yang bersih untuk menimpa nilai konfigurasi dasar tanpa menduplikasi seluruh berkas konfigurasi.

## Apa Itu Profil? {#what-are-profiles}

Profil adalah sekumpulan konfigurasi bernama yang dapat:
- Menimpa variabel global
- Memodifikasi konfigurasi target
- Menetapkan nilai khusus lingkungan
- Mewarisi dari profil lain
- Diaktifkan melalui baris perintah atau variabel lingkungan

## Struktur Dasar Profil {#basic-profile-structure}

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

## Aktivasi Profil {#profile-activation}

### Variabel Lingkungan {#environment-variable}

```bash
# Set profile via environment
export XEC_PROFILE=production
xec run deploy
```

### Flag Per Perintah {#per-command-flag}

Beberapa perintah (`on`, `in`, `copy`, `logs`, `watch`, `forward`, `inspect`) menerima flag profil secara langsung:

```bash
xec on -p production hosts.web "systemctl restart app"
```

Tidak ada flag global `--profile` maupun kunci konfigurasi `defaultProfile` — gunakan `XEC_PROFILE` untuk memilih profil untuk satu sesi penuh.

## Penimpaan Variabel {#variable-overrides}

Profil dapat menimpa variabel apa pun yang didefinisikan dalam konfigurasi utama:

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

## Penimpaan Target {#target-overrides}

Memodifikasi konfigurasi target per lingkungan:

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

## Pewarisan Profil {#profile-inheritance}

Profil dapat memperluas (extend) profil lain:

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

## Rantai Pewarisan {#inheritance-chains}

`extends` hanya menerima satu profil induk (pewarisan multi-induk tidak didukung). Bangun konfigurasi berlapis sebagai sebuah rantai sebagai gantinya:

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

## Variabel Lingkungan dalam Profil {#environment-variables-in-profiles}

Menetapkan variabel lingkungan untuk eksekusi perintah:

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

## Konfigurasi Kondisional {#conditional-configuration}

### Tugas Khusus Profil {#profile-specific-tasks}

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

### Deteksi Profil dalam Skrip {#profile-detection-in-scripts}

Profil yang aktif tersedia bagi skrip melalui lingkungan:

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

## Berkas Profil {#profile-files}

Profil yang tidak didefinisikan secara inline di `config.yaml` dicari secara otomatis di `.xec/profiles/<name>.yaml`:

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

## Pemilihan Profil Dinamis {#dynamic-profile-selection}

Memilih profil di shell sebelum memanggil Xec:

```bash
# Based on git branch
branch=$(git branch --show-current)
XEC_PROFILE=$([ "$branch" = "main" ] && echo production || echo staging) xec run deploy

# Based on CI environment
XEC_PROFILE=${CI:+ci} xec run test
```

## Validasi Profil {#profile-validation}

Memastikan konfigurasi profil valid:

```bash
# Validate configuration (including the active profile)
XEC_PROFILE=production xec config validate

# Show a profile definition
xec config get profiles.staging
```

## Pola Umum {#common-patterns}

### Profil Pengembangan {#development-profile}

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

### Profil Staging {#staging-profile}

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

### Profil Produksi {#production-profile}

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

## Profil Khusus Wilayah {#region-specific-profiles}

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

## Feature Flag {#feature-flags}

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

## Komposisi Profil {#profile-composition}

`extends` menerima satu induk, jadi susun baseline sebagai rantai — setiap lapisan memperluas lapisan sebelumnya:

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

## Prioritas Profil {#profile-priority}

Sumber konfigurasi digabungkan dalam urutan berikut (yang lebih akhir menimpa yang lebih awal):

1. Default bawaan
2. Konfigurasi global (`~/.xec/config.yaml`)
3. Konfigurasi proyek (`.xec/config.yaml`)
4. Berkas `XEC_CONFIG` dan variabel lingkungan `XEC_*`
5. Profil aktif (rantai pewarisan diselesaikan mulai dari induk terlebih dahulu)

Profil aktif merupakan sumber berprioritas tertinggi — nilainya mengalahkan semua yang lain.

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

## Menguji dengan Profil {#testing-with-profiles}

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

## Profil CI/CD {#cicd-profiles}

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

## Praktik Terbaik {#best-practices}

### 1. Gunakan Nama yang Deskriptif {#1-use-descriptive-names}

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

### 2. Warisi Pengaturan Umum {#2-inherit-common-settings}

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

### 3. Pisahkan Rahasia {#3-keep-secrets-separate}

```yaml
profiles:
  production:
    vars:
      apiKey: ${secrets.prod_api_key}  # Good
      # apiKey: "sk-12345"             # Bad
```

### 4. Dokumentasikan Profil {#4-document-profiles}

```yaml
profiles:
  # Production environment profile.
  # Requires: VPN connection, prod credentials
  # Region: us-east-1
  production:
    vars:
      environment: production
```

### 5. Validasi Perubahan Profil {#5-validate-profile-changes}

```bash
# Before switching profiles
XEC_PROFILE=new-profile xec config validate
XEC_PROFILE=new-profile xec run smoke-test
```

## Pemecahan Masalah {#troubleshooting}

### Profil Tidak Ditemukan {#profile-not-found}

```bash
# List profile definitions
xec config list --path profiles

# Check the profile definition
xec config get profiles.correct-name
```

### Variabel Tidak Tertimpa {#variable-not-overridden}

```yaml
# Check inheritance chain
profiles:
  child:
    extends: parent  # Check parent profile
    vars:
      myVar: value  # Ensure correct path
```

### Pewarisan Melingkar {#circular-inheritance}

```yaml
# Avoid circular references
profiles:
  a:
    extends: b  # Error if b extends a
  b:
    extends: a
```

## Lihat Juga {#see-also}

- [Perintah Konfigurasi](../../commands/built-in/config.md) - Manajemen profil
- [Variabel](../variables/overview.md) - Sistem variabel
- [Variabel Lingkungan](../variables/environment.md) - Konfigurasi lingkungan
