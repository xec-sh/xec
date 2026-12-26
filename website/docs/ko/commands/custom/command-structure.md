---
title: "명령 구조"
description: "내장 CLI 명령이 구성되고 디스패치되는 방식"
slug: "/ko/docs/commands/custom/command-structure"
locale: "ko"
canonicalId: "commands/custom/command-structure"
canonicalSha256: "3f78e4d86da98778"
source_files:
  - apps/xec/src/main.ts
  - apps/xec/src/utils/command-base.ts
  - apps/xec/src/utils/command-manifest.ts
  - apps/xec/src/utils/cli-command-manager.ts
---

# 명령 구조 {#command-structure}

CLI의 내장 명령이 어떻게 구성되어 있고 호출이 해당 명령에 어떻게 전달되는지 설명합니다. 이 문서는 내부 구현에 대한 안내이며, 직접 명령을 작성하는 데 필요한 내용은 아닙니다. 사용자 정의 명령 작성 방법은 [명령 생성](./creating-commands.md)을 참조하세요.

## 소스 구조 {#source-layout}

- `apps/xec/src/main.ts` — 프로그램 설정 및 호출 라우팅
- `apps/xec/src/utils/command-manifest.ts` — 내장 명령의 이름, 설명 및 별칭
- `apps/xec/src/utils/command-base.ts` — `BaseCommand`, `SubcommandBase`, 옵션 연결
- `apps/xec/src/commands/*.ts` — 내장 명령별 개별 모듈
- `apps/xec/src/utils/cli-command-manager.ts` — `.xec/commands/`에서 동적 명령 검색 및 로드

## 명령 매니페스트 {#the-command-manifest}

`xec --help`는 구현 자체가 아니라 각 명령의 이름과 한 줄 설명만 필요합니다. 매니페스트는 모든 구현과 그 종속성을 즉시(eagerly) 임포트하지 않고도 도움말에 필요한 메타데이터를 제공합니다. 명령의 모듈은 해당 명령이 실제로 호출될 때만 임포트됩니다.

```typescript
// apps/xec/src/utils/command-manifest.ts
export interface CommandManifestEntry {
  name: string;         // as typed
  description: string;  // as shown in `xec --help`
  aliases: string[];    // alternative names
  module: string;       // module under ./commands/ that registers it
}

export const COMMAND_MANIFEST: readonly CommandManifestEntry[] = [
  { name: 'config', description: 'Manage Xec configuration', aliases: ['conf', 'cfg'], module: 'config' },
  { name: 'copy',   description: 'Copy files between targets', aliases: ['cp'], module: 'copy' },
  // Other built-in commands are declared by the same manifest.
];
```

매니페스트와 실제 모듈 간의 불일치는 `apps/xec/test/command-manifest.test.ts`에서 감지합니다. 이 테스트는 모든 모듈을 로드하여 두 항목이 일치하지 않으면 실패합니다.

시작 시 `main.ts`의 `registerBuiltInCommands()`는 해석된 명령어(command word)가 가리키는 단 하나의 모듈만 임포트합니다(`findCommand()`가 이름과 별칭을 해석합니다 — 예를 들어 `xec cfg`는 `config` 모듈을 로드합니다). 다른 모든 명령은 매니페스트의 이름, 설명 및 별칭만 가진 스텁(stub)으로 등록됩니다. 루트 파서는 옵션 값과 명령어를 구분합니다. 예를 들어 `xec --cwd /x config get`은 `/x`가 아니라 `config`를 선택합니다. 설명만 등록된 스텁이 호출되면 해당 액션이 실제 네이티브 스키마를 등록하고 호출을 파싱합니다.

동적 명령도 동일한 방식으로 처리됩니다. 파일을 임포트하지 않고 소스 텍스트에서 이름, 설명 및 리터럴 `.alias()` 문자열만 읽어 오며, 모듈은 호출 시점에만 임포트됩니다. 이 때문에 파일이 실행되지 않고도 동적 명령의 설명과 별칭이 `--help`에 표시됩니다.

## BaseCommand {#basecommand}

모든 내장 명령은 `BaseCommand`(`apps/xec/src/utils/command-base.ts`)를 상속하는 클래스입니다. 생성자는 선언적 구성을 받으며, `create()`가 이를 Commander의 `Command`로 변환합니다.

```typescript
import type { Command } from 'commander';

export interface CommandConfig {
  name: string;
  description: string;
  aliases?: string[];
  arguments?: string;              // commander argument spec, e.g. '[fileOrTask]'
  options?: Array<{
    flags: string;
    description: string;
    defaultValue?: any;
  }>;
  examples?: Array<{ command: string; description: string }>;
  validateOptions?: (options: any) => void;
}

export abstract class BaseCommand {
  constructor(protected config: CommandConfig) { /* ... */ }
  abstract create(): Command; // Implemented by the internal CLI base class
  abstract execute(args: any[]): Promise<void>;
}
```

`create()`는 모든 명령에 세 가지 옵션(`-o, --output <format>` (`text|json|yaml|csv`), `-c, --config <path>`, `--dry-run`)과 함께 선언된 인자, 별칭 및 사용자 정의 옵션을 추가합니다. 짧은 옵션 `-v`와 `-q`는 루트에 속하며, 긴 옵션 `--verbose`와 `--quiet`도 명령에 등록됩니다. 플래그가 선언되어 있다고 해서 모든 명령이 모든 출력 형식이나 미리보기(preview)를 지원한다는 의미는 아닙니다. 해당 조합은 부수 효과가 발생하기 전에 소유 액션에서 검증합니다. 선언된 예제는 `--help` 출력 끝에 추가됩니다.

### argv에서 execute()까지 {#from-argv-to-execute}

`create()`가 설치하는 액션 핸들러는 Commander의 `(...positionals, options, command)` 호출 형태를 풀어서 명령 옵션을 루트 프로그램의 `verbose`/`quiet`와 병합하고, Commander 옵션 출처(provenance)를 유지하며, 선언된 경우 `validateOptions` 훅을 실행하고, 출력 포매터를 구성한 뒤 최종적으로 다음을 호출합니다.

`this.execute([...positionalArgs, this.options])`. 이는 독립 실행 스크립트가 아니라 내부 호출 형태입니다.

따라서 `execute()` 내부에서는 병합된 옵션 객체가 **마지막** 요소가 되고 위치 인자(positional)가 그 앞에 오며, 모든 명령이 이 패턴을 따릅니다.

```typescript
// A standalone illustration of the argument shape, not a public RunCommand class.
function readArguments(args: unknown[]) {
  const fileOrTask = args[0];
  const options = args[args.length - 1];
  return { fileOrTask, options };
}
```

`execute()`에서 발생한 모든 예외는 액션 핸들러가 포착하여 `@xec-sh/ops`의 `handleError()`로 전달하며, `handleError()`는 보강된 오류를 출력하고 `getExitCode()` 매핑에 따른 종료 코드로 종료합니다. 해당 표는 [CLI 레퍼런스](../cli-reference.md#exit-codes)에 있습니다.

### 등록 {#registration}

명령 모듈은 자신을 등록하는 함수를 기본 내보내기(default export)로 제공합니다.

내장 등록 함수는 명령 클래스를 생성하고 `cmd.create()`를 `program.addCommand(...)`에 전달합니다. 프로젝트 명령은 [명령 생성](./creating-commands.md)에 표시된 공개 `command(program)` 등록 방식을 사용하며, 내부의 `RunCommand`나 `BaseCommand`를 임포트하지 않습니다.

### 구성 인식 헬퍼 {#configuration-aware-helpers}

`BaseCommand`에는 명령이 프로젝트 구성과 함께 동작하는 데 필요한 기능이 포함되어 있으며, 이 모든 기능은 `initializeConfig()`에 의해 필요할 때 초기화됩니다.

- `initializeConfig(options)` — `--config`와 프로필을 반영하는 `ConfigurationManager`, `TargetResolver` 및 `TaskManager`를 생성합니다.
- `getCommandDefaults()` — 구성의 `commands.<name>` 섹션에서 해당 명령의 기본값을 가져옵니다. `applyDefaults()`는 실제 네이티브 스키마를 기준으로 검증한 후에만 병합합니다. 명시적 값이 구성된 값보다 우선하며, 구성은 파서 기본값을 재정의합니다. 구성 기본값 지원을 선언한 명령만 이 동작에 참여합니다.
- `resolveTarget(spec)` / `findTargets(pattern)` — 구성된 대상(`hosts.web-1`, `containers.*`)을 조회합니다.
- `createTargetEngine(target)` — 해석된 대상을 실행 엔진으로 매핑합니다. `local`은 전역 `$`를 반환하고, `ssh`/`docker`/`kubernetes`는 대상의 구성(SSH 호스트 키 정책 및 대상별 `env` 포함)으로 빌드된 `$.ssh(...)`, `$.docker(...)`, `$.k8s(...)`를 반환합니다.

### 출력 및 상호작용 헬퍼 {#output-and-interaction-helpers}

일관된 사용자 경험(UX)은 개별 명령이 아니라 기본 클래스에서 제공됩니다. `output()`/`table()`은 `OutputFormatter`를 거치며 `-o text|json|yaml|csv`를 따릅니다. `startSpinner()`/`stopSpinner()`와 `log()`는 quiet 모드를 인식합니다. 대화형 작업은 `@xec-sh/kit`을 사용하며 취소(cancellation)를 명시적으로 처리해야 합니다. `isDryRun()`/`isVerbose()`/`isQuiet()`는 병합된 옵션을 읽습니다.

### SubcommandBase {#subcommandbase}

하위 명령 그룹으로 이루어진 명령(`docker` 등)은 `SubcommandBase`를 상속하고 `setupSubcommands(command)`를 구현하며, 하위 명령이 주어지지 않았을 때 도움말을 출력하는 `execute()`를 물려받습니다.

`ConfigAwareCommand`는 `BaseCommand`의 하위 호환성 별칭이며, 일부 모듈에서는 여전히 이 이름으로 임포트합니다.

## 호출 라우팅 {#invocation-routing}

`main.ts`의 `run()`은 현재 소스 기준으로 다음 순서에 따라 라우팅합니다. 명시적 로컬 argv 경계와 수정된 옵션 범위는 npm 0.12.0 이후에 추가되었습니다.

1. 단독 `--version`/`-V`는 버전을 출력하고 종료합니다. 명령을 로드하거나 구성을 읽지 않습니다.
2. 루트 옵션을 해석하고 `--cwd`를 적용합니다. 명시적 `-- <executable> [args]`는 프로젝트 명령, 구성 또는 대상을 로드하지 않고 로컬 argv를 실행합니다.
3. 선택된 네이티브 명령을 찾습니다. 루트 `-e` / `--eval` 및 `--repl`은 run 명령을 통해 라우팅되며, 명령어 뒤에 나오는 동일한 철자의 옵션은 해당 명령이나 스크립트에 속합니다.
4. 명령어가 스크립트 경로인 경우 스크립트 런타임을 통해 실행합니다.
5. 명령이 소유하지 않은 구성된 태스크 이름은 `xec run <task>`와 동일한 이름 지정 매개변수 문법으로 TaskManager를 통해 실행합니다.
6. 그 외의 실행 파일 이름은 리터럴 argv로 로컬에서 실행됩니다. 대상 접두사가 붙은 직접 실행 형식은 존재하지 않으며, 대상 선택은 `on`, `in` 및 태스크 정의가 담당합니다. `PATH`에 없는 내장 명령의 오타로 추정되는 입력에는 추천 제안을 표시하고 `127`로 종료합니다.
7. 네이티브 Commander 디스패치는 이름 또는 별칭으로 내장 명령과 프로젝트 명령을 처리합니다. 인자가 없으면 도움말을 표시하며, 잘못된 옵션/인자는 파서 오류로 처리됩니다.

## 관련 주제 {#related-topics}

- [명령 생성](./creating-commands.md) — `.xec/commands/`에 동적 명령 작성하기
- [명령 테스트](./command-testing.md) — 테스트 전략
- [CLI 레퍼런스](../cli-reference.md) — 플래그, 환경 변수, 종료 코드
