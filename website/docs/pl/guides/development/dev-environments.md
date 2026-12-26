---
sidebar_position: 2
title: "Lokalne środowiska programistyczne"
description: "Konfigurowanie i zarządzanie lokalnymi środowiskami programistycznymi za pomocą Xec"
slug: "/pl/docs/guides/development/dev-environments"
locale: "pl"
canonicalId: "guides/development/dev-environments"
canonicalSha256: "90db1e9e3f825d20"
---

# Lokalne środowiska programistyczne {#local-development-environments}

## Problem {#problem}

Zespoły programistyczne potrzebują spójnych, powtarzalnych środowisk lokalnych, które odzwierciedlają produkcję. Ręczna konfiguracja prowadzi do problemów typu „u mnie działa”, rozjazdu konfiguracji oraz straty czasu przy wdrażaniu nowych programistów.

## Wymagania wstępne {#prerequisites}

- Zainstalowane Xec CLI (`npm install -g --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10`)
- Zainstalowany Docker (dla środowisk opartych na kontenerach)
- Podstawowa znajomość konfiguracji Xec

## Rozwiązanie {#solution}

### Krok 1: Zainicjuj środowisko programistyczne {#step-1-initialize-your-development-environment}

Utwórz plik `.xec/config.yaml`, aby zdefiniować swoje środowisko programistyczne:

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

### Krok 2: Utwórz skrypty specyficzne dla środowiska {#step-2-create-environment-specific-scripts}

Utwórz skrypty programistyczne w `.xec/scripts/dev-setup.js`:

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

### Krok 3: Zarządzaj wieloma środowiskami {#step-3-manage-multiple-environments}

Utwórz profile dla różnych scenariuszy programistycznych:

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

### Krok 4: Praca w środowisku kontenerowym {#step-4-container-based-development}

Dla w pełni skonteneryzowanego środowiska programistycznego:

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

Użycie z Xec:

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

### Krok 5: Przeładowanie na gorąco i obserwowanie plików {#step-5-hot-reload-and-file-watching}

Użyj mechanizmu obserwatora CLI, aby uruchamiać polecenie, zadanie lub skrypt przy zmianie plików źródłowych. Lokalny obserwator obsługuje wygaszanie drgań (debouncing) oraz jawny tryb odpytywania (polling).

```bash
xec watch local src tests --pattern '*.ts' --command 'npm run check' --debounce 1000 --initial
```

W systemie plików, w którym natywne powiadomienia o zmianach są zawodne, wybierz tryb odpytywania.

```bash
xec watch local src tests --pattern '*.ts' --command 'npm run check' --poll --interval 1000
```

Dbaj o to, aby polecenie sprawdzające samo zarządzało własnymi zależnościami budowania i testów. Dla nazwanego zadania użyj `--task check` z deklaracją zadania Xec w projekcie.

## Dobre praktyki {#best-practices}

1. **Wersjonuj swoje środowisko**
   - Zawsze zatwierdzaj `.xec/config.yaml` w repozytorium
   - Używaj szablonów `.env.example`
   - Dokumentuj wymagania specyficzne dla środowiska

2. **Izoluj zależności**
   - Używaj kontenerów dla usług
   - Unikaj globalnych instalacji
   - Jawnie przypinaj wersje

3. **Automatyzuj wszystko**
   - Konfiguracja jednym poleceniem
   - Zautomatyzowane kontrole kondycji (health checks)
   - Samodokumentujące się skrypty

4. **Zgodność środowisk**
   - Dopasuj wersje do produkcji
   - Stosuj tę samą strukturę konfiguracji
   - Testuj na danych zbliżonych do produkcyjnych

5. **Szybkie pętle informacji zwrotnej**
   - Przeładowanie na gorąco przy zmianach kodu
   - Automatyczne uruchamianie testów
   - Natychmiastowe powiadomienia o błędach

## Częste pułapki {#common-pitfalls}

1. **Ścieżki wpisane na stałe**
   - ❌ `/Users/john/projects/myapp`
   - ✅ Używaj ścieżek względnych lub `${XEC_PROJECT_ROOT}`

2. **Brak kontroli kondycji**
   - ❌ Zakładanie, że usługi są natychmiast gotowe
   - ✅ Zawsze czekaj, aż usługi przejdą kontrolę kondycji

3. **Niezatwierdzone pliki środowiskowe**
   - ❌ Zapominanie o aktualizacji `.env.example`
   - ✅ Używaj haków git do sprawdzania aktualizacji

4. **Konflikty zasobów**
   - ❌ Stałe porty bez sprawdzania dostępności
   - ✅ Używaj dynamicznych portów lub sprawdzaj dostępność przed powiązaniem

## Rozwiązywanie problemów {#troubleshooting}

### Problem: Port jest już zajęty {#issue-port-already-in-use}
```bash
# Find process using port
lsof -i :3000

# Kill process or use different port
xec config set ports.app 3001
```

### Problem: Uprawnienia kontenera {#issue-container-permissions}
```yaml
# Fix volume permissions
services:
  app:
    user: "${UID}:${GID}"
    volumes:
      - .:/app:delegated
```

### Problem: Powolna synchronizacja plików {#issue-slow-file-syncing}
```yaml
# Optimize Docker volume performance
volumes:
  - .:/app:cached  # For read-heavy workloads
  - ./src:/app/src:delegated  # For write-heavy workloads
```

### Problem: Zmienne środowiskowe nie ładują się {#issue-environment-variables-not-loading}
```javascript
// Check environment loading
await $`xec run env:check`;

// Debug specific variable
console.log(process.env.MY_VAR);
```

## Powiązane przewodniki {#related-guides}

- [Debugowanie](./debugging.md) - Debugowanie skryptów Xec
- [Orkiestracja kontenerów](../infrastructure/container-orchestration.md) - Zaawansowane przepływy pracy z Dockerem
