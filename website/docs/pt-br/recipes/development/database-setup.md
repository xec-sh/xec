---
title: "Configuração de Banco de Dados"
description: "Configuração e gerenciamento de bancos de dados locais com o Xec"
slug: "/pt-br/docs/recipes/development/database-setup"
locale: "pt-br"
canonicalId: "recipes/development/database-setup"
canonicalSha256: "95d40daa164153f3"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/health/index.ts
---

# Receita de Configuração de Banco de Dados {#database-setup-recipe}

## Referência de Implementação {#implementation-reference}

Esta receita usa a API pública de execução do Xec e as APIs padrão do Node. Seus pontos de entrada no Xec são:

- `packages/core/src/core/execution-engine.ts`
- `packages/ops/src/health/index.ts`

## Visão Geral {#overview}

Esta receita demonstra como configurar e gerenciar bancos de dados de desenvolvimento local usando a integração Docker do Xec. Ela cobre PostgreSQL, MySQL, MongoDB e Redis. Use apenas um projeto Compose isolado de desenvolvimento. Declare as variáveis de imagem/senha referenciadas em seu ambiente local, mantenha as credenciais fora do Git e implemente os scripts nomeados de migração/verificação da aplicação antes de invocá-los. A declaração completa do Compose é fornecida abaixo.

## Configuração do PostgreSQL {#postgresql-setup}

### Contêiner Básico de PostgreSQL {#basic-postgresql-container}

```typescript
// Use the reviewed Compose file below; up preserves the declared volume.
await $`docker compose -f compose.dev.yaml up -d --wait postgres`;
await $`docker compose -f compose.dev.yaml exec -T postgres psql -U developer -d myapp -v ON_ERROR_STOP=1 -c ${'SELECT 1'}`;
// Never remove an existing database container or volume merely to repeat setup.
```

### PostgreSQL com Docker Compose {#postgresql-with-docker-compose}

```yaml
services:
  postgres:
    image: ${POSTGRES_IMAGE:?set a compatible pinned PostgreSQL image}
    environment:
      POSTGRES_USER: developer
      POSTGRES_DB: myapp
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?set a development password}
    ports: ['127.0.0.1:5432:5432']
    volumes: ['postgres-data:/var/lib/postgresql/data']
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U developer -d myapp']
      interval: 2s
      timeout: 2s
      retries: 30
volumes:
  postgres-data: {}
```

```typescript
// setup-postgres-compose.ts
import { $ } from '@xec-sh/core';

async function setupPostgresCompose() {
  // Start PostgreSQL with compose
  await $`docker-compose up -d postgres`;

  // Wait for health check
  console.log('Waiting for PostgreSQL to be healthy...');
  await $`docker-compose exec -T postgres pg_isready -U developer`;

  // Load seed data
  console.log('Loading seed data...');
  await $`docker-compose exec -T postgres psql -U developer -d myapp -f /docker-entrypoint-initdb.d/seed.sql`;

  console.log('✅ PostgreSQL is ready with seed data!');
}

setupPostgresCompose().catch(console.error);
```

## Configuração do MySQL {#mysql-setup}

### MySQL com Dados Persistentes {#mysql-with-persistent-data}

```typescript
// The complete Compose file declares the image, volume and credentials.
await $`docker compose -f compose.dev.yaml up -d --wait mysql`;
// Application-owned migrations verify authentication and schema compatibility.
await $`npm run db:migrate:mysql`;
await $`npm run db:verify:mysql`;
```

## Configuração do MongoDB {#mongodb-setup}

### Replica Set do MongoDB {#mongodb-replica-set}

```typescript
await $`docker compose -f compose.dev.yaml up -d --wait mongodb`;
// Replica-set membership, authentication/keyfile and idempotent initialization
// belong to the application bootstrap; standalone ping is not proof of a replica set.
await $`npm run db:configure-mongo`;
await $`npm run db:verify-mongo`;
```

## Configuração do Redis {#redis-setup}

### Redis com Persistência {#redis-with-persistence}

```typescript
await $`docker compose -f compose.dev.yaml up -d --wait redis`;
const response = await $`docker compose -f compose.dev.yaml exec -T redis redis-cli ping`.text();
if (response.trim() !== 'PONG') throw new Error('Redis did not answer PONG');
// This loopback-only development example does not define production authentication.
```

## Stack Multi-Banco de Dados {#multi-database-stack}

### Stack Completa de Desenvolvimento {#complete-development-stack}

```yaml
# compose.dev.yaml — image references are chosen and pinned by the application.
services:
  postgres:
    image: ${POSTGRES_IMAGE:?set a compatible pinned image}
    environment:
      POSTGRES_USER: developer
      POSTGRES_DB: myapp
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?set a development password}
    ports: ['127.0.0.1:5432:5432']
    volumes: ['postgres-data:/var/lib/postgresql/data']
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U developer -d myapp']
      interval: 2s
      timeout: 2s
      retries: 30
  mysql:
    image: ${MYSQL_IMAGE:?set a compatible pinned image}
    environment:
      MYSQL_DATABASE: myapp
      MYSQL_ROOT_PASSWORD: ${MYSQL_ROOT_PASSWORD:?set a development password}
    ports: ['127.0.0.1:3306:3306']
    volumes: ['mysql-data:/var/lib/mysql']
    healthcheck:
      test: ['CMD-SHELL', 'MYSQL_PWD="$$MYSQL_ROOT_PASSWORD" mysqladmin ping --silent']
      interval: 2s
      timeout: 2s
      retries: 60
  mongodb:
    image: ${MONGO_IMAGE:?set a compatible pinned image}
    command: ['mongod', '--replSet', 'rs0', '--bind_ip_all']
    ports: ['127.0.0.1:27017:27017']
    volumes: ['mongo-data:/data/db']
    healthcheck:
      test: ['CMD', 'mongosh', '--quiet', '--eval', 'db.adminCommand({ping:1})']
      interval: 2s
      timeout: 2s
      retries: 30
  redis:
    image: ${REDIS_IMAGE:?set a compatible pinned image}
    command: ['redis-server', '--appendonly', 'yes']
    ports: ['127.0.0.1:6379:6379']
    volumes: ['redis-data:/data']
    healthcheck:
      test: ['CMD', 'redis-cli', 'ping']
      interval: 2s
      timeout: 2s
      retries: 30
volumes:
  postgres-data: {}
  mysql-data: {}
  mongo-data: {}
  redis-data: {}
```

```typescript
// scripts/setup-all-databases.ts
await $`docker compose -f compose.dev.yaml up -d --wait --wait-timeout 120`;
// These application-owned scripts verify schema/replica-set requirements.
await $`npm run db:configure-mongo`;
await $`npm run db:verify`;
console.log('Container health and application database acceptance passed');
```

## Gerenciamento de Banco de Dados {#database-management}

### Backup e Restauração {#backup-and-restore}

```typescript
// scripts/backup.ts and scripts/restore.ts are the complete examples in the
// Backup and Restore recipe; provide connection services and acceptance first.
await $`xec run scripts/backup.ts`;
// Restore into a separately provisioned empty test database, never reset the live volume.
```

### Monitoramento de Integridade {#health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .command('docker compose -f compose.dev.yaml exec -T postgres psql -U developer -d myapp -v ON_ERROR_STOP=1 -c "SELECT 1"', { timeout: 5000 })
  .command('docker compose -f compose.dev.yaml exec -T redis redis-cli ping', { timeout: 5000, contains: 'PONG' })
  .run();
console.log(report);
if (!report.healthy) throw new Error('Database acceptance failed');
```

## Configuração no Xec {#configuration-in-xec}

### Configuração de Tarefas {#task-configuration}

```yaml
version: '1.0'
tasks:
  db:setup:
    description: Start configured services and await healthchecks
    command: docker compose -f compose.dev.yaml up -d --wait
  db:stop:
    description: Stop services while retaining their containers and volumes
    command: docker compose -f compose.dev.yaml stop
  db:health:
    command: xec run scripts/db-health.ts
  db:backup:
    command: xec run scripts/backup.ts
```

## Características de Desempenho {#performance-characteristics}

### Tempos de Inicialização {#startup-times}

Use os healthchecks declarados e a aceitação via SQL; um sleep fixo não comprova prontidão.

### Uso de Recursos {#resource-usage}

Meça as imagens escolhidas e o volume real de dados. Defina limites do Compose adequados para a estação de trabalho e a carga de trabalho.

### Operações Docker {#docker-operations}

`up --wait` encerra com erro se o contrato de integridade configurado falhar. Ele não substitui as migrações da aplicação nem a aceitação do replica set. Mantenha os volumes nas paradas/inicializações normais e revise a compatibilidade de versões antes de trocar de imagem.

## Solução de Problemas {#troubleshooting}

### Problemas Comuns {#common-issues}

1. **Porta já em uso**: inspecione quem está ouvindo na porta e escolha um mapeamento de loopback diferente. Não encerre um banco de dados não relacionado.
   ```bash
   lsof -i :5432
   docker compose -f compose.dev.yaml ps
   ```
2. **Um projeto Compose existente tem o mesmo nome**: selecione um nome de projeto distinto de forma consistente em todos os comandos. Inspecione o projeto existente antes de alterá-lo.
3. **Permissões de volume**: inspecione os logs do contêiner e o proprietário do volume; corrija a divergência específica. Excluir o volume destrói os dados e não é uma correção de permissões.
   ```bash
   docker compose -f compose.dev.yaml logs postgres
   ```
4. **Timeout de integridade**: inspecione a verificação que falhou, a imagem, os recursos disponíveis e os logs do banco de dados. Aumente o tempo limite apenas após entender a falha.

## Receitas Relacionadas {#related-recipes}

- [Hot Reload](./hot-reload.md) - Desenvolvimento com monitoramento de arquivos
- [API Mocking](./api-mocking.md) - Servidores de API simulados
- [Dados de Teste](./test-data.md) - Gere dados de teste
- [Deploy Docker](../deployment/docker-deploy.md) - Implantação em produção

## Veja Também {#see-also}

- [Documentação do Adaptador Docker](../../core/execution-engine/adapters/docker-adapter.md)
- [Integração com Docker Compose](../../targets/docker/compose-integration.md)
- [Ciclo de Vida de Contêineres](../../targets/docker/container-lifecycle.md)
