---
sidebar_position: 8
title: "대화형 SSH 셸"
description: "취소 처리와 제한된 셸 요청을 지원하는 고정(pinned) 대화형 PTY에 기존 Xec SSHClient 연결을 사용합니다."
slug: "/ko/docs/targets/ssh/interactive-shell"
locale: "ko"
canonicalId: "targets/ssh/interactive-shell"
canonicalSha256: "452cbfc9c8cd3203"
---

# 대화형 SSH 셸 {#interactive-ssh-shells}

대화형 터미널을 구축할 때는 기존 SSH 구현을 직접 임포트하십시오.

```typescript
import { SSHClient, sshHostFingerprint } from '@xec-sh/ssh';
```

게시된 0.13.0 패키지는 Core의 SSH 어댑터가 사용하는 것과 동일한 클라이언트와 풀을 소유합니다. 공개 경계에 대해서는 [라이브러리 가이드](../../ssh/overview.md)를 참조하십시오.

## 자격 증명을 보내기 전에 호스트 고정하기 {#pin-the-host-before-sending-credentials}

`SSHClient.probeHostKey({ host, port?, timeoutMs?, signal? })`는 인증하지 않고 SHA256 호스트 지문을 관측합니다. 관측된 값은 독립적인 출처와 비교하기 전까지는 신뢰할 수 없습니다. `sshHostFingerprint(rawPublicKey)`는 바이너리 공개 키에서 동일한 OpenSSH 형식 지문을 계산하며, authorized key 텍스트 줄은 먼저 base64에서 디코딩해야 합니다.

미리 검증된 지문을 `connect`에 전달하십시오.

```typescript
import { SSHClient } from '@xec-sh/ssh';

const privateKey = process.env.SSH_PRIVATE_KEY;
const fingerprint = process.env.SSH_HOST_FINGERPRINT;
if (!privateKey || !fingerprint) throw new Error('Provide a private key and independently verified fingerprint');
const ssh = new SSHClient();
try {
  await ssh.connect({
    host: 'edge-1.example.com',
    username: 'operator',
    privateKey,
    expectedHostFingerprint: fingerprint,
    readyTimeout: 20_000,
    signal: AbortSignal.timeout(20_000),
  });
  const shell = await ssh.requestShell(
    { term: 'xterm-256color', cols: 100, rows: 30 },
    { timeoutMs: 15_000 },
  );
  shell.on('data', (bytes: Buffer) => process.stdout.write(bytes));
  shell.stderr.on('data', (bytes: Buffer) => process.stderr.write(bytes));
  shell.setWindow(40, 120, 0, 0); // rows, columns, pixel height, pixel width
  shell.write("printf 'connected\\n'\n");
  await new Promise<void>((resolve, reject) => {
    shell.once('close', () => resolve());
    shell.once('error', reject);
    shell.end('exit\n');
  });
} finally {
  ssh.dispose(true);
}
```

이 예제를 사용하기 전에 두 구성 값이 모두 존재하도록 요구하십시오. 고정(pin) 값이 없으면 클라이언트는 기본적으로 엄격한 known-host 검증을 수행합니다. 독립적인 검증 없이 `probeHostKey()`의 결과를 신뢰된 고정 값으로 직접 할당하지 마십시오.

고정 값이 일치하지 않으면 인증 전에 `EHOSTKEY`로 실패합니다. `expectedHostFingerprint`는 사용자 정의 `hostVerifier`와 함께 사용할 수 없으며, 원시(raw) 키를 해시합니다. 레거시 `hostHash` 옵션은 거부됩니다. 기존 어댑터 사용자는 `hostKeyChecking`과 `knownHostsPath`를 유지할 수 있습니다. 신뢰 정책은 풀 키에 포함되며 재연결 시에도 보존됩니다.

## 수명 주기 및 바이트 처리 {#lifecycle-and-byte-handling}

`connect`는 연결 설정을 위한 AbortSignal을 받습니다. `requestShell`은 자체 `{ timeoutMs, signal }`을 받으며 기본 타임아웃은 15초입니다. 타임아웃, 중단(abort) 또는 닫힌 연결이 발생하면 요청을 거부하고, 리스너를 제거하며, 늦게 도착한 채널을 파기(destroy)합니다. 이 옵션들은 설정 단계의 경계를 정하며, 이미 수립된 셸의 수명 주기는 호출자가 소유합니다.

`dispose()`는 정상적인 연결 해제를 요청하며 1초의 폴백을 가집니다. `dispose(true)`는 연결을 즉시 파기합니다. 소유자가 떠나거나 권한을 상실하면 항상 dispose를 호출하십시오. 대화형 명령은 연결 실패 후 자동으로 재실행되어서는 안 됩니다.

터미널 출력은 스트리밍 디코더나 터미널 에뮬레이터에 도달할 때까지 바이트 형태로 유지하십시오. 입력을 받을 때는 채널의 백프레셔(backpressure)를 사용하십시오. 이 API를 원격으로 노출하는 애플리케이션은 권한 부여, 호스트 신뢰 저장소, 소유자별 세션 제한, 출력 제한, 연결 해제 타임아웃 및 감사(audit)도 함께 구현해야 합니다. Omnitron의 터미널 서비스가 이러한 소비자의 한 예이며, 이러한 제어 평면(control-plane) 관심사는 Xec의 전송 구현에 속하지 않습니다.
