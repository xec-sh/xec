---
title: "Kit 라이브러리"
description: "커맨드라인 애플리케이션을 위한 터미널 프롬프트, 스피너, 테이블 및 색상"
slug: "/ko/docs/kit"
locale: "ko"
canonicalId: "kit/index"
canonicalSha256: "0d6d1eff3673bdf5"
---

# Kit 라이브러리 {#kit-library}

`@xec-sh/kit`은 Xec CLI용 터미널 UI를 제공하며 프롬프트, 스피너, 진행률 표시줄, 테이블 및 색상을 위한 독립형 라이브러리로도 동작합니다. Node.js 20+ 및 Bun 1.2+를 지원합니다. Kit 0.13은 런타임 의존성이 없으며, 터미널 제어와 색상은 Kit 자체 ANSI 모듈을 공유합니다.

npm용 [프로젝트 레지스트리](../introduction/installation.md#project-installation)를 설정하세요.

```bash
npm install --save-exact @xec-sh/kit@0.13.10
```

프롬프트 코어는 [Clack](https://github.com/bombshell-dev/clack)(MIT)을 기반으로 수정·적용되었습니다.

## 전체 프롬프트 흐름 {#a-complete-prompt-flow}

```typescript
import { intro, outro, text, select, confirm, isCancel } from '@xec-sh/kit';

async function configure() {
  intro('create-app');
  const name = await text({ message: 'Project name?' });
  if (isCancel(name)) return;

  const template = await select({
    message: 'Pick a template',
    options: [
      { value: 'ts', label: 'TypeScript' },
      { value: 'js', label: 'JavaScript' },
    ],
  });
  if (isCancel(template)) return;

  const approved = await confirm({ message: 'Use these settings?' });
  if (approved !== true) return;
  outro(`${name} uses ${template}`);
}

await configure();
```

## 구성 요소 위치 안내 {#what-is-where}

| 영역 | 내보내기(Exports) | 페이지 |
|------|---------|------|
| 입력 프롬프트 | `text`, `multiline`, `confirm`, `password`, `select`, `multiselect`, `groupMultiselect`, `autocomplete`, `autocompleteMultiselect`, `selectKey`, `date`, `path`, `group`, `isCancel`, `CANCEL_SYMBOL` | [프롬프트](./prompts.md) |
| 출력 컴포넌트 | `log`, `note`, `box`, `spinner`, `progress`, `tasks`, `taskLog`, `intro`, `outro`, `cancel`, `stream` | [컴포넌트](./components.md) |
| 테이블 | `table`, `interactiveTable`, `exportToCSV` 및 기타 내보내기 함수 | [테이블](./table.md) |
| 색상 및 테마 | `prism`, `settings`, `updateSettings`, `DEFAULT_THEME`, `isAccessible` | [색상 및 테마](./theming.md) |

## 설계 원칙 {#design-rules}

- **모든 프롬프트는 취소 가능합니다.** Ctrl-C, Escape 및 중단된 시그널은 `CANCEL_SYMBOL`을 반환합니다. 사용하기 전에 `isCancel`로 결과 타입을 좁히세요. 취소된 그룹은 나머지 프롬프트를 중단합니다.
- **하나의 테마, 일곱 가지 역할.** 컴포넌트는 색상을 하드코딩하지 않고, 한 번의 `updateSettings` 호출로 스타일을 일괄 변경할 수 있는 테마(`accent`, `activity`, `success`, `warning`, `error`, `info`, `muted`)에서 가져옵니다. [색상 및 테마](./theming.md)를 참고하세요.
- **ASCII 폴백을 포함한 Unicode 지원.** 기호, 스피너 프레임 및 테두리는 Unicode를 지원하지 않는 터미널에서 자동으로 대체 문자로 전환됩니다.
- **접근성 출력이 공유됩니다.** 호출별 옵션, 전역 설정 및 `ACCESSIBLE`은 프롬프트와 인디케이터에 대해 추가 전용(append-only) 렌더링을 선택합니다.
- **유연한 검증 지원.** 프롬프트는 일반 함수 또는 동기/비동기 결과를 반환하는 모든 [Standard Schema](https://standardschema.dev) 검증기를 받을 수 있습니다. [프롬프트](./prompts.md#validation)를 참고하세요.

## Xec 스크립트에서 사용하기 {#use-in-xec-scripts}

Xec 스크립트에서는 별도 설치 없이도 전역 `kit`과 색상용 `prism`을 통해 Kit을 사용할 수 있습니다:

```typescript
// deploy.ts — run with: xec deploy.ts
const env = await kit.select({
  message: 'Deploy where?',
  options: [{ value: 'staging' }, { value: 'production' }],
});
```

## 컴포넌트 갤러리 실행하기 {#run-the-component-gallery}

모든 Kit 예제는 패키지를 빌드하지 않고도 저장소 루트에서 Bun으로 바로 실행할 수 있습니다:

```bash
bun packages/kit/examples/01-text.ts
bun packages/kit/examples/15-interactive-table.ts
bun packages/kit/examples/20-full-app.ts
ACCESSIBLE=1 NO_COLOR=1 bun packages/kit/examples/17-stream.ts
```

[21개 예제 갤러리](https://github.com/xec-sh/xec/tree/main/packages/kit/examples)는 프롬프트, 검증, 자동 완성, 테이블, 스트리밍, 테마 및 취소를 다룹니다. 워크스페이스 예제는 공개 소스 진입점을 가져오고, 설치된 애플리케이션은 `@xec-sh/kit`을 가져옵니다. 이 예제들은 상태를 메모리에만 유지하고 인위적인 값을 사용하며 인프라를 배포하지 않습니다.

Kit의 터미널 색상 헬퍼 이름은 `prism`입니다. 이는 이 문서 웹사이트를 렌더링하는 데 사용되는 Omnitron Prism React 디자인 시스템과는 별개입니다.

## 참고 자료 {#see-also}

- [프롬프트](./prompts.md)
- [컴포넌트](./components.md)
- [테이블](./table.md)
- [색상 및 테마](./theming.md)
