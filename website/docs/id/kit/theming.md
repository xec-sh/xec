---
title: "Warna & Tema"
description: "Penyusun warna prism dan tema yang mengatur ulang gaya setiap komponen sekaligus"
slug: "/id/docs/kit/theming"
locale: "id"
canonicalId: "kit/theming"
canonicalSha256: "c2fd400fc29a7e99"
---

# Warna & Tema {#colors--theming}

Dua lapisan: `prism` menyusun string berwarna ANSI; tema menentukan warna mana yang digunakan komponen kit itu sendiri.

## prism {#prism}

Penyusun warna berantai dengan deteksi kemampuan otomatis — truecolor, 256, 16 warna, atau tanpa warna, yang diturunkan skalanya sesuai dukungan terminal:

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

### Gaya dan Warna {#styles-and-colors}

- Pengubah (modifier): `bold`, `dim`, `italic`, `underline`, `overline`, `inverse`, `hidden`, `strikethrough`, `visible`, `reset`
- Warna bernama: `black`, `red`, `green`, `yellow`, `blue`, `magenta`, `cyan`, `white`, `gray`, ditambah varian `*Bright`
- Latar belakang: `bgRed`, `bgCyanBright`, `bgHex('#222')`, ...
- Model warna: `hex`, `rgb`, `hsl`, `hsv`, `css` — masing-masing dengan pasangan `bg`

### Matematika Warna {#color-math}

Transformasi diterapkan pada warna saat ini di dalam rantai:

```typescript
import { prism } from '@xec-sh/kit';

prism.hex('#3b82f6').lighten(0.2)('lighter blue');
prism.red.desaturate(0.5)('muted red');
```

Tersedia: `mix(color, ratio)`, `lighten`, `darken`, `saturate`, `desaturate`, `rotate(degrees)`, `invert()`, `grayscale()`.

### Deteksi dan Kontrol {#detection-and-control}

Dukungan warna dideteksi per stream; `NO_COLOR` dan `FORCE_COLOR=0` menonaktifkan warna sepenuhnya.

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

Komponen tidak pernah menyebut nama warna — komponen menyebut peran, dan tema memetakan peran ke warna. Tujuh peran mencakup seluruh kit:

| Peran | Digunakan untuk |
|------|----------|
| `accent` | Fokus dan pilihan: langkah aktif, opsi yang disorot |
| `activity` | Gerakan: frame spinner, isian progres |
| `success` | Langkah yang selesai, kondisi lulus |
| `warning` | Perlu perhatian, bukan gagal |
| `error` | Gagal, dibatalkan, tidak valid |
| `info` | Informasi netral |
| `muted` | Struktur: bilah, bingkai, petunjuk, entri yang dinonaktifkan |

Bawaan memetakan `accent` ke cyan dan `activity` ke magenta di atas triad status konvensional hijau/kuning/merah.

### Penataan Ulang Gaya {#restyling}

`updateSettings` menggabungkan per peran — menyebut satu peran tidak mengatur ulang peran lainnya:

```typescript
import { prism, updateSettings } from '@xec-sh/kit';

updateSettings({
  theme: {
    accent: prism.green,
    activity: prism.cyan,
  },
});
```

Sebuah peran adalah fungsi `(text: string) => string` apa pun, sehingga warna merek dapat langsung digunakan:

```typescript
import { prism, updateSettings } from '@xec-sh/kit';

updateSettings({ theme: { accent: prism.hex('#22D3EE') } });
```

`DEFAULT_THEME` mengekspor pemetaan asli; pemetaan saat ini berada di `settings.theme`.

## Pengaturan Global {#global-settings}

`updateSettings` juga mengendalikan perilaku prompt di luar tema:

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

Aksi yang didukung adalah `up`, `down`, `left`, `right`, `space`, `enter`, dan `cancel`.

`isAccessible(accessible?)` memeriksa override per pemanggilan, lalu `settings.accessible`, kemudian `ACCESSIBLE`. Rendering prompt dan indikator berbagi keputusan ini. Nilai `false` yang eksplisit menimpa nilai lingkungan yang aktif. [Aksesibilitas prompt](./prompts.md#accessible-output) menjelaskan persyaratan input.

## Lihat Juga {#see-also}

- [Prompt](./prompts.md)
- [Komponen](./components.md)
- [Tabel](./table.md)
