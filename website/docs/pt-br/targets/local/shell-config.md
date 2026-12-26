---
sidebar_position: 2
title: "Configuração de Shell"
description: "Seleção de shell, uso de aspas e escape de comandos multiplataforma para execução local"
slug: "/pt-br/docs/targets/local/shell-config"
locale: "pt-br"
canonicalId: "targets/local/shell-config"
canonicalSha256: "f9b2c8ac4aa1b460"
---

# Configuração de Shell {#shell-configuration}

A opção `shell` controla se um comando é executado através de um shell e qual deles usar. Cada valor interpolado em um template `` $`...` `` recebe aspas automaticamente para esse shell.

## A opção `shell` {#the-shell-option}

`shell` é `boolean | string`:

- **`true` (padrão)** — delega para o tratamento de shell integrado do Node: `/bin/sh -c "command"` no POSIX, `cmd.exe` no Windows. É o que executa quando `shell` não é definido.
- **uma string** — o caminho ou nome simples de um único executável, invocado como `<shell> -c "command"`. Deve ser apenas o executável: `'/bin/bash -i'` não é um caminho válido e iniciá-lo falha com `ENOENT` — não há um campo separado para flags extras.
- **`false`** — sem shell. `command` é executado como `argv[0]` com `args` como seus argumentos; pipes, redirecionamento e expansão de `$VAR` não ficam disponíveis.

```typescript
await $`ls -la`; // shell: true (default)

await $.shell('/bin/bash')`echo $BASH_VERSION`;
await $.shell('/bin/zsh')`echo $ZSH_VERSION`;

// Skip the shell. This needs args as a separate array, which the template
// literal form can't produce — it always collapses to one command string.
await $.exec('node', { args: ['--version'], shell: false });
```

`.shell(...)` existe tanto em `$` (persiste no motor retornado) quanto em um único comando pendente — `` $`cmd`.shell('/bin/zsh') ``, aplicado antes de ele iniciar.

Um shell em string é sempre invocado com `-c`, razão pela qual isso funciona para shells que aceitam essa flag para uma string de comando — `bash`, `zsh`, `sh`, `dash` e `fish` aceitam. No Windows, deixe `cmd.exe` como padrão (`shell: true`): um `shell: 'cmd.exe'` explícito ainda seria invocado com `-c`, o que o `cmd.exe` não entende — ele precisa de `/c`, portanto não pode ser selecionado como um shell em string dessa forma.

## Configurando o shell de um alvo {#configuring-a-targets-shell}

```yaml
# .xec/config.yaml
targets:
  local:
    type: local
    shell: /bin/bash
```

Não existe um campo `shellArgs` — `shell` é tudo o que existe, e ele recebe exatamente um caminho de executável.

## Arquivos de inicialização {#startup-files}

Um shell em string é executado de forma não interativa via `-c`, portanto arquivos de inicialização interativos/de login não são carregados automaticamente:

| Shell | Carregado por `-c` |
|-------|------------------|
| bash  | `$BASH_ENV`, se definido — não `.bashrc` nem `.bash_profile` |
| zsh   | `$ZDOTDIR/.zshenv` — não `.zshrc` |
| sh    | nada |

Carregue o que você precisar explicitamente:

```typescript
await $.shell('/bin/bash')`source ~/.bashrc && my-alias`;
```

## Aspas e escape {#quoting-and-escaping}

Os valores interpolados em um template `` $`...` `` recebem aspas para o shell que irá executá-los. O dialeto (`'posix'`, `'cmd'` ou `'powershell'`) é resolvido a partir do que estiver definido atualmente em `.shell(...)` — e não a partir do sistema operacional hospedeiro:

```typescript
const userInput = "'; rm -rf /";
await $`echo ${userInput}`; // one literal argument, not executed

await $.shell('pwsh')`echo ${userInput}`; // quoted for PowerShell, even on Linux
```

O uso de aspas evita apenas a injeção de *valores*. Ele não impede a injeção de *opções* — um valor `-rf` é um argumento bem-formado em qualquer dialeto. Use um separador `--` explícito no local da chamada se um valor puder ser controlado por um atacante e lido como uma flag.

Para colocar aspas em um valor que você mesmo está montando em uma string de comando — para `$.exec()`, um script gerado ou uma linha de log — em vez de usar o template com escape automático:

```typescript
import { quoteForShell } from '@xec-sh/core';

const userInput = process.argv[2] ?? 'hello world';
const safe = quoteForShell(userInput, 'posix');
await $.exec('echo ' + safe);
```

## Portabilidade {#portability}

`sh` é somente POSIX — sem arrays, sem `[[ ]]`, sem expansão de chaves:

```typescript
// Fails under /bin/sh
await $.shell('/bin/sh')`[[ -f file ]] && echo exists`;

// Works under any POSIX shell
await $`[ -f file ] && echo exists`;
await $.shell('/bin/bash')`[[ -f file ]] && echo exists`;
```

Nenhum desses recursos chega ao Windows, cujo shell padrão é `cmd.exe` — ele tem
`[`. Consulte
[Windows e scripts multiplataforma](./cross-platform.md) para saber o que funciona
entre sistemas operacionais e o que não funciona.

## Documentação relacionada {#related-documentation}

- [Visão geral local](./overview.md) - fundamentos do alvo local
- [Windows e scripts multiplataforma](./cross-platform.md) - o que se comporta de forma idêntica em todo SO
- [Solução de problemas](./troubleshooting.md) - problemas comuns de shell
