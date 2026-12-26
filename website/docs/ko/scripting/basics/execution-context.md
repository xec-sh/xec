---
title: "스크립트 실행 컨텍스트"
description: "명령이 실행되는 위치를 선택하고, 스크립트 인수를 읽으며, 로컬 효과와 원격 효과를 명시적으로 구분합니다."
slug: "/ko/docs/scripting/basics/execution-context"
locale: "ko"
canonicalId: "scripting/basics/execution-context"
canonicalSha256: "aa7257aba154e9da"
---

# 스크립트 실행 컨텍스트 {#script-execution-context}

스크립트는 로컬 Xec 프로세스에서 실행됩니다. 스크립트 안의 명령은 로컬에서 실행될 수도 있고, CLI가 선택한 SSH 호스트, Docker 컨테이너 또는 Kubernetes 파드에서 실행될 수도 있습니다. 이 구분은 중요합니다. 로컬 파일을 읽는 것과 서버에서 명령을 실행하는 것은 서로 다른 효과이기 때문입니다.

## `$target`과 `$` 이해하기 {#understanding-target-and-}

| 엔진 | 명령이 실행되는 위치 |
| --- | --- |
| `$` | Xec를 실행 중인 로컬 머신 |
| `$target` | `xec run`, `xec on` 또는 `xec in`이 선택한 대상 |

`xec run inspect.ts`, `xec inspect.ts` 및 `xec -e`는 두 엔진을 모두 로컬 머신에 바인딩합니다. `xec on hosts.staging inspect.ts`는 `$target`을 설정된 SSH 호스트에 바인딩하고, `$`는 로컬로 유지합니다. 원격 대상을 선택하더라도 스크립트 자체의 실행 위치가 이동하지는 않습니다.

```typescript
// inspect.ts — Node must be installed on the selected target.
const local = await $`${process.execPath} --version`;
const selected = await $target`node --version`;
console.log({ local: local.stdout.trim(), target: selected.stdout.trim() });
```

실패한 원격 명령이 `$`로 폴백(fallback)되어서는 안 됩니다. 그렇게 하면 작업을 수행하는 머신이 바뀌어 버리기 때문입니다. 실패를 직접 처리하거나 워크플로를 중단하세요.

## 전역 컨텍스트 변수 {#global-context-variables}

Xec는 스크립트를 로드할 때 다음 값을 제공합니다.

| 전역 변수 | 의미 |
| --- | --- |
| `$` | 로컬에서 호출 가능한 실행 엔진 |
| `$target` | 선택한 대상에 바인딩된 호출 가능한 실행 엔진 |
| `$targetInfo` | 대상 식별 정보 및 설정 |
| `args` | 실행 파일과 스크립트 경로를 제외한 스크립트 전달 인수 |
| `argv` | 인터프리터, 스크립트 경로, 그리고 스크립트 인수 |
| `__filename`, `__dirname` | 스크립트의 로컬 파일 경로와 디렉터리 |

이러한 전역 변수는 Xec 러너에 속합니다. 일반 `node inspect.ts`에서는 제공되지 않습니다. 두 환경 모두에서 동작해야 하는 라이브러리는 주변 전역 변수에 의존하지 말고 엔진을 인수로 받아야 합니다.

### 대상 정보 {#target-information}

`$targetInfo.type`은 `local`, `ssh`, `docker` 또는 `kubernetes` 중 하나입니다. `name`은 선택된 대상을 식별하며, `host`, `container`, `pod` 및 `namespace`는 해당 대상 유형에 따른 선택적 메타데이터입니다.

```typescript
import type { TargetInfo } from '@xec-sh/loader';

const target: TargetInfo = $targetInfo;
console.log(`Inspecting ${target.type}: ${target.name}`);
if (target.type === 'ssh') console.log(target.host);
```

이 식별 정보를 사용해 스크립트의 사전 조건을 검증하세요. 전체 `config` 객체는 로그로 남기지 마세요. 인증 설정이 포함되어 있을 수 있습니다.

## 유틸리티 함수 {#utility-functions}

러너는 `fs`, `path`, `os`, `glob`, `which`, `sleep`, `retry`, `within`, `parseArgs`, `yaml`, `csv` 등 `@xec-sh/ops`의 유틸리티도 제공합니다. 터미널 헬퍼로는 `log`, `echo`, `prism`, `kit`, `spinner`가 포함됩니다.

```typescript
const files = await glob('src/**/*.ts');
console.log(`${files.length} local source files`);
```

`$target`이 원격인 경우에도 파일시스템 유틸리티는 로컬 머신에서 동작합니다. `glob`은 모든 플랫폼에서 `/` 구분자를 사용해 작업 디렉터리 기준의 상대 경로를 반환하며, `{ absolute: true }`를 지정하면 네이티브 절대 경로를 반환합니다. `*`는 단일 디렉터리 내에서 일치하고 `**`는 여러 디렉터리를 가로지를 수 있습니다. 전체 전역 선언 및 에디터 설정은 [TypeScript 설정](./typescript-setup.md#type-definitions-for-global-context)을 참고하세요.

## 다중 대상 작업 {#working-with-multiple-targets}

선언된 대상을 상대로 동일한 스크립트를 실행합니다.

```bash
xec run inspect.ts
xec on hosts.staging inspect.ts
xec in containers.app inspect.ts
xec in pods.app inspect.ts
```

스크립트 내부에서는 해당 선택 대상을 위한 명령에 `$target`을 사용하세요. 스크립트가 특정 대상 유형 하나만 지원한다면 변경을 가하기 전에 호환되지 않는 선택을 거부하세요.

```typescript
if ($targetInfo.type !== 'ssh') {
  throw new Error('Select an SSH target with xec on hosts.<name> inspect.ts');
}
const version = await $target`node --version`;
console.log(version.stdout.trim());
```

하나의 워크플로에서 서로 독립적으로 설정된 여러 대상을 다루려면 [Core 어댑터](../../core/execution-engine/adapters/concept.md) 또는 [파이프라인](../../ops/pipeline.md)을 사용하세요. 대상을 재구성하기 위해 다른 CLI 프로세스를 호출하는 대신 해당 어댑터나 파이프라인의 연결 및 취소 계약을 재사용하세요.

## 매개변수 파싱 {#parameter-parsing}

스크립트는 원시 `args`를 받습니다. 함께 제공되는 `parseArgs`는 간단한 플래그, `--key=value` 쌍 및 위치 인수를 처리합니다.

```typescript
// xec inspect.ts --label=staging --verbose
const options = parseArgs(args);
console.log(options.label);   // 'staging'
console.log(options.verbose); // true
console.log(options._);       // positional arguments
```

값은 문자열 또는 불리언으로 유지됩니다. 부수 효과를 일으키기 전에 필수 값을 검증하세요. 워크플로에 타입이 지정된 옵션, 도움말 텍스트 또는 자동 완성이 필요하다면 또 다른 인수 파서를 만드는 대신 Xec의 명령 스키마를 사용해 [프로젝트 명령](../../commands/custom/creating-commands.md)을 정의하세요.

`--watch` 및 `--dry-run` 같은 CLI 소유 플래그는 러너가 소비합니다. 이를 스크립트로 전달하려면 `--` 뒤에 배치하세요(`xec run inspect.ts -- --dry-run`). 해당 인수를 받는 스크립트는 자체 드라이런(dry-run) 동작을 구현해야 합니다.

## 컨텍스트 격리 {#context-isolation}

각 CLI 호출은 자체 프로세스를 가집니다. Xec는 스크립트가 종료되면 주입했던 전역 변수를 복원합니다. 단, 스크립트를 샌드박스 처리하거나 `globalThis`에 할당된 임의의 값을 추적하지는 않습니다.

감시 모드(watch mode)는 동일한 프로세스에서 코드를 다시 실행합니다. 모듈 범위의 헬퍼와 명시적인 정리를 통해 실행 간 상태, 타이머 또는 리소스가 누수되지 않도록 하세요. 신뢰할 수 있는 스크립트와 임포트만 실행하세요.

## REPL 컨텍스트 {#repl-context}

`xec run --repl`로 대화형 러너를 시작하세요. 동일한 로컬 엔진과 유틸리티 전역 변수를 제공합니다. `.help`, `.clear`와 같은 Node REPL 명령은 JavaScript 함수가 아니라 점 명령(dot-command)입니다.

```text
> await $`node --version`
> .help
> .clear
```

## 커스텀 컨텍스트 확장 {#custom-context-extension}

전역 변수를 수정하기보다는 명시적인 엔진 인수를 받는 일반 함수를 우선 사용하세요. 전역 상태를 바꾸지 않고도 임포트, 테스트 및 로컬/원격 실행이 가능합니다.

```typescript
import type { CallableExecutionEngine } from '@xec-sh/core';

async function nodeVersion(engine: CallableExecutionEngine): Promise<string> {
  const result = await engine`node --version`;
  return result.stdout.trim();
}

console.log(await nodeVersion($target));
```

## 환경 변수 {#environment-variables}

로컬 명령은 로컬 프로세스 환경을 상속합니다. 원격 명령의 환경은 `.env()`로 명시적으로 선언하세요. 대상 머신에 로컬 변수나 도구가 있을 것이라고 가정하지 마세요.

```typescript
const version = await $target`node --version`.env({ NODE_ENV: 'production' });
console.log(version.stdout.trim());
```

Xec는 설정 파일을 선택하기 위해 `XEC_CONFIG`를, 프로필을 선택하기 위해 `XEC_PROFILE`을, 디버그 출력을 위해 `XEC_DEBUG`를 읽습니다. 설정 재정의는 `XEC_VARS_APP_NAME`과 같이 지원되는 데이터 경로로 제한되며, 환경 변수로 태스크 명령을 대체할 수는 없습니다. 정확한 설정 계약은 [환경 변수](../../configuration/variables/environment.md)를 참고하세요. 시크릿은 의도된 환경 변수 또는 시크릿 프로바이더를 통해 전달하고, 명령 문자열과 로그에는 시크릿 값을 포함하지 마세요.

## 모범 사례 {#best-practices}

- 변경을 가하기 전에 대상과 인수를 검증하세요.
- 로컬 준비 작업은 `$`로, 선택된 대상 작업은 `$target`으로 유지하세요.
- 데이터에는 태그된 템플릿 보간을 사용하고, 셸이 필요 없는 경우 `args` 및 `shell: false`와 함께 `exec`를 사용하세요.
- 실패와 취소를 보존하세요. `.nothrow()`를 사용하면 완료된 명령의 종료 코드를 검사할 수 있지만, 연결이 유실된 원격 작업에 효과가 없었음을 증명하지는 못합니다.
- 직접 생성한 리소스의 소유권을 관리하고 `finally`에서 정리를 `await`하세요.

## 전체 예제 {#complete-example}

이 읽기 전용 검사는 선택된 대상에 Node가 설치되어 있어야 합니다. 대상 실행에 실패하면 스크립트를 종료하며, 절대 로컬에서 재시도하지 않습니다.

```typescript
// inspect.ts
if (typeof $target === 'undefined' || typeof $targetInfo === 'undefined') {
  throw new Error('Run with xec run, xec on, or xec in');
}
const options = parseArgs(args);
const label = typeof options.label === 'string' ? options.label : $targetInfo.name;
const result = await $target`node --version`;
console.log(`${label}: ${result.stdout.trim()}`);
```

```bash
xec on hosts.staging inspect.ts --label=staging
```

## 관련 가이드 {#related-guides}

- [이식 가능한 스크립트](../../introduction/portable-scripts.md)
- [TypeScript 설정](./typescript-setup.md)
- [프로젝트 명령](../../commands/custom/creating-commands.md)
- [오류 처리](../../core/execution-engine/features/error-handling.md)
