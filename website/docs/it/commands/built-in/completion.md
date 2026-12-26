---
title: "completion"
description: "Stampa uno script di completamento per la shell"
slug: "/it/docs/commands/built-in/completion"
locale: "it"
canonicalId: "commands/built-in/completion"
canonicalSha256: "3bd9c5f158d005d8"
---

# completion {#completion}

Completamento tramite tab, inclusi i nomi noti solo al tuo progetto.

## Sinossi {#synopsis}

```bash
xec completion <bash|zsh|fish>
```

## Descrizione {#description}

Un elenco statico di sottocomandi è la metà semplice del completamento e quella
meno utile — dodici nomi che chiunque impara in una settimana. Ciò che un operatore
non riesce davvero a ricordare è l'host in `xec on hosts.<tab>`, che risiede
nella configurazione, cambia quando viene modificata e nessuno script generato
può contenere.

Per questo lo script emesso è leggero: a ogni pressione di tab interroga
`xec completion --complete` per ottenere i candidati. Ciò comporta l'avvio di un
processo per ogni completamento, il compromesso adottato da ogni CLI moderna —
un elenco fissato al momento dell'installazione diventa obsoleto non appena aggiungi
un host.

## Installazione {#installation}

```bash
# bash
xec completion bash >> ~/.bashrc

# zsh — anywhere on $fpath
xec completion zsh > ~/.zfunc/_xec

# fish
xec completion fish > ~/.config/fish/completions/xec.fish
```

## Cosa completa {#what-it-completes}

| Dopo | Candidati |
|---|---|
| `xec ` | nomi dei comandi |
| `xec on `, `in`, `copy`, `logs`, `watch`, `forward` | target configurati e `local` |
| `xec run ` | task configurati |

```console
$ xec on <tab>
containers.api   hosts.db-master   hosts.web-1   local

$ xec run <tab>
deploy   migrate
```

Al di fuori di un progetto, o con una configurazione che non può essere analizzata,
il completamento non propone nulla anziché segnalare un errore: un tab che
stampa uno stack trace nella riga di comando è peggio di un tab che non fa
nulla.

## Comandi correlati {#related-commands}

- [config](config.md) - Da dove provengono i nomi dei target e dei task completati
