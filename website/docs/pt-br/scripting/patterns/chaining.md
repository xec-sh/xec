---
title: "Padrões de Encadeamento"
description: "Componha configurações de execução, pipelines e transformações de resultado com as APIs públicas do Xec"
slug: "/pt-br/docs/scripting/patterns/chaining"
locale: "pt-br"
canonicalId: "scripting/patterns/chaining"
canonicalSha256: "6c9c56e2267498e4"
---

# Padrões de Encadeamento de Métodos {#method-chaining-patterns}

Configure um comando antes de iniciá-lo, aguarde seu resultado e, em seguida, transforme sua saída. Engines compartilhadas carregam padrões entre comandos. Pipeline e Workflow descrevem dependências entre etapas.

## Encadeamento Básico de Métodos {#basic-method-chaining}

### Métodos de Encadeamento do ProcessPromise {#processpromise-chain-methods}

```typescript
import { $ } from '@xec-sh/core';

const result = await $`pnpm test`
  .cwd('./app')
  .env({ CI: 'true' })
  .timeout('2m')
  .quiet();
console.log(result.exitCode);
```

Cada comando é executado uma única vez. Aguardar repetidamente a mesma `ProcessPromise` observa a mesma execução. Aplique modificadores antes de aguardar, ler `.spawned` ou encadear sua saída com pipe.

### Encadeamento Condicional {#conditional-chaining}

```typescript
import { $ } from '@xec-sh/core';

const command = $`pnpm test`.timeout(process.env.CI ? '5m' : '2m');
if (process.env.CI) command.env({ CI: 'true' });
await command;
```

## Encadeamentos com Padrão Builder {#builder-pattern-chains}

### Builder de Comandos {#command-builder}

Uma engine configurada com `.cd()`, `.env()` e `.timeout()` fornece padrões reutilizáveis. Modificadores por comando podem sobrescrevê-los.

```typescript
import { $ } from '@xec-sh/core';

const app = $.cd('./app').env({ NODE_ENV: 'test' }).timeout('2m');
await app`pnpm lint`;
await app`pnpm test`.timeout('5m');
```

### Builder de Pipeline {#pipeline-builder}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('verify')
  .step('types', { run: 'pnpm typecheck', timeout: 120_000 })
  .step('test', { run: 'pnpm test', timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'test'] })
  .run({}, { concurrency: 2 });

if (!result.success) throw new Error('Verification failed');
```

O Pipeline valida dependências antes da execução. Seu resultado inclui etapas com falha, puladas e canceladas. O chamador deve inspecionar `success` ao decidir se deve continuar.

## Encadeamento Funcional {#functional-chaining}

### Composição de Funções com Pipe {#pipe-function-composition}

Transforme a saída concluída com funções tipadas comuns.

```typescript
import { $ } from '@xec-sh/core';

const branches = (await $`git branch --format=${'%(refname:short)'}`.lines())
  .map(branch => branch.trim())
  .filter(Boolean)
  .sort();
console.log(branches);
```

### Wrapper Encadeável {#chainable-wrapper}

Use a engine pública para vincular um diretório da aplicação uma única vez. Uma pequena função de domínio pode retornar sua `ProcessPromise`, preservando `.timeout()`, `.signal()` e `.nothrow()` para os chamadores.

```typescript
import { $ } from '@xec-sh/core';

function checkProject(directory: string) {
  return $.cd(directory)`pnpm typecheck`;
}
await checkProject('./app').timeout('2m');
```

## Padrões Complexos de Encadeamento {#complex-chain-patterns}

### Encadeamentos com Ramificação {#branching-chains}

```typescript
import { $ } from '@xec-sh/core';

const branch = await $`git branch --show-current`.text();
if (branch.trim() === 'main') {
  await $`pnpm test`;
} else {
  await $`pnpm typecheck`;
}
```

### Roteador de Encadeamento {#chain-router}

Valide uma escolha externa em relação aos comandos que sua aplicação permite. Mantenha o texto do script sob controle da aplicação.

```typescript
import { $ } from '@xec-sh/core';

const commands = new Map([
  ['test', 'pnpm test'],
  ['build', 'pnpm build'],
]);
const command = commands.get(process.argv[2] ?? 'test');
if (!command) throw new Error('Choose test or build');
await $.exec(command).timeout('5m');
```

## Padrões de Encadeamento Assíncrono {#async-chain-patterns}

### Encadeamento Sequencial {#sequential-chain}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
await $`pnpm test`;
```

O comportamento padrão de comando lança erro em uma saída com falha. Uma instalação com falha, portanto, impede que a instrução seguinte seja executada.

### Encadeamento Paralelo {#parallel-chain}

Envie descrições de comando ao agendador para que ele controle quando cada comando inicia.

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(
  ['pnpm typecheck', 'pnpm lint', 'pnpm test'],
  { maxConcurrent: 2, timeout: 300_000 },
);
if (result.failed.length) throw new AggregateError(result.failed, 'Checks failed');
```

Uma promise que já foi iniciada consome recursos antes de o agendador recebê-la. Passe strings ou objetos `Command` quando o limite de concorrência precisar controlar o despacho.

## Encadeamentos de Transformação {#transformation-chains}

### Encadeamento de Transformador de Resultado {#result-transformer-chain}

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git status --porcelain`.quiet();
const paths = result.stdout.split(/\r?\n/).filter(Boolean).map(line => line.slice(3));
console.log({ changedFiles: paths.length, paths });
```

`ProcessPromise.pipe()` transforma a saída em buffer do comando após a conclusão. Saída ao vivo usa `.stdout()`, `.stderr()` ou o iterador assíncrono de linhas. Consulte [processamento de streams](./streaming.md).

## Exemplo Completo de Encadeamento {#complete-chaining-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('package')
  .env({ CI: 'true' })
  .step('install', { run: 'pnpm install --frozen-lockfile', timeout: 180_000 })
  .step('types', { run: 'pnpm typecheck', dependsOn: ['install'], timeout: 120_000 })
  .step('test', { run: 'pnpm test', dependsOn: ['install'], timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'test'], timeout: 180_000 })
  .run({}, {
    concurrency: 2,
    onEvent(event) {
      if (event.type === 'step-complete') console.log(event.step, event.result.success);
    },
  });

if (!result.success) process.exitCode = 1;
```
