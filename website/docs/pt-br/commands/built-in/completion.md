---
title: "completion"
description: "Imprime um script de autocompletar para shell"
slug: "/pt-br/docs/commands/built-in/completion"
locale: "pt-br"
canonicalId: "commands/built-in/completion"
canonicalSha256: "3bd9c5f158d005d8"
---

# completion {#completion}

Autocompletar com Tab, incluindo os nomes que apenas o seu projeto conhece.

## Sinopse {#synopsis}

```bash
xec completion <bash|zsh|fish>
```

## Descrição {#description}

Uma lista estática de subcomandos é a metade fácil do autocompletar e a menos
útil — doze nomes que qualquer pessoa aprende em uma semana. O que um operador
realmente não consegue lembrar é o host em `xec on hosts.<tab>`, que fica
na configuração do projeto, muda quando ele a edita, e nenhum script gerado
pode conter.

Por isso, o script emitido é enxuto: a cada pressionamento de Tab, ele solicita
candidatos para `xec completion --complete`. Isso custa um processo por
autocompletar, que é o compromisso adotado por toda CLI moderna — uma lista
gravada no momento da instalação fica desatualizada na primeira vez que você adiciona um host.

## Instalação {#installation}

```bash
# bash
xec completion bash >> ~/.bashrc

# zsh — anywhere on $fpath
xec completion zsh > ~/.zfunc/_xec

# fish
xec completion fish > ~/.config/fish/completions/xec.fish
```

## O que ele autocompleta {#what-it-completes}

| Após | Candidatos |
|---|---|
| `xec ` | nomes de comandos |
| `xec on `, `in`, `copy`, `logs`, `watch`, `forward` | alvos configurados e `local` |
| `xec run ` | tarefas configuradas |

```console
$ xec on <tab>
containers.api   hosts.db-master   hosts.web-1   local

$ xec run <tab>
deploy   migrate
```

Fora de um projeto, ou com uma configuração que não pode ser analisada,
o autocompletar não oferece nada em vez de relatar um erro: um Tab que
imprime um stack trace na linha de comando é pior do que um Tab que não faz
nada.

## Comandos relacionados {#related-commands}

- [config](config.md) - De onde vêm os nomes de alvos e tarefas autocompletados
