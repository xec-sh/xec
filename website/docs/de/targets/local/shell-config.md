---
sidebar_position: 2
title: "Shell-Konfiguration"
description: "Shell-Auswahl, Quoting und plattformübergreifendes Befehls-Escaping für die lokale Ausführung"
slug: "/de/docs/targets/local/shell-config"
locale: "de"
canonicalId: "targets/local/shell-config"
canonicalSha256: "f9b2c8ac4aa1b460"
---

# Shell-Konfiguration {#shell-configuration}

Die Option `shell` steuert, ob ein Befehl über eine Shell ausgeführt wird und
über welche. Jeder Wert, der in ein Template `` $`...` `` interpoliert wird,
wird automatisch für diese Shell gequotet.

## Die Option `shell` {#the-shell-option}

`shell` ist vom Typ `boolean | string`:

- **`true` (Standard)** – delegiert an Nodes integrierte Shell-Behandlung: `/bin/sh -c "command"` unter POSIX, `cmd.exe` unter Windows. Dies läuft, wenn `shell` nicht gesetzt ist.
- **eine Zeichenkette** – der Pfad oder bloße Name einer einzelnen ausführbaren Datei, aufgerufen als `<shell> -c "command"`. Es darf nur die ausführbare Datei sein: `'/bin/bash -i'` ist kein gültiger Pfad und der Start schlägt mit `ENOENT` fehl – es gibt kein separates Feld für zusätzliche Flags.
- **`false`** – keine Shell. `command` wird als `argv[0]` mit `args` als Argumenten ausgeführt; Pipes, Umleitungen und `$VAR`-Expansion stehen nicht zur Verfügung.

```typescript
await $`ls -la`; // shell: true (default)

await $.shell('/bin/bash')`echo $BASH_VERSION`;
await $.shell('/bin/zsh')`echo $ZSH_VERSION`;

// Skip the shell. This needs args as a separate array, which the template
// literal form can't produce — it always collapses to one command string.
await $.exec('node', { args: ['--version'], shell: false });
```

`.shell(...)` existiert sowohl auf `$` (bleibt auf der zurückgegebenen Engine
erhalten) als auch auf einem einzelnen anstehenden Befehl –
`` $`cmd`.shell('/bin/zsh') ``, angewendet vor dem Start.

Eine als Zeichenkette angegebene Shell wird immer mit `-c` aufgerufen, weshalb
dies für Shells funktioniert, die dieses Flag für eine Befehlszeichenkette
akzeptieren – `bash`, `zsh`, `sh`, `dash` und `fish` tun das alle. Belassen Sie
unter Windows `cmd.exe` als Standard (`shell: true`): Ein explizites
`shell: 'cmd.exe'` würde dennoch mit `-c` aufgerufen werden, was `cmd.exe`
nicht versteht – sie benötigt `/c` und kann auf diese Weise nicht als
Zeichenketten-Shell ausgewählt werden.

## Shell eines Ziels konfigurieren {#configuring-a-targets-shell}

```yaml
# .xec/config.yaml
targets:
  local:
    type: local
    shell: /bin/bash
```

Es gibt kein Feld `shellArgs` – `shell` ist die vollständige Einstellung und
nimmt genau einen Pfad zu einer ausführbaren Datei entgegen.

## Startdateien {#startup-files}

Eine als Zeichenkette angegebene Shell läuft nicht-interaktiv über `-c`, sodass
Startdateien für interaktive Shells oder Login-Shells nicht automatisch
eingelesen werden:

| Shell | Eingelesen durch `-c` |
|-------|----------------------|
| bash  | `$BASH_ENV`, falls gesetzt – nicht `.bashrc` oder `.bash_profile` |
| zsh   | `$ZDOTDIR/.zshenv` – nicht `.zshrc` |
| sh    | nichts |

Laden Sie bei Bedarf explizit nach:

```typescript
await $.shell('/bin/bash')`source ~/.bashrc && my-alias`;
```

## Quoting und Escaping {#quoting-and-escaping}

Werte, die in ein Template `` $`...` `` interpoliert werden, werden für die
Shell gequotet, die sie ausführt. Der Dialekt (`'posix'`, `'cmd'` oder
`'powershell'`) wird aus dem aktuell gesetzten `.shell(...)` abgeleitet – nicht
aus dem Host-Betriebssystem:

```typescript
const userInput = "'; rm -rf /";
await $`echo ${userInput}`; // one literal argument, not executed

await $.shell('pwsh')`echo ${userInput}`; // quoted for PowerShell, even on Linux
```

Quoting verhindert nur *Wert*-Injektion. Es kann keine *Options*-Injektion
verhindern – ein Wert wie `-rf` ist in jedem Dialekt ein wohlgeformtes Argument.
Verwenden Sie an der Aufrufstelle ein explizites Trennzeichen `--`, wenn ein
Wert von einem Angreifer kontrolliert und als Flag gelesen werden könnte.

Um einen Wert zu quoten, den Sie selbst in eine Befehlszeichenkette einbauen –
etwa für `$.exec()`, ein generiertes Skript oder eine Protokollzeile – statt
über das automatisch escapende Template:

```typescript
import { quoteForShell } from '@xec-sh/core';

const userInput = process.argv[2] ?? 'hello world';
const safe = quoteForShell(userInput, 'posix');
await $.exec('echo ' + safe);
```

## Portabilität {#portability}

`sh` ist ausschließlich für POSIX – keine Arrays, kein `[[ ]]`, keine
Klammerexpansion (Brace Expansion):

```typescript
// Fails under /bin/sh
await $.shell('/bin/sh')`[[ -f file ]] && echo exists`;

// Works under any POSIX shell
await $`[ -f file ] && echo exists`;
await $.shell('/bin/bash')`[[ -f file ]] && echo exists`;
```

Nichts davon erreicht Windows, dessen Standard-Shell `cmd.exe` ist – sie hat `[`.
Lesen Sie [Windows und plattformübergreifende Skripte](./cross-platform.md),
um zu erfahren, was über Betriebssysteme hinweg funktioniert und was nicht.

## Verwandte Dokumentation {#related-documentation}

- [Lokale Ausführung im Überblick](./overview.md) – Grundlagen lokaler Ziele
- [Windows und plattformübergreifende Skripte](./cross-platform.md) – was auf jedem Betriebssystem identisch funktioniert
- [Fehlerbehebung](./troubleshooting.md) – häufige Shell-Probleme
