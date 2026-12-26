---
title: "Streaming"
description: "Transmissão em tempo real da saída de comandos conforme ela chega"
slug: "/pt-br/docs/core/execution-engine/features/streaming"
locale: "pt-br"
canonicalId: "core/execution-engine/features/streaming"
canonicalSha256: "3c12b7b63fc80b2c"
---

# Streaming {#streaming}

O motor de execução do Xec transmite a saída dos comandos conforme ela chega, em vez de armazená-la em buffer até a conclusão, e pode redirecionar essa saída por pipe para outro comando, uma função de processamento de linhas ou um stream do Node.js.

## Visão Geral {#overview}

O suporte a streaming (`packages/core/src/core/process-context.ts`,
`packages/core/src/core/pipe-implementation.ts`) fornece:

- **Iteração por linha em tempo real** com `for await`
- **Operações de pipe** para outro comando, uma função de linha, um `Transform` ou um `Writable`
- **Saída combinada** (`stdall`) preservando a ordem de chegada de stdout e stderr
- **Acesso ao processo ativo** (`.spawned`/`.child`) para construir um pipeline de streams personalizado

## Streaming Básico {#basic-streaming}

### Iteração Linha por Linha {#line-by-line-iteration}

```typescript
import { $ } from '@xec-sh/core';

// Stream output in real time, as lines arrive — not buffered until the
// command finishes, which is what makes this useful for a follow like
// `tail -f`
for await (const line of $`tail -f /var/log/app.log`) {
  console.log('LOG:', line);
}
```

Isso itera apenas sobre stdout.

### Callbacks por Linha {#line-callbacks}

```typescript
import { $ } from '@xec-sh/core';

await $`long-running-process`.pipe((line: string) => {
  process.stdout.write(`[OUT] ${line}\n`);
});
```

`.stdout((line) => ...)` e `.stderr((line) => ...)` **não** fazem isso —
`.stdout()` e `.stderr()` aceitam um stream de destino, um modo de stream ou um callback por chunk. `.pipe(fn)` agrupa stdout em linhas.

### Stream para Arquivo {#stream-to-file}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';

const output = createWriteStream('build.log', { flags: 'a' });
try {
  await $`pnpm build`.stdout(output).stderr(process.stderr);
} finally {
  output.end();
  await finished(output);
}
```

## Operações de Pipe {#pipe-operations}

### Encadeamento de Comandos {#command-piping}

```typescript
import { $ } from '@xec-sh/core';

const filtered = $`cat data.json`.pipe($`jq '.items[]'`);
const result = await filtered.pipe($`sort -n`);
console.log(result.stdout);
```

Um destino de pipeline pode ser uma `ProcessPromise` lazy, uma string de comando, um objeto de comando ou uma tagged template. Configure cada comando antes de executar o pipeline. Os resultados concluídos contêm a saída e os metadados.

### Pipe Entre Ambientes {#cross-environment-piping}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'web-1.example.com', username: 'deploy' });
await $`printf %s ${'configuration'}`.pipe(remote`cat > /srv/app/config.txt`);
```

O destino mantém seu adaptador e suas opções. Use a API de transferência para arquivos grandes ou binários. Pipelines de comandos podem armazenar saída em buffer de acordo com a implementação do adaptador e do pipeline.

## Transform Streams {#transform-streams}

### Transformação de Dados {#data-transformation}

```typescript
import { Transform } from 'stream';

const uppercase = new Transform({
  transform(chunk, encoding, callback) {
    callback(null, chunk.toString().toUpperCase());
  }
});

// Wire the transform's own output first — .stdout() hands it the raw
// output, it does not also arrange where the transformed output goes
uppercase.pipe(process.stdout);
await $`echo "hello world"`.stdout(uppercase);  // Outputs: HELLO WORLD
```

`pipeUtils`, também exportado de `@xec-sh/core`, possui alguns transforms prontos
para isso: `pipeUtils.toUpperCase()`, `pipeUtils.grep(pattern)`,
`pipeUtils.replace(search, replacement)` e `pipeUtils.tee(...destinations)`
(grava cada chunk em todos os destinos e, em seguida, o repassa adiante).

```typescript
import { pipeUtils } from '@xec-sh/core';

const grep = pipeUtils.grep(/ERROR/);
grep.pipe(process.stdout);
await $`cat app.log`.stdout(grep);
```

### Processamento por Linha {#line-processing}

Para processamento orientado a linhas, `.pipe(fn)` (mostrado acima) é mais simples que um
`Transform` escrito manualmente e já faz o buffer por linha corretamente — o callback
`transform()` de um `Transform` bruto recebe chunks arbitrários, portanto dividir
em `\n` dentro dele pode quebrar uma única linha entre duas chamadas. `.pipe(fn)`
não tem esse problema:

```typescript
await $`tail -f app.log`.pipe((line: string) => {
  if (line.includes('ERROR')) {
    console.log(`[${new Date().toISOString()}] ${line}`);
  }
});
```

## Gerenciamento de Múltiplos Streams {#multi-stream-management}

### Tratamento Separado de Streams {#separate-stream-handling}

```typescript
// Handle stdout and stderr with separate callbacks
await $`npm test`
  .pipe((line: string) => console.log(`✓ ${line}`));
  // .pipe() only attaches to stdout — see stdall below for a
  // stderr-inclusive view
```

Para reagir de forma diferente a stdout e stderr conforme chegam, leia-os diretamente do
handle do processo ativo:

```typescript
const p = $`npm test`;
const handle = await p.spawned;
handle.stdout?.on('data', (chunk) => console.log(`✓ ${chunk}`));
handle.stderr?.on('data', (chunk) => console.error(`✗ ${chunk}`));
await p;
```

### Saída Combinada {#combined-output}

```typescript
// stdout and stderr merged in the order they actually arrived — the full
// picture of which step was running when something printed
const result = await $`build.sh`.nothrow();
console.log(result.stdall);
```

## Streaming de Logs {#log-streaming}

### Logs em Tempo Real {#real-time-logs}

```typescript
// Stream Docker logs (the docker CLI, piped through a line processor)
await $`docker logs -f --tail 100 --timestamps my-container`
  .pipe((line: string) => {
    const [timestamp, ...message] = line.split(' ');
    console.log({ timestamp, message: message.join(' ') });
  });

// Stream Kubernetes logs — K8sPod.follow, reached through .pod()
const stream = await $.k8s({ namespace: 'production' }).pod('my-pod').follow(line => {
  process.stdout.write(`[K8S] ${line}`);
}, { container: 'app' });
try { await stream.completion; } finally { await stream.stop(); }
```

### Agregação de Logs de Múltiplas Fontes {#multi-source-log-aggregation}

```typescript
// Aggregate logs from multiple SSH hosts
async function aggregateLogs(sources: string[]) {
  await Promise.all(sources.map(source =>
    $.ssh(source)`tail -f /var/log/app.log`
      .pipe((line: string) => {
        console.log(`[${source}] ${line}`);
      })
  ));
}

await aggregateLogs(['server1', 'server2', 'server3']);
```

## Construindo um Pipeline Personalizado {#building-a-custom-pipeline}

`.spawned` resolve para o `ProcessHandle` ativo assim que o comando está em execução,
com streams reais `stdout`/`stderr`/`stdin` do Node.js — a forma de acessar as
próprias APIs de stream do Node (`pause()`/`resume()`, `pipeline()`, `highWaterMark`
personalizado e assim por diante) para qualquer coisa que `.pipe()`/`.stdout()` não cubram
diretamente:

```typescript
import { pipeline } from 'stream/promises';
import { createWriteStream } from 'fs';

const p = $`gunzip -c archive.tar.gz`;
const handle = await p.spawned;

await pipeline(
  handle.stdout!,
  createWriteStream('archive.tar')
);

await p;
```

```typescript
// Pause and resume a live stream
const p = $`tail -f /var/log/syslog`;
const handle = await p.spawned;

setTimeout(() => { handle.stdout?.pause(); console.log('paused'); }, 5000);
setTimeout(() => { handle.stdout?.resume(); console.log('resumed'); }, 10000);
```

## Tratamento de Erros em Streams {#error-handling-in-streams}

```typescript
import { $ } from '@xec-sh/core';

try {
  await $`journalctl --since '5 minutes ago'`.stdout(process.stdout);
} catch (error) {
  throw new Error('Journal stream failed', { cause: error });
}
```

## Boas Práticas {#best-practices}

### O que fazer ✅ {#dos-}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';

const destination = createWriteStream('output.txt');
try {
  await $`generate-data`.stdout(destination);
} finally {
  destination.end();
  await finished(destination);
}
```

### O que não fazer ❌ {#donts-}

Escolha um destino antes de aguardar a execução. Acompanhe a conclusão e os erros do destino, libere os streams de propriedade no bloco `finally` e mantenha os limites de saída adequados ao comportamento de buffer do adaptador. Um `ExecutionResult` retornado representa um comando concluído.

## Detalhes de Implementação {#implementation-details}

O streaming é implementado em:
- `packages/core/src/core/process-context.ts` - iteração por linha (`for await`), `.spawned`/`.child`
- `packages/core/src/core/pipe-implementation.ts` - `.pipe()` e `pipeUtils`
- `packages/core/src/types/process-handle.ts` - o handle uniforme de processo ativo

## Veja Também {#see-also}

- [API de Execução](/pt-br/docs/core/execution-engine/api/execution-api)
- [Operações de Pipe](/pt-br/docs/core/execution-engine/api/chaining)
- [Operações de Arquivo](/pt-br/docs/core/execution-engine/features/file-operations)
- [Otimização de Performance](/pt-br/docs/core/execution-engine/performance/optimization)
