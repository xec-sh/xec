---
title: "Padrões Comuns e Boas Práticas"
description: "Padrões de design e boas práticas para automação com Xec"
slug: "/pt-br/docs/patterns"
locale: "pt-br"
canonicalId: "patterns/index"
canonicalSha256: "137b490295cc5fa4"
---

# Padrões Comuns e Boas Práticas {#common-patterns--best-practices}

## Visão Geral {#overview}

Esta seção aborda padrões comuns, boas práticas e abordagens de design para construir automações robustas com o Xec.

## Categorias de Padrões {#pattern-categories}

### Padrões de Execução {#execution-patterns}
- [Tratamento de Erros](../guides/advanced/error-handling.md) - Gerenciamento robusto de erros
- [Execução Paralela](../core/execution-engine/performance/parallel-execution.md) - Execução concorrente de comandos
- [Padrões Assíncronos](../scripting/patterns/async-patterns.md) - Uso de async/await

### Padrões de Destino {#target-patterns}
- [Execução em Múltiplos Destinos](../guides/infrastructure/multi-environment.md#running-one-step-against-many-targets) - Executando uma etapa em vários hosts
- [Tratamento de Falhas de Destino](../guides/infrastructure/multi-environment.md#naming-which-target-failed) - Interpretando falhas corretamente e interrompendo um rollout cedo
- [Pipelines em Múltiplos Estágios](../guides/infrastructure/multi-environment.md#stages-that-depend-on-each-other) - Estágios que dependem uns dos outros

### Padrões de Dados {#data-patterns}
- [Processamento de Streams](../scripting/patterns/streaming.md) - Manipulação de dados em tempo real
- [Operações de Arquivos](../core/execution-engine/features/file-operations.md) - Gerenciamento de arquivos entre ambientes
- [Gerenciamento de Segredos](../commands/built-in/secrets.md) - Manipulação segura de credenciais

### Padrões de Fluxo de Trabalho {#workflow-patterns}
- [Encadeamento de Comandos](../scripting/patterns/chaining.md) - Padrões de encadeamento de métodos
- [Tratamento de Erros](../scripting/patterns/error-handling.md) - Padrões try/catch
- [Automação de Tarefas](../guides/automation/first-automation.md) - Construindo fluxos de automação

### Padrões de Integração {#integration-patterns}
- [Integração com CI/CD](../guides/automation/ci-cd-pipelines.md) - Automação de pipelines
- [Operações de Banco de Dados](../recipes/development/database-setup.md) - Automação de banco de dados
- [Orquestração de Contêineres](../guides/infrastructure/container-orchestration.md) - Padrões Docker/K8s
- [Automação de Deploy](../guides/automation/deployment.md) - Padrões de deploy

## Exemplos Rápidos {#quick-examples}

### Padrão de Tratamento de Erros {#error-handling-pattern}

```typescript
import { retry } from '@xec-sh/ops';

// Retry a read-only probe. A deployment retry needs its own idempotency contract.
async function probeWithRetry(host: string) {
  return retry(() => $.ssh({ host, username: 'deploy' })
    `curl --fail --silent http://localhost:3000/health`.timeout(5000), {
      maxAttempts: 3,
      initialDelay: 1000
    });
}
```

### Padrão de Execução Paralela {#parallel-execution-pattern}

```typescript
// Execute commands across multiple targets in parallel
async function healthCheckAll(targets: string[]) {
  const results = await Promise.allSettled(
    targets.map(async target => {
      const result = await $.ssh(target)`
        echo "=== System Health ===" &&
        uptime &&
        df -h / &&
        free -m &&
        systemctl status app
      `.nothrow();

      return {
        target,
        healthy: result.exitCode === 0,
        output: result.stdout,
        error: result.stderr
      };
    })
  );

  // Process results
  const summary = results.map((result, i) => {
    if (result.status === 'fulfilled') {
      return result.value;
    } else {
      return {
        target: targets[i],
        healthy: false,
        error: result.reason
      };
    }
  });

  return summary;
}
```

### Padrão de Pipeline {#pipeline-pattern}

```typescript
// Build a data processing pipeline
async function processLogs(logFile: string) {
  const lines = await $`
    cat ${logFile} |
    grep ERROR |
    awk '{print $1, $2, $NF}' |
    sort |
    uniq -c |
    sort -rn |
    head -20
  `.lines();

  return lines.map(line => {
    const [count, date, time, error] = line.trim().split(/\s+/);
    return { count: parseInt(count), date, time, error };
  });
}
```

### Padrão de Gerenciamento de Estado {#state-management-pattern}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('validate')
  .step('types', { run: 'npm run typecheck' })
  .step('tests', { run: 'npm test', dependsOn: ['types'] })
  .step('build', { run: 'npm run build', dependsOn: ['tests'] })
  .run();
console.log(result.steps.map(({ name, success, duration }) => ({ name, success, duration })));
if (!result.success) throw new Error('Validation failed');
// This result is an in-memory report, not durable deployment or rollback state.
```

### Padrão de Processamento de Streams {#stream-processing-pattern}

```typescript
import { createInterface } from 'node:readline';
import { createReadStream } from 'node:fs';

async function inspectLogs(file: string) {
  const input = createReadStream(file, { encoding: 'utf8' });
  const lines = createInterface({ input, crlfDelay: Infinity });
  try {
    for await (const line of lines) {
      if (!line.trim()) continue;
      const entry: unknown = JSON.parse(line);
      if (typeof entry !== 'object' || entry === null || !('level' in entry)) {
        throw new Error('Invalid log entry');
      }
      if (entry.level === 'error') console.error(entry);
    }
  } finally {
    lines.close();
    input.destroy();
  }
}
```

## Boas Práticas {#best-practices}

### 1. Tratamento de Erros {#1-error-handling}

Trate falhas esperadas e preserve as inesperadas:

```typescript
// Ordinary execution throws on a nonzero exit; preserve that failure.
try {
  await $`npm run deploy`;
} catch (error) {
  console.error('Deployment failed:', error instanceof Error ? error.message : String(error));
  // Invoke recovery only when its application-specific preconditions are known.
  throw error;
}

// Use nothrow only when the exit code is an expected decision input.
const test = await $`npm test`.nothrow();
if (!test.ok) throw new Error(`Tests exited ${test.exitCode}`);
```

### 2. Gerenciamento de Recursos {#2-resource-management}

Sempre limpe os recursos:

```typescript
import { ExecutionEngine } from '@xec-sh/core';

// Dispose an engine that this function owns, not a derivative of shared global $.
const engine = new ExecutionEngine();
try {
  await engine.execute({ command: 'node --version' });
} finally {
  await engine.dispose();
}
```

### 3. Configuração de Timeout {#3-timeout-configuration}

Defina timeouts adequados:

```typescript
import { config } from '@xec-sh/ops';

await config.load();
const timeout = config.get<number>('vars.backupTimeoutMs') ?? 600_000;
if (!Number.isSafeInteger(timeout) || timeout < 1) throw new Error('Invalid backupTimeoutMs');
await $`npm run backup`.timeout(timeout);
```

### 4. Logging e Monitoramento {#4-logging-and-monitoring}

Adicione logging abrangente:

```typescript
const environment = args[0];
if (environment !== 'staging' && environment !== 'production') throw new Error('Select an environment');
const startTime = Date.now();
try {
  await $`npm run ${`deploy:${environment}`}`;
  log.success(`Deployment completed in ${Date.now() - startTime} ms`);
} catch (error) {
  log.error(`Deployment failed after ${Date.now() - startTime} ms`);
  throw error;
}
```

### 5. Gerenciamento de Configuração {#5-configuration-management}

Externalize a configuração:

```typescript
import { targets } from '@xec-sh/ops';

// Resolve the exact configured target. An absent target is an error.
await targets.exec('hosts.production', 'cd /srv/app && npm run deploy');
```

## Antipadrões a Evitar {#anti-patterns-to-avoid}

### 1. Ignorar Códigos de Saída {#1-ignoring-exit-codes}

```typescript
// Ordinary execution already stops on failure.
await $`npm test`;
await $`npm run deploy`;

// If nothrow is necessary, test the returned result explicitly.
const result = await $`npm test`.nothrow();
if (!result.ok) throw new Error(`Tests failed: exit ${result.exitCode}`);
```

### 2. Sem Timeout em Operações Longas {#2-no-timeout-on-long-operations}

```typescript
// ❌ Bad - No timeout
await $`long-running-task`;

// ✅ Good - Set timeout
await $`long-running-task`.timeout(300000);
```

### 3. Misturar Responsabilidades {#3-mixing-concerns}

```typescript
async function build() { await $`npm run build`; }
async function test() { await $`npm test`; }
async function deploy() { await $`npm run deploy`; }
await test();
await build();
await deploy();
```

## Padrões de Desempenho {#performance-patterns}

### Reutilização de Conexões {#connection-reuse}

```typescript
// Derive both commands from the same SSH engine; the root manages the pool.
const server = $.ssh({ host: 'server.example.com', username: 'deploy' });
await server`node --version`;
await server`df -h`;
// The Xec CLI owns final disposal of its global engine.
```

### Operações em Lote {#batch-operations}

```typescript
async function inspectHosts(servers: string[]) {
  return $.parallel.map(servers,
    host => $.ssh({ host, username: 'deploy' })`node --version`.timeout(5000),
    { maxConcurrency: 4 }
  );
}
```

## Padrões de Segurança {#security-patterns}

### Gerenciamento de Segredos {#secret-management}

```typescript
const apiKey = process.env.API_KEY;
if (!apiKey) throw new Error('API_KEY is required');
// An environment variable keeps the value out of command arguments.
await $`npm run deploy`.env({ API_KEY: apiKey });
```

### Validação de Entrada {#input-validation}

```typescript
async function inspectHost(host: string) {
  if (!/^[a-zA-Z0-9.-]+$/.test(host)) throw new Error('Invalid hostname');
  // A fixed command is safer than accepting arbitrary shell text from a request.
  await $.ssh({ host, username: 'deploy' })`node --version`.timeout(5000);
}
```

## Padrões de Teste {#testing-patterns}

### Testes Unitários de Comandos {#unit-testing-commands}

```typescript
import { it, expect } from 'vitest';
import { $ } from '@xec-sh/core';

it('preserves arguments containing shell metacharacters', async () => {
  const value = 'a b; literal';
  const result = await $`${process.execPath} -e ${'console.log(process.argv[1])'} ${value}`;
  expect(result.stdout.trim()).toBe(value);
});
```

### Testes de Integração {#integration-testing}

```typescript
import { it, expect } from 'vitest';
import { $ } from '@xec-sh/core';
import { isDockerAvailable } from '@xec-sh/testing';

// Requires Docker and the alpine:3.22 image; this test owns its disposable container.
it.skipIf(!isDockerAvailable())('executes inside the test image', async () => {
  const result = await $.docker({ image: 'alpine:3.22', autoRemove: true })`echo test`;
  expect(result.stdout.trim()).toBe('test');
});
```

## Documentação Relacionada {#related-documentation}

- [Tratamento de Erros](../guides/advanced/error-handling.md) - Padrões detalhados de tratamento de erros
- [Execução Paralela](../core/execution-engine/performance/parallel-execution.md) - Estratégias de execução concorrente
- [Processamento de Streams](../scripting/patterns/streaming.md) - Processamento de dados em tempo real
- [Referência da API](../api/index.md) - Documentação da API principal
- [Exemplos](../recipes/index.md) - Exemplos práticos
