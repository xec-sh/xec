---
sidebar_position: 2
title: "Ambientes de Desenvolvimento Local"
description: "Configurando e gerenciando ambientes de desenvolvimento local com o Xec"
slug: "/pt-br/docs/guides/development/dev-environments"
locale: "pt-br"
canonicalId: "guides/development/dev-environments"
canonicalSha256: "90db1e9e3f825d20"
---

# Ambientes de Desenvolvimento Local {#local-development-environments}

## Problema {#problem}

Equipes de desenvolvimento precisam de ambientes locais consistentes e reproduzíveis que correspondam à produção. A configuração manual gera problemas do tipo "funciona na minha máquina", desvio de configuração e perda de tempo no onboarding de novos desenvolvedores.

## Pré-requisitos {#prerequisites}

- CLI do Xec instalada (`npm install -g --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10`)
- Docker instalado (para ambientes baseados em contêineres)
- Conhecimento básico da configuração do Xec

## Solução {#solution}

### Passo 1: Inicialize Seu Ambiente de Desenvolvimento {#step-1-initialize-your-development-environment}

Crie um arquivo `.xec/config.yaml` para definir seu ambiente de desenvolvimento:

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

### Passo 2: Crie Scripts Específicos do Ambiente {#step-2-create-environment-specific-scripts}

Crie scripts de desenvolvimento em `.xec/scripts/dev-setup.js`:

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

### Passo 3: Gerencie Múltiplos Ambientes {#step-3-manage-multiple-environments}

Crie perfis para diferentes cenários de desenvolvimento:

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

### Passo 4: Desenvolvimento Baseado em Contêineres {#step-4-container-based-development}

Para desenvolvimento totalmente em contêineres:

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

Use com o Xec:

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

### Passo 5: Hot Reload e Observação de Arquivos {#step-5-hot-reload-and-file-watching}

Use o observador da CLI para executar um comando, tarefa ou script quando os fontes mudarem.
O observador local suporta debounce e um modo explícito de polling.

```bash
xec watch local src tests --pattern '*.ts' --command 'npm run check' --debounce 1000 --initial
```

Em um sistema de arquivos onde notificações nativas de alteração não são confiáveis, escolha polling.

```bash
xec watch local src tests --pattern '*.ts' --command 'npm run check' --poll --interval 1000
```

Mantenha o comando de verificação responsável por suas próprias dependências de build e teste. Para
uma tarefa nomeada, use `--task check` com a declaração de tarefa do Xec no projeto.

## Boas Práticas {#best-practices}

1. **Controle seu Ambiente em Versionamento**
   - Sempre faça commit do `.xec/config.yaml`
   - Use modelos `.env.example`
   - Documente requisitos específicos do ambiente

2. **Isole Dependências**
   - Use contêineres para serviços
   - Evite instalações globais
   - Fixe versões explicitamente

3. **Automatize Tudo**
   - Configuração com um único comando
   - Verificações de integridade automatizadas
   - Scripts autodocumentados

4. **Paridade de Ambientes**
   - Mantenha as mesmas versões da produção
   - Use a mesma estrutura de configuração
   - Teste com dados semelhantes aos de produção

5. **Ciclos de Feedback Rápidos**
   - Hot reload para alterações de código
   - Execuções automáticas de testes
   - Notificações instantâneas de erros

## Armadilhas Comuns {#common-pitfalls}

1. **Caminhos Fixos (Hardcoded)**
   - ❌ `/Users/john/projects/myapp`
   - ✅ Use caminhos relativos ou `${XEC_PROJECT_ROOT}`

2. **Falta de Health Checks**
   - ❌ Presumir que os serviços estão prontos imediatamente
   - ✅ Sempre aguarde os serviços ficarem saudáveis

3. **Arquivos de Ambiente Sem Commit**
   - ❌ Esquecer de atualizar o `.env.example`
   - ✅ Use hooks do git para verificar atualizações

4. **Conflitos de Recursos**
   - ❌ Portas fixas sem verificar disponibilidade
   - ✅ Use portas dinâmicas ou verifique antes de fazer bind

## Solução de Problemas {#troubleshooting}

### Problema: Porta Já em Uso {#issue-port-already-in-use}
```bash
# Find process using port
lsof -i :3000

# Kill process or use different port
xec config set ports.app 3001
```

### Problema: Permissões de Contêiner {#issue-container-permissions}
```yaml
# Fix volume permissions
services:
  app:
    user: "${UID}:${GID}"
    volumes:
      - .:/app:delegated
```

### Problema: Sincronização Lenta de Arquivos {#issue-slow-file-syncing}
```yaml
# Optimize Docker volume performance
volumes:
  - .:/app:cached  # For read-heavy workloads
  - ./src:/app/src:delegated  # For write-heavy workloads
```

### Problema: Variáveis de Ambiente Não Estão Carregando {#issue-environment-variables-not-loading}
```javascript
// Check environment loading
await $`xec run env:check`;

// Debug specific variable
console.log(process.env.MY_VAR);
```

## Guias Relacionados {#related-guides}

- [Depuração](./debugging.md) - Depurando scripts Xec
- [Orquestração de Contêineres](../infrastructure/container-orchestration.md) - Fluxos avançados com Docker
