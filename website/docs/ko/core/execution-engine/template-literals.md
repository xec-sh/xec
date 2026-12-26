---
sidebar_label: "템플릿 리터럴"
title: "템플릿 리터럴 API"
description: "명시적인 셸 및 argv 계약을 통해 신뢰할 수 있는 명령 구문과 인자 데이터를 분리합니다"
slug: "/ko/docs/core/execution-engine/template-literals"
locale: "ko"
canonicalId: "core/execution-engine/template-literals"
canonicalSha256: "d6e0c2ac207d8c37"
---

# 템플릿 리터럴 API {#template-literals-api}

태그된 템플릿은 작성한 명령 구문과 런타임에 전달받는 값을 분리합니다. 리터럴 부분은 신뢰할 수 있는 프로그램 구문이며, 치환되는 값은 인자입니다. 사용자, 설정, 파일, API 또는 다른 명령에서 값이 들어올 때 이 경계를 유지하세요.

```typescript
import { $ } from '@xec-sh/core';

const file = 'README.md';
const result = await $`wc -c -- ${file}`;
console.log(result.stdout);
```

이 예제는 POSIX 도구를 사용합니다. 실행 대상에서 사용할 수 있는 도구를 선택하세요. 안전한 보간이 셸 구문이나 프로그램의 이식성까지 보장하지는 않습니다.

## 기본 사용법 {#basic-usage}

템플릿은 하나의 셸 프로그램입니다. 리터럴 텍스트에 있는 `|`, `&&`, `>`와 같은 연산자는 선택된 셸에 의해 해석됩니다. 보간된 값 내부의 연산자는 데이터로 유지됩니다.

```typescript
import { $ } from '@xec-sh/core';

const value = 'text; with $(shell syntax)';
const result = await $`printf '%s\n' ${value}`;
console.log(result.stdout);
```

호출되는 프로그램이 지원하는 경우 명시적인 `--` 구분자를 사용하세요. 이스케이프는 값이 셸 소스로 해석되는 것을 막아주지만, 프로그램이 `--delete`와 같은 인자를 옵션으로 취급하는 것까지 막을 수는 없습니다.

## 자동 이스케이프 {#automatic-escaping}

따옴표 처리는 대상 셸을 따릅니다. POSIX 작은따옴표 단어, PowerShell 리터럴 문자열 또는 지원되는 `cmd.exe` 인코딩을 사용합니다. 셸은 인자 자체에서 추론되는 것이 아니라 엔진이나 대상 설정을 통해 선택됩니다.

**릴리스 경계:** 주변 따옴표 처리와 아래의 실패 시 차단(fail-closed) 규칙은 **Xec 0.13.0**의 수정 사항이며, 배포된 0.12.0에는 포함되어 있지 않습니다. 0.12.0에서는 스칼라 치환을 리터럴 따옴표 밖에 배치하고, 정확한 임의의 데이터가 필요한 경우 명시적인 `shell: false` 인자 배열을 사용하세요.

Xec 0.13.0에서는 일반적인 POSIX 및 PowerShell 따옴표로 묶인 스칼라 값도 지원됩니다. 단순히 인자를 이스케이프할 목적으로 따옴표를 추가하지 마세요. Xec가 이미 이를 처리합니다.

```typescript
import { $ } from '@xec-sh/core';

const name = 'Engineer';
await $`printf '%s\n' ${name}`;
```

복잡한 셸 확장, here-document, ANSI-C 따옴표 리터럴, 그리고 이스케이프 뒤나 주석 내부에서의 보간은 템플릿에 값이 포함된 경우 거부됩니다. 따옴표로 묶인 배열은 하나의 따옴표 단어가 여러 인자를 나타낼 수 없으므로 거부됩니다. 작업을 별도로 해석하거나 명시적인 인자 배열이 있는 스크립트를 사용하세요. 신뢰할 수 없는 입력에 대해 `.raw`로 거부를 우회하지 마세요.

`cmd.exe`의 퍼센트 확장, 지연 확장 및 줄 바꿈은 여러 호출 모드에 걸쳐 캐럿(`^`) 따옴표 처리만으로 안정적으로 무력화할 수 없습니다. 보안이 강화된 `main`은 이러한 보간 값과 리터럴 cmd 따옴표 내부의 보간을 거부합니다. 직접 argv 실행이 적절한 경로입니다. NUL 바이트는 운영체제 인자 문자열에 포함될 수 없으므로 거부됩니다.

## 셸 없이 직접 인자 전달하기 {#direct-arguments-without-a-shell}

실행 파일과 인자 배열이 있는 경우 공개 명령 객체를 사용하세요:

```typescript
import { $ } from '@xec-sh/core';

const values = ['a b', '%PATH%', '$(not executed)', 'line1\nline2'];
const result = await $.execute({
  command: process.execPath,
  args: ['-e', 'console.log(JSON.stringify(process.argv.slice(1)))', '--', ...values],
  shell: false,
});
console.log(result.stdout);
```

이 방식은 셸 파서 없이 인자 경계를 유지합니다. 호출된 프로그램은 여전히 자체 옵션과 입력을 해석하므로 해당 의미론은 별도로 검증하세요. 원격 어댑터는 전송을 위해 argv를 인코딩해야 할 수 있으므로, 모든 원격 프로토콜이 네이티브 argv를 제공한다고 가정하지 말고 해당 대상 계약을 확인하세요.

## 데이터 타입 및 처리 방식 {#data-types-and-their-handling}

| 값 | 표현 방식 |
| --- | --- |
| 문자열 | 이스케이프된 단일 인자 |
| 숫자 또는 불리언 | 해당 텍스트 값 |
| 배열 | 분리된 이스케이프 인자; 빈 배열은 아무것도 추가하지 않음 |
| 일반 객체 | 단일 인자로서의 JSON 텍스트 |
| `null` 또는 `undefined` | 위치를 유지하는 빈 인자 하나 |
| Promise/thenable | 렌더링 전에 await 처리 |
| 실행 결과 | 앞뒤 공백이 제거된 텍스트 출력 |

함수의 반환값을 사용하려면 함수를 호출하세요. 함수 참조를 보간해도 함수가 호출되지 않습니다. 직렬화할 수 없는 객체를 명령 입력으로 전달하지 마세요. 순환 참조 객체는 문자열 표현으로 폴백될 수 있으며, 이는 유용한 데이터 계약이 아닙니다.

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
await $`wc -c -- ${files}`;

const flags = process.env['VERBOSE'] === '1' ? ['--verbose'] : [];
await $`git status ${flags}`;
```

플래그를 생략하려고 `undefined`를 사용하지 마세요. 빈 인자 하나가 추가됩니다. 실제로 필요한 인자들의 배열을 구성하세요.

## Promise와 비동기 값 {#promises-and-async-values}

반환된 명령 결과는 다음 작업에서도 데이터로 유지됩니다:

```typescript
import { $ } from '@xec-sh/core';

const revision = await $`git rev-parse --short HEAD`.text();
await $`printf 'Revision: %s\n' ${revision}`;
```

Promise 값은 명령이 시작되기 전에 await 처리됩니다. 입력 Promise를 생성하는 행위 자체가 작업을 시작할 수 있으므로, 템플릿의 지연 실행(laziness)이 입력을 구성하는 데 사용된 모든 코드의 부작용 없는 미리보기를 의미하지는 않습니다.

## Raw 모드 - 이스케이프 없이 실행 {#raw-mode---without-escaping}

`$.exec(command)`는 신뢰할 수 있는 완전한 명령 문자열을 받습니다. `$.raw`는 값을 있는 그대로 삽입하는 태그된 템플릿입니다. 둘 다 의도적으로 입력에 셸 프로그램 권한을 부여합니다.

```typescript
import { $ } from '@xec-sh/core';

// Static program source owned by this script.
const command = 'git status --short';
const result = await $.exec(command);
console.log(result.stdout);
```

사용자 매개변수, API 응답, 비밀 또는 명령 표준 출력으로 이러한 문자열을 구성하지 마세요. 로컬 설정 파일 역시 단순히 디스크에 있다는 이유만으로 자동으로 신뢰할 수 있는 것은 아닙니다. 보안이 강화된 `main`의 YAML 작업 명령은 동일한 Core 리터럴/데이터 경계를 사용하며, 해석된 모든 값을 `.raw` 소스로 바꾸지 않습니다.

## 환경 변수 다루기 {#working-with-environment}

명령 API를 통해 명시적으로 환경 변수를 전달하세요:

```typescript
import { $ } from '@xec-sh/core';

const result = await $`node --version`.env({ NODE_ENV: 'test' });
console.log(result.stdout);
```

자격 증명에는 대상의 환경 변수/표준 입력 계약을 사용하고, 진단 마스킹을 위해 비밀을 등록하세요. 이스케이프는 마스킹이 아닙니다. 인자에 비밀을 넣으면 셸이 이를 코드로 실행할 수 없더라도 프로세스 메타데이터를 통해 노출될 수 있습니다.

## 템플릿 리터럴에서의 오류 처리 {#error-handling-in-template-literals}

명령은 기본적으로 실패 시 거부(reject)됩니다. `.nothrow()`를 사용하면 완료된 명령 결과를 검사할 수 있으며, `ok`나 `exitCode`를 확인하세요. 이 메서드가 전송 손실이나 확인되지 않은 취소를 성공으로 바꾸지는 않습니다.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git diff --quiet`.nothrow();
if (result.exitCode === 1) console.log('Working tree has changes');
else if (!result.ok) throw new Error(`git diff failed: ${result.exitCode}`);
```

완료 여부가 중요한 명령은 반드시 await하세요. 응답 손실(lost acknowledgement)은 원격 작업이 아무것도 하지 않았다는 증거가 아니며, 명령을 재실행하려면 작업별 판단이 필요합니다.

## 템플릿 리터럴 디버깅 {#debugging-template-literals}

상세(verbose) 모드와 `command:start` 이벤트는 실행 과정을 설명합니다. 이들은 드라이런(dry-run) API가 아닙니다. `ProcessPromise.toString()`은 해석된 명령 계획을 노출하지 않습니다. 검토 가능한 자동화를 위해서는 순수한 입력/계획 검증을 실행과 분리하고, 미리보기 경로에서 부작용을 일으키는 공급자를 제외하세요.

## 참고 항목 {#see-also}

- [로컬 셸 설정](../../targets/local/shell-config.md)
- [이식 가능한 스크립트](../../introduction/portable-scripts.md)
- [작업 값 및 미리보기 계약](../../configuration/tasks/overview.md)
- [실행 오류](./features/error-handling.md)
