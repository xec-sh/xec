---
sidebar_position: 2
title: "Environnements de développement locaux"
description: "Configurer et gérer des environnements de développement locaux avec Xec"
slug: "/fr/docs/guides/development/dev-environments"
locale: "fr"
canonicalId: "guides/development/dev-environments"
canonicalSha256: "90db1e9e3f825d20"
---

# Environnements de développement locaux {#local-development-environments}

## Problème {#problem}

Les équipes de développement ont besoin d'environnements locaux cohérents et reproductibles qui correspondent à la production. La configuration manuelle entraîne des problèmes de type « ça marche sur ma machine », une dérive de configuration et une perte de temps lors de l'intégration de nouveaux développeurs.

## Prérequis {#prerequisites}

- CLI Xec installée (`npm install -g --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10`)
- Docker installé (pour les environnements basés sur des conteneurs)
- Compréhension de base de la configuration Xec

## Solution {#solution}

### Étape 1 : Initialiser votre environnement de développement {#step-1-initialize-your-development-environment}

Créez un fichier `.xec/config.yaml` pour définir votre environnement de développement :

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

### Étape 2 : Créer des scripts propres à l'environnement {#step-2-create-environment-specific-scripts}

Créez des scripts de développement dans `.xec/scripts/dev-setup.js` :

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

### Étape 3 : Gérer plusieurs environnements {#step-3-manage-multiple-environments}

Créez des profils pour différents scénarios de développement :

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

### Étape 4 : Développement basé sur des conteneurs {#step-4-container-based-development}

Pour un développement entièrement conteneurisé :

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

Utilisez-le avec Xec :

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

### Étape 5 : Rechargement à chaud et surveillance de fichiers {#step-5-hot-reload-and-file-watching}

Utilisez l'observateur de la CLI pour exécuter une commande, une tâche ou un script lorsque les sources changent.
L'observateur local prend en charge le filtrage anti-rebond et un mode d'interrogation explicite.

```bash
xec watch local src tests --pattern '*.ts' --command 'npm run check' --debounce 1000 --initial
```

Sur un système de fichiers où les notifications natives de modification ne sont pas fiables, choisissez l'interrogation.

```bash
xec watch local src tests --pattern '*.ts' --command 'npm run check' --poll --interval 1000
```

Laissez la commande de vérification responsable de ses propres dépendances de build et de test. Pour une tâche nommée, utilisez `--task check` avec la déclaration de tâche Xec du projet.

## Bonnes pratiques {#best-practices}

1. **Versionner votre environnement**
   - Validez toujours `.xec/config.yaml` dans Git
   - Utilisez des modèles `.env.example`
   - Documentez les prérequis propres à l'environnement

2. **Isoler les dépendances**
   - Utilisez des conteneurs pour les services
   - Évitez les installations globales
   - Épinglez explicitement les versions

3. **Tout automatiser**
   - Configuration en une seule commande
   - Contrôles de santé automatisés
   - Scripts autodocumentés

4. **Parité des environnements**
   - Alignez les versions sur la production
   - Utilisez la même structure de configuration
   - Testez avec des données proches de la production

5. **Boucles de retour rapides**
   - Rechargement à chaud pour les modifications de code
   - Exécutions automatiques de tests
   - Notifications d'erreur instantanées

## Pièges courants {#common-pitfalls}

1. **Chemins codés en dur**
   - ❌ `/Users/john/projects/myapp`
   - ✅ Utilisez des chemins relatifs ou `${XEC_PROJECT_ROOT}`

2. **Contrôles de santé manquants**
   - ❌ Supposer que les services sont immédiatement prêts
   - ✅ Attendez toujours que les services soient sains

3. **Fichiers d'environnement non validés**
   - ❌ Oublier de mettre à jour `.env.example`
   - ✅ Utilisez des hooks git pour vérifier les mises à jour

4. **Conflits de ressources**
   - ❌ Ports fixes sans vérifier leur disponibilité
   - ✅ Utilisez des ports dynamiques ou vérifiez avant de lier

## Dépannage {#troubleshooting}

### Problème : Port déjà utilisé {#issue-port-already-in-use}
```bash
# Find process using port
lsof -i :3000

# Kill process or use different port
xec config set ports.app 3001
```

### Problème : Permissions des conteneurs {#issue-container-permissions}
```yaml
# Fix volume permissions
services:
  app:
    user: "${UID}:${GID}"
    volumes:
      - .:/app:delegated
```

### Problème : Synchronisation lente des fichiers {#issue-slow-file-syncing}
```yaml
# Optimize Docker volume performance
volumes:
  - .:/app:cached  # For read-heavy workloads
  - ./src:/app/src:delegated  # For write-heavy workloads
```

### Problème : Variables d'environnement non chargées {#issue-environment-variables-not-loading}
```javascript
// Check environment loading
await $`xec run env:check`;

// Debug specific variable
console.log(process.env.MY_VAR);
```

## Guides associés {#related-guides}

- [Débogage](./debugging.md) - Déboguer des scripts Xec
- [Orchestration de conteneurs](../infrastructure/container-orchestration.md) - Workflows Docker avancés
