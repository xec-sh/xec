---
title: "Script Windows e multipiattaforma"
description: "Cosa si comporta in modo identico su ogni sistema operativo, cosa non può farlo e come scrivere comandi portabili"
slug: "/it/docs/targets/local/cross-platform"
locale: "it"
canonicalId: "targets/local/cross-platform"
canonicalSha256: "114d706312e3c9ee"
---

# Script Windows e multipiattaforma {#windows-and-cross-platform-scripts}

Xec funziona su Linux, macOS e Windows, e la sua suite di test unitari viene eseguita su Windows in
CI. Questa pagina traccia il confine tra ciò che questo garantisce e ciò che non può garantire.

In breve: **Xec normalizza i risultati dei comandi, il quoting e il ciclo di vita, mentre la sintassi della shell segue la shell selezionata.** Uno script che tratta i comandi come programmi con
argomenti è portabile. Uno che scrive sintassi di shell è portabile quanto quella
sintassi.

## Cosa è identico su ogni piattaforma {#what-is-identical-on-every-platform}

Questi sono comportamenti propri di Xec e non variano:

| | |
|---|---|
| **Escape** | Un valore interpolato raggiunge il comando come esattamente un argomento, qualunque cosa contenga — sottoposto a quoting per la shell che lo analizzerà, qualunque essa sia. |
| **Percorsi** | `cd`, `cwd` e ogni opzione di percorso si compongono tramite `path.resolve`, quindi appare una lettera di unità dove la piattaforma la prevede. |
| **`glob`** | Restituisce ovunque percorsi separati da `/`, così i risultati possono essere confrontati e reinseriti nei pattern. Un singolo `*` non attraversa mai una directory. |
| **`lines()` e iterazione per righe** | Una riga termina con `\n` o `\r\n`; il terminatore non fa mai parte della riga. |
| **Timeout e `.kill()`** | Terminano il processo e tutto ciò che ha avviato — un gruppo di processi su POSIX, `taskkill /t` su Windows. |
| **Stream** | `stdout`, `stderr`, `buffer()` e l'iterazione asincrona consegnano gli stessi byte. |
| **Codici di uscita e `ok`** | Un processo terminato forzatamente o fallito non viene mai segnalato come riuscito. |

## Cosa decide la piattaforma {#what-the-platform-decides}

### La shell {#the-shell}

Con `shell: true` — l'impostazione predefinita — i comandi vengono eseguiti tramite `/bin/sh` su POSIX
e `cmd.exe` su Windows. L'escape si adegua: i valori vengono sottoposti a quoting nel
dialetto di quella shell, così la protezione corrisponde sempre al parser.

Specificane una diversa ed entrambi si adeguano:

```javascript
const pattern = 'error';
const file = 'app.log';

// bash on Windows (Git Bash, WSL), with POSIX quoting to match
await $.with({ shell: 'bash' })`grep ${pattern} ${file}`;
```

Xec non va a cercare bash su Windows. Scegliere una shell in base a ciò che
capita sia installato significherebbe che la stessa macchina si comporterebbe in modo diverso
prima e dopo l'installazione di Git — quindi l'impostazione predefinita è quella nativa della piattaforma
e la sostituzione è esplicita.

### Cosa fa la shell con il comando {#what-the-shell-does-with-your-command}

È qui che finisce la portabilità, e nessuna quantità di escape la cambia:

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

I bit dei permessi (`chmod`) e i segnali POSIX appartengono alla stessa categoria. Windows non ha
nessuno dei due: `.kill('SIGKILL')` termina il processo e segnala una normale
uscita diversa da zero, senza il campo `signal`, perché non c'è alcun segnale da segnalare.

## Scrivere comandi che funzionano su entrambe {#writing-commands-that-work-on-both}

### Passare i valori come argomenti, non come testo della shell {#pass-values-as-arguments-not-as-shell-text}

Questa è l'intera tecnica. Un programma e i suoi argomenti sono portabili; una
espressione della shell non lo è.

```javascript
const outputPath = 'report.txt';

// Portable — the value is an argument, escaped for whichever shell runs it
await $`node scripts/report.js ${outputPath}`;

// Not portable — `>` and `$HOME` are the shell's
await $`node scripts/report.js > $HOME/report.txt`;
```

### Affidarsi al runtime invece che ai comandi built-in della shell {#reach-for-the-runtime-instead-of-shell-built-ins}

Tutto ciò che scriveresti con `echo`, `cat`, `printf` o `test` ha un
equivalente che si comporta in modo identico ovunque, perché è lo stesso
programma:

```javascript
// Instead of `echo "$SOME_VAR"`
const value = (await $`node -e ${'process.stdout.write(process.env.SOME_VAR ?? "")'}`).stdout;

// Instead of `test -d path && echo yes`
import { existsSync } from 'node:fs';
if (existsSync('reports')) { /* ... */ }
```

Nella maggior parte dei casi la risposta è semplicemente non invocare la shell: `node:fs`,
`node:path` e le [variabili globali dello script](../../scripting/basics/execution-context.md)
coprono già ciò a cui servivano quei comandi.

### Oppure specificare una shell intenzionalmente {#or-name-a-shell-and-mean-it}

Quando uno script ha davvero bisogno della sintassi POSIX, dichiaralo una volta sola:

```javascript
const sh = $.with({ shell: 'bash' });

await sh`for f in *.log; do gzip "$f"; done`;
```

Su Windows questo richiede che bash sia presente — Git for Windows o WSL — e
fallisce chiaramente se non lo è, il che è preferibile rispetto a comportarsi in modo diverso in silenzio.

## I target remoti non sono locali {#remote-targets-are-not-local-ones}

Un target SSH, Docker o Kubernetes esegue i comandi sull'host *remoto*, quindi
ciò che conta è la shell del sistema remoto, non la tua. Eseguire Xec da Windows
verso un server Linux offre la semantica POSIX, perché è ciò che si trova dall'altro lato.

## Vedi anche {#see-also}

- [Configurazione della shell](./shell-config.md) — selezione e disabilitazione della shell
- [Template literal](../../core/execution-engine/template-literals.md) — come funzionano interpolazione ed escape
- [Script portabili](../../introduction/portable-scripts.md) — `$target` e la portabilità tra ambienti anziché tra sistemi operativi
