---
title: "Windows 및 크로스 플랫폼 스크립트"
description: "모든 운영 체제에서 동일하게 동작하는 항목, 그렇지 않은 항목, 그리고 양쪽 모두에서 작동하는 명령 작성 방법"
slug: "/ko/docs/targets/local/cross-platform"
locale: "ko"
canonicalId: "targets/local/cross-platform"
canonicalSha256: "114d706312e3c9ee"
---

# Windows 및 크로스 플랫폼 스크립트 {#windows-and-cross-platform-scripts}

Xec은 Linux, macOS 및 Windows에서 실행되며, 단위 테스트 스위트도 CI의 Windows 환경에서 실행됩니다. 이 페이지는 플랫폼 간에 보장되는 부분과 보장할 수 없는 부분의 경계를 설명합니다.

요약하자면, **Xec은 명령 결과, 따옴표 처리(quoting) 및 생명주기를 정규화하는 반면, 셸 구문은 선택된 셸을 따릅니다.** 명령을 인자가 있는 프로그램으로 취급하는 스크립트는 이식성이 있습니다. 셸 구문을 직접 작성한 스크립트는 해당 구문이 허용하는 만큼만 이식성을 가집니다.

## 모든 플랫폼에서 동일한 항목 {#what-is-identical-on-every-platform}

다음은 Xec 자체의 동작이며 플랫폼에 따라 달라지지 않습니다:

| | |
|---|---|
| **이스케이프** | 보간된 값은 무엇을 포함하든 정확히 하나의 인자로 명령에 전달되며, 이를 파싱할 셸(어떤 셸이든)에 맞게 따옴표로 감싸집니다. |
| **경로** | `cd`, `cwd` 및 모든 경로 옵션은 `path.resolve`를 통해 결합되므로, 드라이브 문자가 있는 플랫폼에서는 드라이브 문자가 포함됩니다. |
| **`glob`** | 어디서나 `/`-구분 경로를 반환하므로 결과를 비교하고 다시 패턴에 넣을 수 있습니다. 단일 `*`는 디렉터리를 넘나들지 않습니다. |
| **`lines()` 및 줄 단위 반복** | 줄은 `\n` 또는 `\r\n`으로 끝나며, 줄 끝 문자는 줄 내용에 포함되지 않습니다. |
| **타임아웃 및 `.kill()`** | 프로세스와 그 프로세스가 시작한 모든 하위 프로세스를 종료합니다 — POSIX에서는 프로세스 그룹, Windows에서는 `taskkill /t`를 사용합니다. |
| **스트림** | `stdout`, `stderr`, `buffer()` 및 비동기 반복은 동일한 바이트를 전달합니다. |
| **종료 코드 및 `ok`** | 강제 종료되거나 실패한 프로세스는 결코 성공으로 보고되지 않습니다. |

## 플랫폼이 결정하는 항목 {#what-the-platform-decides}

### 셸 {#the-shell}

기본값인 `shell: true`에서는 POSIX의 경우 `/bin/sh`, Windows의 경우 `cmd.exe`를 통해 명령이 실행됩니다. 이스케이프도 이를 따르며, 보호 방식이 항상 파서와 일치하도록 해당 셸의 방언(dialect)으로 값을 감쌉니다.

다른 셸을 지정하면 두 동작 모두 해당 셸을 따릅니다:

```javascript
const pattern = 'error';
const file = 'app.log';

// bash on Windows (Git Bash, WSL), with POSIX quoting to match
await $.with({ shell: 'bash' })`grep ${pattern} ${file}`;
```

Xec은 Windows에서 bash를 찾아다니지 않습니다. 무엇이 설치되어 있는지에 따라 셸을 선택하면 누군가 Git을 설치하기 전과 후에 같은 머신이 다르게 동작하게 되므로, 기본값은 플랫폼 자체의 셸이며 전환은 명시적으로 이루어집니다.

### 셸이 명령을 처리하는 방식 {#what-the-shell-does-with-your-command}

이 지점이 이식성이 끝나는 곳이며, 아무리 이스케이프를 잘해도 이를 바꿀 수 없습니다:

```javascript
// cmd.exe prints the quotes; its echo does not strip them
await $`echo ${'hello world'}`;   // POSIX: hello world   cmd: "hello world"

// Variable references are spelled differently
await $`echo $HOME`;              // POSIX: expands        cmd: literal $HOME

// Separators, subshells, redirection to a file descriptor
await $`a && b`;                  // sh and cmd.exe support &&
await $`( a; b ) & c`;            // POSIX only

// And the tools themselves
await $`sleep 1`;                 // absent from Windows unless Git Bash is installed
await $`cat f | grep x | tr a-z A-Z`;
```

모드 비트(`chmod`)와 POSIX 시그널도 같은 범주에 속합니다. Windows에는 둘 다 없으므로 `.kill('SIGKILL')`은 프로세스를 종료하고 `signal` 필드 없이 일반적인 0이 아닌 종료 코드를 보고합니다(보고할 시그널이 없기 때문입니다).

## 양쪽 모두에서 작동하는 명령 작성하기 {#writing-commands-that-work-on-both}

### 값을 셸 텍스트가 아닌 인자로 전달하기 {#pass-values-as-arguments-not-as-shell-text}

이것이 핵심 기법 전체입니다. 프로그램과 그 인자는 이식 가능하지만, 셸 표현식은 그렇지 않습니다.

```javascript
const outputPath = 'report.txt';

// Portable — the value is an argument, escaped for whichever shell runs it
await $`node scripts/report.js ${outputPath}`;

// Not portable — `>` and `$HOME` are the shell's
await $`node scripts/report.js > $HOME/report.txt`;
```

### 셸 내장 명령 대신 런타임 활용하기 {#reach-for-the-runtime-instead-of-shell-built-ins}

`echo`, `cat`, `printf` 또는 `test`로 작성하려던 작업은 동일한 프로그램이기 때문에 어디서나 똑같이 동작하는 런타임 대안을 가지고 있습니다:

```javascript
// Instead of `echo "$SOME_VAR"`
const value = (await $`node -e ${'process.stdout.write(process.env.SOME_VAR ?? "")'}`).stdout;

// Instead of `test -d path && echo yes`
import { existsSync } from 'node:fs';
if (existsSync('reports')) { /* ... */ }
```

대부분의 경우 해답은 아예 셸을 호출하지 않는 것입니다. `node:fs`, `node:path` 및 [스크립트 전역 변수](../../scripting/basics/execution-context.md)가 이미 이러한 명령들의 역할을 대신 수행합니다.

### 또는 사용할 셸을 명시적으로 지정하기 {#or-name-a-shell-and-mean-it}

스크립트에 POSIX 구문이 정말로 필요하다면 한 번에 명시하세요:

```javascript
const sh = $.with({ shell: 'bash' });

await sh`for f in *.log; do gzip "$f"; done`;
```

Windows에서는 이를 위해 bash(Git for Windows 또는 WSL)가 설치되어 있어야 하며, 없는 경우 조용히 다르게 동작하는 대신 명확하게 실패합니다.

## 원격 대상은 로컬 대상이 아닙니다 {#remote-targets-are-not-local-ones}

SSH, Docker 또는 Kubernetes 대상은 *원격* 호스트에서 명령을 실행하므로, 사용자의 로컬 셸이 아니라 원격의 셸이 중요합니다. Windows에서 Linux 서버를 대상으로 Xec을 실행하면 반대편에 있는 것이 POSIX이므로 POSIX 시맨틱이 적용됩니다.

## 참고 항목 {#see-also}

- [셸 구성](./shell-config.md) — 셸 선택 및 비활성화
- [템플릿 리터럴](../../core/execution-engine/template-literals.md) — 보간 및 이스케이프 작동 방식
- [이식 가능한 스크립트](../../introduction/portable-scripts.md) — 운영 체제가 아닌 환경 간의 `$target` 및 이식성
