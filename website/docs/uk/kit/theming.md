---
title: "Кольори та теми оформлення"
description: "Конструктор кольорів prism і тема, що перевизначає стилі всіх компонентів одразу"
slug: "/uk/docs/kit/theming"
locale: "uk"
canonicalId: "kit/theming"
canonicalSha256: "c2fd400fc29a7e99"
---

# Кольори та теми оформлення {#colors--theming}

Два шари: `prism` формує рядки з ANSI-кольорами; тема визначає, які кольори використовують власні компоненти kit.

## prism {#prism}

Ланцюжковий конструктор кольорів з автоматичним визначенням можливостей — truecolor, 256, 16 кольорів або без кольору, зі зниженням глибини до того, що підтримує термінал:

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

### Стилі та кольори {#styles-and-colors}

- Модифікатори: `bold`, `dim`, `italic`, `underline`, `overline`, `inverse`, `hidden`, `strikethrough`, `visible`, `reset`
- Іменовані кольори: `black`, `red`, `green`, `yellow`, `blue`, `magenta`, `cyan`, `white`, `gray`, а також варіанти `*Bright`
- Тло: `bgRed`, `bgCyanBright`, `bgHex('#222')`, ...
- Колірні моделі: `hex`, `rgb`, `hsl`, `hsv`, `css` — кожна з парним варіантом `bg`

### Колірна математика {#color-math}

Перетворення застосовуються до поточного кольору в ланцюжку:

```typescript
import { prism } from '@xec-sh/kit';

prism.hex('#3b82f6').lighten(0.2)('lighter blue');
prism.red.desaturate(0.5)('muted red');
```

Доступні методи: `mix(color, ratio)`, `lighten`, `darken`, `saturate`, `desaturate`, `rotate(degrees)`, `invert()`, `grayscale()`.

### Виявлення та керування {#detection-and-control}

Підтримка кольорів визначається окремо для кожного потоку; `NO_COLOR` та `FORCE_COLOR=0` повністю вимикають кольори.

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

Компоненти ніколи не називають кольори напряму — вони називають ролі, а тема зіставляє ролі з кольорами. Усі потреби kit покривають сім ролей:

| Роль | Для чого використовується |
|------|------|
| `accent` | Фокус і вибір: активний крок, підсвічений варіант |
| `activity` | Рух: кадри спінера, заповнення індикатора прогресу |
| `success` | Завершений крок, успішний стан |
| `warning` | Потребує уваги, але не помилка |
| `error` | Помилка, скасовано, недійсне значення |
| `info` | Нейтральна інформація |
| `muted` | Структура: смуги, рамки, підказки, вимкнені елементи |

Типова тема зіставляє `accent` із блакитним (`cyan`), а `activity` — із пурпуровим (`magenta`) поверх традиційної тріади станів зелений/жовтий/червоний.

### Зміна стилю {#restyling}

`updateSettings` виконує злиття на рівні окремих ролей — визначення однієї ролі не скидає інші:

```typescript
import { prism, updateSettings } from '@xec-sh/kit';

updateSettings({
  theme: {
    accent: prism.green,
    activity: prism.cyan,
  },
});
```

Роль — це будь-яка функція `(text: string) => string`, тому фірмові кольори працюють безпосередньо:

```typescript
import { prism, updateSettings } from '@xec-sh/kit';

updateSettings({ theme: { accent: prism.hex('#22D3EE') } });
```

`DEFAULT_THEME` експортує початкове зіставлення; поточне зберігається в `settings.theme`.

## Глобальні налаштування {#global-settings}

`updateSettings` також керує поведінкою запитів поза межами теми:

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

Підтримувані дії: `up`, `down`, `left`, `right`, `space`, `enter` та `cancel`.

`isAccessible(accessible?)` визначає значення спочатку з перевизначення конкретного виклику, потім із `settings.accessible`, а далі з `ACCESSIBLE`. Рендеринг запитів та індикаторів поділяє це рішення. Явне значення `false` перевизначає увімкнене значення змінної середовища. Вимоги до введення описано у розділі [Доступність запитів](./prompts.md#accessible-output).

## Дивіться також {#see-also}

- [Запити](./prompts.md)
- [Компоненти](./components.md)
- [Таблиці](./table.md)
