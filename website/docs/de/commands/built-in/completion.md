---
title: "completion"
description: "Ein Shell-Vervollständigungsskript ausgeben"
slug: "/de/docs/commands/built-in/completion"
locale: "de"
canonicalId: "commands/built-in/completion"
canonicalSha256: "3bd9c5f158d005d8"
---

# completion {#completion}

Tab-Vervollständigung – einschließlich der Namen, die nur Ihr Projekt kennt.

## Übersicht {#synopsis}

```bash
xec completion <bash|zsh|fish>
```

## Beschreibung {#description}

Eine statische Liste von Unterbefehlen ist die einfache und weniger nützliche
Hälfte der Vervollständigung – zwölf Namen lernt jeder innerhalb einer Woche.
Was ein Operator sich tatsächlich nicht merken kann, ist der Host in
`xec on hosts.<tab>`, der in der Konfiguration steht, sich bei jeder Bearbeitung
ändert und in keinem vorab generierten Skript enthalten sein kann.

Daher ist das ausgegebene Skript schlank: Bei jedem Tab-Druck fragt es
`xec completion --complete` nach passenden Kandidaten. Das kostet einen
Prozessaufruf pro Vervollständigung – ein Kompromiss, auf den sich jede moderne
CLI geeinigt hat, denn eine bei der Installation fest eingebrannte Liste ist
veraltet, sobald Sie den ersten Host hinzufügen.

## Installation {#installation}

```bash
# bash
xec completion bash >> ~/.bashrc

# zsh — anywhere on $fpath
xec completion zsh > ~/.zfunc/_xec

# fish
xec completion fish > ~/.config/fish/completions/xec.fish
```

## Was vervollständigt wird {#what-it-completes}

| Danach | Vorschläge |
|---|---|
| `xec ` | Befehlsnamen |
| `xec on `, `in`, `copy`, `logs`, `watch`, `forward` | konfigurierte Ziele und `local` |
| `xec run ` | konfigurierte Tasks |

```console
$ xec on <tab>
containers.api   hosts.db-master   hosts.web-1   local

$ xec run <tab>
deploy   migrate
```

Außerhalb eines Projekts oder bei einer Konfiguration, die nicht geparst werden
kann, liefert die Vervollständigung nichts statt eines Fehlers: Ein Tab-Druck,
der einen Stacktrace in die Befehlszeile schreibt, ist schlimmer als ein
Tab-Druck, der nichts tut.

## Verwandte Befehle {#related-commands}

- [config](config.md) – Woher die vervollständigten Ziel- und Task-Namen stammen
