---
title: "Colores y temas"
description: "El constructor de colores prism y el tema que cambia el estilo de todos los componentes a la vez"
slug: "/es/docs/kit/theming"
locale: "es"
canonicalId: "kit/theming"
canonicalSha256: "c2fd400fc29a7e99"
---

# Colores y temas {#colors--theming}

Dos capas: `prism` construye cadenas con color ANSI; el tema decide qué colores usan los propios componentes del kit.

## prism {#prism}

Un constructor de colores encadenable con detección automática de capacidades — truecolor, 256, 16 colores o ninguno, reducido a lo que el terminal soporte:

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

### Estilos y colores {#styles-and-colors}

- Modificadores: `bold`, `dim`, `italic`, `underline`, `overline`, `inverse`, `hidden`, `strikethrough`, `visible`, `reset`
- Colores con nombre: `black`, `red`, `green`, `yellow`, `blue`, `magenta`, `cyan`, `white`, `gray`, además de variantes `*Bright`
- Fondos: `bgRed`, `bgCyanBright`, `bgHex('#222')`, ...
- Modelos de color: `hex`, `rgb`, `hsl`, `hsv`, `css` — cada uno con un gemelo `bg`

### Matemáticas de color {#color-math}

Las transformaciones se aplican al color actual de la cadena:

```typescript
import { prism } from '@xec-sh/kit';

prism.hex('#3b82f6').lighten(0.2)('lighter blue');
prism.red.desaturate(0.5)('muted red');
```

Disponibles: `mix(color, ratio)`, `lighten`, `darken`, `saturate`, `desaturate`, `rotate(degrees)`, `invert()`, `grayscale()`.

### Detección y control {#detection-and-control}

El soporte de color se detecta por flujo; `NO_COLOR` y `FORCE_COLOR=0` desactivan los colores por completo.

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

## El tema {#the-theme}

Los componentes nunca nombran colores — nombran roles, y el tema asigna roles a colores. Siete roles cubren el kit:

| Rol | Se usa para |
|------|----------|
| `accent` | Foco y selección: el paso activo, la opción resaltada |
| `activity` | Movimiento: fotogramas de spinner, relleno de progreso |
| `success` | Un paso completado, un estado aprobado |
| `warning` | Requiere atención, no falló |
| `error` | Fallido, cancelado, no válido |
| `info` | Información neutral |
| `muted` | Estructura: barras, marcos, pistas, entradas deshabilitadas |

El valor predeterminado asigna `accent` a cian y `activity` a magenta sobre la tríada de estado convencional verde/amarillo/rojo.

### Cambio de estilo {#restyling}

`updateSettings` fusiona por rol — nombrar un rol no restablece los demás:

```typescript
import { prism, updateSettings } from '@xec-sh/kit';

updateSettings({
  theme: {
    accent: prism.green,
    activity: prism.cyan,
  },
});
```

Un rol es cualquier `(text: string) => string`, por lo que los colores de marca funcionan directamente:

```typescript
import { prism, updateSettings } from '@xec-sh/kit';

updateSettings({ theme: { accent: prism.hex('#22D3EE') } });
```

`DEFAULT_THEME` exporta el mapeo original; el actual reside en `settings.theme`.

## Configuración global {#global-settings}

`updateSettings` también controla el comportamiento de los prompts más allá del tema:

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

Las acciones compatibles son `up`, `down`, `left`, `right`, `space`, `enter` y `cancel`.

`isAccessible(accessible?)` resuelve primero la anulación por llamada, luego `settings.accessible` y después `ACCESSIBLE`. El renderizado de prompts e indicadores comparte esta decisión. Un `false` explícito anula un valor de entorno habilitado. [Accesibilidad de prompts](./prompts.md#accessible-output) describe los requisitos de entrada.

## Véase también {#see-also}

- [Prompts](./prompts.md)
- [Componentes](./components.md)
- [Tablas](./table.md)
