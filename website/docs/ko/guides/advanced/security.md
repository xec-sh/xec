---
sidebar_position: 3
title: "보안 모범 사례"
description: "Xec 자격 증명, 명령어 경계 및 검증된 원격 대상 사용"
slug: "/ko/docs/guides/advanced/security"
locale: "ko"
canonicalId: "guides/advanced/security"
canonicalSha256: "956bb70462a56e66"
---

# 보안 모범 사례 {#security-best-practices}

## 문제 {#problem}

자동화는 이를 실행하는 계정의 권한을 그대로 가집니다. 각 명령어를 의도한 대상에 바인딩하고, 애플리케이션 입력을 검증하며, 자격 증명을 필요한 작업에만 제한하세요.

## 사전 준비 사항 {#prerequisites}

- Xec CLI 및 공개 패키지
- 작업에 필요한 권한을 가진 계정
- 원격 대상에 대해 독립적으로 검증된 SSH 호스트 식별자
- 해당 환경에 맞게 구성된 자격 증명 공급자(credential provider)

## 해결 방법 {#solution}

### 명령어 진단 정보 {#command-diagnostics}

Xec는 명령어 오류, 캡처된 출력 및 이벤트에서 인식된 자격 증명 형식을 마스킹합니다. 런타임 비밀 값이 명령어나 출력에 나타나기 전에 미리 등록하세요. 값을 조회할 때는 기존 비밀 관리자(secret manager)를 사용하세요.

```typescript
import { registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
const password = await secrets.getRequired('service-password');
if (!registerSecret(password)) throw new Error('Secret is too short to register');
```

기본 환경 공급자는 이 키에 대해 `SECRET_SERVICE_PASSWORD`를 읽습니다. 진단 마스킹(redaction)은 등록된 값을 대상으로 합니다. 프로세스 메모리, 환경 변수 및 외부 프로그램에 대한 접근은 별도로 제한하세요.

### 1단계: 안전한 자격 증명 관리 {#step-1-secure-credential-management}

`SecretManager`는 공유 공급자 계약을 제공합니다. 구현된 공급자 유형은 `env`, `local` 및 `git`입니다. 하나를 명시적으로 설정하고, 작업을 시작하기 전에 누락된 자격 증명이 있으면 실패하도록 하세요. 환경 공급자는 현재 프로세스의 값을 저장합니다. 그 출처는 CI 비밀 저장소이거나 운영자가 승인한 자격 증명 환경일 수 있습니다.

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
const token = await secrets.getRequired('registry-token');
if (!registerSecret(token)) throw new Error('Registry token is too short to register');

await $.exec('docker', {
  args: ['login', 'registry.example.com', '--username', 'automation', '--password-stdin'],
  shell: false,
  stdin: token,
  timeout: '30s',
});
```

여기서 토큰은 표준 입력을 통해 Docker로 전달됩니다. 레지스트리 계정의 권한은 필요한 저장소와 작업으로만 제한하세요. 로컬 및 Git 공급자 저장소에는 자체적인 키 및 접근 요구 사항이 있습니다. [비밀 공급자 설정](../../ops/secrets.md)

### 2단계: 입력 검증 및 무해화 {#step-2-input-validation-and-sanitization}

애플리케이션이 소유한 작업 목록에서 명령어를 선택하세요. 입력은 인수로 전달하고, 지원되는 경우 실행 파일의 옵션 종결자(option terminator)를 사용하세요. `shell: false`는 로컬 인수 벡터를 그대로 유지합니다.

```typescript
import { $ } from '@xec-sh/core';

const branch = process.argv[2];
if (!branch || !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(branch)) {
  throw new Error('Provide a branch name');
}
await $.exec('git', { args: ['check-ref-format', '--branch', branch], shell: false });
await $.exec('git', { args: ['show', '--stat', '--end-of-options', branch], shell: false });
```

셸 명령어의 경우 태그드 보간(tagged interpolation)이 대상 셸에 맞게 값을 이스케이프합니다. 스크립트가 셸 구문과 실행 파일 이름을 직접 소유합니다.

```typescript
import { $ } from '@xec-sh/core';

const fileName = process.argv[2];
if (!fileName) throw new Error('Provide a file name');
await $`ls -ld -- ${fileName}`;
```

특정 디렉터리로 제한된 파일 접근의 경우 실제 경로(real path)를 해석하고 포함 여부를 검증하세요. 다음 읽기 작업은 검사 이후 다른 주체가 경로를 교체할 수 없도록 해당 디렉터리와 상위 디렉터리가 신뢰할 수 있는 계정 소유여야 합니다.

```typescript
import { realpath, readFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';

const root = await realpath('./reports');
const requested = process.argv[2];
if (!requested) throw new Error('Provide a report path');
const file = await realpath(resolve(root, requested));
const inside = relative(root, file);
if (!inside || isAbsolute(inside) || inside === '..' || inside.startsWith(`..${sep}`)) {
  throw new Error('Report must be inside the configured directory');
}
const content = await readFile(file, 'utf8');
console.log(content);
```

명령어 타임아웃과 출력 제한은 리소스 사용량을 제한하며, 프로세스 권한 범위 내에서 작동합니다. 신뢰할 수 없는 프로그램을 실행할 때는 OS 샌드박스, 컨테이너 정책 또는 전용 계정을 사용하세요.

### 3단계: 안전한 SSH 및 원격 연결 {#step-3-secure-ssh-and-remote-connections}

독립적으로 검증된 식별자가 채워진 `known_hosts` 파일을 사용하세요. Xec의 엄격 모드(strict mode)는 알 수 없거나 변경된 키를 거부합니다.

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $, dispose } from '@xec-sh/core';

const server = $.ssh({
  host: 'deploy.example.com',
  username: 'deploy',
  privateKeyPath: join(homedir(), '.ssh', 'deploy_ed25519'),
  knownHostsPath: join(homedir(), '.ssh', 'known_hosts'),
  hostKeyChecking: 'strict',
});

try {
  console.log(await server`id -un`.timeout('10s').text());
} finally {
  await dispose();
}
```

호스트 키가 변경된 경우 서버의 신뢰할 수 있는 관리 채널을 통해 검증해야 합니다. `ssh-keyscan`으로 후보 키를 수집할 수는 있지만, 독립적인 검증 없이 그 출력을 수락하면 테스트 중인 네트워크 경로를 그대로 신뢰하게 됩니다. 전용 배포 키를 사용하고 원격 계정의 권한을 제한하세요.

### 4단계: 안전한 파일 작업 {#step-4-secure-file-operations}

임시 자격 증명은 비공개 디렉터리 내부에 만들고, 배타적 생성(exclusive creation)을 사용하며, 정리(cleanup)를 `await`하세요. 이 예제는 인위적인 자격 증명을 새로 만든 자체 디렉터리 안에만 기록합니다.

```typescript
import { chmod, mkdtemp, open, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = await mkdtemp(join(tmpdir(), 'xec-private-'));
try {
  await chmod(directory, 0o700);
  const file = await open(join(directory, 'credential.txt'), 'wx', 0o600);
  try {
    await file.writeFile('synthetic-example-credential', 'utf8');
    await file.sync();
  } finally {
    await file.close();
  }
} finally {
  await rm(directory, { recursive: true });
}
```

표시된 권한은 POSIX 파일시스템에 적용됩니다. Windows에서는 이에 상응하는 ACL을 구성하세요. 파일을 삭제하면 디렉터리 항목이 해제됩니다. 스냅샷, 백업 및 저장 장치에 보관된 사본은 저장 시 암호화(encryption at rest)와 키 수명 주기 정책으로 보호할 수 있습니다.

### 5단계: 감사 로깅 및 모니터링 {#step-5-audit-logging-and-monitoring}

엔진 이벤트를 구독하고 작고 명시적인 스키마를 기록하세요. Core는 명령어 이벤트를 마스킹합니다. 애플리케이션이 추가하는 컨텍스트에는 자격 증명이나 전체 환경 변수 대신 식별자와 결과만 포함해야 합니다.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ defaultTimeout: '10s' });
engine.on('command:start', event => {
  console.log(JSON.stringify({
    event: 'command:start',
    at: event.timestamp,
    adapter: event.adapter,
    command: event.command,
  }));
});
engine.on('command:complete', event => {
  console.log(JSON.stringify({
    event: 'command:complete',
    at: event.timestamp,
    duration: event.duration,
    exitCode: event.exitCode,
  }));
});
engine.on('command:error', event => {
  console.error(JSON.stringify({ event: 'command:error', at: event.timestamp, error: event.error }));
});

try {
  await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
} finally {
  await engine.dispose();
}
```

이러한 레코드를 환경의 로깅 서비스로 전달하고 보존 기간, 접근 제어 및 전송 모니터링을 구성하세요.

## 모범 사례 {#best-practices}

- 원격 대상, 호스트 식별자 및 배포 아티팩트를 고정(pin)하세요.
- 비밀 값은 공유 공급자와 마스킹 흐름 내에 유지하세요.
- 자동화에는 필요한 범위의 권한만 가진 전용 자격 증명을 부여하세요.
- 대상 프로그램이 지원한다면 자격 증명 전달에 표준 입력을 사용하세요.
- 명령어가 상태를 변경하기 전에 경로와 작업 이름을 검증하세요.
- 프로세스 종료를 `await`하고 애플리케이션의 결과 상태를 확인하세요.

## 흔한 함정 {#common-pitfalls}

명령어 차단 목록(blocklist) 방식은 대체 구문과 다른 실행 파일을 사용할 여지를 남깁니다. 허용된 작업을 직접 정의하고 그 인수를 검증하세요. 임의의 코드를 실행해야 한다면 OS 또는 컨테이너 경계에서 격리를 강제하세요.

전송 타임아웃은 원격 변경(mutation)의 결과를 알 수 없는 상태로 남길 수 있습니다. 재시도를 결정하기 전에 애플리케이션의 영구 상태를 점검하세요. [오류 처리](./error-handling.md)

## 문제 해결 {#troubleshooting}

### 문제: 권한 거부 오류 {#issue-permission-denied-errors}

권한을 변경하기 전에 의도한 계정과 파일 권한을 먼저 확인하세요.

```bash
id
ls -ld ~/.ssh
ls -l ~/.ssh/deploy_ed25519
```

소유된 POSIX 배포 키의 일반적인 권한은 `.ssh`에 `0700`, 개인 키에 `0600`입니다. 의도한 파일만 조정하세요.

### 문제: SSH 키 인증 실패 {#issue-ssh-key-authentication-failing}

키 경로, 원격 사용자 이름 및 검증된 호스트 항목을 확인하세요. 서버의 접근 정책에서도 동일한 계정과 키를 사용하도록 하세요.

```bash
ssh-keygen -F deploy.example.com -f ~/.ssh/known_hosts
ssh -o StrictHostKeyChecking=yes -i ~/.ssh/deploy_ed25519 deploy@deploy.example.com id -un
```

### 문제: 비밀 값을 찾을 수 없음 {#issue-secret-not-found}

값을 출력하지 않고 존재 여부만 테스트하세요.

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
console.log(await secrets.has('registry-token') ? 'Credential configured' : 'Credential missing');
```

이 공급자는 `SECRET_REGISTRY_TOKEN`을 사용합니다. 자격 증명이 다른 접두사나 다른 공급자 아래에 저장된 경우 공급자 설정을 점검하세요.

### 문제: 감사 로그가 너무 커짐 {#issue-audit-log-growing-too-large}

로그 수집기에서 로테이션과 보존 정책을 설정하세요. 로컬 레코드를 폐기하기 전에 전송 여부를 확인하고, 배포 복구에 필요한 레코드는 보존하세요.

## 관련 가이드 {#related-guides}

- [비밀 공급자](../../ops/secrets.md)
- [오류 처리](./error-handling.md)
- [서버 관리](../infrastructure/server-management.md)
