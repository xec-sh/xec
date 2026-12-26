---
title: "Couleurs et thèmes"
description: "Le générateur de couleurs prism et le thème qui restyle tous les composants à la fois"
slug: "/fr/docs/kit/theming"
locale: "fr"
canonicalId: "kit/theming"
canonicalSha256: "c2fd400fc29a7e99"
---

# Couleurs et thèmes {#colors--theming}

Deux couches : `prism` construit des chaînes colorées ANSI ; le thème détermine quelles couleurs les propres composants du kit utilisent.

## prism {#prism}

Un générateur de couleurs chaînable avec détection automatique des capacités — truecolor, 256, 16 couleurs ou aucune, sous-échantillonné selon ce que le terminal prend en charge :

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

### Styles et couleurs {#styles-and-colors}

- Modificateurs : `bold`, `dim`, `italic`, `underline`, `overline`, `inverse`, `hidden`, `strikethrough`, `visible`, `reset`
- Couleurs nommées : `black`, `red`, `green`, `yellow`, `blue`, `magenta`, `cyan`, `white`, `gray`, ainsi que les variantes `*Bright`
- Arrière-plans : `bgRed`, `bgCyanBright`, `bgHex('#222')`, ...
- Modèles de couleurs : `hex`, `rgb`, `hsl`, `hsv`, `css` — chacun avec son équivalent `bg`

### Mathématiques des couleurs {#color-math}

Les transformations s'appliquent à la couleur courante de la chaîne :

```typescript
import { prism } from '@xec-sh/kit';

prism.hex('#3b82f6').lighten(0.2)('lighter blue');
prism.red.desaturate(0.5)('muted red');
```

Disponibles : `mix(color, ratio)`, `lighten`, `darken`, `saturate`, `desaturate`, `rotate(degrees)`, `invert()`, `grayscale()`.

### Détection et contrôle {#detection-and-control}

La prise en charge des couleurs est détectée par flux ; `NO_COLOR` et `FORCE_COLOR=0` désactivent entièrement les couleurs.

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

## Le thème {#the-theme}

Les composants ne nomment jamais de couleurs — ils nomment des rôles, et le thème associe les rôles aux couleurs. Sept rôles couvrent le kit :

| Rôle | Utilisé pour |
|------|----------|
| `accent` | Focus et sélection : l'étape active, l'option mise en surbrillance |
| `activity` | Mouvement : images de spinner, remplissage de progression |
| `success` | Une étape terminée, un état réussi |
| `warning` | Nécessite une attention, n'a pas échoué |
| `error` | Échoué, annulé, invalide |
| `info` | Information neutre |
| `muted` | Structure : barres, cadres, indices, entrées désactivées |

La configuration par défaut associe `accent` au cyan et `activity` au magenta en plus de la triade d'état conventionnelle vert/jaune/rouge.

### Restylisation {#restyling}

`updateSettings` fusionne par rôle — nommer un rôle ne réinitialise pas les autres :

```typescript
import { prism, updateSettings } from '@xec-sh/kit';

updateSettings({
  theme: {
    accent: prism.green,
    activity: prism.cyan,
  },
});
```

Un rôle est toute fonction `(text: string) => string`, les couleurs de marque fonctionnent donc directement :

```typescript
import { prism, updateSettings } from '@xec-sh/kit';

updateSettings({ theme: { accent: prism.hex('#22D3EE') } });
```

`DEFAULT_THEME` exporte le mappage d'origine ; le mappage courant se trouve dans `settings.theme`.

## Paramètres globaux {#global-settings}

`updateSettings` contrôle également le comportement des invites au-delà du thème :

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

Les actions prises en charge sont `up`, `down`, `left`, `right`, `space`, `enter` et `cancel`.

`isAccessible(accessible?)` résout d'abord la surcharge par appel, puis `settings.accessible`, puis `ACCESSIBLE`. Le rendu des invites et des indicateurs partage cette décision. Un `false` explicite l'emporte sur une valeur d'environnement activée. [Accessibilité des invites](./prompts.md#accessible-output) décrit les exigences en matière d'entrée.

## Voir aussi {#see-also}

- [Invites](./prompts.md)
- [Composants](./components.md)
- [Tableaux](./table.md)
