---
sidebar_position: 1
title: "Panoramica del target locale"
description: "Esecuzione locale dei comandi e gestione dell'ambiente shell"
slug: "/it/docs/targets/local/overview"
locale: "it"
canonicalId: "targets/local/overview"
canonicalSha256: "5dce1d8c754fe0a2"
---

# Panoramica del target locale {#local-target-overview}

I target locali eseguono i comandi direttamente sulla macchina che esegue lo script, tramite l'API `node:child_process` supportata da Node, Bun e Deno. È il target predefinito — non è necessaria alcuna configurazione per usarlo.

```typescript
import { $ } from '@xec-sh/core';

const greeting = await $`echo "Hello, World!"`.text();
console.log(greeting); // "Hello, World!"
```

## Configurazione del target {#target-configuration}

```yaml
# .xec/config.yaml
targets:
  local:
    type: local
    shell: /bin/bash   # optional: path to a shell binary, or false to skip the shell
    env:
      NODE_ENV: development
    cwd: /project
```

Tutti i campi sono opzionali; `local` accetta anche `timeout`, `encoding`, `maxBuffer` e `throwOnNonZeroExit`. `shell` accetta un booleano o il percorso di un singolo eseguibile — non può contenere argomenti aggiuntivi (vedi [Configurazione della shell](./shell-config.md)).

## Modello di esecuzione {#execution-model}

`LocalAdapter` utilizza una sola implementazione dei processi su Node, Bun e Deno. Seleziona il runtime avviando lo script con quell'eseguibile. Xec 0.12 rimuove `preferBun` e `forceImplementation`; il percorso separato per Bun non implementava l'intero contratto di cancellazione e output.

Le opzioni a livello di sistema operativo vengono configurate al momento della creazione del motore:

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  adapters: {
    local: {
      uid: 1000,
      gid: 1000,
      killSignal: 'SIGTERM',
      forceKillAfterDelay: 1000,
    },
  },
});
```

`uid` e `gid` si applicano su Unix. La cancellazione, la terminazione dell'albero dei processi, i limiti dell'output e il completamento seguono lo stesso ciclo di vita su ogni runtime supportato. Una cancellazione locale completata segnala `aborted: true`, indipendentemente dal codice di uscita o dal segnale nativo.

## Variabili d'ambiente {#environment-variables}

I comandi ereditano `process.env`; tutto ciò che viene passato come `env` viene sovrapposto chiave per chiave — non esiste alcun modo per eseguire un comando con un ambiente completamente vuoto.

```typescript
await $`echo $HOME`; // current HOME

await $.env({ NODE_ENV: 'production' })`npm run build`; // persists on the returned engine

await $.with({ env: { DEBUG: 'app:*' } })`node app.js`; // this command only
```

## Directory di lavoro {#working-directory}

```typescript
$.pwd();                       // directory the engine currently uses
const proj = $.cd('/project'); // returns a new engine rooted there
await proj`npm install`;

await $`pwd`.cwd('/tmp'); // override for a single command -> /tmp

import { within } from '@xec-sh/core';
await within('/project', async () => {
  await $`npm install`;
  await $`npm test`;
}); // reverts afterward
```

## Lettura dell'output {#reading-output}

```typescript
const result = await $`ls -la`;
result.stdout;  // string
result.stderr;  // string
result.stdall;  // stdout and stderr merged in the order they arrived
result.exitCode;
result.ok;      // exitCode === 0 && no signal
```

Metodi di lettura pratici, disponibili direttamente sul comando in sospeso:

```typescript
await $`echo hi`.text();          // trimmed stdout
await $`echo '{"a":1}'`.json();
await $`printf 'a\nb\n'`.lines(); // ['a', 'b']
```

L'output binario richiede `.buffer()` sul risultato atteso, che restituisce i byte esatti scritti anziché una stringa ricodificata:

```typescript
const image = await $`cat photo.png`;
const bytes = image.buffer();
```

Trasmetti in streaming riga per riga un comando di lunga durata mentre è in esecuzione:

```typescript
for await (const line of $`tail -f app.log`) {
  console.log(line);
}
```

Inoltra tramite pipe a un altro comando o a uno stream:

```typescript
await $`cat file.txt`.pipe($`grep pattern`).pipe($`wc -l`);
await $`npm install`.pipe(process.stdout);

import { createWriteStream } from 'node:fs';
await $`echo content`.pipe(createWriteStream('output.txt'));
```

Fornisci input:

```typescript
await $.with({ stdin: 'hello\n' })`cat`;

import { createReadStream } from 'node:fs';
await $.with({ stdin: createReadStream('input.txt') })`wc -l`;
```

## Accesso al processo live {#live-process-access}

`` $`cmd` `` è lazy — nulla viene eseguito finché non viene atteso (`await`), avviato oppure finché non viene letto uno degli accessor live riportati sotto.

```typescript
const p = $`sleep 100`;
p.start(); // begins running, without awaiting

const handle = await p.spawned; // resolves once the process exists
p.pid;     // process id (starts the command if it hasn't already)
p.child;   // ProcessHandle: pid, stdin, stdout, stderr, kill()

p.stdin.write('input\n'); // writable immediately; buffered until the process exists
p.stdin.end();

p.kill('SIGTERM'); // signals the whole process tree, not just the direct child
await p.nothrow();
```

Su POSIX, un comando viene eseguito per impostazione predefinita nel proprio gruppo di processi (`detached: true` salvo override), e `.kill()` invia il segnale a quel gruppo più qualsiasi discendente che ne sia uscito — un wrapper shell come `sh -c 'node server.js'` non può lasciare orfano ciò che ha avviato.

## Timeout {#timeouts}

```typescript
await $`npm install`.timeout(60000);
await $`npm install`.timeout('60s');
```

I comandi vanno in timeout dopo 30 secondi per impostazione predefinita. Un timeout rigetta con `TimeoutError` e termina l'albero dei processi, utilizzando il `killSignal` dell'adapter (predefinito `SIGTERM`, impostato alla costruzione come mostrato sopra).

## Errori {#errors}

Un codice di uscita diverso da zero lancia per impostazione predefinita `CommandError` (`exitCode`, `signal`, `stdout`, `stderr`, `command`, `duration`). Disattiva questo comportamento per singolo comando con `.nothrow()`:

```typescript
const result = await $`test -f file.txt`.nothrow();
if (!result.ok) {
  console.error(result.stderr);
}
```

Vedi [Risoluzione dei problemi](./troubleshooting.md) per il significato dei codici di uscita e i guasti più comuni.

## Documentazione correlata {#related-documentation}

- [Configurazione della shell](./shell-config.md) - selezione della shell, quoting, dialetti
- [Risoluzione dei problemi locali](./troubleshooting.md) - problemi comuni e soluzioni
- [Execution Engine](../../core/execution-engine/overview.md) - architettura principale di esecuzione
- [API Local Adapter](../../core/execution-engine/adapters/local-adapter.md) - riferimento API
