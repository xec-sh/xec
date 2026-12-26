---
title: "Cores e Temas"
description: "O construtor de cores prism e o tema que reestiliza todos os componentes de uma só vez"
slug: "/pt-br/docs/kit/theming"
locale: "pt-br"
canonicalId: "kit/theming"
canonicalSha256: "c2fd400fc29a7e99"
---

# Cores e Temas {#colors--theming}

Duas camadas: `prism` constrói strings com cores ANSI; o tema decide quais cores os próprios componentes do kit usam.

## prism {#prism}

Um construtor de cores encadeável com detecção automática de capacidades — truecolor, 256, 16 cores ou nenhuma, reduzido ao que o terminal suporta:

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

### Estilos e Cores {#styles-and-colors}

- Modificadores: `bold`, `dim`, `italic`, `underline`, `overline`, `inverse`, `hidden`, `strikethrough`, `visible`, `reset`
- Cores nomeadas: `black`, `red`, `green`, `yellow`, `blue`, `magenta`, `cyan`, `white`, `gray`, além das variantes `*Bright`
- Planos de fundo: `bgRed`, `bgCyanBright`, `bgHex('#222')`, ...
- Modelos de cor: `hex`, `rgb`, `hsl`, `hsv`, `css` — cada um com seu equivalente `bg`

### Matemática de Cores {#color-math}

As transformações são aplicadas à cor atual da cadeia:

```typescript
import { prism } from '@xec-sh/kit';

prism.hex('#3b82f6').lighten(0.2)('lighter blue');
prism.red.desaturate(0.5)('muted red');
```

Disponíveis: `mix(color, ratio)`, `lighten`, `darken`, `saturate`, `desaturate`, `rotate(degrees)`, `invert()`, `grayscale()`.

### Detecção e Controle {#detection-and-control}

O suporte a cores é detectado por stream; `NO_COLOR` e `FORCE_COLOR=0` desativam as cores completamente.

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

## O Tema {#the-theme}

Os componentes nunca nomeiam cores — eles nomeiam papéis, e o tema mapeia papéis para cores. Sete papéis cobrem todo o kit:

| Papel | Usado para |
|---|---|
| `accent` | Foco e seleção: a etapa ativa, a opção destacada |
| `activity` | Movimento: quadros de spinner, preenchimento de progresso |
| `success` | Uma etapa concluída, um estado aprovado |
| `warning` | Precisa de atenção, não falhou |
| `error` | Falhou, cancelado, inválido |
| `info` | Informação neutra |
| `muted` | Estrutura: barras, molduras, dicas, entradas desabilitadas |

O padrão mapeia `accent` para ciano e `activity` para magenta sobre a tríade convencional de status verde/amarelo/vermelho.

### Reestilização {#restyling}

`updateSettings` faz a mesclagem por papel — nomear um papel não redefine os demais:

```typescript
import { prism, updateSettings } from '@xec-sh/kit';

updateSettings({
  theme: {
    accent: prism.green,
    activity: prism.cyan,
  },
});
```

Um papel é qualquer `(text: string) => string`, portanto cores da marca funcionam diretamente:

```typescript
import { prism, updateSettings } from '@xec-sh/kit';

updateSettings({ theme: { accent: prism.hex('#22D3EE') } });
```

`DEFAULT_THEME` exporta o mapeamento original; o atual fica em `settings.theme`.

## Configurações Globais {#global-settings}

`updateSettings` também controla o comportamento dos prompts além do tema:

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

As ações suportadas são `up`, `down`, `left`, `right`, `space`, `enter` e `cancel`.

`isAccessible(accessible?)` resolve a substituição por chamada, depois `settings.accessible` e, por fim, `ACCESSIBLE`. A renderização de prompts e indicadores compartilha essa decisão. Um `false` explícito substitui um valor de ambiente habilitado. [Acessibilidade de prompts](./prompts.md#accessible-output) descreve os requisitos de entrada.

## Veja Também {#see-also}

- [Prompts](./prompts.md)
- [Componentes](./components.md)
- [Tabelas](./table.md)
