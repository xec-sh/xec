---
sidebar_position: 2
title: "Yerel Geliştirme Ortamları"
description: "Xec ile yerel geliştirme ortamları kurma ve yönetme"
slug: "/tr/docs/guides/development/dev-environments"
locale: "tr"
canonicalId: "guides/development/dev-environments"
canonicalSha256: "90db1e9e3f825d20"
---

# Yerel Geliştirme Ortamları {#local-development-environments}

## Sorun {#problem}

Geliştirme ekipleri, üretimle eşleşen tutarlı ve yeniden üretilebilir yerel ortamlara ihtiyaç duyar. Manuel kurulum "benim makinemde çalışıyor" sorunlarına, yapılandırma kaymasına ve yeni geliştiricilerin işe alımında zaman kaybına yol açar.

## Ön Koşullar {#prerequisites}

- Xec CLI kurulu (`npm install -g --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10`)
- Docker kurulu (konteyner tabanlı ortamlar için)
- Temel düzeyde Xec yapılandırması bilgisi

## Çözüm {#solution}

### Adım 1: Geliştirme Ortamınızı Başlatın {#step-1-initialize-your-development-environment}

Geliştirme ortamınızı tanımlamak için bir `.xec/config.yaml` dosyası oluşturun:

```yaml
name: my-app-dev
description: Local development environment

targets:
  local:
    type: local
    env:
      NODE_ENV: development
      DEBUG: "app:*"
  
  containers:
    database:
      type: docker
      image: postgres:15
      ports:
        - "5432:5432"
      env:
        POSTGRES_USER: dev
        POSTGRES_PASSWORD: dev
        POSTGRES_DB: myapp
      volumes:
        - ./data/postgres:/var/lib/postgresql/data
    
    redis:
      type: docker
      image: redis:7-alpine
      ports:
        - "6379:6379"

tasks:
  setup:
    description: Setup development environment
    steps:
      - name: Install dependencies
        command: npm install
      
      - name: Start services
        task: start-services
      
      - name: Run migrations
        command: npm run migrate
      
      - name: Seed database
        command: npm run seed
  
  start-services:
    description: Start all development services
    steps:
      - name: Start database
        command: docker start myapp-postgres || docker run -d --name myapp-postgres -p 5432:5432 -e POSTGRES_USER=dev -e POSTGRES_PASSWORD=dev -e POSTGRES_DB=myapp postgres:15
      
      - name: Start Redis
        command: docker start myapp-redis || docker run -d --name myapp-redis -p 6379:6379 redis:7-alpine
      
      - name: Wait for services
        command: |
          echo "Waiting for services to be ready..."
          while ! nc -z localhost 5432; do sleep 1; done
          while ! nc -z localhost 6379; do sleep 1; done
          echo "All services ready!"
  
  dev:
    description: Start development server
    steps:
      - name: Ensure services running
        task: start-services
      
      - name: Start dev server
        command: npm run dev
        interactive: true
```

### Adım 2: Ortama Özgü Betikler Oluşturun {#step-2-create-environment-specific-scripts}

`.xec/scripts/dev-setup.js` içinde geliştirme betikleri oluşturun:

```javascript
#!/usr/bin/env xec

import { $ } from '@xec-sh/core';
import { existsSync } from 'node:fs';

// Check required tools
async function checkRequirements() {
  const checks = [
    { cmd: 'node --version', name: 'Node.js', min: '18.0.0' },
    { cmd: 'npm --version', name: 'npm', min: '8.0.0' },
    { cmd: 'docker --version', name: 'Docker' }
  ];

  for (const check of checks) {
    try {
      const version = await $.exec(check.cmd).text();
      console.log(`✓ ${check.name}: ${version}`);
    } catch (error) {
      console.error(`✗ ${check.name} not found`);
      process.exit(1);
    }
  }
}

// Setup environment variables
async function setupEnv() {
  const envFile = '.env.local';
  
  if (!existsSync(envFile)) {
    console.log('Creating .env.local from template...');
    await $`cp .env.example ${envFile}`;
    
    // Generate secrets
    const secret = await $`openssl rand -hex 32`.text();
    await $`sed -i '' 's/JWT_SECRET=.*/JWT_SECRET=${secret}/' ${envFile}`;
  }
}

// Main setup
async function main() {
  console.log('🚀 Setting up development environment...\n');
  
  await checkRequirements();
  await setupEnv();
  
  // Run setup task
  await $`xec run setup`;
  
  console.log('\n✅ Development environment ready!');
  console.log('Run "xec run dev" to start the development server');
}

main().catch(console.error);
```

### Adım 3: Birden Fazla Ortamı Yönetin {#step-3-manage-multiple-environments}

Farklı geliştirme senaryoları için profiller oluşturun:

```yaml
# .xec/config.yaml
profiles:
  default:
    env:
      NODE_ENV: development
      API_URL: http://localhost:3000
  
  testing:
    env:
      NODE_ENV: test
      DATABASE_URL: postgres://test:test@localhost:5432/test
  
  staging:
    env:
      NODE_ENV: staging
      API_URL: https://staging.example.com

commands:
  env:
    switch:
      description: Switch environment profile
      options:
        - name: profile
          type: string
          required: true
          choices: [default, testing, staging]
      action: |
        echo "Switching to ${profile} environment..."
        xec config set profile ${profile}
        xec run setup
```

### Adım 4: Konteyner Tabanlı Geliştirme {#step-4-container-based-development}

Tamamen konteynerleştirilmiş geliştirme için:

```yaml
# docker-compose.xec.yaml
version: '3.8'

services:
  app:
    build: .
    volumes:
      - .:/app
      - /app/node_modules
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=development
    command: npm run dev
    depends_on:
      - postgres
      - redis
  
  postgres:
    image: postgres:15
    environment:
      POSTGRES_USER: dev
      POSTGRES_PASSWORD: dev
      POSTGRES_DB: myapp
    volumes:
      - postgres_data:/var/lib/postgresql/data
  
  redis:
    image: redis:7-alpine

volumes:
  postgres_data:
```

Xec ile kullanın:

```javascript
#!/usr/bin/env xec
// .xec/scripts/docker-dev.js

import { $ } from '@xec-sh/core';

const compose = $.docker().compose('docker-compose.xec.yaml').withProject('myapp-dev');

// Start development environment
await compose.up();

// Follow logs
await compose.logs('app', true);
```

### Adım 5: Sıcak Yeniden Yükleme ve Dosya İzleme {#step-5-hot-reload-and-file-watching}

Kaynaklar değiştiğinde bir komut, görev veya betik çalıştırmak için CLI'ın
izleyicisini kullanın. Yerel izleyici geri sekme engellemeyi (debouncing) ve açık
bir yoklama (polling) modunu destekler.

```bash
xec watch local src tests --pattern '*.ts' --command 'npm run check' --debounce 1000 --initial
```

Yerel değişiklik bildirimlerinin güvenilir olmadığı bir dosya sisteminde yoklama
modunu seçin.

```bash
xec watch local src tests --pattern '*.ts' --command 'npm run check' --poll --interval 1000
```

Kendi derleme ve test bağımlılıklarından denetim komutunun sorumlu olmasını sağlayın.
Adlandırılmış bir görev için projenin Xec görev bildirimiyle `--task check` kullanın.

## En İyi Uygulamalar {#best-practices}

1. **Ortamınızı Sürüm Kontrolüne Alın**
   - Her zaman `.xec/config.yaml` dosyasını commit edin
   - `.env.example` şablonlarını kullanın
   - Ortama özgü gereksinimleri belgeleyin

2. **Bağımlılıkları Yalıtın**
   - Servisler için konteynerler kullanın
   - Genel kurulumlardan kaçının
   - Sürümleri açıkça sabitleyin

3. **Her Şeyi Otomatikleştirin**
   - Tek komutla kurulum
   - Otomatik sağlık kontrolleri
   - Kendi kendini belgeleyen betikler

4. **Ortam Eşitliği**
   - Üretim sürümleriyle eşleştirin
   - Aynı yapılandırma yapısını kullanın
   - Üretime benzer verilerle test edin

5. **Hızlı Geri Bildirim Döngüleri**
   - Kod değişiklikleri için sıcak yeniden yükleme
   - Otomatik test çalıştırmaları
   - Anlık hata bildirimleri

## Yaygın Tuzaklar {#common-pitfalls}

1. **Sabit Kodlanmış Yollar**
   - ❌ `/Users/john/projects/myapp`
   - ✅ Göreli yollar veya `${XEC_PROJECT_ROOT}` kullanın

2. **Eksik Sağlık Kontrolleri**
   - ❌ Servislerin hemen hazır olduğunu varsaymak
   - ✅ Her zaman servislerin sağlıklı olmasını bekleyin

3. **Commit Edilmemiş Ortam Dosyaları**
   - ❌ `.env.example` dosyasını güncellemeyi unutmak
   - ✅ Güncellemeleri kontrol etmek için git kancaları kullanın

4. **Kaynak Çakışmaları**
   - ❌ Kullanılabilirliğini kontrol etmeden sabit portlar kullanmak
   - ✅ Dinamik portlar kullanın veya bağlamadan önce kontrol edin

## Sorun Giderme {#troubleshooting}

### Sorun: Port Zaten Kullanımda {#issue-port-already-in-use}
```bash
# Find process using port
lsof -i :3000

# Kill process or use different port
xec config set ports.app 3001
```

### Sorun: Konteyner İzinleri {#issue-container-permissions}
```yaml
# Fix volume permissions
services:
  app:
    user: "${UID}:${GID}"
    volumes:
      - .:/app:delegated
```

### Sorun: Yavaş Dosya Eşitleme {#issue-slow-file-syncing}
```yaml
# Optimize Docker volume performance
volumes:
  - .:/app:cached  # For read-heavy workloads
  - ./src:/app/src:delegated  # For write-heavy workloads
```

### Sorun: Ortam Değişkenleri Yüklenmiyor {#issue-environment-variables-not-loading}
```javascript
// Check environment loading
await $`xec run env:check`;

// Debug specific variable
console.log(process.env.MY_VAR);
```

## İlgili Kılavuzlar {#related-guides}

- [Hata Ayıklama](./debugging.md) - Xec betiklerinde hata ayıklama
- [Konteyner Orkestrasyonu](../infrastructure/container-orchestration.md) - Gelişmiş Docker iş akışları
