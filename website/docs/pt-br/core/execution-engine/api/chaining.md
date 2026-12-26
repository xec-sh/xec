---
title: "Encadeamento"
description: "Encadeamento fluente de métodos no motor de execução"
slug: "/pt-br/docs/core/execution-engine/api/chaining"
locale: "pt-br"
canonicalId: "core/execution-engine/api/chaining"
canonicalSha256: "93d82661ce44b847"
---

# Encadeamento {#chaining}

O encadeamento de métodos permite uma composição de comandos fluente e legível, ligando múltiplas operações em uma única expressão.

## Visão Geral {#overview}

O suporte ao encadeamento (`packages/core/src/core/process-context.ts`) oferece:

- **Interface fluente** para código legível
- **Operações imutáveis** que evitam efeitos colaterais
- **Encadeamento com tipagem segura** e suporte a IntelliSense
- **Encadeamento condicional** com base em valores em tempo de execução
- **Composição de pipelines** para fluxos complexos
- **Propagação de erros** ao longo da cadeia

## Encadeamento Básico {#basic-chaining}

### Encadeamento de Métodos {#method-chaining}

```typescript
import { $ } from '@xec-sh/core';

// Chain multiple methods
await $`command`
  .cwd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(10000)
  .quiet();

// Each method returns a new instance
const base = $`npm install`;
const production = base.env({ NODE_ENV: 'production' });
const development = base.env({ NODE_ENV: 'development' });
```

Não existe `.retry()` em `ProcessPromise` — a retentativa configura o motor,
e não um comando já criado, pois ela precisa envolver `execute()` para tentar
novamente toda a execução. Aplique-a antes da template tag: `` $.retry({ maxRetries: 3 })`command` ``.

### Encadeamento de Configuração {#configuration-chaining}

```typescript
// Build complex configurations. maxBuffer isn't a ProcessPromise method —
// set it on the engine with .with() before the template tag runs. There is
// no process-priority control (no .nice()).
const result = await $.with({ maxBuffer: 50 * 1024 * 1024 })`build.sh`
  .cwd('/project')
  .env({
    NODE_ENV: 'production',
    API_URL: 'https://api.example.com'
  })
  .timeout(60000)
  .shell('/bin/bash')
  .nothrow();
```

## Encadeamento com Pipes {#pipe-chaining}

### Pipes de Comando {#command-pipes}

```typescript
// Pipe commands together
await $`cat data.json`
  .pipe($`jq '.items[]'`)
  .pipe($`grep "active"`)
  .pipe($`sort`)
  .pipe($`uniq -c`);

// Store intermediate results
const filtered = $`cat large-file.txt`
  .pipe($`grep ERROR`);

const sorted = filtered
  .pipe($`sort -k2`);

const result = await sorted
  .pipe($`head -100`);
```

### Pipes Entre Ambientes {#cross-environment-pipes}

```typescript
// Pipe across different adapters
await $.ssh('server')`cat remote-file.txt`
  .pipe($.docker({ container: 'processor' })`python process.py`)
  .pipe($`gzip > output.gz`);

// Complex pipeline
await $.k8s('pod')`kubectl logs -f`
  .pipe($`grep ERROR`)
  .pipe($.ssh('log-server')`cat >> /var/log/errors.log`);
```

## Encadeamento de Streams {#stream-chaining}

### Cadeias de Stream de Saída {#output-stream-chains}

`.stdout(stream)` recebe um único `Writable` — chamá-lo mais de uma vez não
constrói um pipeline, apenas substitui o destino anterior, e os streams
anteriores nunca recebem nada. Para rotear a saída por várias transformações,
conecte os streams do Node entre si primeiro e então passe o início dessa
cadeia para uma única chamada a `.stdout()`:

```typescript
import { Transform } from 'stream';

const uppercase = new Transform({
  transform(chunk, encoding, callback) {
    callback(null, chunk.toString().toUpperCase());
  }
});

const addTimestamp = new Transform({
  transform(chunk, encoding, callback) {
    const timestamp = new Date().toISOString();
    callback(null, `[${timestamp}] ${chunk}`);
  }
});

uppercase.pipe(addTimestamp).pipe(process.stdout);
await $`tail -f app.log`.stdout(uppercase);
```

### Manipulando Ambos os Streams {#handling-both-streams}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm test`
  .stdout(chunk => { process.stdout.write(chunk); })
  .stderr(chunk => { process.stderr.write(chunk); });
```

Esses callbacks recebem chunks. Use `.pipe((line: string) => ...)` para linhas de stdout ou o manipulador de processo quando um consumidor de stream do Node for necessário.

## Encadeamento Condicional {#conditional-chaining}

### Condições em Tempo de Execução {#runtime-conditions}

```typescript
// Conditional method application
const isProduction = process.env.NODE_ENV === 'production';
const command = $`deploy.sh`;

const configured = isProduction
  ? command.env({ NODE_ENV: 'production' }).timeout(300000)
  : command.env({ NODE_ENV: 'development' }).timeout(60000);

await configured;

// Chain with conditionals
function buildCommand(options: any) {
  let cmd = $`build`;
  
  if (options.verbose) cmd = cmd.env({ VERBOSE: '1' });
  if (options.debug) cmd = cmd.env({ DEBUG: '1' });
  if (options.timeout) cmd = cmd.timeout(options.timeout);
  
  return cmd;
}
```

### Encadeamento Dinâmico {#dynamic-chaining}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

let command: ProcessPromise = $`pnpm build`.env({ NODE_ENV: 'production' });
if (process.env.USE_CACHE === '1') command = command.env({ USE_CACHE: '1' });
if (process.env.VERBOSE === '1') command = command.env({ VERBOSE: '1' });
await command.timeout(60_000);
```

## Tratamento de Erros em Cadeias {#error-chain-handling}

### Cadeias de Recuperação de Erros {#error-recovery-chains}

```typescript
// Chain error handlers
await $`primary-command`
  .catch(() => $`fallback-command`)
  .catch(() => $`emergency-command`)
  .catch(() => {
    console.error('All commands failed');
    process.exit(1);
  });

// With specific error handling — retry configures the engine, so it's
// applied before the template tag rather than chained after it
await $.retry({ maxRetries: 3 })`risky-operation`
  .timeout(5000)
  .nothrow()
  .then(result => {
    if (!result.ok) {
      return $`recovery-operation`;
    }
    return result;
  });
```

### Padrão Try-Chain {#try-chain-pattern}

```typescript
// Try multiple approaches
async function executeWithFallbacks(target: string) {
  const attempts = [
    () => $.ssh(target)`command`,
    () => $.docker({ container: target })`command`,
    () => $`command`
  ];
  
  for (const attempt of attempts) {
    const result = await attempt().nothrow();
    if (result.ok) return result;
  }
  
  throw new Error('All attempts failed');
}
```

## Cadeias de Transformação {#transformation-chains}

### Transformações de Saída {#output-transformations}

```typescript
import { $ } from '@xec-sh/core';

type Item = { name: string; active: boolean };
const names = await $`cat data.json`
  .json<{ items: Item[] }>()
  .then(data => data.items.filter(item => item.active).map(item => item.name));
console.log(names);

const lines = await $`cat file.txt`.text()
  .then(text => text.split('\n').map(line => line.trim()).filter(Boolean));
console.log(lines);
```

### Cadeias de Processamento de Dados {#data-processing-chains}

```typescript
import { $ } from '@xec-sh/core';

type RecordData = { name: string; active: boolean };
const records = await $`generate-csv`.pipe($`csvtojson`).json<RecordData[]>();
const names = records.filter(record => record.active).map(record => record.name.trim());
await $.writeFile('output.json', JSON.stringify(names, null, 2));
```

## Padrões de Composição {#composition-patterns}

### Padrão Builder {#builder-pattern}

```typescript
import { $ } from '@xec-sh/core';

const build = $.cd('/app').env({ NODE_ENV: 'production' }).timeout('2m');
await build`pnpm build`;
```

### Construtor de Pipeline {#pipeline-builder}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

async function runPipeline(commands: ProcessPromise[]) {
  const [first, ...rest] = commands;
  if (!first) throw new Error('A pipeline needs an input command');
  return rest.reduce((pipeline, command) => pipeline.pipe(command), first);
}

await runPipeline([$`cat data.txt`, $`sort`, $`uniq`]);
```

## Operações Assíncronas em Cadeia {#async-chain-operations}

### Cadeias de Promises {#promise-chains}

```typescript
import { $ } from '@xec-sh/core';

await $`git log -5 --oneline`
  .then(result => $.writeFile('recent-commits.txt', result.stdout))
  .finally(() => console.log('History export finished'));
```

### Execução Sequencial {#sequential-execution}

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

const commands = ['pnpm install --frozen-lockfile', 'pnpm build', 'pnpm test'];
const results: ExecutionResult[] = [];
for (const command of commands) results.push(await $.exec(command));
console.log(results.map(result => result.exitCode));
```

## Encadeamento Avançado {#advanced-chaining}

### Padrão Middleware {#middleware-pattern}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function configure(engine: CallableExecutionEngine) {
  return engine.timeout('10s').env({ LOG_LEVEL: 'debug' });
}
await configure($)`node --version`;
```

### Padrão Decorator {#decorator-pattern}

Não existe `.on()` em `ProcessPromise` — um comando não possui hooks de evento
por instância. Em vez disso, decore o ato de executá-lo envolvendo um thunk,
e não a própria `ProcessPromise`:

```typescript
// Decorate commands with additional behavior
async function withLogging<T>(run: () => Promise<T>): Promise<T> {
  console.log('Starting...');
  const result = await run();
  console.log('Complete');
  return result;
}

function withTiming<T>(run: () => Promise<T>): () => Promise<T> {
  return async () => {
    const start = Date.now();
    try {
      return await run();
    } finally {
      console.log(`Took ${Date.now() - start}ms`);
    }
  };
}

// Apply decorators
const decorated = withTiming(() => withLogging(() => $`long-operation`));
await decorated();
```

## Boas Práticas {#best-practices}

### O que fazer ✅ {#dos-}

```typescript
import { $ } from '@xec-sh/core';

let command = $`pnpm build`.env({ NODE_ENV: 'production' });
if (process.env.CI) command = command.timeout('2m');
await command;
```

### O que evitar ❌ {#donts-}

Mantenha cada valor de cadeia retornado ao aplicar configurações condicionalmente. Aguarde o comando final ou o método de saída e configure retentativas apenas para operações cujos efeitos possam ser repetidos com segurança.

## Detalhes de Implementação {#implementation-details}

O encadeamento é implementado em:
- `packages/core/src/core/process-context.ts` - Construção de `ProcessPromise` e seus métodos encadeáveis
- `packages/core/src/core/execution-engine.ts` - Métodos de encadeamento em nível de motor (`.with()`, `.retry()`, `.env()`, ...)
- `packages/core/src/core/pipe-implementation.ts` - `.pipe()`

## Veja Também {#see-also}

- [API de Execução](/pt-br/docs/core/execution-engine/api/execution-api)
- [Composição](/pt-br/docs/core/execution-engine/api/composition)
- [Streaming](/pt-br/docs/core/execution-engine/features/streaming)
- [Tratamento de Erros](/pt-br/docs/core/execution-engine/features/error-handling)
