---
sidebar_position: 2
title: "Ambienti di sviluppo locali"
description: "Configurazione e gestione degli ambienti di sviluppo locali con Xec"
slug: "/it/docs/guides/development/dev-environments"
locale: "it"
canonicalId: "guides/development/dev-environments"
canonicalSha256: "90db1e9e3f825d20"
---

# Ambienti di sviluppo locali {#local-development-environments}

## Problema {#problem}

I team di sviluppo hanno bisogno di ambienti locali coerenti e riproducibili che rispecchino la produzione. La configurazione manuale porta a problemi del tipo "funziona sulla mia macchina", deriva della configurazione e tempo sprecato per l'onboarding di nuovi sviluppatori.

## Prerequisiti {#prerequisites}

- CLI Xec installata (`npm install -g --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10`)
- Docker installato (per ambienti basati su container)
- Conoscenza di base della configurazione di Xec

## Soluzione {#solution}

### Passaggio 1: Inizializza il tuo ambiente di sviluppo {#step-1-initialize-your-development-environment}

Crea un file `.xec/config.yaml` per definire il tuo ambiente di sviluppo:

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

### Passaggio 2: Crea script specifici per l'ambiente {#step-2-create-environment-specific-scripts}

Crea gli script di sviluppo in `.xec/scripts/dev-setup.js`:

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

### Passaggio 3: Gestisci più ambienti {#step-3-manage-multiple-environments}

Crea profili per diversi scenari di sviluppo:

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

### Passaggio 4: Sviluppo basato su container {#step-4-container-based-development}

Per uno sviluppo completamente containerizzato:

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

Utilizzalo con Xec:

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

### Passaggio 5: Hot reload e monitoraggio dei file {#step-5-hot-reload-and-file-watching}

Usa il watcher della CLI per eseguire un comando, un task o uno script quando i sorgenti cambiano.
Il watcher locale supporta il debouncing e una modalità di polling esplicita.

```bash
xec watch local src tests --pattern '*.ts' --command 'npm run check' --debounce 1000 --initial
```

Su un filesystem in cui le notifiche di modifica native non sono affidabili, scegli il polling.

```bash
xec watch local src tests --pattern '*.ts' --command 'npm run check' --poll --interval 1000
```

Mantieni il comando di verifica responsabile delle proprie dipendenze di build e test. Per un task con nome, usa `--task check` con la dichiarazione del task Xec del progetto.

## Buone pratiche {#best-practices}

1. **Tieni sotto controllo di versione il tuo ambiente**
   - Esegui sempre il commit di `.xec/config.yaml`
   - Usa template `.env.example`
   - Documenta i requisiti specifici dell'ambiente

2. **Isola le dipendenze**
   - Usa container per i servizi
   - Evita installazioni globali
   - Fissa esplicitamente le versioni

3. **Automatizza tutto**
   - Configurazione con un solo comando
   - Controlli di integrità automatizzati
   - Script auto-documentanti

4. **Parità tra ambienti**
   - Allinea le versioni a quelle di produzione
   - Usa la stessa struttura di configurazione
   - Testa con dati simili alla produzione

5. **Cicli di feedback rapidi**
   - Hot reload per le modifiche al codice
   - Esecuzione automatica dei test
   - Notifiche immediate degli errori

## Errori comuni {#common-pitfalls}

1. **Percorsi hardcoded**
   - ❌ `/Users/john/projects/myapp`
   - ✅ Usa percorsi relativi o `${XEC_PROJECT_ROOT}`

2. **Controlli di integrità mancanti**
   - ❌ Dare per scontato che i servizi siano pronti immediatamente
   - ✅ Attendi sempre che i servizi siano sani

3. **File d'ambiente non committati**
   - ❌ Dimenticare di aggiornare `.env.example`
   - ✅ Usa hook Git per verificare gli aggiornamenti

4. **Conflitti di risorse**
   - ❌ Porte fisse senza verificarne la disponibilità
   - ✅ Usa porte dinamiche o verifica prima di effettuare il bind

## Risoluzione dei problemi {#troubleshooting}

### Problema: Porta già in uso {#issue-port-already-in-use}
```bash
# Find process using port
lsof -i :3000

# Kill process or use different port
xec config set ports.app 3001
```

### Problema: Permessi del container {#issue-container-permissions}
```yaml
# Fix volume permissions
services:
  app:
    user: "${UID}:${GID}"
    volumes:
      - .:/app:delegated
```

### Problema: Sincronizzazione lenta dei file {#issue-slow-file-syncing}
```yaml
# Optimize Docker volume performance
volumes:
  - .:/app:cached  # For read-heavy workloads
  - ./src:/app/src:delegated  # For write-heavy workloads
```

### Problema: Variabili d'ambiente non caricate {#issue-environment-variables-not-loading}
```javascript
// Check environment loading
await $`xec run env:check`;

// Debug specific variable
console.log(process.env.MY_VAR);
```

## Guide correlate {#related-guides}

- [Debug](./debugging.md) - Debug degli script Xec
- [Orchestrazione dei container](../infrastructure/container-orchestration.md) - Workflow Docker avanzati
