---
sidebar_position: 3
title: "Risoluzione dei problemi del target locale"
description: "Problemi comuni e soluzioni per l'esecuzione di comandi locali"
slug: "/it/docs/targets/local/troubleshooting"
locale: "it"
canonicalId: "targets/local/troubleshooting"
canonicalSha256: "be030a803a13e634"
---

# Risoluzione dei problemi del target locale {#local-target-troubleshooting}

## Comando non trovato {#command-not-found}

Con la shell predefinita (`shell: true`), un comando mancante non è un'eccezione JavaScript — la shell viene eseguita, non trova il comando ed esce con 127:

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

`CommandError` cerca i codici di uscita comuni e ne aggiunge il significato al messaggio, così non hai bisogno di una tua tabella di ricerca per quelli frequenti (127, 126, 137, 139, ...; l'elenco completo è [qui sotto](#exit-codes)).

```typescript
const path = await $.which('command-name');       // null if not found
await $.env({ PATH: `/usr/local/bin:${process.env.PATH}` })`command-name`;
await $`/usr/local/bin/command-name`;              // full path
```

Su macOS, i binari di Homebrew in `/opt/homebrew/bin` sono un caso comune dello stesso problema se quella directory non è già in `PATH`. Uno script scaricato potrebbe anche richiedere la rimozione dell'attributo di quarantena prima di poter essere eseguito: `` await $`xattr -d com.apple.quarantine ./script.sh` ``.

## Permesso negato {#permission-denied}

Il codice di uscita 126 significa che il file esiste ma non è eseguibile:

```typescript
await $`chmod +x ./script.sh`;
await $`./script.sh`;

// Or invoke the interpreter directly, which doesn't need +x
await $`bash script.sh`;
```

## La directory di lavoro non esiste {#working-directory-does-not-exist}

```typescript
import { existsSync, mkdirSync } from 'node:fs';

if (!existsSync('/project')) mkdirSync('/project', { recursive: true });
await $.cd('/project')`npm install`;
```

Una `cwd` che non esiste fallisce quando il processo viene avviato, non prima — l'errore emerge come un avvio fallito anziché come un errore dedicato "directory non valida".

## Errori di sintassi della shell {#shell-syntax-errors}

La sintassi esclusiva di Bash (`[[ ]]`, array) fallisce sotto `/bin/sh`. Vedi [Portabilità](./shell-config.md#portability) per gli equivalenti sicuri in POSIX.

## Variabili d'ambiente {#environment-variables}

I comandi ereditano sempre `process.env`; `env` sovrappone chiavi aggiuntive sopra di esso — non c'è modo di avviare un comando con un ambiente completamente vuoto.

```typescript
await $`echo $HOME`;                            // inherited
await $.env({ MY_VAR: 'value' })`echo $MY_VAR`;  // added
```

Se una variabile che ti aspetti non è impostata, verifica che sopravviva all'avvio della shell — vedi [File di avvio](./shell-config.md#startup-files).

## Buffer e codifica {#buffer-and-encoding}

Imposta `maxBuffer` a livello di processo, oppure su un motore derivato per i comandi che necessitano di un limite diverso:

```typescript
import { $, configure } from '@xec-sh/core';

configure({ maxBuffer: 100 * 1024 * 1024 });   // every command after this

const generous = $.with({ maxBuffer: 500 * 1024 * 1024 });
await generous`pg_dump mydb`;                   // only this one
```

`encoding` rimane a livello di motore: impostalo tramite `configure()`.

Il superamento di `maxBuffer` (predefinito 10MB) termina il processo e rigetta con `MaxBufferExceededError`, includendo ciò che è stato raccolto prima dell'interruzione:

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

`result.stdout` è sempre testo decodificato, il che comporta perdita di dati per byte arbitrari. Per l'output binario, leggi invece `.buffer()` sul risultato atteso — restituisce gli esatti byte scritti:

```typescript
const image = await $`cat photo.png`;
const bytes = image.buffer();
```

## Timeout {#timeouts}

I comandi vanno in timeout dopo 30 secondi per impostazione predefinita:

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

Un timeout termina l'intero albero dei processi (vedi sotto), usando il `killSignal` dell'adapter — configurato una volta quando il motore viene creato (predefinito `SIGTERM`), non il secondo argomento di `.timeout(duration, signal)`, che l'esecuzione locale non consulta.

## Terminare un comando e i suoi figli {#killing-a-command-and-its-children}

I comandi locali vengono eseguiti nel proprio gruppo di processi per impostazione predefinita. `.kill()` — sia chiamato direttamente, tramite un timeout o tramite un overflow di `maxBuffer` — invia il segnale a tutto quel gruppo più qualsiasi discendente che ne sia uscito, così un wrapper shell (`sh -c 'node server.js'`) non può lasciare orfano ciò che ha avviato:

```typescript
const p = $`long-running-build`;
process.on('SIGINT', () => p.kill('SIGTERM'));
```

## Codici di uscita {#exit-codes}

`CommandError.exitCode` è il codice di uscita grezzo; il messaggio di errore spiega già quelli comuni:

| Codice | Significato |
|-------|-------------|
| 2 | uso improprio dei builtin della shell |
| 126 | trovato ma non eseguibile |
| 127 | comando non trovato |
| 130 | SIGINT (Ctrl-C) |
| 134 | SIGABRT |
| 137 | SIGKILL, spesso un'uccisione OOM |
| 139 | errore di segmentazione |
| 141 | SIGPIPE, lettore chiuso prematuramente |
| 143 | SIGTERM |

## Tipi di errore {#error-types}

| Classe | Lanciata quando |
|--------|-----------------|
| `CommandError` | codice di uscita diverso da zero — ha `.exitCode`, `.signal`, `.stdout`, `.stderr`, `.command`, `.duration` |
| `TimeoutError` | `.timeout()` scaduto |
| `MaxBufferExceededError` | stdout/stderr ha superato `maxBuffer` |
| `AdapterError` | il processo non è stato proprio avviato (`cwd` non valido, percorso shell non valido, ...) |

Tutti estendono `ExecutionError`, che trasporta un `.kind` stabile (ad es. `'command-failed'`, `'timeout'`) per diramazioni che non dipendono dalla formulazione del messaggio, e un flag `.recoverable`.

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

Salta del tutto le eccezioni con `.nothrow()`:

```typescript
const result = await $`deploy.sh`.nothrow();
if (!result.ok) {
  console.error(result.exitCode, result.stderr);
}
```

## Debug di un comando {#debugging-a-command}

Stampa ogni comando mentre viene eseguito:

```typescript
$.verbose = true; // writes "$ <command>" to stderr, credentials masked
```

`result.stdall` fornisce stdout e stderr uniti nell'ordine in cui sono effettivamente arrivati — utile quando conta quale step abbia registrato una determinata riga, informazione che stringhe separate `stdout`/`stderr` perdono:

```typescript
const result = await $`build.sh`.nothrow();
console.log(result.stdall);
```

Ascolta gli eventi del ciclo di vita del comando, ad es. per registrare tutto ciò che uno script esegue:

```typescript
$.on('command:start', ({ command, cwd }) => console.log('>', command, cwd));
$.on('command:complete', ({ command, exitCode, duration }) =>
  console.log('<', command, exitCode, `${duration}ms`));
$.on('command:error', ({ command, error }) => console.error('!', command, error));
```

Il messaggio di errore di un comando fallito indica già da dove è stato chiamato (`at file.ts:42`), quindi non c'è bisogno di implementare un tracciamento personalizzato dello stack di chiamate.

Per un comando che devi osservare mentre è in esecuzione anziché dopo la sua conclusione, vedi [accesso al processo in tempo reale](./overview.md#live-process-access) — `.spawned`, `.child` e `.pid` forniscono stream stdout/stderr reali e un pid senza attendere il completamento.

## Documentazione correlata {#related-documentation}

- [Panoramica locale](./overview.md) - fondamenti dell'esecuzione locale
- [Configurazione della shell](./shell-config.md) - impostazione della shell e quoting
- [Gestione degli errori](../../scripting/patterns/error-handling.md) - pattern di gestione degli errori
- [Guida al debug](../../guides/development/debugging.md) - debug avanzato
