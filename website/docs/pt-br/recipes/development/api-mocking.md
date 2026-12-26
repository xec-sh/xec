---
title: "Mock de APIs"
description: "Simule servidores de API e serviços para desenvolvimento e testes"
slug: "/pt-br/docs/recipes/development/api-mocking"
locale: "pt-br"
canonicalId: "recipes/development/api-mocking"
canonicalSha256: "1ca0dd694e66cdac"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/health/index.ts
---

# Receita de Mock de APIs {#api-mocking-recipe}

## Referência de Implementação {#implementation-reference}

Esta receita usa a API pública de execução do Xec e APIs padrão do Node. Seus pontos de entrada no Xec são:

- `packages/core/src/core/execution-engine.ts`
- `packages/ops/src/health/index.ts`

## Visão Geral {#overview}

Declare a ferramenta de mock escolhida no lockfile da aplicação e seus comandos de inicialização no package.json. Os exemplos abaixo usam scripts pertencentes ao projeto: mock:json, mock:wiremock, mock:express e mock:graphql. Eles mostram a orquestração com o Xec; a implementação do mock e os testes de suas rotas/esquemas pertencem à aplicação. Nenhuma dependência é instalada implicitamente em tempo de execução.

## Mock com JSON Server {#json-server-mock}

### Configuração Rápida do JSON Server {#quick-json-server-setup}

```typescript
import { mkdir, writeFile } from 'node:fs/promises';

await mkdir('.fixtures', { recursive: true });
await writeFile('.fixtures/api.json', JSON.stringify({
  users: [
    { id: '1', name: 'Alice', email: 'alice@example.invalid' },
    { id: '2', name: 'Bob', email: 'bob@example.invalid' }
  ]
}, null, 2));
// The project's mock:json script starts its pinned JSON Server on loopback.
// Keep it in the foreground so failure and cancellation propagate through Xec.
await $`npm run mock:json`;
```

### JSON Server com Docker {#json-server-with-docker}

```typescript
// docker-compose.mock.yml belongs to the project: pin its image, publish only
// a loopback test port, and mount .fixtures/api.json read-only.
await $`docker compose -f docker-compose.mock.yml up -d --wait`;
await $`docker compose -f docker-compose.mock.yml ps`;
```

## Configuração do WireMock {#wiremock-setup}

### WireMock para Mocks Complexos {#wiremock-for-complex-mocking}

```typescript
import { mkdir, writeFile } from 'node:fs/promises';

await mkdir('.fixtures/wiremock/mappings', { recursive: true });
const login = {
  request: {
    method: 'POST',
    url: '/api/auth/login',
    bodyPatterns: [
      { matchesJsonPath: '$.email' },
      { matchesJsonPath: '$.password' }
    ]
  },
  response: {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
    jsonBody: { token: 'synthetic-test-token' }
  }
};
await writeFile('.fixtures/wiremock/mappings/login.json', JSON.stringify(login, null, 2));
// The application owns the pinned WireMock dependency/container and its mount.
await $`npm run mock:wiremock`;
```

## Servidor Mock Personalizado com Express {#custom-express-mock-server}

### Servidor Express com TypeScript {#express-server-with-typescript}

```typescript
// Keep the mock server as an ordinary application module, with declared
// Express dependencies and its own route tests. Xec orchestrates that module.
await $`npm run typecheck:mock`;
await $`npm run mock:express`;
```

### Executando o Servidor Personalizado {#running-the-custom-server}

```typescript
// mock:express must bind 127.0.0.1 and honor PORT; do not expose test fixtures publicly.
await $`npm run mock:express`.env({ HOST: '127.0.0.1', PORT: '3001' });
```

## Servidor Mock GraphQL {#graphql-mock-server}

### Mock com Apollo Server {#apollo-server-mock}

```typescript
// The project's GraphQL schema/resolvers remain in a tested module. Do not
// generate source strings or install dependencies at runtime in the orchestrator.
await $`npm run test:mock-schema`;
await $`npm run mock:graphql`;
```

## Testando com APIs Simuladas {#testing-with-mock-apis}

### Exemplo de Teste de Integração {#integration-test-example}

```typescript
import { HealthChecker } from '@xec-sh/ops';
import { getExecutionSignal } from '@xec-sh/core';

const stop = new AbortController();
const inherited = getExecutionSignal();
const signal = inherited ? AbortSignal.any([stop.signal, inherited]) : stop.signal;
const server = $`npm run mock:json`.env({ HOST: '127.0.0.1', PORT: '3001' })
  .signal(signal).nothrow().start();
try {
  await HealthChecker.create().http('http://127.0.0.1:3001/users', { timeout: 1000 })
    .waitUntilHealthy({ timeout: 10_000, interval: 100, signal });
  const response = await fetch('http://127.0.0.1:3001/users', { signal: AbortSignal.any([signal, AbortSignal.timeout(2000)]) });
  if (!response.ok) throw new Error(`Mock returned HTTP ${response.status}`);
  const users: unknown = await response.json();
  if (!Array.isArray(users) || users.length !== 2) throw new Error('Expected both configured fixture users');
  await $`npm run test:api`.env({ API_URL: 'http://127.0.0.1:3001' }).signal(signal);
} finally {
  stop.abort();
  await server; // Terminate only the process owned here; never pkill by command name.
}
```

## Configuração do Serviço de Mock {#mock-service-configuration}

### Configuração do Xec {#xec-configuration}

Salve o exemplo de integração como `scripts/test-api.ts`. Cada comando de servidor é executado em primeiro plano; o dono desse processo também é responsável pelo seu encerramento. Não é necessária nenhuma busca por nome de processo nem `pkill` global.

```yaml
version: '1.0'
tasks:
  mock:json:
    command: npm run mock:json
  mock:wiremock:
    command: npm run mock:wiremock
  mock:graphql:
    command: npm run mock:graphql
  test:api:
    description: Start one owned mock, await health, test and clean up
    command: xec run scripts/test-api.ts
```

## Características de Desempenho {#performance-characteristics}

### Desempenho do Servidor Mock {#mock-server-performance}

Meça a implementação de mock selecionada com o formato real de fixtures e a concorrência de requisições da aplicação.

### Tempos de Resposta {#response-times}

Use prazos explícitos de prontidão e de requisição. Latência artificial deve ser um cenário declarado do mock, não um sleep fixo substituindo a verificação de aceitação do servidor.

### Uso de Recursos {#resource-usage}

Vincule mocks à interface de loopback e limpe apenas processos e contêineres próprios. O Xec não fornece um roteador HTTP de aplicação nem empacota Express, Apollo, JSON Server ou WireMock.

## Boas Práticas {#best-practices}

1. **Controle de Versão dos Dados de Mock**
   - Mantenha `db.json` no git
   - Use `.gitignore` para dados gerados
   - Mantenha scripts de seed

2. **Respostas de Mock Consistentes**
   - Use IDs determinísticos
   - Timestamps consistentes
   - Cenários de erro previsíveis

3. **Separação de Ambientes**
   - Portas diferentes para mocks diferentes
   - Configurações específicas por ambiente
   - Convenções de nomenclatura claras

4. **Gerenciamento de Estado do Mock**
   - Redefina entre execuções de teste
   - Recursos de snapshot e restauração
   - Endpoints claros de estado

## Solução de Problemas {#troubleshooting}

### Problemas Comuns {#common-issues}

1. **Conflitos de Porta**
   ```bash
   # Find process using port
   lsof -i :3000
   # Kill process
   kill -9 <PID>
   ```

2. **Corrupção de Dados de Mock**
   ```bash
   # Restore from backup
   cp db.backup.json db.json
   # Restart server
   ```

3. **Problemas de Rede Docker**
   ```bash
   # Use host network
   docker run --network host ...
   ```

## Receitas Relacionadas {#related-recipes}

- [Configuração de Banco de Dados](./database-setup.md) - Configuração de banco de dados
- [Dados de Teste](./test-data.md) - Gerar dados de teste
- [Hot Reload](./hot-reload.md) - Fluxo de trabalho de desenvolvimento
- [GitHub Actions](../integration/github-actions.md) - CI/CD com mocks

## Veja Também {#see-also}

- [Operações HTTP](../../scripting/basics/command-execution.md)
- [Targets Docker](../../targets/docker/overview.md)
- [Guia de Testes](../../guides/automation/testing.md)
