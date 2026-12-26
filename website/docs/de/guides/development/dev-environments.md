---
sidebar_position: 2
title: "Lokale Entwicklungsumgebungen"
description: "Lokale Entwicklungsumgebungen mit Xec einrichten und verwalten"
slug: "/de/docs/guides/development/dev-environments"
locale: "de"
canonicalId: "guides/development/dev-environments"
canonicalSha256: "90db1e9e3f825d20"
---

# Lokale Entwicklungsumgebungen {#local-development-environments}

## Problem {#problem}

Entwicklungsteams benötigen konsistente, reproduzierbare lokale Umgebungen, die der Produktion entsprechen. Manuelle Einrichtung führt zu „Works on my machine“-Problemen, Konfigurationsdrift und Zeitverlust beim Onboarding neuer Entwickler.

## Voraussetzungen {#prerequisites}

- Xec CLI installiert (`npm install -g --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10`)
- Docker installiert (für containerbasierte Umgebungen)
- Grundlegendes Verständnis der Xec-Konfiguration

## Lösung {#solution}

### Schritt 1: Entwicklungsumgebung initialisieren {#step-1-initialize-your-development-environment}

Erstellen Sie eine Datei `.xec/config.yaml`, um Ihre Entwicklungsumgebung zu definieren:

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

### Schritt 2: Umgebungsspezifische Skripte erstellen {#step-2-create-environment-specific-scripts}

Erstellen Sie Entwicklungsskripte in `.xec/scripts/dev-setup.js`:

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

### Schritt 3: Mehrere Umgebungen verwalten {#step-3-manage-multiple-environments}

Erstellen Sie Profile für verschiedene Entwicklungsszenarien:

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

### Schritt 4: Containerbasierte Entwicklung {#step-4-container-based-development}

Für eine vollständig containerisierte Entwicklung:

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

Verwendung mit Xec:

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

### Schritt 5: Hot Reload und Dateiüberwachung {#step-5-hot-reload-and-file-watching}

Verwenden Sie den Watcher der CLI, um einen Befehl, einen Task oder ein Skript auszuführen, wenn sich Quelldateien ändern. Der lokale Watcher unterstützt Debouncing und einen expliziten Polling-Modus.

```bash
xec watch local src tests --pattern '*.ts' --command 'npm run check' --debounce 1000 --initial
```

Auf einem Dateisystem, auf dem native Änderungsbenachrichtigungen unzuverlässig sind, wählen Sie Polling.

```bash
xec watch local src tests --pattern '*.ts' --command 'npm run check' --poll --interval 1000
```

Belassen Sie den `check`-Befehl selbst für seine eigenen Build- und Testabhängigkeiten verantwortlich. Für einen benannten Task verwenden Sie `--task check` zusammen mit der Xec-Task-Deklaration des Projekts.

## Bewährte Verfahren {#best-practices}

1. **Umgebung unter Versionskontrolle stellen**
   - Committen Sie immer `.xec/config.yaml`
   - Verwenden Sie `.env.example`-Vorlagen
   - Dokumentieren Sie umgebungsspezifische Anforderungen

2. **Abhängigkeiten isolieren**
   - Verwenden Sie Container für Dienste
   - Vermeiden Sie globale Installationen
   - Pinnen Sie Versionen explizit

3. **Alles automatisieren**
   - Einrichtung mit einem einzigen Befehl
   - Automatisierte Health-Checks
   - Selbstdokumentierende Skripte

4. **Umgebungsparität**
   - Produktionsversionen exakt abgleichen
   - Dieselbe Konfigurationsstruktur verwenden
   - Mit produktionsnahen Daten testen

5. **Schnelle Feedback-Schleifen**
   - Hot Reload bei Codeänderungen
   - Automatische Testläufe
   - Sofortige Fehlerbenachrichtigungen

## Häufige Fallstricke {#common-pitfalls}

1. **Fest codierte Pfade**
   - ❌ `/Users/john/projects/myapp`
   - ✅ Relative Pfade oder `${XEC_PROJECT_ROOT}` verwenden

2. **Fehlende Health-Checks**
   - ❌ Annehmen, dass Dienste sofort bereit sind
   - ✅ Immer warten, bis Dienste gesund sind

3. **Nicht committete Umgebungsdateien**
   - ❌ Vergessen, `.env.example` zu aktualisieren
   - ✅ Git-Hooks verwenden, um auf Aktualisierungen zu prüfen

4. **Ressourcenkonflikte**
   - ❌ Feste Ports ohne Verfügbarkeitsprüfung
   - ✅ Dynamische Ports verwenden oder vor dem Binden prüfen

## Fehlerbehebung {#troubleshooting}

### Problem: Port bereits belegt {#issue-port-already-in-use}
```bash
# Find process using port
lsof -i :3000

# Kill process or use different port
xec config set ports.app 3001
```

### Problem: Container-Berechtigungen {#issue-container-permissions}
```yaml
# Fix volume permissions
services:
  app:
    user: "${UID}:${GID}"
    volumes:
      - .:/app:delegated
```

### Problem: Langsame Dateisynchronisierung {#issue-slow-file-syncing}
```yaml
# Optimize Docker volume performance
volumes:
  - .:/app:cached  # For read-heavy workloads
  - ./src:/app/src:delegated  # For write-heavy workloads
```

### Problem: Umgebungsvariablen werden nicht geladen {#issue-environment-variables-not-loading}
```javascript
// Check environment loading
await $`xec run env:check`;

// Debug specific variable
console.log(process.env.MY_VAR);
```

## Verwandte Anleitungen {#related-guides}

- [Debugging](./debugging.md) - Xec-Skripte debuggen
- [Container-Orchestrierung](../infrastructure/container-orchestration.md) - Erweiterte Docker-Workflows
