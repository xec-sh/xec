---
sidebar_position: 2
title: "Configurazione della shell"
description: "Selezione della shell, quoting ed escaping multipiattaforma dei comandi per l'esecuzione locale"
slug: "/it/docs/targets/local/shell-config"
locale: "it"
canonicalId: "targets/local/shell-config"
canonicalSha256: "f9b2c8ac4aa1b460"
---

# Configurazione della shell {#shell-configuration}

L'opzione `shell` controlla se un comando viene eseguito tramite una shell e quale shell utilizzare. Ogni valore interpolato in un template `` $`...` `` viene sottoposto automaticamente a quoting per quella shell.

## L'opzione `shell` {#the-shell-option}

`shell` è `boolean | string`:

- **`true` (predefinito)** — delega alla gestione integrata della shell di Node: `/bin/sh -c "command"` su POSIX, `cmd.exe` su Windows. È ciò che viene eseguito quando `shell` non è impostato.
- **una stringa** — il percorso o il nome semplice di un singolo eseguibile, invocato come `<shell> -c "command"`. Deve essere solo l'eseguibile: `'/bin/bash -i'` non è un percorso valido e avviarlo fallisce con `ENOENT` — non esiste un campo separato per flag aggiuntivi.
- **`false`** — nessuna shell. `command` viene eseguito come `argv[0]` con `args` come argomenti; pipe, redirezioni ed espansione `$VAR` non sono disponibili.

```typescript
await $`ls -la`; // shell: true (default)

await $.shell('/bin/bash')`echo $BASH_VERSION`;
await $.shell('/bin/zsh')`echo $ZSH_VERSION`;

// Skip the shell. This needs args as a separate array, which the template
// literal form can't produce — it always collapses to one command string.
await $.exec('node', { args: ['--version'], shell: false });
```

`.shell(...)` esiste sia su `$` (persiste sull'engine restituito) sia su un singolo comando in sospeso — `` $`cmd`.shell('/bin/zsh') ``, applicato prima dell'avvio.

Una shell specificata come stringa viene sempre invocata con `-c`, motivo per cui funziona per le shell che accettano quel flag per una stringa di comando — `bash`, `zsh`, `sh`, `dash` e `fish` lo fanno tutte. Su Windows, lascia `cmd.exe` come impostazione predefinita (`shell: true`): un valore esplicito `shell: 'cmd.exe'` verrebbe comunque invocato con `-c`, che `cmd.exe` non comprende — richiede `/c`, quindi non può essere selezionato come shell stringa in questo modo.

## Configurare la shell di un target {#configuring-a-targets-shell}

```yaml
# .xec/config.yaml
targets:
  local:
    type: local
    shell: /bin/bash
```

Non esiste alcun campo `shellArgs` — `shell` è tutto ciò che serve e accetta esattamente un percorso di eseguibile.

## File di avvio {#startup-files}

Una shell specificata come stringa viene eseguita in modalità non interattiva tramite `-c`, quindi i file di avvio interattivi/di login non vengono caricati automaticamente:

| Shell | Caricato da `-c` |
|-------|------------------|
| bash  | `$BASH_ENV`, se impostato — non `.bashrc` o `.bash_profile` |
| zsh   | `$ZDOTDIR/.zshenv` — non `.zshrc` |
| sh    | nulla |

Carica esplicitamente ciò di cui hai bisogno:

```typescript
await $.shell('/bin/bash')`source ~/.bashrc && my-alias`;
```

## Quoting ed escaping {#quoting-and-escaping}

I valori interpolati in un template `` $`...` `` vengono sottoposti a quoting per la shell che li eseguirà. Il dialetto (`'posix'`, `'cmd'` o `'powershell'`) viene risolto in base a qualunque `.shell(...)` sia attualmente impostato — non in base al sistema operativo host:

```typescript
const userInput = "'; rm -rf /";
await $`echo ${userInput}`; // one literal argument, not executed

await $.shell('pwsh')`echo ${userInput}`; // quoted for PowerShell, even on Linux
```

Il quoting impedisce soltanto l'iniezione di *valori*. Non può impedire l'iniezione di *opzioni* — un valore `-rf` è un argomento valido in qualsiasi dialetto. Usa un separatore `--` esplicito nel punto di chiamata se un valore potrebbe essere controllato da un attaccante e interpretato come un flag.

Per applicare il quoting a un valore che stai assemblando manualmente in una stringa di comando — per `$.exec()`, uno script generato, una riga di log — anziché tramite il template con escaping automatico:

```typescript
import { quoteForShell } from '@xec-sh/core';

const userInput = process.argv[2] ?? 'hello world';
const safe = quoteForShell(userInput, 'posix');
await $.exec('echo ' + safe);
```

## Portabilità {#portability}

`sh` è solo POSIX — niente array, niente `[[ ]]`, niente brace expansion:

```typescript
// Fails under /bin/sh
await $.shell('/bin/sh')`[[ -f file ]] && echo exists`;

// Works under any POSIX shell
await $`[ -f file ] && echo exists`;
await $.shell('/bin/bash')`[[ -f file ]] && echo exists`;
```

Nessuna di queste raggiunge Windows, la cui shell predefinita è `cmd.exe` — dispone di
`[`. Consulta
[Script Windows e multipiattaforma](./cross-platform.md) per ciò che funziona
su tutti i sistemi operativi e ciò che non è portabile.

## Documentazione correlata {#related-documentation}

- [Panoramica locale](./overview.md) - fondamenti del target locale
- [Script Windows e multipiattaforma](./cross-platform.md) - cosa si comporta in modo identico su ogni sistema operativo
- [Risoluzione dei problemi](./troubleshooting.md) - problemi comuni della shell
