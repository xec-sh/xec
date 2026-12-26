---
title: "Colori e temi"
description: "Il builder di colori prism e il tema che personalizza lo stile di tutti i componenti contemporaneamente"
slug: "/it/docs/kit/theming"
locale: "it"
canonicalId: "kit/theming"
canonicalSha256: "c2fd400fc29a7e99"
---

# Colori e temi {#colors--theming}

Due livelli: `prism` costruisce stringhe colorate ANSI; il tema stabilisce quali colori utilizzano i componenti del kit stesso.

## prism {#prism}

Un builder di colori concatenabile con rilevamento automatico delle capacità — truecolor, 256, 16 colori oppure nessuno, adattati verso il basso in base a ciò che il terminale supporta:

```typescript
import { prism } from '@xec-sh/kit';

console.log(prism.red('Error'));
console.log(prism.bold.cyan('Heading'));
console.log(prism.bgYellow.black(' WARN '));

// Any color model; rendered at the terminal's best level
console.log(prism.hex('#ff0000')('exact red'));
console.log(prism.rgb(0, 255, 0)('green'));
console.log(prism.hsl(200, 100, 50)('blue'));
console.log(prism.css('rebeccapurple')('CSS named color'));
```

### Stili e colori {#styles-and-colors}

- Modificatori: `bold`, `dim`, `italic`, `underline`, `overline`, `inverse`, `hidden`, `strikethrough`, `visible`, `reset`
- Colori con nome: `black`, `red`, `green`, `yellow`, `blue`, `magenta`, `cyan`, `white`, `gray`, oltre alle varianti `*Bright`
- Sfondi: `bgRed`, `bgCyanBright`, `bgHex('#222')`, ...
- Modelli di colore: `hex`, `rgb`, `hsl`, `hsv`, `css` — ciascuno con la variante `bg`

### Operazioni sui colori {#color-math}

Le trasformazioni si applicano al colore corrente nella catena:

```typescript
import { prism } from '@xec-sh/kit';

prism.hex('#3b82f6').lighten(0.2)('lighter blue');
prism.red.desaturate(0.5)('muted red');
```

Disponibili: `mix(color, ratio)`, `lighten`, `darken`, `saturate`, `desaturate`, `rotate(degrees)`, `invert()`, `grayscale()`.

### Rilevamento e controllo {#detection-and-control}

Il supporto ai colori viene rilevato per singolo stream; `NO_COLOR` e `FORCE_COLOR=0` disabilitano completamente i colori.

```typescript
import { prism, ColorLevel } from '@xec-sh/kit';

const styled = prism.cyan('Connected');
prism.colorLevel();          // ColorLevel: None | Basic | Ansi256 | TrueColor
prism.supportsColor();       // boolean
prism.strip(styled);         // remove ANSI codes
prism.stringLength(styled);  // visible length
prism.stderr.red('to stderr');            // instance bound to stderr detection
const forced = prism.create({ level: ColorLevel.TrueColor });
```

## Il tema {#the-theme}

I componenti non indicano mai i colori per nome — indicano i ruoli, e il tema associa i ruoli ai colori. Sette ruoli coprono l'intero kit:

| Ruolo | Utilizzato per |
|------|----------|
| `accent` | Focus e selezione: il passaggio attivo, l'opzione evidenziata |
| `activity` | Movimento: frame dello spinner, riempimento della barra di avanzamento |
| `success` | Un passaggio completato, uno stato superato |
| `warning` | Richiede attenzione, non fallito |
| `error` | Fallito, annullato, non valido |
| `info` | Informazioni neutre |
| `muted` | Struttura: barre, cornici, suggerimenti, voci disabilitate |

La configurazione predefinita mappa `accent` su ciano e `activity` su magenta, oltre alla classica triade di stato verde/giallo/rosso.

### Modifica dello stile {#restyling}

`updateSettings` unisce le impostazioni per singolo ruolo: specificare un ruolo non azzera gli altri:

```typescript
import { prism, updateSettings } from '@xec-sh/kit';

updateSettings({
  theme: {
    accent: prism.green,
    activity: prism.cyan,
  },
});
```

Un ruolo è qualsiasi funzione `(text: string) => string`, quindi i colori del brand funzionano direttamente:

```typescript
import { prism, updateSettings } from '@xec-sh/kit';

updateSettings({ theme: { accent: prism.hex('#22D3EE') } });
```

`DEFAULT_THEME` esporta la mappatura originale; quella attuale risiede in `settings.theme`.

## Impostazioni globali {#global-settings}

`updateSettings` controlla anche il comportamento dei prompt oltre al tema:

```typescript
import { updateSettings } from '@xec-sh/kit';

updateSettings({
  // Extra key aliases for prompt actions (added, never overwritten).
  // Defaults already include vim keys (h/j/k/l) and Escape = cancel.
  aliases: { w: 'up', s: 'down' },

  // Shared lifecycle and validation messages
  messages: { cancel: 'Aborted', error: 'Failed', validating: 'Checking…' },

  // Append-only terminal output
  accessible: true,

  // The vertical guide bar on the left of prompts
  withGuide: false,

  // Date prompt localization
  date: {
    monthNames: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
    messages: {
      invalidMonth: 'Es gibt nur 12 Monate',
    },
  },
});
```

Le azioni supportate sono `up`, `down`, `left`, `right`, `space`, `enter` e `cancel`.

`isAccessible(accessible?)` risolve prima l'override della singola chiamata, poi `settings.accessible`, quindi `ACCESSIBLE`. Il rendering dei prompt e degli indicatori condivide questa decisione. Un `false` esplicito prevale su un valore d'ambiente abilitato. [Accessibilità dei prompt](./prompts.md#accessible-output) descrive i requisiti di input.

## Vedi anche {#see-also}

- [Prompt](./prompts.md)
- [Componenti](./components.md)
- [Tabelle](./table.md)
