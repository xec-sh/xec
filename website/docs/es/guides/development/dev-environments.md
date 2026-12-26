---
sidebar_position: 2
title: "Entornos de desarrollo local"
description: "Configuración y gestión de entornos de desarrollo local con Xec"
slug: "/es/docs/guides/development/dev-environments"
locale: "es"
canonicalId: "guides/development/dev-environments"
canonicalSha256: "90db1e9e3f825d20"
---

# Entornos de desarrollo local {#local-development-environments}

## Problema {#problem}

Los equipos de desarrollo necesitan entornos locales consistentes y reproducibles que coincidan con producción. La configuración manual provoca problemas del tipo «en mi máquina funciona», desviación de configuración y pérdida de tiempo al incorporar a nuevos desarrolladores.

## Requisitos previos {#prerequisites}

- CLI de Xec instalada (`npm install -g --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10`)
- Docker instalado (para entornos basados en contenedores)
- Conocimientos básicos de configuración de Xec

## Solución {#solution}

### Paso 1: Inicializa tu entorno de desarrollo {#step-1-initialize-your-development-environment}

Crea un archivo `.xec/config.yaml` para definir tu entorno de desarrollo:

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

### Paso 2: Crea scripts específicos del entorno {#step-2-create-environment-specific-scripts}

Crea scripts de desarrollo en `.xec/scripts/dev-setup.js`:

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

### Paso 3: Gestiona múltiples entornos {#step-3-manage-multiple-environments}

Crea perfiles para diferentes escenarios de desarrollo:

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

### Paso 4: Desarrollo basado en contenedores {#step-4-container-based-development}

Para un desarrollo completamente en contenedores:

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

Úsalo con Xec:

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

### Paso 5: Recarga en caliente y vigilancia de archivos {#step-5-hot-reload-and-file-watching}

Usa el observador de la CLI para ejecutar un comando, tarea o script cuando cambien los archivos fuente.
El observador local admite anti-rebote (debouncing) y un modo explícito de sondeo (polling).

```bash
xec watch local src tests --pattern '*.ts' --command 'npm run check' --debounce 1000 --initial
```

En un sistema de archivos donde las notificaciones nativas de cambios no sean fiables, elige el sondeo.

```bash
xec watch local src tests --pattern '*.ts' --command 'npm run check' --poll --interval 1000
```

Mantén el comando de comprobación responsable de sus propias dependencias de compilación y pruebas. Para
una tarea con nombre, usa `--task check` con la declaración de tarea de Xec del proyecto.

## Mejores prácticas {#best-practices}

1. **Controla versiones de tu entorno**
   - Haz siempre commit de `.xec/config.yaml`
   - Usa plantillas `.env.example`
   - Documenta los requisitos específicos del entorno

2. **Aísla las dependencias**
   - Usa contenedores para servicios
   - Evita instalaciones globales
   - Fija las versiones explícitamente

3. **Automatízalo todo**
   - Configuración con un solo comando
   - Comprobaciones de salud automatizadas
   - Scripts autodocumentados

4. **Paridad entre entornos**
   - Haz coincidir las versiones de producción
   - Usa la misma estructura de configuración
   - Prueba con datos similares a los de producción

5. **Ciclos de retroalimentación rápidos**
   - Recarga en caliente para cambios de código
   - Ejecución automática de pruebas
   - Notificaciones instantáneas de errores

## Errores comunes {#common-pitfalls}

1. **Rutas codificadas de forma fija**
   - ❌ `/Users/john/projects/myapp`
   - ✅ Usa rutas relativas o `${XEC_PROJECT_ROOT}`

2. **Falta de comprobaciones de salud**
   - ❌ Asumir que los servicios están listos de inmediato
   - ✅ Espera siempre a que los servicios estén saludables

3. **Archivos de entorno sin commit**
   - ❌ Olvidar actualizar `.env.example`
   - ✅ Usa hooks de git para comprobar actualizaciones

4. **Conflictos de recursos**
   - ❌ Puertos fijos sin comprobar disponibilidad
   - ✅ Usa puertos dinámicos o comprueba antes de enlazar

## Solución de problemas {#troubleshooting}

### Problema: Puerto ya en uso {#issue-port-already-in-use}
```bash
# Find process using port
lsof -i :3000

# Kill process or use different port
xec config set ports.app 3001
```

### Problema: Permisos del contenedor {#issue-container-permissions}
```yaml
# Fix volume permissions
services:
  app:
    user: "${UID}:${GID}"
    volumes:
      - .:/app:delegated
```

### Problema: Sincronización lenta de archivos {#issue-slow-file-syncing}
```yaml
# Optimize Docker volume performance
volumes:
  - .:/app:cached  # For read-heavy workloads
  - ./src:/app/src:delegated  # For write-heavy workloads
```

### Problema: Las variables de entorno no se cargan {#issue-environment-variables-not-loading}
```javascript
// Check environment loading
await $`xec run env:check`;

// Debug specific variable
console.log(process.env.MY_VAR);
```

## Guías relacionadas {#related-guides}

- [Depuración](./debugging.md) - Depuración de scripts de Xec
- [Orquestación de contenedores](../infrastructure/container-orchestration.md) - Flujos de trabajo avanzados con Docker
