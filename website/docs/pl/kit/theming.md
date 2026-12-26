---
title: "Kolory i motywy"
description: "Kreator kolorów prism oraz motyw zmieniający styl wszystkich komponentów jednocześnie"
slug: "/pl/docs/kit/theming"
locale: "pl"
canonicalId: "kit/theming"
canonicalSha256: "c2fd400fc29a7e99"
---

# Kolory i motywy {#colors--theming}

Dwie warstwy: `prism` buduje ciągi znaków z kolorami ANSI; motyw decyduje, jakich kolorów używają własne komponenty pakietu kit.

## prism {#prism}

Łańcuchowy kreator kolorów z automatycznym wykrywaniem możliwości — truecolor, 256, 16 kolorów lub brak kolorów, z automatycznym próbkowaniem w dół do możliwości obsługiwanych przez terminal:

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

### Style i kolory {#styles-and-colors}

- Modyfikatory: `bold`, `dim`, `italic`, `underline`, `overline`, `inverse`, `hidden`, `strikethrough`, `visible`, `reset`
- Nazwane kolory: `black`, `red`, `green`, `yellow`, `blue`, `magenta`, `cyan`, `white`, `gray`, plus warianty `*Bright`
- Tła: `bgRed`, `bgCyanBright`, `bgHex('#222')`, ...
- Modele kolorów: `hex`, `rgb`, `hsl`, `hsv`, `css` — każdy z odpowiednikiem `bg`

### Matematyka kolorów {#color-math}

Przekształcenia działają na bieżącym kolorze łańcucha:

```typescript
import { prism } from '@xec-sh/kit';

prism.hex('#3b82f6').lighten(0.2)('lighter blue');
prism.red.desaturate(0.5)('muted red');
```

Dostępne: `mix(color, ratio)`, `lighten`, `darken`, `saturate`, `desaturate`, `rotate(degrees)`, `invert()`, `grayscale()`.

### Wykrywanie i sterowanie {#detection-and-control}

Obsługa kolorów jest wykrywana osobno dla każdego strumienia; `NO_COLOR` oraz `FORCE_COLOR=0` całkowicie wyłączają kolory.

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

## Motyw {#the-theme}

Komponenty nigdy nie wskazują kolorów po nazwie — wskazują role, a motyw mapuje role na kolory. Zestaw kit opiera się na siedmiu rolach:

| Rola | Zastosowanie |
|------|----------|
| `accent` | Fokus i zaznaczenie: aktywny krok, podświetlona opcja |
| `activity` | Ruch: klatki spinnera, wypełnienie paska postępu |
| `success` | Ukończony krok, pozytywny stan |
| `warning` | Wymaga uwagi, nie jest błędem |
| `error` | Niepowodzenie, anulowanie, nieprawidłowość |
| `info` | Neutralna informacja |
| `muted` | Struktura: paski, ramki, podpowiedzi, wyłączone wpisy |

Domyślny motyw mapuje `accent` na cyjan, a `activity` na magentę ponad konwencjonalną triadą statusów zielony/żółty/czerwony.

### Zmiana stylu {#restyling}

`updateSettings` scala ustawienia per rola — wskazanie jednej roli nie resetuje pozostałych:

```typescript
import { prism, updateSettings } from '@xec-sh/kit';

updateSettings({
  theme: {
    accent: prism.green,
    activity: prism.cyan,
  },
});
```

Rolą może być dowolna funkcja `(text: string) => string`, więc kolory marki działają bezpośrednio:

```typescript
import { prism, updateSettings } from '@xec-sh/kit';

updateSettings({ theme: { accent: prism.hex('#22D3EE') } });
```

`DEFAULT_THEME` eksportuje pierwotne mapowanie; bieżące znajduje się pod `settings.theme`.

## Ustawienia globalne {#global-settings}

`updateSettings` steruje również zachowaniem promptów wykraczającym poza motyw:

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

Obsługiwane akcje to `up`, `down`, `left`, `right`, `space`, `enter` oraz `cancel`.

`isAccessible(accessible?)` rozstrzyga najpierw nadpisanie na poziomie wywołania, następnie `settings.accessible`, a potem `ACCESSIBLE`. Renderowanie promptów i wskaźników współdzieli tę decyzję. Jawne `false` nadpisuje włączoną wartość ze zmiennej środowiskowej. [Dostępność promptów](./prompts.md#accessible-output) opisuje wymagania dotyczące danych wejściowych.

## Zobacz też {#see-also}

- [Prompty](./prompts.md)
- [Komponenty](./components.md)
- [Tabele](./table.md)
