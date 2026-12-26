---
title: "Farben & Theming"
description: "Der Prism-Farbgenerator und das Theme, das alle Komponenten gleichzeitig neu gestaltet"
slug: "/de/docs/kit/theming"
locale: "de"
canonicalId: "kit/theming"
canonicalSha256: "c2fd400fc29a7e99"
---

# Farben & Theming {#colors--theming}

Zwei Ebenen: `prism` erzeugt ANSI-farbige Strings; das Theme entscheidet, welche Farben die eigenen Komponenten des Kits verwenden.

## prism {#prism}

Ein verkettbarer Farbgenerator mit automatischer Fähigkeitserkennung – Truecolor, 256, 16 Farben oder keine, herunterskaliert auf das, was das Terminal unterstützt:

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

### Stile und Farben {#styles-and-colors}

- Modifikatoren: `bold`, `dim`, `italic`, `underline`, `overline`, `inverse`, `hidden`, `strikethrough`, `visible`, `reset`
- Benannte Farben: `black`, `red`, `green`, `yellow`, `blue`, `magenta`, `cyan`, `white`, `gray`, plus `*Bright`-Varianten
- Hintergründe: `bgRed`, `bgCyanBright`, `bgHex('#222')`, ...
- Farbmodelle: `hex`, `rgb`, `hsl`, `hsv`, `css` – jeweils mit einem `bg`-Gegenstück

### Farbberechnung {#color-math}

Transformationen wirken auf die aktuelle Farbe der Kette:

```typescript
import { prism } from '@xec-sh/kit';

prism.hex('#3b82f6').lighten(0.2)('lighter blue');
prism.red.desaturate(0.5)('muted red');
```

Verfügbar: `mix(color, ratio)`, `lighten`, `darken`, `saturate`, `desaturate`, `rotate(degrees)`, `invert()`, `grayscale()`.

### Erkennung und Steuerung {#detection-and-control}

Die Farbunterstützung wird pro Stream erkannt; `NO_COLOR` und `FORCE_COLOR=0` deaktivieren Farben vollständig.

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

## Das Theme {#the-theme}

Komponenten benennen niemals direkt Farben – sie benennen Rollen, und das Theme ordnet Rollen den Farben zu. Sieben Rollen decken das Kit ab:

| Rolle | Verwendet für |
|------|----------|
| `accent` | Fokus und Auswahl: der aktive Schritt, die hervorgehobene Option |
| `activity` | Bewegung: Spinner-Frames, Fortschrittsfüllung |
| `success` | Ein abgeschlossener Schritt, ein bestandener Zustand |
| `warning` | Erfordert Aufmerksamkeit, nicht fehlgeschlagen |
| `error` | Fehlgeschlagen, abgebrochen, ungültig |
| `info` | Neutrale Information |
| `muted` | Struktur: Balken, Rahmen, Hinweise, deaktivierte Einträge |

Der Standard ordnet `accent` Cyan und `activity` Magenta über der konventionellen Grün/Gelb/Rot-Statustriade zu.

### Neugestaltung {#restyling}

`updateSettings` führt pro Rolle zusammen – das Benennen einer Rolle setzt die anderen nicht zurück:

```typescript
import { prism, updateSettings } from '@xec-sh/kit';

updateSettings({
  theme: {
    accent: prism.green,
    activity: prism.cyan,
  },
});
```

Eine Rolle ist eine beliebige Funktion `(text: string) => string`, sodass Markenfarben direkt funktionieren:

```typescript
import { prism, updateSettings } from '@xec-sh/kit';

updateSettings({ theme: { accent: prism.hex('#22D3EE') } });
```

`DEFAULT_THEME` exportiert die ursprüngliche Zuordnung; die aktuelle befindet sich unter `settings.theme`.

## Globale Einstellungen {#global-settings}

`updateSettings` steuert auch das Prompt-Verhalten über das Theme hinaus:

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

Unterstützte Aktionen sind `up`, `down`, `left`, `right`, `space`, `enter` und `cancel`.

`isAccessible(accessible?)` wertet zuerst die Überschreibung pro Aufruf aus, dann `settings.accessible` und anschließend `ACCESSIBLE`. Prompt- und Indikator-Rendering teilen diese Entscheidung. Ein explizites `false` überschreibt einen aktivierten Umgebungswert. [Barrierefreiheit von Prompts](./prompts.md#accessible-output) beschreibt die Eingabeanforderungen.

## Siehe auch {#see-also}

- [Prompts](./prompts.md)
- [Komponenten](./components.md)
- [Tabellen](./table.md)
