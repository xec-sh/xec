---
title: "new 명령어"
description: "실행 가능한 프로젝트, 스크립트, 명령어, 작업 및 프로필 스타터 생성"
slug: "/ko/docs/commands/built-in/new"
locale: "ko"
canonicalId: "commands/built-in/new"
canonicalSha256: "ef1ee28157377344"
---

# new 명령어 {#new}

`new`는 사용자가 직접 소유하고 검토할 수 있는 작은 시작 템플릿을 생성합니다. 애플리케이션을 배포하거나 확장 런타임을 등록하지는 않습니다.

:::note Xec 0.13.0 스캐폴딩
예시는 Xec 0.13.10을 기준으로 합니다. 버전 0.12.0에는 이전 버전의 프로젝트, 작업 및 프로필 템플릿, 동작하지 않는 확장 기능 생성기, 그리고 명시된 동작을 구현하지 않는 옵션들이 포함되어 있습니다. 현재 소스에서는 이러한 스타터를 수정하고 지원되지 않는 미리보기를 거부하며, `--from`과 동작하지 않던 `new --profile` 옵션을 제거했습니다. 0.12.0에서는 검토된 명시적 설정을 사용하세요.
:::

## 개요 {#synopsis}

```bash
pnpm exec xec new [type] [name] [options]
pnpm exec xec n [type] [name] [options]
pnpm exec xec init [type] [name] [options]
```

## 인자 {#arguments}

지원되는 타입은 `project`, `script`, `command`, `task`, `profile`입니다. 대화형 터미널에서는 선택 항목을 생략하면 프롬프트로 입력을 받습니다. 파이프나 CI 환경에서는 타입과 이름을 명시적으로 제공하세요. `new project`는 현재 디렉터리를 초기화할 수 있습니다.

## 옵션 {#options}

| 옵션 | 적용 범위 |
| --- | --- |
| `-d, --desc <text>` | 아티팩트 설명 |
| `-f, --force` | 지정한 기존 아티팩트를 명시적으로 교체 |
| `-m, --minimal` | 샘플 스크립트와 문서 없이 프로젝트 생성 |
| `--skip-git` | 프로젝트용 Git 초기화 건너뛰기 |
| `--advanced` | 확장 스크립트/명령어 또는 다단계 작업/로컬 대상 프로필 생성 |
| `--js` | 스크립트/명령어를 TypeScript 대신 JavaScript로 생성 |
| `-c, --config <path>` | `new task` 또는 `new profile`이 편집할 명시적 파일 경로 |

템플릿 다운로드나 프로필 활성화 작업은 존재하지 않습니다. 현재 소스는 어떠한 파일도 작성하기 전에 `--dry-run`과 비텍스트 `--output`을 거부합니다. 범용 스캐폴딩의 충실한 미리보기나 구조화된 영수증을 생성할 수 없기 때문입니다. 채택하기 전에 스타터를 확인하려면 격리된 디렉터리에서 생성해 보세요.

## 프로젝트 초기화 {#project-creation}

`pnpm add`를 실행하기 전에 생성된 프로젝트에서 [pnpm 12 레지스트리](../../introduction/installation.md#project-installation)를 구성하세요.

```bash
pnpm exec xec new project automation --skip-git --desc 'Project operations'
cd automation
pnpm add -D -E @xec-sh/cli@0.13.10
pnpm exec xec run check
```

기존 Node 프로젝트에서는 현재 프로젝트 디렉터리와 그 메타데이터를 사용합니다. 감지된 디렉터리를 확인하세요. 이미 `package.json`이 있는 경우 이름을 전달하더라도 중첩 프로젝트를 강제로 생성하지는 않습니다. `--force`는 해당 프로젝트의 Xec 설정 교체를 허용합니다.

표준 스캐폴드에는 실행 가능한 `hello` 작업과 Node를 검사한 뒤 `hello`를 호출하는 `check` 시퀀스가 포함됩니다. 최소 모드(`--minimal`)는 작은 설정 파일만 유지합니다. 이 명령은 의존성을 대신 설치하지 않습니다.

:::filetree{title="표준 프로젝트"}
- `.xec/`
  - `config.yaml` — 실행 가능한 작업 정의
  - `.gitignore` — 생성된 로컬 아티팩트 제외 규칙
  - `scripts/`
    - `example.ts` — 로컬 스크립트 예시
  - `commands/` — 네이티브 프로젝트 명령어
- `package.json` — 새 프로젝트 메타데이터 및 명령어 타입
- `README.md` — 사용 안내(기존 README 내용은 보존됨)
:::

### Git 초기화 {#git-integration}

대화형 터미널에서는 `--skip-git`을 지정하지 않는 한 Git 초기화를 제안합니다. 비대화형 스캐폴딩에서는 Git을 초기화하지 않습니다. 현재 소스는 확인 후 `git init`만 실행하며, 작업 트리를 스테이징하거나 커밋을 생성하지는 않습니다. 생성된 내용을 직접 검토한 후 커밋하세요.

## 스크립트 {#script-creation}

```bash
pnpm exec xec new script inspect-runtime --desc 'Inspect the local runtime'
pnpm exec xec run .xec/scripts/inspect-runtime.ts
pnpm exec xec new script inspect-target --advanced --js
pnpm exec xec run .xec/scripts/inspect-target.js -- --dry-run
```

### 스크립트 파일 {#file-permissions}

스크립트는 `.xec/scripts/` 아래에 작성되며 실행 권한이 부여됩니다. 기본 스타터는 로컬 관측 작업을 수행합니다. 고급(`--advanced`) 스타터는 자체 `--env`, `--dry-run`, `--verbose` 인자를 파싱합니다. `development`는 로컬을 선택하며, `staging`/`production`은 해당 구성의 SSH 대상을 요구하고 절대로 로컬 실행으로 폴백하지 않습니다. 재시도는 멱등적인 런타임 확인 단계에만 적용됩니다.

현재 소스에서 해당 스크립트의 미리보기는 설정 명령 평가를 허용하지 않으며 런타임 확인도 실행하지 않습니다. 여전히 부수 효과나 추가 재시도 동작을 넣기 전에 직접 검토해야 하는 일반 프로그램입니다.

## 네이티브 명령어 {#command-creation}

```bash
pnpm exec xec new command inspect-app
pnpm exec xec inspect-app --help
pnpm exec xec new command inventory --advanced --js
pnpm exec xec inventory list
```

명령어는 `.xec/commands/` 아래에 작성되며 Commander를 통해 등록됩니다. 고급 예시는 하위 명령어와 명시적 확인 절차를 보여줍니다. 포함된 샘플 생성/삭제 동작은 데모용이며 인벤토리를 영구 저장하지 않습니다. 명령을 애플리케이션 API로 제공하기 전에 실제 소유 작업으로 교체하세요.

확장 매니페스트, 비공개 CLI 기본 클래스 또는 별도의 포워딩 파서는 필요하지 않습니다. [네이티브 명령어 개발](../custom/creating-commands.md)을 참고하세요.

## 작업 및 프로필 {#task-creation}

```bash
pnpm exec xec new task inspect --advanced --desc 'Check runtime and print a message'
pnpm exec xec run inspect --message 'Reviewed input'
pnpm exec xec new profile staging --advanced
XEC_PROFILE=staging pnpm exec xec run inspect
```

작업(task)과 프로필(profile)은 프로젝트 파일 또는 `--config`로 명시적으로 선택한 파일에 추가됩니다. 기존에 같은 이름의 항목이 있다면 교체하기 위해 `--force`가 필요합니다. 생성된 설정은 저장 전에 검증되며, 설명에 문장 부호나 줄바꿈이 포함되어도 리터럴 YAML 데이터로 유지됩니다.

고급 작업에는 선언된 문자열 매개변수, 작업 환경 변수 매핑, 두 개의 로컬 명령 단계가 포함됩니다. 스케줄링, 이벤트 훅, 자동 배포 또는 롤백을 임의로 만들어내지 않습니다.

### 프로필 {#profile-creation}

고급 프로필은 로컬 대상 `NODE_ENV`를 추가하며, 존재하지 않는 기본 프로필이나 원격 서버를 참조하지 않습니다. 마지막 예시는 POSIX 환경 변수 할당 구문을 사용합니다.

## 지원되지 않는 확장 기능 {#extension-creation}

Xec에는 확장 로더가 없으므로 `new extension`은 이제 파일을 생성하기 전에 실패합니다. 기존 `extensions` 설정 키 역시 프로바이더 초기화나 명령 치환 전에 거부됩니다. 대신 네이티브 명령어, 명시적 작업 또는 일반 임포트 패키지를 사용하세요.

## 유효성 검사 및 실패 처리 {#validation}

이름에는 경로 구분자를 포함할 수 없습니다. 프로젝트 이름에는 문자, 숫자, 하이픈, 밑줄을 사용할 수 있으며, 스크립트 이름은 여기에 점(`.`)을 추가로 허용하고, 명령어/작업/프로필 이름은 콜론(`:`)을 추가로 허용합니다. 현재 디렉터리 초기화는 명시적인 프로젝트 초기화 사례일 뿐 임의의 경로 탈출을 허용하는 것이 아닙니다.

### 실패 처리 {#error-handling}

비대화형 프로세스에서는 어떠한 프롬프트도 승인된 것으로 간주하지 않습니다. 잘못된 입력, 지원되지 않는 기능 및 거부된 덮어쓰기는 실패 상태를 반환합니다. [공유 종료 코드 계약](../cli-reference.md#exit-codes)을 참고하세요. 아티팩트별 특정 숫자 코드는 보장되지 않습니다.

## 참고 문서 {#see-also}

- [Run](./run.md)
- [설정 편집](./config.md)
- [네이티브 명령어 개발](../custom/creating-commands.md)
- [설치](../../introduction/installation.md)
