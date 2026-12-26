---
sidebar_position: 1
title: "Visão Geral do Alvo Local"
description: "Execução local de comandos e gerenciamento do ambiente de shell"
slug: "/pt-br/docs/targets/local/overview"
locale: "pt-br"
canonicalId: "targets/local/overview"
canonicalSha256: "5dce1d8c754fe0a2"
---

# Visão Geral do Alvo Local {#local-target-overview}

Alvos locais executam comandos diretamente na máquina que executa o script, por meio da API `node:child_process` suportada por Node, Bun e Deno. É o alvo padrão — nenhuma configuração é necessária para usá-lo.

```typescript
import { $ } from '@xec-sh/core';

const greeting = await $`echo "Hello, World!"`.text();
console.log(greeting); // "Hello, World!"
```

## Configuração do alvo {#target-configuration}

```yaml
# .xec/config.yaml
targets:
  local:
    type: local
    shell: /bin/bash   # optional: path to a shell binary, or false to skip the shell
    env:
      NODE_ENV: development
    cwd: /project
```

Todos os campos são opcionais; `local` também aceita `timeout`, `encoding`, `maxBuffer` e `throwOnNonZeroExit`. `shell` recebe um booleano ou o caminho para um único executável — ele não pode carregar argumentos extras (consulte [Configuração de Shell](./shell-config.md)).

## Modelo de execução {#execution-model}

`LocalAdapter` usa uma única implementação de processo em Node, Bun e Deno. Selecione o runtime iniciando o script com esse executável. O Xec 0.12 remove `preferBun` e `forceImplementation`; o caminho separado para Bun não implementava todo o contrato de cancelamento e saída.

Opções de nível de sistema operacional são configuradas ao criar o motor:

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  adapters: {
    local: {
      uid: 1000,
      gid: 1000,
      killSignal: 'SIGTERM',
      forceKillAfterDelay: 1000,
    },
  },
});
```

`uid` e `gid` aplicam-se no Unix. Cancelamento, encerramento da árvore de processos, limites de saída e conclusão usam o mesmo ciclo de vida em todos os runtimes suportados. Um cancelamento local concluído reporta `aborted: true`, independentemente do código de saída nativo ou sinal.

## Variáveis de ambiente {#environment-variables}

Comandos herdam `process.env`; qualquer coisa passada como `env` é sobreposta chave por chave — não há como executar um comando com um ambiente completamente vazio.

```typescript
await $`echo $HOME`; // current HOME

await $.env({ NODE_ENV: 'production' })`npm run build`; // persists on the returned engine

await $.with({ env: { DEBUG: 'app:*' } })`node app.js`; // this command only
```

## Diretório de trabalho {#working-directory}

```typescript
$.pwd();                       // directory the engine currently uses
const proj = $.cd('/project'); // returns a new engine rooted there
await proj`npm install`;

await $`pwd`.cwd('/tmp'); // override for a single command -> /tmp

import { within } from '@xec-sh/core';
await within('/project', async () => {
  await $`npm install`;
  await $`npm test`;
}); // reverts afterward
```

## Lendo a saída {#reading-output}

```typescript
const result = await $`ls -la`;
result.stdout;  // string
result.stderr;  // string
result.stdall;  // stdout and stderr merged in the order they arrived
result.exitCode;
result.ok;      // exitCode === 0 && no signal
```

Leitores de conveniência, disponíveis diretamente no comando pendente:

```typescript
await $`echo hi`.text();          // trimmed stdout
await $`echo '{"a":1}'`.json();
await $`printf 'a\nb\n'`.lines(); // ['a', 'b']
```

Saída binária precisa de `.buffer()` no resultado aguardado, que retorna os bytes exatos gravados em vez de uma string recodificada:

```typescript
const image = await $`cat photo.png`;
const bytes = image.buffer();
```

Transmita um comando de longa duração linha por linha conforme ele executa:

```typescript
for await (const line of $`tail -f app.log`) {
  console.log(line);
}
```

Redirecione para outro comando ou para um stream:

```typescript
await $`cat file.txt`.pipe($`grep pattern`).pipe($`wc -l`);
await $`npm install`.pipe(process.stdout);

import { createWriteStream } from 'node:fs';
await $`echo content`.pipe(createWriteStream('output.txt'));
```

Forneça entrada:

```typescript
await $.with({ stdin: 'hello\n' })`cat`;

import { createReadStream } from 'node:fs';
await $.with({ stdin: createReadStream('input.txt') })`wc -l`;
```

## Acesso ao processo ao vivo {#live-process-access}

`` $`cmd` `` é preguiçoso (lazy) — nada é executado até que seja aguardado, iniciado ou um dos acessores ao vivo abaixo seja lido.

```typescript
const p = $`sleep 100`;
p.start(); // begins running, without awaiting

const handle = await p.spawned; // resolves once the process exists
p.pid;     // process id (starts the command if it hasn't already)
p.child;   // ProcessHandle: pid, stdin, stdout, stderr, kill()

p.stdin.write('input\n'); // writable immediately; buffered until the process exists
p.stdin.end();

p.kill('SIGTERM'); // signals the whole process tree, not just the direct child
await p.nothrow();
```

No POSIX, um comando executa em seu próprio grupo de processos por padrão (`detached: true` a menos que seja substituído), e `.kill()` sinaliza esse grupo além de qualquer descendente que tenha escapado dele — um wrapper de shell como `sh -c 'node server.js'` não pode deixar órfão o que iniciou.

## Tempos limite {#timeouts}

```typescript
await $`npm install`.timeout(60000);
await $`npm install`.timeout('60s');
```

Comandos atingem o tempo limite após 30 segundos por padrão. Um tempo limite rejeita com `TimeoutError` e encerra a árvore de processos, usando o `killSignal` do adaptador (padrão `SIGTERM`, definido na construção conforme mostrado acima).

## Erros {#errors}

Um código de saída diferente de zero lança `CommandError` (`exitCode`, `signal`, `stdout`, `stderr`, `command`, `duration`) por padrão. Desative por comando com `.nothrow()`:

```typescript
const result = await $`test -f file.txt`.nothrow();
if (!result.ok) {
  console.error(result.stderr);
}
```

Consulte [Solução de Problemas](./troubleshooting.md) para significados de códigos de saída e falhas comuns.

## Documentação Relacionada {#related-documentation}

- [Configuração de Shell](./shell-config.md) - seleção de shell, aspas, dialetos
- [Solução de Problemas Locais](./troubleshooting.md) - problemas comuns e soluções
- [Motor de Execução](../../core/execution-engine/overview.md) - arquitetura principal de execução
- [API do Local Adapter](../../core/execution-engine/adapters/local-adapter.md) - referência da API
