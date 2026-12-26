---
sidebar_position: 2
title: "SSH 인증"
description: "공유 Xec SSH 연결 계약을 통해 키, 에이전트, 비밀번호 및 엄격한 호스트 신뢰를 구성합니다."
slug: "/ko/docs/targets/ssh/authentication"
locale: "ko"
canonicalId: "targets/ssh/authentication"
canonicalSha256: "58ff14a24982d742"
---

# SSH 인증 {#ssh-authentication}

## 개요 {#overview}

Xec의 배포된 0.13.0 API는 `@xec-sh/ssh`의 단일 `SSHConnectionConfig`를 사용합니다.
코어는 `$.ssh(...)`에서 이 연결 정책을 수락합니다. 인증은 개인 키 내용이나 경로,
비밀번호, 에이전트 또는 keyboard-interactive 핸들러를 사용할 수 있습니다.
호스트 인증은 별도의 요구 사항이며 기본적으로 엄격한 known-host 검증을 사용합니다.

## 개인 키 인증 {#private-key-authentication}

`privateKey`는 키 내용을 포함하고, `privateKeyPath`는 파일 이름을 지정합니다.
두 필드 중 하나만 제공해야 하며 둘 다 제공하지 마세요. 파일 시스템 API는 `~`를
확장하지 않으므로 홈 기준의 절대 경로를 구성하세요:

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $ } from '@xec-sh/core';

try {
  await $.ssh({
    host: 'build.example.net',
    username: 'builder',
    privateKeyPath: join(homedir(), '.ssh', 'id_ed25519'),
    passphrase: process.env.SSH_KEY_PASSPHRASE,
    hostKeyChecking: 'strict',
  })`uname -s`;
} finally {
  await $.dispose();
}
```

OpenSSH 컨테이너와 암호화되지 않은 PEM 키는 검증과 인증에 동일한 디코더를
사용합니다. 암호화된 PEM/PKCS8은 네이티브 파싱 전에 거부되므로, 대신 범위가 제한된
암호화 OpenSSH 키 또는 SSH 에이전트를 사용하세요. 지원되는 알고리즘과 크기/작업 제한은
[신뢰 및 암호화](../../ssh/security.md#keys-and-signing)에 문서화되어 있습니다.
PuTTY PPK 및 레거시 DSA 키는 거부됩니다.

### 사용 전 키 유효성 검사 {#validating-a-key-before-use}

설정 양식이나 프로비저닝 도구에서 연결 전에 확인이 필요할 때 SSH 패키지를 사용하세요.
유효성 검사는 호스트를 인증하거나 키 사용을 인가하지 않습니다.

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { SSHKeyValidator } from '@xec-sh/ssh';

const keyPath = join(homedir(), '.ssh', 'id_ed25519');
const result = await SSHKeyValidator.validateKeyFile(keyPath);
if (!result.isValid) throw new Error(result.issues.join('; '));

const access = await SSHKeyValidator.checkKeyFilePermissions(keyPath);
if (!access.isSecure) throw new Error(access.issues.join('; '));
```

`validatePrivateKey`와 `validatePublicKey`는 비동기 함수이며 실제 키 데이터를
디코딩합니다. `validateSSHOptions`는 연결 입력과 명시적 인증 메서드의 존재 여부를
확인합니다. 인증은 키를 한 번만 파싱하며, 풀은 전송 계층에 키를 전달하기 전에
별도로 다시 파싱하지 않습니다.

권한 검사는 암호화 검증과 독립적입니다. POSIX 검사는 그룹/기타 접근 권한을
거부하며 소유자가 읽을 수 있는 일반 파일을 요구합니다. Windows ACL 보호에는
플랫폼에 적합한 검사가 필요하며, POSIX 헬퍼에서는 지원되지 않음으로 보고됩니다.

## 비밀번호 인증 {#password-authentication}

대상을 구성하기 전에 자격 증명을 요구하고, 명령 인수와 진단 출력에서 제외하세요:

```typescript
import { $ } from '@xec-sh/core';

const password = process.env.SSH_PASSWORD;
if (!password) throw new Error('Provide SSH_PASSWORD through the credential provider');
try {
  await $.ssh({
    host: 'build.example.net',
    username: 'builder',
    password,
    hostKeyChecking: 'strict',
  })`uname -s`;
} finally {
  await $.dispose();
}
```

에이전트의 경우 소켓 경로 또는 타입이 지정된 `SSHAgent` 구현을 제공하세요.
에이전트를 포워딩하면 원격 측에 서명 기능에 대한 접근 권한이 부여되므로, 의도된
대상에 대해서만 `agentForward`를 활성화하세요. `authHandler`는 명시적 인증
시퀀스를 제어하며, `tryKeyboard`와 `onKeyboardInteractive`는 대화형 챌린지를
처리합니다.

## 호스트 키 검증 {#host-key-verification}

| 구성 | 효과 |
| --- | --- |
| `hostKeyChecking: 'strict'` | 기본값: 알 수 없거나 변경되었거나 폐기된 키 거부 |
| `hostKeyChecking: 'accept-new'` | 알 수 없는 키를 명시적으로 기록; 변경 및 폐기는 거부 |
| `hostKeyChecking: 'off'` | 호스트 인증을 명시적으로 비활성화 |
| `expectedHostFingerprint` | 독립적으로 검증된 SHA256 지문 요구 |
| `hostVerifier` | 애플리케이션이 제공한 원시 키 불리언/Promise 검증기 적용 |

명시적 신뢰 파일을 사용하려면 `knownHostsPath`를 설정하세요. 그렇지 않으면 클라이언트는
`~/.ssh/known_hosts`를 사용합니다. 핀(pin)과 사용자 정의 검증기를 함께 사용하지 마세요.
레거시 `hostHash` 옵션은 거부됩니다. 알고리즘 제약 조건은 지원되지만 런타임이나 패키지
정책이 지원하지 않는 알고리즘을 활성화할 수는 없습니다.

인증 또는 호스트 키 거부는 자동으로 재시도되지 않습니다. `probeHostKey`를 통해
관찰된 새 키라도 독립적으로 검증되기 전까지는 여전히 신뢰할 수 없습니다. 최초 사용
쓰기 복구 및 폐기 동작은 [호스트 신뢰](../../ssh/security.md#host-trust)를 참조하세요.

## 보안 모범 사례 {#security-best-practices}

프로덕션 연결 전에 호스트 신뢰를 프로비저닝하세요. 개인 키와 비밀번호는 적절한
자격 증명 공급자에 보관하세요. 최소한의 필요 권한을 가진 에이전트나 키를 우선
사용하세요. 원격 작업에서 전용 자격 증명을 사용할 수 있다면 에이전트 포워딩을 피하세요.

키 순환(rotation)은 풀의 인증 신원을 변경합니다. 캐시된 연결을 다시 대여하기 전에
호스트 신뢰를 다시 확인하지만, 활성 세션은 파일 편집만으로 원격 폐기되지 않습니다.
애플리케이션의 인가 정책에 따라 해당 세션을 종료하세요.

SSH 로그인과 sudo는 별개의 경계입니다. sudo 자격 증명 전달은
[sudo 보안](./sudo-security.md)에 설명되어 있습니다.

## 관련 문서 {#related-documentation}

- [SSH 라이브러리](../../ssh/overview.md)
- [연결 구성](./connection-config.md)
- [대화형 셸 및 호스트 핀](./interactive-shell.md)
- [신뢰 및 암호화](../../ssh/security.md)
