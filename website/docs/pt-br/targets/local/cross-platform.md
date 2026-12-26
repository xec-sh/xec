---
title: "Windows e scripts multiplataforma"
description: "O que se comporta de forma idêntica em todos os sistemas operacionais, o que não pode e como escrever comandos que funcionam em ambos"
slug: "/pt-br/docs/targets/local/cross-platform"
locale: "pt-br"
canonicalId: "targets/local/cross-platform"
canonicalSha256: "114d706312e3c9ee"
---

# Windows e scripts multiplataforma {#windows-and-cross-platform-scripts}

O Xec roda em Linux, macOS e Windows, e sua suíte de testes unitários roda no Windows no
CI. Esta página traça a linha entre o que isso garante e o que não pode garantir.

A versão curta: **o Xec normaliza resultados de comando, citações e ciclo de vida, enquanto a sintaxe do shell segue o shell selecionado.** Um script que trata comandos como programas com
argumentos é portável. Um que escreve sintaxe de shell é tão portável quanto essa
sintaxe.

## O que é idêntico em todas as plataformas {#what-is-identical-on-every-platform}

Estes são comportamentos próprios do Xec e não variam:

| | |
|---|---|
| **Escape** | Um valor interpolado chega ao comando como exatamente um argumento, qualquer que seja seu conteúdo — citado para o shell que irá analisá-lo, seja qual for. |
| **Caminhos** | `cd`, `cwd` e toda opção de caminho são compostos por meio de `path.resolve`, portanto uma letra de unidade aparece onde a plataforma possui uma. |
| **`glob`** | Retorna caminhos separados por `/` em qualquer lugar, para que resultados possam ser comparados e reutilizados em padrões. Um único `*` nunca atravessa um diretório. |
| **`lines()` e iteração por linhas** | Uma linha termina com `\n` ou `\r\n`; o terminador nunca faz parte da linha. |
| **Timeouts e `.kill()`** | Encerram o processo e tudo o que ele iniciou — um grupo de processos em POSIX, `taskkill /t` no Windows. |
| **Streams** | `stdout`, `stderr`, `buffer()` e iteração assíncrona entregam os mesmos bytes. |
| **Códigos de saída e `ok`** | Um processo encerrado por sinal ou que falhou nunca é relatado como sucesso. |

## O que a plataforma decide {#what-the-platform-decides}

### O shell {#the-shell}

Com `shell: true` — o padrão — os comandos rodam através de `/bin/sh` em POSIX
e `cmd.exe` no Windows. O escape acompanha: os valores são citados no dialeto desse
shell, para que a proteção sempre corresponda ao analisador.

Indique um shell diferente e ambos o seguirão:

```javascript
const pattern = 'error';
const file = 'app.log';

// bash on Windows (Git Bash, WSL), with POSIX quoting to match
await $.with({ shell: 'bash' })`grep ${pattern} ${file}`;
```

O Xec não sai procurando pelo bash no Windows. Escolher um shell com base no que
por acaso está instalado faria com que a mesma máquina se comportasse de forma diferente
antes e depois de alguém instalar o Git — portanto o padrão é o próprio shell da
plataforma, e a troca é explícita.

### O que o shell faz com seu comando {#what-the-shell-does-with-your-command}

É aqui que a portabilidade termina, e nenhuma quantidade de escape muda isso:

```javascript
// cmd.exe prints the quotes; its echo does not strip them
await $`echo ${'hello world'}`;   // POSIX: hello world   cmd: "hello world"

// Variable references are spelled differently
await $`echo $HOME`;              // POSIX: expands        cmd: literal $HOME

// Separators, subshells, redirection to a file descriptor
await $`a && b`;                  // sh and cmd.exe support &&
await $`( a; b ) & c`;            // POSIX only

// And the tools themselves
await $`sleep 1`;                 // absent from Windows unless Git Bash is installed
await $`cat f | grep x | tr a-z A-Z`;
```

Bits de permissão (`chmod`) e sinais POSIX estão na mesma categoria. O Windows não tem
nenhum dos dois: `.kill('SIGKILL')` encerra o processo e relata uma saída comum
diferente de zero, sem campo `signal`, porque não há sinal para relatar.

## Escrevendo comandos que funcionam em ambos {#writing-commands-that-work-on-both}

### Passe valores como argumentos, não como texto de shell {#pass-values-as-arguments-not-as-shell-text}

Essa é toda a técnica. Um programa e seus argumentos são portáveis; uma
expressão de shell não é.

```javascript
const outputPath = 'report.txt';

// Portable — the value is an argument, escaped for whichever shell runs it
await $`node scripts/report.js ${outputPath}`;

// Not portable — `>` and `$HOME` are the shell's
await $`node scripts/report.js > $HOME/report.txt`;
```

### Recorra ao runtime em vez de built-ins do shell {#reach-for-the-runtime-instead-of-shell-built-ins}

Qualquer coisa que você escreveria com `echo`, `cat`, `printf` ou `test` tem um
equivalente que se comporta de forma idêntica em toda parte, porque é o mesmo
programa:

```javascript
// Instead of `echo "$SOME_VAR"`
const value = (await $`node -e ${'process.stdout.write(process.env.SOME_VAR ?? "")'}`).stdout;

// Instead of `test -d path && echo yes`
import { existsSync } from 'node:fs';
if (existsSync('reports')) { /* ... */ }
```

Na maior parte do tempo, a resposta é simplesmente não invocar o shell: `node:fs`,
`node:path` e as [variáveis globais de script](../../scripting/basics/execution-context.md)
já cobrem aquilo para o qual esses comandos serviam.

### Ou indique um shell explicitamente {#or-name-a-shell-and-mean-it}

Quando um script realmente precisa de sintaxe POSIX, diga isso de uma vez:

```javascript
const sh = $.with({ shell: 'bash' });

await sh`for f in *.log; do gzip "$f"; done`;
```

No Windows, isso exige que o bash esteja presente — Git for Windows ou WSL — e
falha claramente se não estiver, o que é melhor do que divergir silenciosamente.

## Alvos remotos não são alvos locais {#remote-targets-are-not-local-ones}

Um alvo SSH, Docker ou Kubernetes executa comandos no host *remoto*, portanto
o shell do remoto é o que importa, não o seu. Executar o Xec a partir do Windows
contra um servidor Linux fornece semântica POSIX, porque é isso que está
na outra ponta.

## Veja também {#see-also}

- [Configuração de shell](./shell-config.md) — selecionando e desativando o shell
- [Template literals](../../core/execution-engine/template-literals.md) — como funcionam a interpolação e o escape
- [Scripts portáveis](../../introduction/portable-scripts.md) — `$target` e portabilidade entre ambientes em vez de sistemas operacionais
