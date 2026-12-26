---
sidebar_position: 2
title: "셸 설정"
description: "로컬 실행을 위한 셸 선택, 따옴표 처리 및 크로스 플랫폼 명령 이스케이프"
slug: "/ko/docs/targets/local/shell-config"
locale: "ko"
canonicalId: "targets/local/shell-config"
canonicalSha256: "f9b2c8ac4aa1b460"
---

# 셸 설정 {#shell-configuration}

`shell` 옵션은 명령이 셸을 통해 실행될지 여부와 어떤 셸을 사용할지를 제어합니다. `` $`...` `` 템플릿에 보간되는 모든 값은 해당 셸에 맞게 자동으로 따옴표 처리됩니다.

## `shell` 옵션 {#the-shell-option}

`shell`의 타입은 `boolean | string`입니다:

- **`true` (기본값)** — Node의 내장 셸 처리에 위임합니다. POSIX에서는 `/bin/sh -c "command"`, Windows에서는 `cmd.exe`를 사용합니다. `shell`을 설정하지 않으면 이 방식으로 실행됩니다.
- **문자열** — 단일 실행 파일의 경로 또는 단순 이름이며, `<shell> -c "command"`로 호출됩니다. 순수 실행 파일만 지정해야 하며 `'/bin/bash -i'`는 유효한 경로가 아니므로 실행 시 `ENOENT`로 실패합니다. 추가 플래그를 위한 별도 필드는 없습니다.
- **`false`** — 셸을 사용하지 않습니다. `command`가 `argv[0]`으로 실행되고 `args`가 인자로 전달되며, 파이프, 리다이렉션 및 `$VAR` 확장은 사용할 수 없습니다.

```typescript
await $`ls -la`; // shell: true (default)

await $.shell('/bin/bash')`echo $BASH_VERSION`;
await $.shell('/bin/zsh')`echo $ZSH_VERSION`;

// Skip the shell. This needs args as a separate array, which the template
// literal form can't produce — it always collapses to one command string.
await $.exec('node', { args: ['--version'], shell: false });
```

`.shell(...)`은 `$`(반환된 엔진에 유지됨)와 대기 중인 단일 명령(`` $`cmd`.shell('/bin/zsh') ``, 시작 전에 적용됨) 모두에 존재합니다.

문자열 셸은 항상 `-c`와 함께 호출되므로, `bash`, `zsh`, `sh`, `dash`, `fish`처럼 명령 문자열을 받기 위해 해당 플래그를 지원하는 셸에서 작동합니다. Windows에서는 `cmd.exe`를 기본값(`shell: true`)으로 두세요. 명시적으로 `shell: 'cmd.exe'`를 지정해도 여전히 `-c`로 호출되지만 `cmd.exe`는 `/c`가 필요하므로 `-c`를 이해하지 못해 문자열 셸로 선택할 수 없습니다.

## 대상의 셸 설정하기 {#configuring-a-targets-shell}

```yaml
# .xec/config.yaml
targets:
  local:
    type: local
    shell: /bin/bash
```

`shellArgs` 필드는 없으며 `shell`이 전부이고, 정확히 하나의 실행 파일 경로만 받습니다.

## 시작 파일 {#startup-files}

문자열 셸은 `-c`를 통해 비대화형으로 실행되므로 대화형/로그인 시작 파일이 자동으로 로드(source)되지 않습니다:

| 셸 | `-c`에 의해 로드되는 파일 |
|-------|------------------|
| bash  | 설정된 경우 `$BASH_ENV` — `.bashrc`나 `.bash_profile`은 아님 |
| zsh   | `$ZDOTDIR/.zshenv` — `.zshrc`는 아님 |
| sh    | 없음 |

필요한 파일은 명시적으로 로드하세요:

```typescript
await $.shell('/bin/bash')`source ~/.bashrc && my-alias`;
```

## 따옴표 처리 및 이스케이프 {#quoting-and-escaping}

`` $`...` `` 템플릿에 보간된 값은 이를 실행할 셸에 맞게 따옴표 처리됩니다. 방언(`'posix'`, `'cmd'` 또는 `'powershell'`)은 호스트 OS가 아니라 현재 설정된 `.shell(...)`로부터 결정됩니다:

```typescript
const userInput = "'; rm -rf /";
await $`echo ${userInput}`; // one literal argument, not executed

await $.shell('pwsh')`echo ${userInput}`; // quoted for PowerShell, even on Linux
```

따옴표 처리는 *값* 주입만 방지합니다. *옵션* 주입은 막을 수 없으므로, `-rf`라는 값은 어떤 방언에서도 올바른 형식의 인자로 취급됩니다. 값이 공격자에 의해 제어되어 플래그로 읽힐 수 있다면 호출 위치에서 명시적인 `--` 구분자를 사용하세요.

자동 이스케이프 템플릿을 통하지 않고 `$.exec()`, 생성된 스크립트 또는 로그 라인용으로 명령 문자열을 직접 조립할 때 값을 따옴표 처리하려면 다음과 같이 하세요:

```typescript
import { quoteForShell } from '@xec-sh/core';

const userInput = process.argv[2] ?? 'hello world';
const safe = quoteForShell(userInput, 'posix');
await $.exec('echo ' + safe);
```

## 이식성 {#portability}

`sh`는 POSIX 전용이므로 배열, `[[ ]]`, 중괄호 확장을 지원하지 않습니다:

```typescript
// Fails under /bin/sh
await $.shell('/bin/sh')`[[ -f file ]] && echo exists`;

// Works under any POSIX shell
await $`[ -f file ] && echo exists`;
await $.shell('/bin/bash')`[[ -f file ]] && echo exists`;
```

이러한 구문은 모두 기본 셸이 `cmd.exe`인 Windows에서는 동작하지 않으며, `sh`에는 `[`만 있습니다. 운영체제 전반에서 동일하게 동작하는 기능과 그렇지 않은 기능에 대해서는 [Windows 및 크로스 플랫폼 스크립트](./cross-platform.md)를 참조하세요.

## 관련 문서 {#related-documentation}

- [로컬 개요](./overview.md) - 로컬 대상 기초
- [Windows 및 크로스 플랫폼 스크립트](./cross-platform.md) - 모든 OS에서 동일하게 동작하는 기능
- [문제 해결](./troubleshooting.md) - 일반적인 셸 문제
