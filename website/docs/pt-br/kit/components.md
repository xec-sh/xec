---
title: "Componentes"
description: "Saída de log, notas, caixas, spinners, barras de progresso e executores de tarefas"
slug: "/pt-br/docs/kit/components"
locale: "pt-br"
canonicalId: "kit/components"
canonicalSha256: "705830610748e213"
---

# Componentes {#components}

Os componentes de saída compartilham a estética dos prompts: uma barra guia à esquerda, símbolos temáticos e Unicode com fallback para ASCII.

## log {#log}

Saída em uma linha por nível.

```typescript
import { log } from '@xec-sh/kit';

log.info('Processing...');
log.success('Complete');
log.warn('Caution');
log.error('Failed');
log.step('Step 1');
log.message('Plain line');
```

Cada nível desenha seu símbolo a partir do tema (papéis `info`, `success`, `warning`, `error`).

## intro / outro / cancel {#intro--outro--cancel}

Abre e fecha um fluxo de prompt:

```typescript
import { intro, outro, cancel } from '@xec-sh/kit';

intro('create-app');       // title at the top of the flow
// ... prompts ...
outro('Done');             // closing line
// or, on cancellation:
cancel('Operation cancelled.');
```

## note / box {#note--box}

Blocos de mensagem com borda. Ambos aceitam `(message, title?, opts?)`:

```typescript
import { note, box } from '@xec-sh/kit';

note('Remember to commit', 'Reminder');   // rounded, fits content
box('Boxed content', 'Title');            // full-width box
```

## spinner {#spinner}

```typescript
import { spinner } from '@xec-sh/kit';

const s = spinner();
s.start('Loading...');
// ... work ...
s.stop('Done');
```

O objeto retornado: `start(msg)`, `stop(msg)`, `error(msg)`, `cancel(msg)`, `message(msg)` para atualizar o texto durante a execução, `clear()` e `isCancelled`.

Opções:

```typescript
import { spinner } from '@xec-sh/kit';

const controller = new AbortController();
spinner({
  signal: controller.signal,
  enabled: !process.argv.includes('--json'),
  output: process.stderr,
  style: 'circle',        // braille (default) | circle | dots | line | arrow | binary | moon
  indicator: 'timer',     // 'dots' (default) animates dots; 'timer' shows elapsed time
  cancelMessage: 'Stopped',
  errorMessage: 'Failed',
  onCancel: () => controller.abort(),
});
```

`enabled: false` desabilita renderização, temporizadores, entrada e ouvintes de processo enquanto preserva os métodos do indicador. Use-o para comandos silenciosos e com saída para máquina.

Animações personalizadas passam `frames: string[]` e `delay: number` diretamente. Saídas em pipe e CI usam progresso append-only com um heartbeat periódico. `accessible: true` também seleciona texto simples append-only em um terminal. Passe `input`, `output` e `signal` para conectar o indicador à operação proprietária. `stop` relata sucesso, `error` relata falha e `cancel` relata cancelamento. Cada conclusão restaura o terminal e remove seus ouvintes.

## progress {#progress}

Uma barra de progresso com o ciclo de vida do spinner mais `advance`:

```typescript
import { progress } from '@xec-sh/kit';

const bar = progress({ max: 100, size: 40, style: 'heavy' });  // light | heavy | block
bar.start('Downloading');
bar.advance(30);                  // +30 of max
bar.advance(20, 'Still going');   // step and new message
bar.stop('Downloaded');
```

## tasks {#tasks}

Executa uma lista de funções, cada uma atrás de seu próprio spinner:

```typescript
import { tasks } from '@xec-sh/kit';

await tasks([
  {
    title: 'Installing dependencies',
    task: async (message) => {
      // message('...') updates the spinner line
      await $`pnpm install --frozen-lockfile`.quiet();
      return 'Installed';          // becomes the completion message
    },
  },
  {
    title: 'Optional verification',
    enabled: false,
    task: async () => { await $`pnpm typecheck`.quiet(); },
  },
]);
```

## taskLog {#tasklog}

Um bloco de log ao vivo sob um título que é recolhido quando a tarefa termina — a saída é exibida enquanto ela roda e o resumo é mantido quando termina:

```typescript
import { taskLog } from '@xec-sh/kit';

const t = taskLog({ title: 'Running tests', limit: 10 });  // show last 10 lines
t.message('test one passed');
t.message('test two passed');
t.success('Tests passed');       // collapses the log; pass { showLog: true } to keep it
// t.error('Tests failed');      // failure keeps the log visible by default
```

Em CI, pipe ou modo acessível, cada mensagem é emitida imediatamente e a conclusão adiciona seu resultado uma única vez. `limit` limita a viewport ao vivo do terminal. `retainLog` mantém linhas mais antigas da viewport para o relatório final do terminal.

```typescript
import { taskLog } from '@xec-sh/kit';

const task = taskLog({ title: 'Build', output: process.stderr });
const compile = task.group('TypeScript');
compile.message('Compil', { raw: true });
compile.message('ed 12 modules\n', { raw: true });
compile.success('Types checked');
task.success('Build complete');
```

Fragmentos brutos são unidos dentro de seu grupo. Comandos de terminal nos títulos e nos dados são removidos enquanto o estilo de exibição é preservado. A saída acessível também remove o estilo.

## stream {#stream}

Grava um iterável assíncrono no terminal como saída estilizada no padrão de prompt — útil para encaminhar a saída de processos com o visual do kit:

```typescript
import { stream } from '@xec-sh/kit';

async function* lines() {
  yield 'Build started\n';
  yield 'Build finished\n';
}

await stream.info(lines(), { output: process.stderr, withGuide: false, spacing: 0 });
```

`stream.message`, `info`, `success`, `step`, `warn`/`warning` e `error` aceitam as mesmas opções de saída, guia, espaçamento e acessibilidade que `log`. Cada chunk é texto, portanto inclua caracteres de quebra de linha onde uma nova linha for desejada. A saída também quebra linha de acordo com a largura do destino, preservando grafemas Unicode e estilos divididos entre chunks.

A promise retornada aguarda as gravações no destino e rejeita em erros da origem ou do destino. Uma saída antecipada fecha o iterador de origem. O cancelamento é verificado entre chunks de entrada, portanto passe o mesmo `AbortSignal` para produtores que possam aguardar em E/S. Payloads de string de controle são descartados incrementalmente usando memória limitada.

## Veja também {#see-also}

- [Prompts](./prompts.md)
- [Tabelas](./table.md)
- [Cores e Temas](./theming.md)
