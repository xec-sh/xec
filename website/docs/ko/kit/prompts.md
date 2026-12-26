---
title: "프롬프트"
description: "유효성 검사 및 취소 기능을 지원하는 텍스트, 선택, 확인 및 날짜 프롬프트"
slug: "/ko/docs/kit/prompts"
locale: "ko"
canonicalId: "kit/prompts"
canonicalSha256: "45e4702b9c5b8fdf"
---

# 프롬프트 {#prompts}

모든 프롬프트는 프로미스를 반환합니다. Ctrl-C, Escape 및 중단된 `signal`은 `CANCEL_SYMBOL`로 이행(resolve)됩니다. 값을 사용하기 전에 `isCancel`로 확인하세요. 렌더링, 콜백 또는 스트림에서 발생한 오류는 터미널 정리가 완료된 후 프로미스를 거부(reject)합니다.

```typescript
import { text, isCancel } from '@xec-sh/kit';

const name = await text({ message: 'What is your name?' });
if (isCancel(name)) process.exit(0);
```

## text {#text}

한 줄 입력입니다.

```typescript
import { text } from '@xec-sh/kit';

const name = await text({
  message: 'Project name?',
  placeholder: 'my-app',        // shown dimmed while empty
  initialValue: 'demo',         // pre-filled, editable
  defaultValue: 'fallback',     // used when submitted empty
});
```

옵션: `message` (필수), `placeholder`, `initialValue`, `defaultValue`, `validate`.

## multiline {#multiline}

여러 줄 입력입니다. `Enter`는 줄바꿈을 삽입하며, 입력 끝에서 `Enter`를 두 번 누르면 제출됩니다.

```typescript
import { multiline } from '@xec-sh/kit';

const description = await multiline({
  message: 'Describe the change',
  placeholder: 'What, and why',
});
```

`showSubmit: true`를 설정하면 에디터 아래에 `[ submit ]` 버튼이 렌더링됩니다. `Tab`으로 버튼에 포커스를 이동하고, 버튼에서 `Enter`를 누르면 제출되며, 에디터 내부에서의 `Enter`는 항상 줄바꿈을 삽입합니다.

옵션: `text`가 받는 모든 옵션과 `showSubmit` (기본값 `false`).

## confirm {#confirm}

예/아니요 토글이며, 화살표 키 또는 `y`/`n`으로 선택합니다.

```typescript
import { confirm } from '@xec-sh/kit';

const ok = await confirm({ message: 'Continue?' });          // boolean
const del = await confirm({
  message: 'Delete everything?',
  active: 'Delete',      // label for true (default "Yes")
  inactive: 'Keep',      // label for false (default "No")
  initialValue: false,
});
```

## password {#password}

마스킹된 입력입니다.

```typescript
import { password } from '@xec-sh/kit';

const secret = await password({ message: 'Enter token:', mask: '*' });
```

## select {#select}

목록에서 하나를 선택합니다.

```typescript
import { select } from '@xec-sh/kit';

const color = await select({
  message: 'Pick a color',
  options: [
    { value: 'red', label: 'Red' },
    { value: 'blue', label: 'Blue', hint: 'recommended' },
    { value: 'green', label: 'Green', disabled: true },
  ],
});
```

옵션은 readonly 배열을 허용하며 리터럴 값 타입을 유지합니다. 문자열, 숫자 또는 불리언은 해당 값 자체를 레이블로 사용할 수 있습니다. 객체는 명시적인 `label`이 필요합니다. 제네릭 헬퍼에서는 항상 `{ value, label }`을 전달할 수 있습니다. 비활성화된 선택지는 제출 및 커서 이동에서 제외됩니다. `maxItems`는 표시되는 항목 창 크기를 제한합니다. `initialValue`는 활성화된 옵션을 미리 선택합니다. `showInstructions: false`는 하단의 키보드 안내 문구를 숨깁니다.

## multiselect {#multiselect}

다중 선택이며, `Space`로 토글하고 `Enter`로 제출합니다.

```typescript
import { multiselect } from '@xec-sh/kit';

const tools = await multiselect({
  message: 'Select tools',
  options: [{ value: 'git' }, { value: 'docker' }, { value: 'k8s' }],
  required: false,        // allow empty selection
  initialValues: ['git'],
});
```

## groupMultiselect {#groupmultiselect}

그룹 제목 아래에 옵션이 있는 다중 선택이며, 제목을 선택하면 해당 그룹 전체가 선택됩니다.

```typescript
import { groupMultiselect } from '@xec-sh/kit';

const features = await groupMultiselect({
  message: 'Enable features',
  options: {
    Frontend: [{ value: 'react' }, { value: 'vue' }],
    Backend: [{ value: 'express' }, { value: 'fastify' }],
  },
});
```

## autocomplete {#autocomplete}

고정된 옵션 목록에서 입력으로 필터링하여 선택합니다.

```typescript
import { autocomplete } from '@xec-sh/kit';

const pkg = await autocomplete({
  message: 'Search packages',
  options: [{ value: 'react' }, { value: 'vue' }, { value: 'svelte' }],
  filter: (search, option) => option.value.includes(search),  // optional; label/hint/value by default
});
```

`autocompleteMultiselect`는 다중 선택과 함께 동일한 검색 기능을 제공합니다. `autocomplete({ completeOnTab: true, ... })`는 Tab을 눌렀을 때 포커스된 선택지를 검색 필드에 복사합니다. 공개 `path` 프롬프트는 기본적으로 자동 완성을 활성화합니다. `0`, `false` 및 빈 문자열 선택지도 유효한 옵션 값으로 유지됩니다.

## path {#path}

```typescript
import { path, isCancel } from '@xec-sh/kit';

const directory = await path({
  message: 'Select a directory',
  root: process.cwd(),
  directory: true,
});
if (!isCancel(directory)) console.log(directory);
```

경로를 입력해 선택지를 좁히고, Tab으로 포커스된 항목을 자동 완성하며, Enter로 제출합니다.

## selectKey {#selectkey}

단일 키 입력으로 응답합니다 — 옵션의 `value`가 해당 키가 됩니다.

```typescript
import { selectKey } from '@xec-sh/kit';

const action = await selectKey({
  message: 'Action?',
  options: [
    { value: 'd', label: 'Deploy' },
    { value: 'r', label: 'Rollback' },
  ],
});
```

## date {#date}

날짜 선택기이며, 화살표 키로 일, 월, 연도 사이를 이동합니다.

```typescript
import { date } from '@xec-sh/kit';

const when = await date({
  message: 'Pick a date',
  minDate: new Date(),
});
```

옵션: `format`, `initialValue`, `defaultValue`, `minDate`, `maxDate`, `validate`. 월 이름과 범위 메시지는 `updateSettings({ date: { ... } })`를 통해 현지화할 수 있습니다.

## group {#group}

여러 프롬프트를 순차적으로 실행하고 응답을 하나의 객체로 수집합니다. 각 항목은 이전 `results`를 전달받습니다.

```typescript
import { group, text, select, cancel, isCancel } from '@xec-sh/kit';

const answers = await group(
  {
    name: () => text({ message: 'Name?' }),
    kind: () => select({ message: 'Kind?', options: [{ value: 'lib' }, { value: 'app' }] }),
    entry: ({ results }) => text({ message: `Entry point for ${results.name}?` }),
  },
  {
    onCancel: ({ results }) => {
      cancel(`Cancelled after ${Object.keys(results).length} answers`);
    },
  }
);
if (!isCancel(answers)) console.log(answers.name, answers.kind, answers.entry);
```

취소 시 후속 프롬프트가 실행되기 전에 그룹이 중단됩니다. `onCancel`은 부분적으로 완료된 `results`와 정확한 취소 심볼을 `reason`으로 전달받습니다. 그룹은 비동기 콜백을 기다린 후 `CANCEL_SYMBOL`을 반환합니다. 프로세스 종료 여부는 호출자가 결정합니다.

## 유효성 검사 {#validation}

`text`, `multiline`, `password` 및 `date`는 `validate` 옵션을 받습니다. 이 옵션에는 오류 `string`/`Error`(또는 허용 시 `undefined`)를 반환하는 함수나 Zod, Valibot, ArkType 같은 [Standard Schema](https://standardschema.dev) 검증기를 전달할 수 있습니다.

```typescript
import { text } from '@xec-sh/kit';
import { z } from 'zod';

// A function
const age = await text({
  message: 'Enter your age:',
  validate(value) {
    if (!value) return 'Please enter a value';
    if (Number.isNaN(Number.parseInt(value, 10))) return 'Please enter a number';
    return undefined;
  },
});

// A schema — the first issue's message is shown
const name = await text({
  message: 'Enter your name (letters only)',
  validate: z.string().regex(/^[a-z]+$/i, 'Name can only contain letters'),
});
```

유효성 검사는 제출 시 실행되며 비동기 콜백과 스키마를 모두 지원합니다. 결과를 기다리는 동안 프롬프트는 `settings.messages.validating`을 표시합니다. 대기 중에도 취소가 가능하며, 늦게 도착한 결과는 이미 완료된 프롬프트를 다시 열 수 없습니다.

```typescript
import { text } from '@xec-sh/kit';
import { stat } from 'node:fs/promises';

const file = await text({
  message: 'Existing file',
  async validate(value) {
    if (!value) return 'Enter a file path';
    try {
      return (await stat(value)).isFile() ? undefined : 'Select a file';
    } catch {
      return 'File is unavailable';
    }
  },
});
```

## 취소 처리 {#cancellation}

사용자가 취소하면 모든 프롬프트는 내보내진 `CANCEL_SYMBOL`로 이행됩니다. `isCancel`은 타입 가드입니다:

```typescript
import { text, isCancel } from '@xec-sh/kit';

const value = await text({ message: 'Name?' });
if (isCancel(value)) {
  // value has the exact type typeof CANCEL_SYMBOL
  process.exit(0);
}
// value is string here
```

프롬프트는 `signal`을 통한 `AbortSignal`과 사용자 지정 `input`/`output` 스트림을 지원합니다. 모든 완료 경로에서 터미널 모드, 커서 가시성 및 등록된 리스너가 복원됩니다. 호출 전에 이미 중단된 signal은 터미널 제어권을 가져오지 않고 즉시 취소를 반환합니다.

## 접근성 출력 {#accessible-output}

`accessible: true`는 추가 전용(append-only) 방식으로 프롬프트 업데이트를 렌더링합니다. 터미널 제어 시퀀스를 제거하고 터미널 리더와 기록(transcript)을 위해 일반 텍스트를 유지합니다. 프롬프트, 인디케이터, 로그 및 스트림 모두 동일한 리졸버를 사용합니다.

```typescript
import { text, isAccessible, updateSettings } from '@xec-sh/kit';

updateSettings({ accessible: true });
const name = await text({ message: 'Name?', accessible: isAccessible() });
```

호출별 옵션이 전역 설정보다 우선하며, 그 다음으로 `ACCESSIBLE` 환경 변수가 적용됩니다. 명시적인 `false`는 해당 기본 설정을 비활성화합니다. 빈 값, `0`, `false` 환경 변수 값은 비활성화로 처리됩니다. 대화형 프롬프트는 여전히 입력을 필요로 합니다. 커맨드라인 애플리케이션은 CI 및 파이프 환경을 위해 명시적인 비대화형 경로를 선택해야 합니다.

## 키보드 단축키 {#keyboard}

화살표 키로 이동하며, 어디서나 vim 별칭인 `h`/`j`/`k`/`l`을 사용할 수 있고 `Escape`로 취소합니다. `updateSettings({ aliases: { w: 'up' } })`를 통해 추가 별칭을 등록할 수 있습니다 — [색상 및 테마](./theming.md#global-settings)를 참조하세요.

## 참고 항목 {#see-also}

- [컴포넌트](./components.md) - 스피너, 진행 표시줄, 노트
- [테이블](./table.md) - 정적 및 대화형 테이블
- [색상 및 테마](./theming.md) - 모든 프롬프트의 스타일 일괄 변경
