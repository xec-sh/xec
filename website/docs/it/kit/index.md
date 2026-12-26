---
title: "Libreria Kit"
description: "Prompt da terminale, spinner, tabelle e colori per applicazioni a riga di comando"
slug: "/it/docs/kit"
locale: "it"
canonicalId: "kit/index"
canonicalSha256: "0d6d1eff3673bdf5"
---

# Libreria Kit {#kit-library}

`@xec-sh/kit` fornisce l'interfaccia da terminale per la CLI di Xec e funziona come libreria standalone per prompt, spinner, barre di avanzamento, tabelle e colori. Supporta Node.js 20+ e Bun 1.2+. Kit 0.13 non ha dipendenze a runtime. Controlli del terminale e colori condividono il modulo ANSI interno di Kit.

Configura il [registro del progetto](../introduction/installation.md#project-installation) per npm.

```bash
npm install --save-exact @xec-sh/kit@0.13.10
```

Il nucleo dei prompt è adattato da [Clack](https://github.com/bombshell-dev/clack) (MIT).

## Un flusso completo di prompt {#a-complete-prompt-flow}

```typescript
import { intro, outro, text, select, confirm, isCancel } from '@xec-sh/kit';

async function configure() {
  intro('create-app');
  const name = await text({ message: 'Project name?' });
  if (isCancel(name)) return;

  const template = await select({
    message: 'Pick a template',
    options: [
      { value: 'ts', label: 'TypeScript' },
      { value: 'js', label: 'JavaScript' },
    ],
  });
  if (isCancel(template)) return;

  const approved = await confirm({ message: 'Use these settings?' });
  if (approved !== true) return;
  outro(`${name} uses ${template}`);
}

await configure();
```

## Cosa si trova dove {#what-is-where}

| Area | Esportazioni | Pagina |
|------|--------------|--------|
| Prompt di input | `text`, `multiline`, `confirm`, `password`, `select`, `multiselect`, `groupMultiselect`, `autocomplete`, `autocompleteMultiselect`, `selectKey`, `date`, `path`, `group`, `isCancel`, `CANCEL_SYMBOL` | [Prompt](./prompts.md) |
| Componenti di output | `log`, `note`, `box`, `spinner`, `progress`, `tasks`, `taskLog`, `intro`, `outro`, `cancel`, `stream` | [Componenti](./components.md) |
| Tabelle | `table`, `interactiveTable`, `exportToCSV` e altri esportatori | [Tabelle](./table.md) |
| Colori e temi | `prism`, `settings`, `updateSettings`, `DEFAULT_THEME`, `isAccessible` | [Colori e temi](./theming.md) |

## Regole di progettazione {#design-rules}

- **Ogni prompt è annullabile.** Ctrl-C, Esc e un segnale interrotto restituiscono `CANCEL_SYMBOL`. `isCancel` restringe il tipo del risultato prima dell'uso. Un gruppo annullato interrompe i prompt rimanenti.
- **Un tema, sette ruoli.** I componenti non inseriscono mai colori hardcoded: attingono da un tema (`accent`, `activity`, `success`, `warning`, `error`, `info`, `muted`) che una sola chiamata `updateSettings` ridisegna. Consulta [Colori e temi](./theming.md).
- **Unicode con fallback ASCII.** Simboli, frame degli spinner e bordi degradano automaticamente sui terminali senza supporto Unicode.
- **L'output accessibile è condiviso.** Opzioni per singola chiamata, impostazioni globali e `ACCESSIBLE` selezionano il rendering append-only per prompt e indicatori.
- **La validazione è estensibile.** I prompt accettano una funzione semplice o qualsiasi validatore [Standard Schema](https://standardschema.dev) con risultati sincroni o asincroni. Consulta [Prompt](./prompts.md#validation).

## Utilizzo negli script Xec {#use-in-xec-scripts}

Gli script Xec ottengono Kit senza installarlo: è disponibile tramite la variabile globale `kit` e tramite `prism` per i colori:

```typescript
// deploy.ts — run with: xec deploy.ts
const env = await kit.select({
  message: 'Deploy where?',
  options: [{ value: 'staging' }, { value: 'production' }],
});
```

## Eseguire la galleria dei componenti {#run-the-component-gallery}

Ogni esempio di Kit è eseguibile con Bun dalla radice del repository, senza compilare il pacchetto:

```bash
bun packages/kit/examples/01-text.ts
bun packages/kit/examples/15-interactive-table.ts
bun packages/kit/examples/20-full-app.ts
ACCESSIBLE=1 NO_COLOR=1 bun packages/kit/examples/17-stream.ts
```

La [galleria da 21 esempi](https://github.com/xec-sh/xec/tree/main/packages/kit/examples) copre prompt, validazione, completamento, tabelle, streaming, temi e cancellazione. Gli esempi del workspace importano il punto d'ingresso pubblico dei sorgenti; le applicazioni installate importano `@xec-sh/kit`. Gli esempi mantengono lo stato in memoria e usano valori sintetici; non effettuano il deploy di infrastruttura.

L'helper per i colori da terminale di Kit si chiama `prism`. È distinto dal design system React Omnitron Prism utilizzato per eseguire il rendering di questo sito web di documentazione.

## Vedi anche {#see-also}

- [Prompt](./prompts.md)
- [Componenti](./components.md)
- [Tabelle](./table.md)
- [Colori e temi](./theming.md)
