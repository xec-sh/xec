---
sidebar_position: 3
title: "Solução de Problemas de Alvo Local"
description: "Problemas comuns e soluções para execução local de comandos"
slug: "/pt-br/docs/targets/local/troubleshooting"
locale: "pt-br"
canonicalId: "targets/local/troubleshooting"
canonicalSha256: "be030a803a13e634"
---

# Solução de Problemas de Alvo Local {#local-target-troubleshooting}

## Comando não encontrado {#command-not-found}

Com o shell padrão (`shell: true`), um comando ausente não gera uma exceção JavaScript — o shell executa, não encontra o comando e encerra com código 127:

```typescript
import { CommandError } from '@xec-sh/core';

try {
  await $`does-not-exist`;
} catch (error) {
  if (error instanceof CommandError) {
    error.exitCode; // 127
    error.stderr;   // "...: does-not-exist: command not found" (wording varies by shell)
    error.message;  // already includes "127 (command not found)"
  }
}
```

`CommandError` consulta códigos de saída comuns e anexa seu significado à mensagem, de modo que você não precisa da sua própria tabela de consulta para os mais frequentes (127, 126, 137, 139, ...; a lista completa está [abaixo](#exit-codes)).

```typescript
const path = await $.which('command-name');       // null if not found
await $.env({ PATH: `/usr/local/bin:${process.env.PATH}` })`command-name`;
await $`/usr/local/bin/command-name`;              // full path
```

No macOS, binários do Homebrew em `/opt/homebrew/bin` são um caso comum do mesmo problema se esse diretório ainda não estiver no `PATH`. Um script baixado também pode precisar ter seu atributo de quarentena removido antes de executar: `` await $`xattr -d com.apple.quarantine ./script.sh` ``.

## Permissão negada {#permission-denied}

O código de saída 126 significa que o arquivo existe, mas não é executável:

```typescript
await $`chmod +x ./script.sh`;
await $`./script.sh`;

// Or invoke the interpreter directly, which doesn't need +x
await $`bash script.sh`;
```

## Diretório de trabalho não existe {#working-directory-does-not-exist}

```typescript
import { existsSync, mkdirSync } from 'node:fs';

if (!existsSync('/project')) mkdirSync('/project', { recursive: true });
await $.cd('/project')`npm install`;
```

Um `cwd` inexistente falha quando o processo é iniciado, não antes — o erro aparece como uma falha de spawn em vez de um erro dedicado de "diretório inválido".

## Erros de sintaxe do shell {#shell-syntax-errors}

Sintaxe exclusiva do Bash (`[[ ]]`, arrays) falha sob `/bin/sh`. Consulte [Portabilidade](./shell-config.md#portability) para os equivalentes seguros em POSIX.

## Variáveis de ambiente {#environment-variables}

Os comandos sempre herdam `process.env`; `env` aplica chaves adicionais por cima dele — não há como iniciar um comando com um ambiente totalmente vazio.

```typescript
await $`echo $HOME`;                            // inherited
await $.env({ MY_VAR: 'value' })`echo $MY_VAR`;  // added
```

Se uma variável esperada não estiver definida, verifique se ela sobrevive à inicialização do shell — consulte [Arquivos de inicialização](./shell-config.md#startup-files).

## Buffer e codificação {#buffer-and-encoding}

Defina `maxBuffer` em todo o processo, ou em um motor derivado para os comandos que precisarem de um limite diferente:

```typescript
import { $, configure } from '@xec-sh/core';

configure({ maxBuffer: 100 * 1024 * 1024 });   // every command after this

const generous = $.with({ maxBuffer: 500 * 1024 * 1024 });
await generous`pg_dump mydb`;                   // only this one
```

`encoding` permanece no nível do motor: defina-o por meio de `configure()`.

Exceder `maxBuffer` (padrão 10MB) encerra o processo e rejeita com `MaxBufferExceededError`, carregando o que foi coletado antes do corte:

```typescript
import { MaxBufferExceededError } from '@xec-sh/core';

try {
  await $`cat huge-file`;
} catch (error) {
  if (error instanceof MaxBufferExceededError) {
    error.limit;          // bytes
    error.partialStdout;  // output collected before the kill
  }
}
```

`result.stdout` é sempre texto decodificado, o que causa perda para bytes arbitrários. Para saída binária, leia `.buffer()` no resultado aguardado — ele retorna os bytes exatos gravados:

```typescript
const image = await $`cat photo.png`;
const bytes = image.buffer();
```

## Timeouts {#timeouts}

Os comandos expiram após 30 segundos por padrão:

```typescript
await $`slow-command`.timeout(0);      // disable
await $`slow-command`.timeout('5m');   // duration string
await $`slow-command`.timeout(300000); // same, in milliseconds

import { TimeoutError } from '@xec-sh/core';

try {
  await $`potentially-slow-command`.timeout(5000);
} catch (error) {
  if (error instanceof TimeoutError) { /* ... */ }
}
```

Um timeout encerra toda a árvore de processos (veja abaixo), usando o `killSignal` do adaptador — configurado uma vez quando o motor é criado (padrão `SIGTERM`), e não o segundo argumento de `.timeout(duration, signal)`, que a execução local não consulta.

## Encerrando um comando e seus filhos {#killing-a-command-and-its-children}

Comandos locais executam em seu próprio grupo de processos por padrão. `.kill()` — seja chamado diretamente, via timeout ou via estouro de `maxBuffer` — sinaliza todo esse grupo mais qualquer descendente que tenha escapado dele, de modo que um wrapper de shell (`sh -c 'node server.js'`) não possa deixar órfão o que iniciou:

```typescript
const p = $`long-running-build`;
process.on('SIGINT', () => p.kill('SIGTERM'));
```

## Códigos de saída {#exit-codes}

`CommandError.exitCode` é o código de saída bruto; a mensagem de erro já explica os mais comuns:

| Código | Significado |
|------|---------|
| 2 | uso incorreto de builtins do shell |
| 126 | encontrado, mas não executável |
| 127 | comando não encontrado |
| 130 | SIGINT (Ctrl-C) |
| 134 | SIGABRT |
| 137 | SIGKILL, frequentemente um encerramento por OOM |
| 139 | falha de segmentação |
| 141 | SIGPIPE, leitor fechado antecipadamente |
| 143 | SIGTERM |

## Tipos de erro {#error-types}

| Classe | Lançada quando |
|-------|-------------|
| `CommandError` | código de saída diferente de zero — possui `.exitCode`, `.signal`, `.stdout`, `.stderr`, `.command`, `.duration` |
| `TimeoutError` | `.timeout()` expirado |
| `MaxBufferExceededError` | stdout/stderr excedeu `maxBuffer` |
| `AdapterError` | o processo não pôde ser iniciado de forma alguma (`cwd` inválido, caminho de shell inválido, ...) |

Todos eles estendem `ExecutionError`, que carrega um `.kind` estável (por exemplo, `'command-failed'`, `'timeout'`) para ramificação que não dependa da redação da mensagem, e uma flag `.recoverable`.

```typescript
import { CommandError, TimeoutError } from '@xec-sh/core';

try {
  await $`deploy.sh`;
} catch (error) {
  if (error instanceof TimeoutError) { /* ... */ }
  else if (error instanceof CommandError) { /* ... */ }
  else throw error;
}
```

Ignore exceções completamente com `.nothrow()`:

```typescript
const result = await $`deploy.sh`.nothrow();
if (!result.ok) {
  console.error(result.exitCode, result.stderr);
}
```

## Depurando um comando {#debugging-a-command}

Exiba cada comando conforme ele é executado:

```typescript
$.verbose = true; // writes "$ <command>" to stderr, credentials masked
```

`result.stdall` fornece stdout e stderr mesclados na ordem em que realmente chegaram — útil quando o que importa é qual etapa registrou uma determinada linha, algo que strings separadas de `stdout`/`stderr` perdem:

```typescript
const result = await $`build.sh`.nothrow();
console.log(result.stdall);
```

Ouça eventos do ciclo de vida do comando, por exemplo, para registrar tudo o que um script executa:

```typescript
$.on('command:start', ({ command, cwd }) => console.log('>', command, cwd));
$.on('command:complete', ({ command, exitCode, duration }) =>
  console.log('<', command, exitCode, `${duration}ms`));
$.on('command:error', ({ command, error }) => console.error('!', command, error));
```

A mensagem de erro de um comando com falha já informa onde ele foi chamado (`at file.ts:42`), portanto não há necessidade de construir seu próprio rastreamento de pilha de chamadas.

Para um comando que você precisa acompanhar enquanto ele executa em vez de depois que termina, consulte [acesso ao processo em execução](./overview.md#live-process-access) — `.spawned`, `.child` e `.pid` fornecem streams reais de stdout/stderr e um pid sem esperar pela conclusão.

## Documentação Relacionada {#related-documentation}

- [Visão Geral Local](./overview.md) - fundamentos da execução local
- [Configuração de Shell](./shell-config.md) - configuração e escape de shell
- [Tratamento de Erros](../../scripting/patterns/error-handling.md) - padrões de tratamento de erros
- [Guia de Depuração](../../guides/development/debugging.md) - depuração avançada
