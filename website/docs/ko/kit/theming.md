---
title: "색상 및 테마"
description: "prism 색상 빌더와 모든 컴포넌트를 한 번에 다시 스타일링하는 테마"
slug: "/ko/docs/kit/theming"
locale: "ko"
canonicalId: "kit/theming"
canonicalSha256: "c2fd400fc29a7e99"
---

# 색상 및 테마 {#colors--theming}

두 가지 계층으로 구성됩니다. `prism`은 ANSI 색상 문자열을 생성하고, 테마는 kit 자체 컴포넌트가 사용할 색상을 결정합니다.

## prism {#prism}

트루컬러, 256색, 16색 또는 색상 없음 등 터미널이 지원하는 수준으로 자동 다운샘플링하고 기능을 자동 감지하는 체이닝 가능한 색상 빌더입니다:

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

### 스타일과 색상 {#styles-and-colors}

- 수정자: `bold`, `dim`, `italic`, `underline`, `overline`, `inverse`, `hidden`, `strikethrough`, `visible`, `reset`
- 이름 기반 색상: `black`, `red`, `green`, `yellow`, `blue`, `magenta`, `cyan`, `white`, `gray`, 및 `*Bright` 변형
- 배경색: `bgRed`, `bgCyanBright`, `bgHex('#222')`, ...
- 색상 모델: `hex`, `rgb`, `hsl`, `hsv`, `css` — 각각 `bg` 쌍을 포함

### 색상 연산 {#color-math}

변환은 체인의 현재 색상에 적용됩니다:

```typescript
import { prism } from '@xec-sh/kit';

prism.hex('#3b82f6').lighten(0.2)('lighter blue');
prism.red.desaturate(0.5)('muted red');
```

사용 가능한 메서드: `mix(color, ratio)`, `lighten`, `darken`, `saturate`, `desaturate`, `rotate(degrees)`, `invert()`, `grayscale()`.

### 감지 및 제어 {#detection-and-control}

색상 지원 여부는 스트림별로 감지되며, `NO_COLOR`와 `FORCE_COLOR=0`은 색상을 완전히 비활성화합니다.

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

## 테마 {#the-theme}

컴포넌트는 색상을 직접 지정하지 않고 역할(role)을 지정하며, 테마가 역할을 색상에 매핑합니다. kit 전체에서 일곱 가지 역할을 사용합니다:

| 역할 | 용도 |
|------|------|
| `accent` | 포커스 및 선택: 활성 단계, 강조된 옵션 |
| `activity` | 동작 표시: 스피너 프레임, 진행률 채우기 |
| `success` | 완료된 단계, 통과 상태 |
| `warning` | 주의가 필요하지만 실패는 아님 |
| `error` | 실패, 취소, 유효하지 않음 |
| `info` | 중립적인 정보 |
| `muted` | 구조 요소: 구분선, 프레임, 힌트, 비활성화된 항목 |

기본값은 일반적인 녹색/노란색/빨간색 상태 3요소 외에 `accent`를 시안(cyan)에, `activity`를 마젠타(magenta)에 매핑합니다.

### 스타일 재정의 {#restyling}

`updateSettings`는 역할별로 병합되므로, 하나의 역할만 지정해도 다른 역할이 초기화되지 않습니다:

```typescript
import { prism, updateSettings } from '@xec-sh/kit';

updateSettings({
  theme: {
    accent: prism.green,
    activity: prism.cyan,
  },
});
```

역할은 임의의 `(text: string) => string` 함수이므로 브랜드 색상을 직접 적용할 수 있습니다:

```typescript
import { prism, updateSettings } from '@xec-sh/kit';

updateSettings({ theme: { accent: prism.hex('#22D3EE') } });
```

`DEFAULT_THEME`은 원래 매핑을 내보내며, 현재 적용된 매핑은 `settings.theme`에 있습니다.

## 전역 설정 {#global-settings}

`updateSettings`는 테마 외에도 프롬프트 동작을 제어합니다:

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

지원되는 동작은 `up`, `down`, `left`, `right`, `space`, `enter`, `cancel`입니다.

`isAccessible(accessible?)`는 호출별 재정의 값, `settings.accessible`, `ACCESSIBLE` 순서로 확인합니다. 프롬프트와 인디케이터 렌더링이 이 결정을 공유합니다. 명시적인 `false`는 활성화된 환경 변수 값을 재정의합니다. 입력 요구 사항은 [프롬프트 접근성](./prompts.md#accessible-output)을 참고하세요.

## 참고 항목 {#see-also}

- [프롬프트](./prompts.md)
- [컴포넌트](./components.md)
- [테이블](./table.md)
