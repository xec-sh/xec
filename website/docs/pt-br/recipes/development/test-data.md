---
title: "Geração de Dados de Teste"
description: "Gere dados de teste realistas para desenvolvimento e testes"
slug: "/pt-br/docs/recipes/development/test-data"
locale: "pt-br"
canonicalId: "recipes/development/test-data"
canonicalSha256: "9532fcca1a54006b"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/core/src/core/execution-engine.ts
---

# Receita de Geração de Dados de Teste {#test-data-generation-recipe}

## Referência de Implementação {#implementation-reference}

Esta receita usa a API pública de execução do Xec e APIs padrão do Node. Seus pontos de entrada no Xec são:

- `apps/xec/src/commands/run.ts`
- `packages/core/src/core/execution-engine.ts`

## Visão Geral {#overview}

Esta receita demonstra como gerar dados de teste realistas para desenvolvimento e testes com fixtures determinísticos e streams padrão do Node, orquestrados pelo Xec. Se a aplicação precisar de nomes ou localidades realistas geradas, declare e teste um gerador dedicado nessa aplicação; o Xec não inclui o Faker.

## Geração Básica de Dados {#basic-data-generation}

### Geração de Dados de Usuários {#user-data-generation}

```typescript
// scripts/generate-users.ts
import { mkdir, writeFile } from 'node:fs/promises';

// Fixed values make failures reproducible; these addresses cannot receive email.
const users = Array.from({ length: 100 }, (_, index) => ({
  id: index + 1,
  name: `Fixture user ${index + 1}`,
  email: `user-${index + 1}@example.invalid`,
  role: index === 0 ? 'admin' : 'user',
  active: index % 10 !== 0
}));
await mkdir('.fixtures', { recursive: true });
await writeFile('.fixtures/users.json', JSON.stringify(users, null, 2));
```

### Geração de Dados de Produtos {#product-data-generation}

```typescript
// scripts/generate-products.ts
import { mkdir, writeFile } from 'node:fs/promises';

const categories = ['books', 'hardware', 'clothing'] as const;
const products = Array.from({ length: 100 }, (_, index) => ({
  id: index + 1,
  sku: `FIXTURE-${String(index + 1).padStart(4, '0')}`,
  name: `Fixture product ${index + 1}`,
  category: categories[index % categories.length],
  priceCents: 100 + index * 37,
  stock: index % 20
}));
await mkdir('.fixtures', { recursive: true });
await writeFile('.fixtures/products.json', JSON.stringify(products, null, 2));
```

## Geração de Dados Relacionais {#relational-data-generation}

### Dados de Pedidos e Transações {#order-and-transaction-data}

```typescript
// scripts/generate-orders.ts
import { mkdir, writeFile } from 'node:fs/promises';

// IDs refer to the deterministic 100-user and 100-product datasets above.
const orders = Array.from({ length: 250 }, (_, index) => ({
  id: index + 1,
  userId: (index % 100) + 1,
  productId: ((index * 7) % 100) + 1,
  quantity: (index % 3) + 1,
  state: index % 5 === 0 ? 'pending' : 'completed'
}));
await mkdir('.fixtures', { recursive: true });
await writeFile('.fixtures/orders.json', JSON.stringify(orders, null, 2));
```

## Geração de Séries Temporais {#time-series-data}

### Dados de Métricas e Análises {#metrics-and-analytics-data}

```typescript
// scripts/generate-metrics.ts
import { mkdir, writeFile } from 'node:fs/promises';

const start = Date.parse('2026-01-01T00:00:00Z');
const metrics = Array.from({ length: 1440 }, (_, minute) => ({
  timestamp: new Date(start + minute * 60_000).toISOString(),
  requests: 100 + (minute % 60),
  errors: minute % 17 === 0 ? 1 : 0
}));
await mkdir('.fixtures', { recursive: true });
await writeFile('.fixtures/metrics.json', JSON.stringify(metrics, null, 2));
```

## Povoamento de Banco de Dados (Seeding) {#database-seeding}

### Povoamento no PostgreSQL {#postgresql-seeding}

```typescript
// scripts/seed-postgres.ts
// The application's seed command owns schema validation, parameterized writes
// and transaction boundaries. It must reject non-test database configurations.
const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl) throw new Error('TEST_DATABASE_URL is required');
await $`npm run db:seed -- .fixtures`.env({ DATABASE_URL: databaseUrl });
await $`npm run db:verify-fixtures`.env({ DATABASE_URL: databaseUrl });
// No success is reported if either application command fails.
```

## Geração de Dados em Massa {#bulk-data-generation}

### Geração de Grandes Conjuntos de Dados {#large-dataset-generation}

```typescript
// scripts/generate-bulk.ts
import { mkdir } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

function* rows(count: number) {
  for (let id = 1; id <= count; id++) {
    yield JSON.stringify({ id, name: `Fixture ${id}`, active: id % 7 !== 0 }) + '\n';
  }
}
await mkdir('.fixtures', { recursive: true });
// pipeline observes backpressure and rejects file errors instead of claiming success.
await pipeline(Readable.from(rows(100_000)), createWriteStream('.fixtures/users.ndjson'));
```

## Gerenciamento de Dados de Teste {#test-data-management}

### Script de Limpeza de Dados {#data-cleanup-script}

```typescript
// scripts/cleanup-test-data.ts
import { rm } from 'node:fs/promises';

// Delete only this recipe's generated files. Database/Redis cleanup belongs to
// the application fixture lifecycle, never a generic TRUNCATE or FLUSHALL here.
for (const file of ['users.json', 'products.json', 'orders.json', 'metrics.json', 'users.ndjson']) {
  await rm(`.fixtures/${file}`, { force: true });
}
```

## Configuração {#configuration}

### Configuração de Tarefa do Xec {#xec-task-configuration}

Salve os exemplos acima em `scripts/` com os nomes abaixo. A tarefa de povoamento exige os scripts `db:seed` e `db:verify-fixtures` declarados pela aplicação e um banco de dados de teste isolado.

```yaml
version: '1.0'
tasks:
  data:generate:
    description: Generate deterministic fixtures
    steps:
      - name: Users
        command: xec run scripts/generate-users.ts
      - name: Products
        command: xec run scripts/generate-products.ts
      - name: Orders
        command: xec run scripts/generate-orders.ts
      - name: Metrics
        command: xec run scripts/generate-metrics.ts
  data:seed:
    command: xec run scripts/seed-postgres.ts
  data:cleanup:
    description: Remove only the fixture files generated by this recipe
    command: xec run scripts/cleanup-test-data.ts
```

## Características de Desempenho {#performance-characteristics}

### Desempenho de Geração {#generation-performance}

Meça o formato e a quantidade de registros pretendidos no runtime de destino. Nenhuma taxa genérica de registros por segundo se aplica a todos os geradores.

### Uso de Memória {#memory-usage}

Use o exemplo com streaming para arquivos grandes; os exemplos baseados em arrays mantêm intencionalmente seus pequenos conjuntos de dados na memória.

### Desempenho de E/S {#io-performance}

Aguarde a conclusão do stream e a aceitação do banco de dados separadamente. O verificador de seed da aplicação valida a contagem de registros inseridos e os relacionamentos.

## Boas Práticas {#best-practices}

1. **Geração Determinística**
   ```typescript
   const fixedEpoch = Date.parse('2026-01-01T00:00:00Z');
   console.log(new Date(fixedEpoch).toISOString());
   ```

2. **Relacionamentos Realistas**
   - Mantenha a integridade referencial
   - Use distribuições ponderadas
   - Siga as regras de negócio

3. **Otimização de Desempenho**
   - Faça streaming de grandes conjuntos de dados
   - Agrupe inserções no banco de dados em lotes
   - Use formatos apropriados (NDJSON para streaming)

4. **Variedade de Dados**
   - Inclua casos extremos
   - Varie as distribuições de dados
   - Teste condições de limite

## Receitas Relacionadas {#related-recipes}

- [Configuração de Banco de Dados](./database-setup.md) - Configuração de banco de dados
- [Simulação de API (Mocking)](./api-mocking.md) - Servidores simulados
- [Hot Reload](./hot-reload.md) - Fluxo de trabalho de desenvolvimento
- [Backup e Restauração](../maintenance/backup-restore.md) - Backup de dados

## Veja Também {#see-also}

- [Operações de Arquivo](../../scripting/basics/command-execution.md)
- [Processamento de Dados](../../scripting/patterns/streaming.md)
- [Guia de Testes](../../guides/automation/testing.md)
