---
title: "Componenti"
description: "Output di log, note, riquadri, spinner, barre di avanzamento e task runner"
slug: "/it/docs/kit/components"
locale: "it"
canonicalId: "kit/components"
canonicalSha256: "705830610748e213"
---

# Componenti {#components}

I componenti di output condividono l'estetica dei prompt: una barra guida sulla sinistra, simboli a tema e Unicode con fallback ASCII.

## log {#log}

Output su una riga con livello di gravità.

```typescript
import { log } from '@xec-sh/kit';

log.info('Processing...');
log.success('Complete');
log.warn('Caution');
log.error('Failed');
log.step('Step 1');
log.message('Plain line');
```

Ciascun livello ricava il proprio simbolo dal tema (ruoli `info`, `success`, `warning`, `error`).

## intro / outro / cancel {#intro--outro--cancel}

Apre e chiude un flusso di prompt:

```typescript
import { intro, outro, cancel } from '@xec-sh/kit';

intro('create-app');       // title at the top of the flow
// ... prompts ...
outro('Done');             // closing line
// or, on cancellation:
cancel('Operation cancelled.');
```

## note / box {#note--box}

Blocchi di messaggio con bordo. Entrambi accettano `(message, title?, opts?)`:

```typescript
import { note, box } from '@xec-sh/kit';

note('Remember to commit', 'Reminder');   // rounded, fits content
box('Boxed content', 'Title');            // full-width box
```

## spinner {#spinner}

```typescript
import { spinner } from '@xec-sh/kit';

const s = spinner();
s.start('Loading...');
// ... work ...
s.stop('Done');
```

L'oggetto restituito: `start(msg)`, `stop(msg)`, `error(msg)`, `cancel(msg)`, `message(msg)` per aggiornare il testo durante l'esecuzione, `clear()` e `isCancelled`.

Opzioni:

```typescript
import { spinner } from '@xec-sh/kit';

const controller = new AbortController();
spinner({
  signal: controller.signal,
  enabled: !process.argv.includes('--json'),
  output: process.stderr,
  style: 'circle',        // braille (default) | circle | dots | line | arrow | binary | moon
  indicator: 'timer',     // 'dots' (default) animates dots; 'timer' shows elapsed time
  cancelMessage: 'Stopped',
  errorMessage: 'Failed',
  onCancel: () => controller.abort(),
});
```

`enabled: false` disabilita il rendering, i timer, l'input e i listener di processo preservando i metodi dell'indicatore. Usalo per i comandi silenziosi e con output per macchine.

Le animazioni personalizzate passano direttamente `frames: string[]` e `delay: number`. L'output su pipe e in CI utilizza un avanzamento solo in append con un heartbeat periodico. Anche `accessible: true` seleziona testo semplice solo in append per un terminale. Passa `input`, `output` e `signal` per collegare l'indicatore all'operazione proprietaria. `stop` segnala il successo, `error` segnala il fallimento e `cancel` segnala l'annullamento. Ciascun completamento ripristina il terminale e rimuove i propri listener.

## progress {#progress}

Una barra di avanzamento con il ciclo di vita dello spinner più `advance`:

```typescript
import { progress } from '@xec-sh/kit';

const bar = progress({ max: 100, size: 40, style: 'heavy' });  // light | heavy | block
bar.start('Downloading');
bar.advance(30);                  // +30 of max
bar.advance(20, 'Still going');   // step and new message
bar.stop('Downloaded');
```

## tasks {#tasks}

Esegue un elenco di funzioni, ciascuna dietro il proprio spinner:

```typescript
import { tasks } from '@xec-sh/kit';

await tasks([
  {
    title: 'Installing dependencies',
    task: async (message) => {
      // message('...') updates the spinner line
      await $`pnpm install --frozen-lockfile`.quiet();
      return 'Installed';          // becomes the completion message
    },
  },
  {
    title: 'Optional verification',
    enabled: false,
    task: async () => { await $`pnpm typecheck`.quiet(); },
  },
]);
```

## taskLog {#tasklog}

Un blocco di log in tempo reale sotto un titolo che si comprime al termine del task: l'output viene mostrato durante l'esecuzione, mentre al termine viene conservato il riepilogo:

```typescript
import { taskLog } from '@xec-sh/kit';

const t = taskLog({ title: 'Running tests', limit: 10 });  // show last 10 lines
t.message('test one passed');
t.message('test two passed');
t.success('Tests passed');       // collapses the log; pass { showLog: true } to keep it
// t.error('Tests failed');      // failure keeps the log visible by default
```

In CI, in una pipe o in modalità accessibile, ciascun messaggio viene emesso immediatamente e il completamento aggiunge il proprio risultato una sola volta. `limit` delimita il viewport attivo del terminale. `retainLog` conserva le righe più vecchie del viewport per il report finale del terminale.

```typescript
import { taskLog } from '@xec-sh/kit';

const task = taskLog({ title: 'Build', output: process.stderr });
const compile = task.group('TypeScript');
compile.message('Compil', { raw: true });
compile.message('ed 12 modules\n', { raw: true });
compile.success('Types checked');
task.success('Build complete');
```

I frammenti grezzi vengono uniti all'interno del proprio gruppo. I comandi di terminale nei titoli e nei dati vengono rimossi mentre lo stile di visualizzazione viene mantenuto. L'output accessibile rimuove anche lo stile.

## stream {#stream}

Scrive un iterable asincrono sul terminale come output nello stile del prompt — utile per inviare l'output di un processo attraverso lo stile del kit:

```typescript
import { stream } from '@xec-sh/kit';

async function* lines() {
  yield 'Build started\n';
  yield 'Build finished\n';
}

await stream.info(lines(), { output: process.stderr, withGuide: false, spacing: 0 });
```

`stream.message`, `info`, `success`, `step`, `warn`/`warning` ed `error` accettano le stesse opzioni di output, guida, spaziatura e accessibilità di `log`. Ciascun chunk è testo, quindi includi caratteri di nuova riga dove desideri andare a capo. L'output va anche a capo alla larghezza della destinazione preservando i grafemi Unicode e lo stile suddiviso tra chunk.

La promise restituita attende le scritture sulla destinazione e rifiuta gli errori della sorgente o della destinazione. Un'uscita anticipata chiude l'iteratore sorgente. L'annullamento viene controllato tra un chunk di input e l'altro, quindi passa lo stesso `AbortSignal` ai producer che possono restare in attesa su I/O. I payload delle stringhe di controllo vengono scartati incrementalmente utilizzando memoria limitata.

## Vedi anche {#see-also}

- [Prompt](./prompts.md)
- [Tabelle](./table.md)
- [Colori e temi](./theming.md)
