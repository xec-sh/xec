---
title: "run"
description: "프로젝트 작업, 로컬 JavaScript/TypeScript 프로그램 또는 대화형 평가 실행"
slug: "/ko/docs/commands/built-in/run"
locale: "ko"
canonicalId: "commands/built-in/run"
canonicalSha256: "de555a7a4f405345"
source_files:
  - apps/xec/src/commands/run.ts
  - apps/xec/src/utils/task-params.ts
  - packages/ops/src/config/task-manager.ts
  - packages/ops/src/config/task-executor.ts
  - packages/ops/src/adapters/loader-adapter.ts
---

# run {#run}

`xec run`은 지정된 작업을 선택하거나 로컬 JavaScript/TypeScript 파일을 로드합니다.
작업에 자체 옵션, 도움말 및 재사용 가능한 CLI 인터페이스가 필요한 경우에는
[프로젝트 명령](../custom/creating-commands.md)을 사용하세요.

## 개요 {#synopsis}

```bash
xec run [fileOrTask] [args...] [options]
xec r [fileOrTask] [args...] [options]
xec run -e 'console.log("hello")'
xec run --repl
```

현재 프로젝트에 고정된 CLI를 사용하려면 `pnpm exec xec`를 사용하세요. `run`은
Xec를 시작한 런타임에서 실행되며, 명령별 런타임 플래그를 통해 Node, Bun 또는 Deno를
별도로 선택하지 않습니다.

## 파일 또는 작업 선택 {#choosing-a-file-or-task}

`.`, `/` 또는 `\`가 포함된 이름은 파일 경로로 처리됩니다. 그렇지 않으면 Xec는
구성된 작업을 먼저 찾은 다음 확장자가 없는 기존 파일을 찾습니다. 파일을
명시적으로 선택하려면 `./script`를 사용하세요. JavaScript 및 TypeScript 파일은
스크립트 로더를 거치며, 이는 범용 shebang 실행기나 임의 바이너리 실행기가 아닙니다.

```bash
pnpm exec xec run .xec/scripts/report.ts
pnpm exec xec run check
```

작업 구성의 `script:` 필드 역시 인라인 소스 코드가 아닌 파일 경로입니다.

## 옵션 {#options}

| 옵션 | 동작 |
| --- | --- |
| `-e, --eval <code>` | Xec의 스크립트 컨텍스트로 로컬 JavaScript 평가 |
| `--typescript` | 인라인 평가/REPL에서 TypeScript 변환 활성화(`.ts` 파일은 로더가 처리) |
| `--repl` | 대화형 평가기 시작 |
| `--watch` | 스크립트 파일을 감시하고 변경 시 새 프로세스에서 재실행 |
| `-p, --param <key=value>` | 이름 지정 작업 매개변수(여러 매개변수는 반복 사용) |
| `-c, --config <path>` | 프로젝트 파일 검색 대신 명시적 작업 구성 파일 선택 |
| `--dry-run` | 강화된 `main`: 프로그램이나 실행 가능한 구성 값을 로드/평가하지 않고 미리 보기 |
| `--verbose`, `--quiet` | 명령 진단 출력 제어 |

감시 모드는 지정된 작업이나 `--eval`이 아니라 파일 실행에 적용됩니다. 이 모드는
프로그램을 다시 실행할 뿐이며 애플리케이션 소유권, 상태 확인 또는 롤백을 제공하지 않습니다.
이러한 보장이 중요할 때는 해당 애플리케이션의 런타임 소유자를 사용하세요.

일반 출력 형식 플래그는 임의의 스크립트 `console.log` 출력을 구조화된 JSON으로
변환하지 않습니다. 자동화를 목적으로 하는 프로그램은 자체적으로 안정적인 기계 판독 가능
결과를 내보내고 실패 시 0이 아닌 종료 코드나 throw된 오류를 사용해야 합니다.

## 스크립트 인수 {#script-arguments}

```bash
pnpm exec xec run .xec/scripts/report.ts -- --format json --limit 20
```

`--` 구분 기호는 스크립트 전용 플래그가 Xec에 의해 소비되지 않도록 합니다.
스크립트는 나머지 문자열을 `args`와 스크립트 컨텍스트를 통해 받으며,
Xec는 애플리케이션 인수 스키마를 추론하지 않습니다.

```typescript
// .xec/scripts/report.ts — run through xec, which supplies args.
console.log(JSON.stringify({ arguments: args }));
```

스크립트는 SSH/컨테이너/파드 명령 대상을 선택하더라도 로컬에서 실행됩니다.
해당 대상을 통해 호출된 명령만 원격 대상에서 실행됩니다. 임의의 파일 시스템 및
HTTP 작업은 로컬 JavaScript 프로세스에 남아 있습니다.

## 작업 매개변수 {#task-parameters}

```bash
pnpm exec xec run report --format json --limit 20
pnpm exec xec run report -p format=json -p limit=20
pnpm exec xec run report -p 'tags=["api","worker"]'
```

값은 불리언, 숫자 및 유효한 JSON을 인식합니다. 셸 따옴표 규칙이 여전히 적용되므로
JSON 문자열은 셸로 감싼 인수 내부에 큰따옴표가 필요합니다. 점이 포함된 이름은
중첩 객체를 생성하지 않고 리터럴 키로 유지됩니다. 명시적인 `-p` 쌍은 후행 작업
토큰에서 파싱된 매개변수보다 우선합니다. 이름이 지정되지 않은 작업 인수는 거부됩니다.

작업의 매개변수 정의는 필수 값, 기본값, 타입 및 범위를 제어합니다. 전달된
매개변수는 그 내용을 셸 소스로 취급해도 된다는 허가가 아닙니다.
[작업 매개변수](../../configuration/tasks/simple-tasks.md#parameters)를 참조하세요.

## 미리 보기 및 릴리스 경계 {#preview-and-release-boundary}

배포된 **0.12.0** 버전은 스크립트/eval 실행에 대해 dry-run을 준수하지 않으며
안전하지 않은 원시 YAML 명령 보간 문제가 있습니다. 해당 릴리스의 dry-run을
무영향(no-effect) 보장으로 사용하거나 신뢰할 수 없는 입력을 해당 YAML 명령에 전달하지 마세요.

**Xec 0.13.0**에서는 `--dry-run`이 스크립트를 로드하거나, 인라인 코드를 평가하거나,
REPL을 시작하거나, 작업 대상을 해석하거나, 조건을 실행하거나, 시크릿 공급자를 초기화하지 않습니다.
구성에 `${cmd:...}` 또는 시크릿 공급자 값이 필요한 경우, 이전에 신뢰했던 구성이라도
미리 보기는 명시적인 알 수 없는 값 사유와 함께 실패합니다.
작업 미리 보기는 값이 평가되지 않은 상태로 작성된 작업을 보여줍니다. 이는 실행 영수증,
대상 준비 상태 확인 또는 시뮬레이션된 롤백이 아닙니다.

```bash
pnpm exec xec run check --dry-run
pnpm exec xec run .xec/scripts/report.ts --dry-run
```

새로운 동작에 의존하기 전에 해당 수정 사항이 포함된 릴리스가 설치되어 있는지 확인하세요.

## 오류 및 결과 {#errors-and-results}

실패한 작업은 CLI를 실패시킵니다. 완료된 명령의 0이 아닌 종료 코드는 보존됩니다.
취소 또는 응답 손실(lost acknowledgement)은 알 수 없는 결과를 남길 수 있으므로,
부수 효과를 다시 시도하기 전에 기본 작업을 검사하세요.

라이브러리 호출자는 `TaskManager.run()`을 사용하고 `TaskResult.success`를 확인합니다.
작업 실패는 Promise가 거부되는 대신 결과 객체로 반환될 수 있습니다. 실패를 포착하고
정상적으로 종료하는 스크립트는 호출자에게 성공을 선언한 것입니다.

`run`은 `RunCommand`, `TaskManager`, `TaskExecutor` 및 공유 `ScriptLoader` 어댑터로
구현됩니다. 구성과 작업은 `@xec-sh/ops`에 있으며, 별도의 `ScriptRunner`나 CLI 전용
중복 구성 엔진은 존재하지 않습니다.

## 참고 항목 {#see-also}

- [작업](../../configuration/tasks/overview.md)
- [CLI, 스크립트 및 라이브러리 API](../../introduction/when-to-use.md)
- [프로젝트 명령](../custom/creating-commands.md)
- [명령 레퍼런스](../cli-reference.md)
