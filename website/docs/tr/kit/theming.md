---
title: "Renkler ve Temalandırma"
description: "Prism renk oluşturucusu ve tüm bileşenleri tek seferde yeniden biçimlendiren tema"
slug: "/tr/docs/kit/theming"
locale: "tr"
canonicalId: "kit/theming"
canonicalSha256: "c2fd400fc29a7e99"
---

# Renkler ve Temalandırma {#colors--theming}

İki katman: `prism` ANSI renkli dizgiler oluşturur; tema ise kit'in kendi bileşenlerinin hangi renkleri kullanacağına karar verir.

## prism {#prism}

Otomatik yetenek algılamalı zincirlenebilir bir renk oluşturucu — terminalin desteklediğine göre aşağı örneklenen gerçek renk (truecolor), 256, 16 renk veya renksiz:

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

### Stiller ve Renkler {#styles-and-colors}

- Değiştiriciler: `bold`, `dim`, `italic`, `underline`, `overline`, `inverse`, `hidden`, `strikethrough`, `visible`, `reset`
- Adlandırılmış renkler: `black`, `red`, `green`, `yellow`, `blue`, `magenta`, `cyan`, `white`, `gray` ve `*Bright` çeşitleri
- Arka planlar: `bgRed`, `bgCyanBright`, `bgHex('#222')`, ...
- Renk modelleri: `hex`, `rgb`, `hsl`, `hsv`, `css` — her biri bir `bg` ikiziyle birlikte

### Renk Matematiği {#color-math}

Dönüşümler zincirin geçerli rengine uygulanır:

```typescript
import { prism } from '@xec-sh/kit';

prism.hex('#3b82f6').lighten(0.2)('lighter blue');
prism.red.desaturate(0.5)('muted red');
```

Kullanılabilir olanlar: `mix(color, ratio)`, `lighten`, `darken`, `saturate`, `desaturate`, `rotate(degrees)`, `invert()`, `grayscale()`.

### Algılama ve Denetim {#detection-and-control}

Renk desteği akış başına algılanır; `NO_COLOR` ve `FORCE_COLOR=0` renkleri tamamen devre dışı bırakır.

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

## Tema {#the-theme}

Bileşenler hiçbir zaman renkleri adlandırmaz — rolleri adlandırırlar ve tema rolleri renklere eşler. Kit'i yedi rol kapsar:

| Rol | Kullanım amacı |
|------|----------|
| `accent` | Odak ve seçim: etkin adım, vurgulanan seçenek |
| `activity` | Hareket: döndürücü (spinner) kareleri, ilerleme dolumu |
| `success` | Tamamlanmış bir adım, başarılı durum |
| `warning` | Dikkat gerektirir, başarısız değil |
| `error` | Başarısız, iptal edilmiş, geçersiz |
| `info` | Tarafsız bilgi |
| `muted` | Yapı: çubuklar, çerçeveler, ipuçları, devre dışı girdiler |

Varsayılan yapılandırma, geleneksel yeşil/sarı/kırmızı durum üçlüsünün üzerine `accent` için camgöbeği (`cyan`) ve `activity` için eflatun (`magenta`) eşler.

### Yeniden Biçimlendirme {#restyling}

`updateSettings` rol bazında birleştirme yapar — bir rolü adlandırmak diğerlerini sıfırlamaz:

```typescript
import { prism, updateSettings } from '@xec-sh/kit';

updateSettings({
  theme: {
    accent: prism.green,
    activity: prism.cyan,
  },
});
```

Bir rol herhangi bir `(text: string) => string` fonksiyonudur, bu nedenle marka renkleri doğrudan çalışır:

```typescript
import { prism, updateSettings } from '@xec-sh/kit';

updateSettings({ theme: { accent: prism.hex('#22D3EE') } });
```

`DEFAULT_THEME` özgün eşlemeyi dışa aktarır; geçerli olan ise `settings.theme` içinde yer alır.

## Genel Ayarlar {#global-settings}

`updateSettings` temanın ötesinde istem (prompt) davranışını da denetler:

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

Desteklenen eylemler `up`, `down`, `left`, `right`, `space`, `enter` ve `cancel`'dır.

`isAccessible(accessible?)` önce çağrı bazlı geçersiz kılmayı, ardından `settings.accessible`'ı, ardından `ACCESSIBLE`'ı çözümler. İstem ve gösterge oluşturma bu kararı paylaşır. Açık bir `false` değeri etkinleştirilmiş bir ortam değerini geçersiz kılar. [İstem erişilebilirliği](./prompts.md#accessible-output) girdi gereksinimlerini açıklar.

## Ayrıca Bakın {#see-also}

- [İstemler](./prompts.md)
- [Bileşenler](./components.md)
- [Tablolar](./table.md)
