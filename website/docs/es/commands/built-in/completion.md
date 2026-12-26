---
title: "completion"
description: "Imprime un script de autocompletado para el shell"
slug: "/es/docs/commands/built-in/completion"
locale: "es"
canonicalId: "commands/built-in/completion"
canonicalSha256: "3bd9c5f158d005d8"
---

# completion {#completion}

Autocompletado con tabulador, incluidos los nombres que solo tu proyecto conoce.

## Sinopsis {#synopsis}

```bash
xec completion <bash|zsh|fish>
```

## Descripción {#description}

Una lista estática de subcomandos es la mitad fácil del autocompletado y la menos útil: doce nombres que cualquiera aprende en una semana. Lo que un operador realmente no puede recordar es el host en `xec on hosts.<tab>`, que vive en su configuración, cambia cuando la edita y ningún script generado puede contener.

Por eso el script emitido es ligero: cada vez que pulsas el tabulador solicita candidatos a `xec completion --complete`. Esto cuesta un proceso por cada autocompletado, que es el compromiso que toda CLI moderna ha adoptado: una lista integrada en el momento de la instalación queda obsoleta la primera vez que añades un host.

## Instalación {#installation}

```bash
# bash
xec completion bash >> ~/.bashrc

# zsh — anywhere on $fpath
xec completion zsh > ~/.zfunc/_xec

# fish
xec completion fish > ~/.config/fish/completions/xec.fish
```

## Qué autocompleta {#what-it-completes}

| Después de | Candidatos |
|---|---|
| `xec ` | nombres de comandos |
| `xec on `, `in`, `copy`, `logs`, `watch`, `forward` | destinos configurados y `local` |
| `xec run ` | tareas configuradas |

```console
$ xec on <tab>
containers.api   hosts.db-master   hosts.web-1   local

$ xec run <tab>
deploy   migrate
```

Fuera de un proyecto, o con una configuración que no se puede analizar, el autocompletado no ofrece nada en lugar de informar de un error: un tabulador que imprime un seguimiento de pila en la línea de comandos es peor que un tabulador que no hace nada.

## Comandos relacionados {#related-commands}

- [config](config.md) - De dónde provienen los nombres de destinos y tareas autocompletados
