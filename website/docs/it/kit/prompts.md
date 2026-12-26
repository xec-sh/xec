---
title: "Prompt"
description: "Prompt di testo, selezione, conferma e data con validazione e annullamento"
slug: "/it/docs/kit/prompts"
locale: "it"
canonicalId: "kit/prompts"
canonicalSha256: "45e4702b9c5b8fdf"
---

# Prompt {#prompts}

Ogni prompt restituisce una promise. Ctrl-C, Escape e un `signal` interrotto si risolvono con `CANCEL_SYMBOL`. Controlla con `isCancel` prima di utilizzare il valore. Gli errori provenienti da rendering, callback o stream rifiutano la promise dopo la pulizia del terminale.

```typescript
import { text, isCancel } from '@xec-sh/kit';

const name = await text({ message: 'What is your name?' });
if (isCancel(name)) process.exit(0);
```

## text {#text}

Input su riga singola.

```typescript
import { text } from '@xec-sh/kit';

const name = await text({
  message: 'Project name?',
  placeholder: 'my-app',        // shown dimmed while empty
  initialValue: 'demo',         // pre-filled, editable
  defaultValue: 'fallback',     // used when submitted empty
});
```

Opzioni: `message` (obbligatorio), `placeholder`, `initialValue`, `defaultValue`, `validate`.

## multiline {#multiline}

Input su più righe. `Enter` inserisce un a capo; premere `Enter` due volte alla fine dell'input invia il valore.

```typescript
import { multiline } from '@xec-sh/kit';

const description = await multiline({
  message: 'Describe the change',
  placeholder: 'What, and why',
});
```

Con `showSubmit: true`, viene renderizzato un pulsante `[ submit ]` sotto l'editor: `Tab` sposta il focus su di esso, `Enter` sul pulsante invia, e `Enter` dentro l'editor inserisce sempre un a capo.

Opzioni: tutto ciò che accetta `text`, più `showSubmit` (predefinito `false`).

## confirm {#confirm}

Selettore sì/no, tasti freccia oppure `y`/`n`.

```typescript
import { confirm } from '@xec-sh/kit';

const ok = await confirm({ message: 'Continue?' });          // boolean
const del = await confirm({
  message: 'Delete everything?',
  active: 'Delete',      // label for true (default "Yes")
  inactive: 'Keep',      // label for false (default "No")
  initialValue: false,
});
```

## password {#password}

Input mascherato.

```typescript
import { password } from '@xec-sh/kit';

const secret = await password({ message: 'Enter token:', mask: '*' });
```

## select {#select}

Scelta singola da un elenco.

```typescript
import { select } from '@xec-sh/kit';

const color = await select({
  message: 'Pick a color',
  options: [
    { value: 'red', label: 'Red' },
    { value: 'blue', label: 'Blue', hint: 'recommended' },
    { value: 'green', label: 'Green', disabled: true },
  ],
});
```

Le opzioni accettano array readonly e preservano i tipi letterali dei valori. Una stringa, un numero o un booleano può usare il proprio valore come etichetta. Gli oggetti richiedono una proprietà `label` esplicita. Gli helper generici possono sempre fornire `{ value, label }`. Le scelte disabilitate sono escluse dall'invio e dallo spostamento del cursore. `maxItems` limita la finestra visibile. `initialValue` preseleziona un'opzione abilitata. `showInstructions: false` nasconde il piè di pagina con i suggerimenti da tastiera.

## multiselect {#multiselect}

Scelta multipla; `Space` attiva/disattiva la selezione, `Enter` invia.

```typescript
import { multiselect } from '@xec-sh/kit';

const tools = await multiselect({
  message: 'Select tools',
  options: [{ value: 'git' }, { value: 'docker' }, { value: 'k8s' }],
  required: false,        // allow empty selection
  initialValues: ['git'],
});
```

## groupMultiselect {#groupmultiselect}

Selezione multipla con opzioni raggruppate sotto intestazioni; selezionare un'intestazione seleziona l'intero gruppo.

```typescript
import { groupMultiselect } from '@xec-sh/kit';

const features = await groupMultiselect({
  message: 'Enable features',
  options: {
    Frontend: [{ value: 'react' }, { value: 'vue' }],
    Backend: [{ value: 'express' }, { value: 'fastify' }],
  },
});
```

## autocomplete {#autocomplete}

Selezione con filtro tramite digitazione su un elenco fisso di opzioni.

```typescript
import { autocomplete } from '@xec-sh/kit';

const pkg = await autocomplete({
  message: 'Search packages',
  options: [{ value: 'react' }, { value: 'vue' }, { value: 'svelte' }],
  filter: (search, option) => option.value.includes(search),  // optional; label/hint/value by default
});
```

`autocompleteMultiselect` offre la stessa ricerca con selezione multipla. `autocomplete({ completeOnTab: true, ... })` copia la scelta evidenziata nel campo di ricerca alla pressione di Tab. Il prompt pubblico `path` abilita il completamento per impostazione predefinita. I valori zero, false e stringa vuota rimangono scelte valide.

## path {#path}

```typescript
import { path, isCancel } from '@xec-sh/kit';

const directory = await path({
  message: 'Select a directory',
  root: process.cwd(),
  directory: true,
});
if (!isCancel(directory)) console.log(directory);
```

Digita un percorso per restringere le scelte, usa Tab per completare la voce evidenziata ed Enter per inviare.

## selectKey {#selectkey}

Rispondi con una singola pressione di un tasto — il `value` dell'opzione è il tasto stesso.

```typescript
import { selectKey } from '@xec-sh/kit';

const action = await selectKey({
  message: 'Action?',
  options: [
    { value: 'd', label: 'Deploy' },
    { value: 'r', label: 'Rollback' },
  ],
});
```

## date {#date}

Selettore di data; i tasti freccia si spostano tra giorno, mese e anno.

```typescript
import { date } from '@xec-sh/kit';

const when = await date({
  message: 'Pick a date',
  minDate: new Date(),
});
```

Opzioni: `format`, `initialValue`, `defaultValue`, `minDate`, `maxDate`, `validate`. I nomi dei mesi e i messaggi di intervallo si localizzano tramite `updateSettings({ date: { ... } })`.

## group {#group}

Esegue più prompt in sequenza e raccoglie le risposte in un unico oggetto. Ciascuna voce riceve i `results` precedenti.

```typescript
import { group, text, select, cancel, isCancel } from '@xec-sh/kit';

const answers = await group(
  {
    name: () => text({ message: 'Name?' }),
    kind: () => select({ message: 'Kind?', options: [{ value: 'lib' }, { value: 'app' }] }),
    entry: ({ results }) => text({ message: `Entry point for ${results.name}?` }),
  },
  {
    onCancel: ({ results }) => {
      cancel(`Cancelled after ${Object.keys(results).length} answers`);
    },
  }
);
if (!isCancel(answers)) console.log(answers.name, answers.kind, answers.entry);
```

L'annullamento interrompe il gruppo prima dei prompt successivi. `onCancel` riceve i `results` parziali completati e il simbolo esatto di annullamento come `reason`. Il gruppo attende un eventuale callback asincrono, poi restituisce `CANCEL_SYMBOL`. Il chiamante gestisce l'eventuale terminazione del processo.

## Validazione {#validation}

`text`, `multiline`, `password` e `date` accettano un'opzione `validate`: una funzione che restituisce una `string`/un `Error` di errore (oppure `undefined` per accettare), oppure un validatore [Standard Schema](https://standardschema.dev) come Zod, Valibot o ArkType.

```typescript
import { text } from '@xec-sh/kit';
import { z } from 'zod';

// A function
const age = await text({
  message: 'Enter your age:',
  validate(value) {
    if (!value) return 'Please enter a value';
    if (Number.isNaN(Number.parseInt(value, 10))) return 'Please enter a number';
    return undefined;
  },
});

// A schema — the first issue's message is shown
const name = await text({
  message: 'Enter your name (letters only)',
  validate: z.string().regex(/^[a-z]+$/i, 'Name can only contain letters'),
});
```

La validazione viene eseguita all'invio e accetta callback e schemi asincroni. Il prompt mostra `settings.messages.validating` mentre attende un risultato. L'annullamento rimane disponibile e un risultato tardivo non può riaprire un prompt già completato.

```typescript
import { text } from '@xec-sh/kit';
import { stat } from 'node:fs/promises';

const file = await text({
  message: 'Existing file',
  async validate(value) {
    if (!value) return 'Enter a file path';
    try {
      return (await stat(value)).isFile() ? undefined : 'Select a file';
    } catch {
      return 'File is unavailable';
    }
  },
});
```

## Annullamento {#cancellation}

Ogni prompt si risolve con il simbolo esportato `CANCEL_SYMBOL` quando l'utente annulla. `isCancel` è il type guard:

```typescript
import { text, isCancel } from '@xec-sh/kit';

const value = await text({ message: 'Name?' });
if (isCancel(value)) {
  // value has the exact type typeof CANCEL_SYMBOL
  process.exit(0);
}
// value is string here
```

I prompt accettano un `AbortSignal` tramite `signal` e stream personalizzati `input`/`output`. La modalità del terminale, la visibilità del cursore e i listener di proprietà vengono ripristinati in ogni percorso di completamento. Un segnale già interrotto prima dell'invocazione restituisce l'annullamento senza assumere il controllo del terminale.

## Output accessibile {#accessible-output}

`accessible: true` renderizza aggiornamenti del prompt solo in aggiunta. Rimuove le sequenze di controllo del terminale e preserva il testo normale per i lettori di terminale e le trascrizioni. Lo stesso resolver viene utilizzato da prompt, indicatori, log e stream.

```typescript
import { text, isAccessible, updateSettings } from '@xec-sh/kit';

updateSettings({ accessible: true });
const name = await text({ message: 'Name?', accessible: isAccessible() });
```

L'opzione per singola chiamata ha la precedenza sulle impostazioni globali, seguita dalla variabile d'ambiente `ACCESSIBLE`. Un valore esplicito `false` disabilita tale preferenza. I valori d'ambiente vuoti, `0` e `false` sono trattati come disabilitati. I prompt interattivi richiedono comunque input. Le applicazioni a riga di comando dovrebbero selezionare un percorso esplicito non interattivo per CI e pipe.

## Tastiera {#keyboard}

I tasti freccia navigano; `h`/`j`/`k`/`l` funzionano ovunque come alias vim, `Escape` annulla. Alias aggiuntivi si registrano tramite `updateSettings({ aliases: { w: 'up' } })` — vedi [Colori e temi](./theming.md#global-settings).

## Vedi anche {#see-also}

- [Componenti](./components.md) - Spinner, avanzamento, note
- [Tabelle](./table.md) - Tabelle statiche e interattive
- [Colori e temi](./theming.md) - Personalizzazione dello stile di tutti i prompt insieme
