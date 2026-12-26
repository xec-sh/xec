---
title: "커스텀 명령어 만들기"
description: ".xec/commands 아래에 프로젝트 전용 명령어를 추가하는 방법"
slug: "/ko/docs/commands/custom/creating-commands"
locale: "ko"
canonicalId: "commands/custom/creating-commands"
canonicalSha256: "714b83351ff4258b"
---

# 커스텀 명령어 만들기 {#creating-custom-commands}

작업에 자체 인자, 유효성 검사 및 도움말이 필요한 경우 프로젝트 명령어를 사용하세요. `.xec/commands/`에 파일을 배치하고 `xec <name>`으로 실행합니다. 구성된 순차 작업에는 태스크를 사용하고, 재사용 가능한 프로그램에는 TypeScript 스크립트를 사용하세요. 커스텀 명령어를 사용하면 별도의 CLI 러너가 필요하지 않습니다.

## 명령어 구조 {#command-structure}

명령어 파일은 CLI의 [Commander](https://github.com/tj/commander.js) 프로그램을 인자로 받아 자기 자신을 등록하는 함수를 내보냅니다.

```typescript
// .xec/commands/greet.ts
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('greet [name]')
    .description('Print a greeting')
    .allowUnknownOption(false)
    .allowExcessArguments(false)
    .option('-u, --uppercase', 'Shout it')
    .action(async (name = 'World', options: { uppercase?: boolean }) => {
      const greeting = `Hello, ${name}!`;
      log.success(options.uppercase ? greeting.toUpperCase() : greeting);
    });
}
```

```bash
xec greet Alice --uppercase
# HELLO, ALICE!
```

내보내기(export) 이름은 `command`, `setup` 또는 기본 내보내기(default export)를 사용할 수 있으며, 로더는 이 세 가지를 모두 지원합니다. 등록된 이름은 검색된 파일 이름(또는 중첩된 이름)과 일치해야 합니다. TypeScript는 필요에 따라 온디맨드로 트랜스파일되며, 명령어를 임포트할 때는 스키마만 등록해야 합니다. 도움말 출력과 명령어 탐색이 안전하게 유지되도록 부수 효과는 액션(action) 내부에 두세요. 이 예제들에서 사용되는 `Command` 타입을 사용하려면 개발 의존성으로 `commander`를 설치하세요.

0.13.0 로더는 이후 액션에서 수행되는 임포트를 포함하여 중첩된 TypeScript 임포트에 대해 원래 디렉터리를 유지합니다. 이를 위해서는 Node의 동기 모듈 훅(해당 API가 포함된 Node 22.15 이상, CLI는 Node 22.18 이상 필요)이 필요합니다. 반면 npm 0.12.0은 변환된 엔트리를 `.xec/.tmp/`로 재배치하므로 상대 임포트와 `import.meta.url`이 잘못된 위치를 가리킬 수 있습니다. 이 수정 사항은 0.13.0에서 제공됩니다.

## 명령어에서 사용할 수 있는 기능 {#what-a-command-can-use}

### 임포트 없는 스크립트 전역 객체 {#script-globals--no-imports}

`xec run` 스크립트에서 사용할 수 있는 모든 전역 객체(`$`, `kit`, `log`, `prism`, `glob`, `fs`, `retry`, `sleep`, `within`, `yaml` 등)는 명령어 내부에서도 사용할 수 있습니다. 전체 목록은 [실행 컨텍스트](../../scripting/basics/execution-context.md)를 참조하세요.

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program.command('source-count')
    .description('Count project TypeScript source files')
    .allowExcessArguments(false)
    .action(async () => {
      const files = await glob(['src/**/*.ts']);
      log.info(`${files.length} TypeScript files`);
    });
}
```

### 빈 프로젝트에서도 가능한 타입 기반 임포트 {#typed-imports--even-in-a-bare-project}

IntelliSense와 명시적인 의존성 관리를 위해 패키지를 정적으로 임포트하세요. 지원되는 Node CLI 환경에서는 `@xec-sh/core`, `@xec-sh/ops`, `@xec-sh/kit`, `@xec-sh/loader`가 기본 포함 의존성으로 제공되므로 프로젝트에 설치되어 있지 않아도 명령어에서 바로 사용할 수 있습니다. 특정 버전을 고정하기 위해 프로젝트에 해당 패키지를 *직접* 설치한 경우에는 프로젝트의 자체 복사본이 사용됩니다(일반 모듈 해석 규칙이 항상 우선함). 에디터 타입 지원이나 고정된 런타임 버전이 필요한 경우 프로젝트에 패키지를 설치하세요. 그 외의 서드파티 임포트는 프로젝트에 직접 선언하고 설치해야 합니다.

```typescript
import type { Command } from 'commander';
import { $ } from '@xec-sh/core';
import type { ExecutionResult } from '@xec-sh/core';

export function command(program: Command) {
  program
    .command('status')
    .description('Show git status, typed')
    .action(async () => {
      const result: ExecutionResult = await $`git status --short`;
      log.info(`${result.lines().length} changed files`);
    });
}
```

### 타깃 {#targets}

원격 실행과 그 전송 정책은 실행 엔진이 담당합니다. 엔진을 생성하거나 명령어를 실행하기 전에 미리보기(preview)를 수행하세요. 플래그 하나만으로는 액션이 미리보기에 안전하다고 보장할 수 없습니다. 이 읽기 전용 예제는 독립적으로 검증된 호스트 키 지문(fingerprint)과 SSH 에이전트를 필요로 합니다.

```typescript
import type { Command } from 'commander';
import { $ } from '@xec-sh/core';

export function command(program: Command) {
  program.command('check-host <host>')
    .description('Read uptime from a verified SSH host')
    .requiredOption('--host-key <fingerprint>', 'Verified SHA256 host fingerprint')
    .option('--username <name>', 'Remote account', 'deploy')
    .option('--dry-run', 'Print the target without connecting')
    .allowExcessArguments(false)
    .action(async (host: string, options: { hostKey: string; username: string; dryRun?: boolean }) => {
      if (options.dryRun) {
        log.info(`Would read uptime from ${options.username}@${host}`);
        return;
      }
      const remote = $.ssh({ host, username: options.username,
        expectedHostFingerprint: options.hostKey, agent: process.env.SSH_AUTH_SOCK });
      const result = await remote`uptime`.timeout(10_000);
      log.info(result.stdout.trim());
    });
}
```

배포 작업에는 추가로 애플리케이션의 아티팩트, 소유권 및 복구 계약이 필요합니다. 단순히 디렉터리를 업로드하고 프로세스를 재시작하는 것은 트랜잭션 방식의 배포가 아닙니다. CLI 액션에 별도의 릴리스 프로토콜을 내장하는 대신 해당 배포를 담당하는 배포 API를 재사용하세요.

### 프로젝트 구성 {#project-configuration}

CLI의 나머지 부분에서 사용하는 구성은 임포트 한 번으로 불러올 수 있습니다.

```typescript
import type { Command } from 'commander';
import { ConfigurationManager } from '@xec-sh/ops';

export function command(program: Command) {
  program
    .command('hosts')
    .description('List configured SSH targets')
    .action(async () => {
      const config = await new ConfigurationManager().load();
      const hosts = config.targets?.hosts ?? {};
      for (const name of Object.keys(hosts)) {
        log.info(name);
      }
    });
}
```

## 명령어 탐색 {#discovery}

Xec은 다음 위치에서 명령어 파일을 찾습니다.

1. 현재 디렉터리의 `.xec/commands/` 및 `.xec/cli/`
2. 최대 3단계 상위 디렉터리까지의 `.xec/commands/`
3. 플랫폼 경로 구분자(현재 소스에서는 Unix의 경우 `:`, Windows의 경우 `;`; npm 0.12.0에서는 `:`로 분할)로 구분된 `XEC_COMMANDS_PATH`의 디렉터리

`.js`, `.mjs`, `.ts`, `.tsx` 확장자를 가진 파일이 등록되며, `.test.*`, `.spec.*` 및 점(`.`)으로 시작하는 파일은 건너뜁니다. 내장 명령어와 이름이 같은 동적 명령어는 기존 내장 명령어를 대체합니다.

### 중첩 명령어 {#nested-commands}

하위 디렉터리는 콜론(`:`)으로 구분된 명령어 이름이 됩니다.

:::filetree{title=".xec/commands/"}
- `db/`
  - `migrate.ts` — `xec db:migrate` 실행
  - `backup.ts` — `xec db:backup` 실행
- `cache/`
  - `clear.ts` — `xec cache:clear` 실행
:::
## 실행 없는 설명 및 별칭 추출 {#descriptions-and-aliases-without-execution}

`xec --help`는 모든 명령어 파일을 실제로 실행하지 않고도 각 명령어당 한 줄씩 설명을 출력해야 합니다. 모든 파일을 로드하면 고작 한 문장을 출력하기 위해 TypeScript 변환과 각 파일의 모든 임포트가 실행되기 때문입니다. 따라서 탐색 단계에서는 파일을 *읽어서* 다음 순서대로 정보를 추출합니다.

1. 첫 번째 리터럴 `.description('...')` 인자 또는 리터럴 `description: '...'` 속성
2. 해당 항목이 없으면 파일 시작 부분에 있는 `/** ... */` 주석의 첫 번째 줄
3. 그것도 없으면 `// Description: ...` 한 줄 주석

별칭(alias)도 같은 방식으로 동작합니다. 리터럴 `.alias('...')` 및 `.aliases([...])` 문자열은 파일이 로드되기 전에도 인식되므로 `xec dep`로 `deploy` 명령어를 찾을 수 있습니다. 런타임에 *계산되는* 설명이나 별칭은 명령어가 실제로 호출되기 전까지는 보이지 않으므로 반드시 리터럴로 작성하세요.

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('deploy')
    .alias('dep')                       // found without executing the file
    .description('Deploy the app')      // ditto
    .action(async () => { /* ... */ });
}
```

실제로 호출된 명령어는 항상 전체가 로드되므로 자체 옵션과 `--help`는 정상적으로 동작합니다.

## 오류 및 종료 코드 {#errors-and-exit-codes}

액션에서 예외를 던지면 오류가 보고되고 0이 아닌 종료 코드로 종료됩니다. CI 환경에서는 이것이 관측 가능한 실행 결과입니다. 실패한 명령어는 이미 대상에 변경 사항을 적용했을 수 있으므로 원인(cause)을 보존하고 재시도하기 전에 대상 상태를 점검하세요.

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('migrate')
    .description('Run database migrations')
    .action(async () => {
      // The normal execution error retains status, bounded output and cause.
      // Do not retry a migration until its effects have been inspected.
      await $`./bin/migrate`;
    });
}
```

## 명령어 테스트 {#testing-commands}

명령어 파일은 하나의 모듈이므로 일반 모듈처럼 테스트할 수 있습니다.

Vitest 테스트 스위트에서 실제 명령어 파일의 내보낸 `command` 함수를 임포트한 다음 새 Commander `Command` 인스턴스에 등록하세요. 등록된 이름, 옵션 및 설명을 검증하고, 관측 가능한 실행 동작을 확인하려면 실제 CLI를 호출하세요. 설치된 CLI를 대상으로 하는 전체 테스트 예제는 [명령어 테스트 가이드](./command-testing.md#output-capture)에서 확인할 수 있습니다.

엔드투엔드(end-to-end) 테스트에서는 CLI 자체가 테스트 하네스 역할을 합니다.

```bash
xec greet Alice --uppercase
xec --help | grep greet
```

## 문제 해결 {#troubleshooting}

```bash
# See discovery: which directories were scanned, what was found, load errors
XEC_DEBUG=1 xec --help

# A command that fails to load reports its real error here too —
# a syntax error is a syntax error, not "command not found"
XEC_DEBUG=1 xec your-command
```

0.13.0 로더에서는 재배치된 TypeScript 소스 파일을 작성하지 않습니다. `import.meta.url`은 비공개 그래프 쿼리가 포함된 원래 작성된 파일 URL을 유지합니다. 파일 경로를 얻으려면 `fileURLToPath(import.meta.url)`을 사용하고, 상대 경로 데이터를 참조하려면 `new URL('./asset', import.meta.url)`을 사용하세요. 각 로드는 독립적인 로컬 ESM 상태를 가지며, 일반 패키지(bare packages)와 CommonJS는 Node의 기본 캐시를 유지합니다. CLI는 액션 실행과 정리 단계가 끝날 때까지 그래프를 유지한 뒤 훅 등록을 해제합니다. 이는 신뢰할 수 있는 로컬 코드용이며 샌드박스가 아닙니다.

라이브러리 작성자는 0.13.0에서 `@xec-sh/loader`의 `ModuleGraph`를 사용할 수 있습니다. 지연 콜백이 완료될 때까지 그래프를 유지하고 콜백이 모두 처리된 후 폐기(dispose)하세요. 폐기하더라도 부수 효과가 되돌려지거나 Node의 ESM 레지스트리가 비워지지는 않으므로, 제한 없는 watch/reload 사이클에는 새 프로세스를 사용하세요. npm 0.12.0은 여전히 임시 엔트리 파일을 생성하며 `XEC_DEBUG`가 활성화된 경우 이를 보존합니다.

## 명령어 공유 {#sharing-commands}

- `XEC_COMMANDS_PATH=/path/to/shared/commands`를 설정하면 해당 디렉터리가 명령어 탐색 대상에 추가됩니다.
- 상위 디렉터리의 `.xec/commands/`는 그 아래에 있는 모든 프로젝트에서 사용할 수 있으므로 모노레포 루트가 공유 명령어를 두기에 가장 자연스러운 위치입니다.
