---
title: "Màu sắc & Giao diện"
description: "Trình tạo màu prism và giao diện giúp đổi phong cách toàn bộ thành phần cùng lúc"
slug: "/vi/docs/kit/theming"
locale: "vi"
canonicalId: "kit/theming"
canonicalSha256: "c2fd400fc29a7e99"
---

# Màu sắc & Giao diện {#colors--theming}

Hai tầng: `prism` tạo các chuỗi mang mã màu ANSI; giao diện (theme) quyết định màu sắc mà các thành phần riêng của kit sử dụng.

## prism {#prism}

Một trình tạo màu hỗ trợ xâu chuỗi với khả năng tự động phát hiện năng lực hiển thị — truecolor, 256 màu, 16 màu hoặc không màu, tự động giảm cấp cho phù hợp với những gì terminal hỗ trợ:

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

### Kiểu dáng và màu sắc {#styles-and-colors}

- Các bộ điều chỉnh: `bold`, `dim`, `italic`, `underline`, `overline`, `inverse`, `hidden`, `strikethrough`, `visible`, `reset`
- Màu có tên: `black`, `red`, `green`, `yellow`, `blue`, `magenta`, `cyan`, `white`, `gray`, cùng các biến thể `*Bright`
- Màu nền: `bgRed`, `bgCyanBright`, `bgHex('#222')`, ...
- Mô hình màu: `hex`, `rgb`, `hsl`, `hsv`, `css` — mỗi mô hình đều có cặp nền `bg` tương ứng

### Phép toán màu sắc {#color-math}

Các phép biến đổi được áp dụng cho màu hiện tại trong chuỗi:

```typescript
import { prism } from '@xec-sh/kit';

prism.hex('#3b82f6').lighten(0.2)('lighter blue');
prism.red.desaturate(0.5)('muted red');
```

Các hàm khả dụng: `mix(color, ratio)`, `lighten`, `darken`, `saturate`, `desaturate`, `rotate(degrees)`, `invert()`, `grayscale()`.

### Phát hiện và điều khiển {#detection-and-control}

Hỗ trợ màu sắc được phát hiện trên từng luồng; `NO_COLOR` và `FORCE_COLOR=0` vô hiệu hóa hoàn toàn màu sắc.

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

## Giao diện (Theme) {#the-theme}

Các thành phần không bao giờ gọi tên màu trực tiếp — chúng gọi tên vai trò, và giao diện sẽ ánh xạ các vai trò sang màu sắc. Bảy vai trò bao phủ toàn bộ kit:

| Vai trò | Dùng cho |
|------|----------|
| `accent` | Tiêu điểm và lựa chọn: bước đang hoạt động, tùy chọn được tô sáng |
| `activity` | Chuyển động: khung hình spinner, phần lấp đầy thanh tiến trình |
| `success` | Bước đã hoàn tất, trạng thái đạt |
| `warning` | Cần chú ý, chưa thất bại |
| `error` | Thất bại, đã hủy, không hợp lệ |
| `info` | Thông tin trung tính |
| `muted` | Cấu trúc: thanh, khung, gợi ý, mục bị vô hiệu hóa |

Mặc định ánh xạ `accent` sang xanh lơ (`cyan`) và `activity` sang đỏ tía (`magenta`) trên nền bộ ba trạng thái quen thuộc xanh lục/vàng/đỏ.

### Đổi phong cách {#restyling}

`updateSettings` hợp nhất theo từng vai trò — việc đặt tên một vai trò không làm đặt lại các vai trò khác:

```typescript
import { prism, updateSettings } from '@xec-sh/kit';

updateSettings({
  theme: {
    accent: prism.green,
    activity: prism.cyan,
  },
});
```

Một vai trò là bất kỳ hàm `(text: string) => string` nào, vì vậy màu sắc thương hiệu có thể dùng trực tiếp:

```typescript
import { prism, updateSettings } from '@xec-sh/kit';

updateSettings({ theme: { accent: prism.hex('#22D3EE') } });
```

`DEFAULT_THEME` xuất ánh xạ ban đầu; ánh xạ hiện tại nằm tại `settings.theme`.

## Cài đặt toàn cục {#global-settings}

`updateSettings` cũng điều khiển hành vi của lời nhắc (prompt) ngoài phần giao diện:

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

Các thao tác được hỗ trợ gồm `up`, `down`, `left`, `right`, `space`, `enter` và `cancel`.

`isAccessible(accessible?)` phân giải ghi đè theo từng lần gọi trước, sau đó đến `settings.accessible`, rồi đến `ACCESSIBLE`. Việc kết xuất lời nhắc và chỉ báo dùng chung quyết định này. Một giá trị `false` tường minh sẽ ghi đè giá trị môi trường đang bật. [Khả năng truy cập của lời nhắc](./prompts.md#accessible-output) mô tả các yêu cầu đầu vào.

## Xem thêm {#see-also}

- [Lời nhắc (Prompts)](./prompts.md)
- [Thành phần (Components)](./components.md)
- [Bảng (Tables)](./table.md)
