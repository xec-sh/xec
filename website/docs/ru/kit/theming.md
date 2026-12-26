---
title: "Цвета и темы"
description: "Конструктор цветов prism и тема, меняющая стиль всех компонентов сразу"
slug: "/ru/docs/kit/theming"
locale: "ru"
canonicalId: "kit/theming"
canonicalSha256: "c2fd400fc29a7e99"
---

# Цвета и темы {#colors--theming}

Два уровня: `prism` формирует строки с ANSI-цветами; тема определяет, какие цвета используют собственные компоненты `kit`.

## prism {#prism}

Цепочечный конструктор цветов с автоматическим определением возможностей терминала — truecolor, 256, 16 цветов или без цвета, с понижением палитры до поддерживаемой терминалом:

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

### Стили и цвета {#styles-and-colors}

- Модификаторы: `bold`, `dim`, `italic`, `underline`, `overline`, `inverse`, `hidden`, `strikethrough`, `visible`, `reset`
- Именованные цвета: `black`, `red`, `green`, `yellow`, `blue`, `magenta`, `cyan`, `white`, `gray`, плюс варианты `*Bright`
- Фоны: `bgRed`, `bgCyanBright`, `bgHex('#222')`, ...
- Цветовые модели: `hex`, `rgb`, `hsl`, `hsv`, `css` — каждая с парным вариантом `bg`

### Цветовая математика {#color-math}

Преобразования применяются к текущему цвету в цепочке:

```typescript
import { prism } from '@xec-sh/kit';

prism.hex('#3b82f6').lighten(0.2)('lighter blue');
prism.red.desaturate(0.5)('muted red');
```

Доступны: `mix(color, ratio)`, `lighten`, `darken`, `saturate`, `desaturate`, `rotate(degrees)`, `invert()`, `grayscale()`.

### Определение и управление {#detection-and-control}

Поддержка цвета определяется для каждого потока отдельно; переменные `NO_COLOR` и `FORCE_COLOR=0` полностью отключают цвета.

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

## Тема {#the-theme}

Компоненты никогда не указывают конкретные цвета — они ссылаются на роли, а тема сопоставляет роли с цветами. Весь набор покрывают семь ролей:

| Роль | Назначение |
|------|----------|
| `accent` | Фокус и выделение: активный шаг, выбранный вариант |
| `activity` | Движение: кадры спиннера, заполнение индикатора прогресса |
| `success` | Завершённый шаг, успешное состояние |
| `warning` | Требует внимания, но не сбой |
| `error` | Сбой, отмена, некорректные данные |
| `info` | Нейтральная информация |
| `muted` | Структура: полосы, рамки, подсказки, отключённые элементы |

Тема по умолчанию сопоставляет `accent` с голубым (`cyan`) и `activity` с пурпурным (`magenta`) поверх классической триады статусов зелёный/жёлтый/красный.

### Изменение стилей {#restyling}

`updateSettings` выполняет слияние по ролям — указание одной роли не сбрасывает остальные:

```typescript
import { prism, updateSettings } from '@xec-sh/kit';

updateSettings({
  theme: {
    accent: prism.green,
    activity: prism.cyan,
  },
});
```

Ролью является любая функция `(text: string) => string`, поэтому фирменные цвета подключаются напрямую:

```typescript
import { prism, updateSettings } from '@xec-sh/kit';

updateSettings({ theme: { accent: prism.hex('#22D3EE') } });
```

`DEFAULT_THEME` экспортирует исходное сопоставление; текущее хранится в `settings.theme`.

## Глобальные настройки {#global-settings}

`updateSettings` также управляет поведением интерактивных запросов (prompts) помимо темы:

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

Поддерживаемые действия: `up`, `down`, `left`, `right`, `space`, `enter` и `cancel`.

`isAccessible(accessible?)` проверяет сначала переопределение на уровне вызова, затем `settings.accessible`, а затем `ACCESSIBLE`. Рендеринг запросов и индикаторов использует это общее решение. Явное значение `false` переопределяет включённую переменную окружения. Раздел [Доступность запросов](./prompts.md#accessible-output) описывает требования к вводу.

## Смотрите также {#see-also}

- [Запросы (Prompts)](./prompts.md)
- [Компоненты](./components.md)
- [Таблицы](./table.md)
