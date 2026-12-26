---
title: "Padrões de Streaming"
description: "Saída em tempo real, contrapressão, cancelamento e processamento limitado através do Xec"
slug: "/pt-br/docs/scripting/patterns/streaming"
locale: "pt-br"
canonicalId: "scripting/patterns/streaming"
canonicalSha256: "3ff4e95adc5648bd"
---

# Padrões de Processamento de Streams {#stream-processing-patterns}

O Xec gerencia a execução e o cancelamento de comandos. Sua saída se conecta a streams e iteradores assíncronos do Node para processamento incremental.

## Como `.pipe()` realmente se comporta {#how-pipe-actually-behaves}

`ProcessPromise.pipe()` aguarda a conclusão do comando e encaminha sua saída coletada. Configure o comando antes de chamá-lo.

```typescript
import { $ } from '@xec-sh/core';

await $`git status --short`.timeout('10s').pipe(process.stdout);
```

Para saída em tempo real, configure `.stdout()` e `.stderr()`, consuma o iterador assíncrono do comando ou acesse os streams legíveis através de `await command.spawned`. Use um prazo limite ou um `AbortSignal` para comandos que acompanham um log indefinidamente.

## Streaming básico de saída {#basic-output-streaming}

### Enviando saída em stream para o console {#streaming-to-console}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm build`
  .stdout(process.stdout)
  .stderr(process.stderr)
  .timeout('5m');
```

O comando é resolvido após a conclusão do processo e a entrega da saída. Uma saída diferente de zero o rejeita. Os streams de saída globais permanecem abertos.

### Enviando saída em stream para arquivos {#streaming-to-files}

```typescript
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

await $`pnpm build`
  .stdout(createWriteStream('build.log', { flags: 'a' }))
  .stderr(process.stderr)
  .timeout('5m');
```

O adaptador local encerra o destino de arquivo fornecido e aguarda sua conclusão. Dê destinos separados a comandos concorrentes ou use um único responsável explícito para serializar suas gravações.

## Processamento de logs em tempo real {#real-time-log-processing}

### Análise e filtragem de logs {#log-parsing-and-filtering}

```typescript
import { $ } from '@xec-sh/core';

const command = $`journalctl --user -u worker -o json -f`
  .signal(AbortSignal.timeout(60_000));
for await (const line of command) {
  const event: unknown = JSON.parse(line);
  if (typeof event === 'object' && event !== null && 'MESSAGE' in event) {
    console.log(event.MESSAGE);
  }
}
```

O iterador preserva caracteres UTF-8 e limites completos de linha entre chunks. Erros de análise JSON se propagam. Sair do loop cancela o comando e aguarda sua conclusão.

### Agregação de logs de múltiplas fontes {#multi-source-log-aggregation}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const signal = AbortSignal.timeout(30_000);
const readers = hosts.map(async host => {
  for await (const line of $.ssh(`deploy@${host}`)`journalctl --user -n 100`.signal(signal)) {
    console.log(JSON.stringify({ host, receivedAt: new Date().toISOString(), line }));
  }
});
const outcomes = await Promise.allSettled(readers);
const failures = outcomes.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
if (failures.length) throw new AggregateError(failures, 'Log collection failed');
```

Cada fonte mantém sua própria ordem. Registre os carimbos de data/hora da fonte junto com os de recepção ao reconstruir eventos entre máquinas.

## Transformação de streams {#stream-transformation}

### Pipeline de transformação de dados {#data-transformation-pipeline}

```typescript
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

const command = $`git log --format=%s -100`.timeout('10s');
await pipeline(
  Readable.from(command),
  async function* (lines) {
    for await (const line of lines) yield `[commit] ${String(line)}\n`;
  },
  createWriteStream('commits.log'),
);
```

O pipeline do Node propaga erros do destino e fecha suas entradas. O iterador do Xec mantém o tempo de vida do processo associado vinculado a esse pipeline.

### Processamento de streams JSON {#json-stream-processing}

```typescript
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

await pipeline(
  Readable.from($`journalctl --user -o json -n 100`.timeout('10s')),
  async function* (lines) {
    for await (const line of lines) {
      const event: unknown = JSON.parse(String(line));
      yield JSON.stringify({ receivedAt: new Date().toISOString(), event }) + '\n';
    }
  },
  createWriteStream('events.ndjson'),
);
```

Valide cada registro decodificado contra o schema da aplicação antes de usar seus campos. Relate entradas malformadas junto com sua fonte e posição.

## Monitoramento de progresso {#progress-monitoring}

### Stream de progresso {#progress-stream}

```typescript
import { $ } from '@xec-sh/core';
import { spinner } from '@xec-sh/kit';

const activity = spinner();
let bytes = 0;
activity.start('Building');
try {
  await $`pnpm build`.timeout('5m').stdout(chunk => {
    bytes += Buffer.byteLength(chunk);
    activity.message(`Building · ${bytes} output bytes`);
  });
  activity.stop('Build complete');
} catch (error) {
  activity.error('Build failed');
  throw error;
}
```

Use uma porcentagem apenas quando o produtor fornecer um total significativo. Contagens de bytes de saída descrevem a atividade observada.

## Processamento paralelo de streams {#parallel-stream-processing}

### Processador de múltiplos streams {#multi-stream-processor}

Para comandos independentes, `$.parallel.settled()` fornece um limite de concorrência, cancelamento e um resultado para cada comando admitido. Para transformações de um único stream, aguarde cada grupo limitado antes de consumir o próximo. Preserve a ordem explicitamente quando a conclusão da transformação puder diferir da ordem de entrada.

## Buffering e agrupamento em lotes {#buffering-and-batching}

### Processador de stream em lotes {#batch-stream-processor}

```typescript
import { appendFile } from 'node:fs/promises';
import { $ } from '@xec-sh/core';

let batch: string[] = [];
for await (const line of $`git log --format=%H -1000`.timeout('30s')) {
  batch.push(line);
  if (batch.length === 100) {
    await appendFile('commits.txt', batch.join('\n') + '\n');
    batch = [];
  }
}
if (batch.length) await appendFile('commits.txt', batch.join('\n') + '\n');
```

O consumidor retém no máximo 100 linhas. Para produtores ilimitados, limite também o comprimento da linha e a retenção de saída. O `maxBuffer` do motor de execução limita a saída coletada do comando e relata estouro. Destinos graváveis diretos são adequados para streams de bytes que excedam esse orçamento de captura.

## Tratamento de erros em streams {#error-handling-in-streams}

### Pipeline de stream resiliente {#resilient-stream-pipeline}

Retenha tanto o resultado do processo quanto qualquer erro de transformação. Repita uma leitura com um comando e destino novos. Publique um arquivo concluído com uma renomeação atômica somente depois que o produtor e o gravador tiverem sido bem-sucedidos. Um arquivo de saída parcial deve manter seu status de incompleto.

## Exemplo completo de streaming {#complete-streaming-example}

Esta exportação finita valida cada registro de log e publica sua saída somente após o sucesso de todo o stream.

```typescript
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { mkdtemp, rename, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { $ } from '@xec-sh/core';

const directory = await mkdtemp(resolve('.log-export-'));
const temporary = join(directory, 'events.ndjson');
let lineNumber = 0;
try {
  await pipeline(
    Readable.from($`journalctl --user -o json -n 1000`.timeout('30s')),
    async function* (lines) {
      for await (const line of lines) {
        lineNumber++;
        const event: unknown = JSON.parse(String(line));
        if (typeof event !== 'object' || event === null || !('MESSAGE' in event)) {
          throw new Error(`Invalid journal event at line ${lineNumber}`);
        }
        yield JSON.stringify(event) + '\n';
      }
    },
    createWriteStream(temporary, { flags: 'wx', mode: 0o600 }),
  );
  await rename(temporary, resolve('events.ndjson'));
} finally {
  await rm(directory, { recursive: true, force: true });
}
```
