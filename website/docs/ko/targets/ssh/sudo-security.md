---
sidebar_position: 6
title: "안전한 Sudo 비밀번호 처리"
description: "SSH 어댑터가 sudo 비밀번호를 전달하는 방식과 각 메서드의 실제 보안 특성"
slug: "/ko/docs/targets/ssh/sudo-security"
locale: "ko"
canonicalId: "targets/ssh/sudo-security"
canonicalSha256: "d11210b407d06d3a"
---

# 안전한 Sudo 비밀번호 처리 {#secure-sudo-password-handling}

## 개요 {#overview}

SSH 명령어에 `sudo`를 설정하면 *전체* 명령어가 `sudo`(또는 `sudo -u <user>`)로 감싸집니다.
명령어 문자열에 직접 `sudo`를 쓰지 말고, `$.ssh()`에 명령어를 별도의 인자로 전달하지도
마세요. 대상(target)은 `$.ssh()`가 받는 유일한 인자이며, 명령어는 태그된 템플릿에서 옵니다.

```typescript
await $.ssh({
  host: 'server.example.com',
  username: 'user',
  sudo: {
    enabled: true,
    password: process.env['SUDO_PASSWORD'],
    passwordMethod: 'secure',
  },
})`apt-get update`;
```

`sudo`는 초기 `$.ssh({...})` 호출(객체 형식)에서만 설정할 수 있습니다. `.env()`나
`.timeout()`처럼 나중에 추가하는 `.sudo(...)` 체인 메서드는 없으며, 문자열 축약형(`$.ssh('user@host')`)에는
이를 넣을 위치가 없습니다.

## 비밀번호 전달 방식 {#password-methods}

`sudo.passwordMethod`는 비밀번호가 원격 호스트의 `sudo`에 도달하는 방식을 선택합니다.
`packages/core/src/adapters/ssh/index.ts` 기준으로 검증된 실제 동작은 다음과 같습니다:

### `'secure'` (권장) {#secure-recommended}

히어독(heredoc)을 통해 **원격** 호스트의 `/tmp/.xec-askpass-<random>`에 일회용
askpass 스크립트를 작성하고, `chmod 700` 권한을 부여한 뒤, `SUDO_ASKPASS=<path> sudo -A`로
명령어를 실행하고 스크립트를 삭제하며 명령어의 실제 종료 코드를 보존합니다. 이 모든 과정이
단일 왕복(round trip)으로 처리됩니다. 비밀번호는 원격 호스트의 `ps`/프로세스 목록 출력에
절대 노출되지 않습니다.

```typescript
await $.ssh({ host: 'server.example.com', username: 'deploy', sudo: { enabled: true, password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' } })`systemctl restart nginx`;
```

### `'stdin'` (비밀번호 설정 시 기본값) {#stdin-default-when-a-password-is-set}

`printf`를 사용해 `sudo -S`로 비밀번호를 파이프합니다: `printf '%s\n' <password> | sudo -S sh -c '<command>'`.
어댑터는 대신 `'secure'`를 권장하는 `console.warn`을 출력합니다. 비밀번호가 원격 셸
명령어에 포함되므로 비밀번호 전달에는 `secure`를 우선 사용하세요.

### `'echo'` {#echo}

현재 구현에서는 `'stdin'`과 완전히 동일한 `printf ... | sudo -S` 경로를 실행하며, 둘 사이에
동작 차이는 없습니다. 하위 호환성을 위해 허용되는 값으로만 존재하므로 `'stdin'` 또는 더 나은
`'secure'`를 사용하세요.

### `'askpass'` {#askpass}

`'secure'`와 동일한 비공개 무작위 askpass 스크립트 및 정리 경로를 사용합니다.

### `password` 미설정 {#no-password-set}

`sudo.enabled`가 `true`이지만 `password`가 지정되지 않은 경우, 비밀번호 전달 없이
일반 `sudo sh -c '<command>'`로 실행됩니다. SSH exec 채널에는 `sudo`가 비밀번호를 입력받을
대화형 터미널이 없으므로, 대상 계정에 `NOPASSWD` sudo 권한이 있는 경우에만 성공합니다.

## 특정 사용자로 실행하기 {#running-as-a-specific-user}

```typescript
await $.ssh({
  host: 'db.example.com', username: 'deploy',
  sudo: { enabled: true, user: 'postgres', password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' },
})`psql --version`;
```

위 코드는 `sudo -u postgres sh -c '<command>'`를 생성합니다. 사용자 이름은 원격 명령줄에
도달하기 전에 `[A-Za-z0-9._][A-Za-z0-9._-]*` (최대 32자) 패턴으로 검증되므로, `root; rm -rf /`와
같은 값은 따옴표로 감싸져 조용히 실패하는 대신 즉시 거부됩니다.

## 모든 명령어에 기본값 설정하기 {#setting-a-default-for-every-command}

매 호출마다 `sudo`를 반복하지 않으려면 명령어별 설정 대신 어댑터에 한 번만 설정하세요:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    ssh: {
      sudo: { enabled: false, method: 'secure-askpass' }, // per-command sudo.enabled still overrides this
    },
  },
});
```

이 어댑터 설정 수준에서는 필드 이름이(`passwordMethod`가 아니라) `method`이며, `'secure'`의
별칭으로 `'secure-askpass'`도 추가로 허용합니다(둘 다 위에서 설명한 동일한 코드 경로를 따릅니다).
명령어별 `sudo.passwordMethod` 타입은 `'secure'`만 노출합니다.

## `SecurePasswordHandler` {#securepasswordhandler}

`SecurePasswordHandler`(`packages/core/src/adapters/ssh/secure-password.ts`)는
범용 인메모리 자격 증명 보관기입니다. 전달받은 값을 AES-256-GCM으로 암호화하고, *로컬*
askpass 스크립트를 작성할 수 있으며, `dispose()` 시 버퍼를 0으로 초기화합니다. 이는 위에서
설명한 `'secure'` SSH sudo 방식의 원격 askpass 스크립트를 생성하는 주체가 **아닙니다** —
해당 방식은 셸 히어독을 통해 원격 호스트에서 직접 스크립트를 구성합니다. `sudo.secureHandler`는
향후 호환성을 위해 `SecurePasswordHandler` 인스턴스를 받지만, 현재 이를 전달해도 SSH sudo
동작에는 아무런 영향을 주지 않습니다.

실제 동작하는 API는 다음과 같습니다:

```typescript
import { SecurePasswordHandler } from '@xec-sh/core';

const handler = new SecurePasswordHandler();
handler.storePassword('id', 'secret');
const value = handler.retrievePassword('id'); // 'secret'
await handler.cleanup(); // wipes memory and any local temp files it created
```

또한 로깅 전에 문자열에서 비밀번호를 제거하는 정적 메서드 `SecurePasswordHandler.maskPassword(command, password)`와
정적 헬퍼 `generatePassword(length?)` / `validatePassword(password)`도 제공됩니다.
`getPassword(service)`, `promptPassword()` 또는 키체인 통합 기능은 없으며, 대화형 세션에서
읽거나 입력을 요청하지도 않습니다.

## 보안 고려 사항 {#security-considerations}

1. 프로세스 목록 노출: `'stdin'`/`'echo'`는 파이프가 실행되는 동안 원격 프로세스 테이블을 읽을 수 있는 대상에게 비밀번호를 잠시 노출하지만 `'secure'`는 그렇지 않습니다.
2. 셸 히스토리: 비밀번호가 명령어 인자로 입력되지 않고 파이프되거나 스크립트에서 읽히므로 어떤 방식도 원격 셸 히스토리 파일에 비밀번호를 기록하지 않습니다.
3. 정리: `'secure'`는 감싼 명령어가 실패한 경우를 포함하여 임시 스크립트를 무조건 삭제합니다.
4. 완전 자동화 시나리오에서는 sudo 비밀번호를 전달하기보다 SSH 키와 `NOPASSWD` sudoers 항목을 함께 사용하는 것이 좋습니다.

## 문제 해결 {#troubleshooting}

- **"sudo: no askpass program specified"** — 원격 계정이 비공개 임시 askpass 스크립트를 생성하고 실행할 수 있는지 확인하세요.
- **명령어는 성공한 것처럼 보이지만 아무 일도 일어나지 않음** — 명령어 자체가 `sudo`로 시작하지 않는지 확인하세요. 이미 `sudo`가 붙은 명령어를 감싸면 `sudo sh -c 'sudo …'`가 실행되며, 보통 동작하기는 하지만 의도한 바가 아니며 비밀번호 프롬프트 경로가 이중으로 적용됩니다.
- **대화형 `ssh`에서는 작동하지만 Xec에서는 실패함** — 여기서 sudo 명령어는 비대화형 exec 채널을 통해 실행됩니다. TTY에 의존하는 모든 구성(대화형 비밀번호 프롬프트, TTY를 요구하는 `sudo` 정책)에는 일반 비밀번호가 아니라 `passwordMethod: 'secure'` 또는 `NOPASSWD` 항목이 필요합니다.

## 참고 자료 {#see-also}

- [SSH 개요](./overview.md) - 맥락 속에서의 `sudo` 필드
- [인증](./authentication.md) - 연결 수준 자격 증명 (sudo 비밀번호와는 다른 관심사)
- [연결 설정](./connection-config.md) - `configure()`를 통한 어댑터 전역 설정
