---
title: "SSH 라이브러리"
description: "Xec 명령 실행과 독립적으로 타입이 지정된 연결, 채널, SFTP 및 포워딩을 위해 @xec-sh/ssh를 사용합니다."
slug: "/ko/docs/ssh/overview"
locale: "ko"
canonicalId: "ssh/overview"
canonicalSha256: "0acf72fb7148b98e"
---

# SSH 라이브러리 {#ssh-library}

`@xec-sh/ssh`는 Xec Core가 사용하는 연결 및 프로토콜 계층입니다. 터미널, 파일 관리자, 전송 서비스 또는 SSH 채널을 직접 소유해야 하는 애플리케이션을 구축할 때 사용하십시오. 명령 자동화에는 [SSH 대상](../targets/ssh/overview.md)을 사용하십시오. Core는 인자 이스케이프, 작업 디렉터리, 환경 변수, sudo 정책 및 공통 실행 결과를 추가로 제공합니다.

**사용 가능 버전:** `@xec-sh/ssh`는 Xec 0.13.0부터 게시됩니다. 이 가이드를 사용할 때는 해당 버전 이상을 고정하십시오. Xec 0.12.0에는 SSH 패키지가 포함되어 있지 않습니다.

## 단일 연결로 시작하기 {#start-with-one-connection}

다음 예제는 소켓이 이미 구성된 에이전트를 사용합니다. 먼저 독립적으로 검증된 서버 키를 `~/.ssh/known_hosts`에 프로비저닝하십시오.

```typescript
import { SSHClient } from '@xec-sh/ssh';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const ssh = await new SSHClient().connect({
  host: 'build.example.net',
  username: 'builder',
  agent,
  hostKeyChecking: 'strict',
  readyTimeout: 10_000,
});

try {
  const result = await ssh.exec('uname -s', {
    signal: AbortSignal.timeout(10_000),
    maxBuffer: 64 * 1024,
  });
  if (result.code !== 0) throw new Error('The remote command did not exit successfully');
  process.stdout.write(result.stdout);
} finally {
  ssh.dispose();
}
```

`exec`는 원격 서버가 해석하는 완전한 명령 문자열을 받습니다. 해당 문자열에 삽입된 임의의 텍스트를 자동으로 이스케이프하지 않습니다. 동적 인자에는 Core의 태그드 템플릿을 사용하는 것이 좋습니다. 반환된 출력은 공백을 보존합니다. 원격의 0이 아닌 종료 코드는 결과 객체로 반환되며, 완료 확인 응답(acknowledgement)이 손실되면 명시적인 알 수 없는 결과(unknown-outcome) 오류로 거부(reject)됩니다.

## 소유 API 선택 {#choose-the-owning-api}

| 요구 사항 | 공개 진입점 |
| --- | --- |
| 따옴표 처리된 인자와 공통 결과로 명령 실행 | `@xec-sh/core`의 `$` |
| 연결과 해당 채널 소유 | `@xec-sh/ssh`의 `SSHClient` |
| 제한된 용량으로 인증된 연결 공유 | `SSHConnectionPool` |
| 연결 없이 키 확인 | `SSHKeyValidator` |
| 명시적 호스트 신뢰 검사 또는 유지 관리 | `KnownHostsVerifier` 및 `sshHostFingerprint` |
| 애플리케이션 제어 서명 구현 | `SSHAgent` |
| 배포 및 복구 가능한 워크플로 오케스트레이션 | `@xec-sh/ops` |

이 패키지는 인증, 호스트 신뢰, 멀티플렉싱, 채널 제한, SFTP, 포워딩 및 전송 정리를 담당합니다. Core는 두 번째 풀이나 프로토콜 래퍼를 유지하지 않고 이 구현을 사용합니다. 프로토콜 내부 구현은 공개 패키지 내보내기(export)를 제공하지 않습니다.

## 런타임 계약 {#runtime-contract}

Node.js 최소 지원 버전은 20.19.0입니다. 이 구현은 ESM과 표준 `node:crypto`, `node:net`, `node:fs` 및 `node:stream` API를 사용합니다. C++ 애드온, NAN 종속성, WASM 암호화 또는 설치 시점 컴파일을 포함하지 않습니다.

Bun과 Deno는 각각의 Node 호환성 API를 사용하므로 사용하려는 릴리스에 대한 상호 운용성 검증이 필요합니다. 알고리즘 가용성은 버전 번호에서 추론하지 않고 실제 런타임 기능으로부터 감지됩니다. 누락된 기능은 협상에서 해당 알고리즘을 제외하며, 더 약한 대체 알고리즘을 선택하지 않습니다.

이 패키지는 클라이언트 라이브러리입니다. SSH 서버를 노출하거나 OpenSSH 구성 파일 인터프리터를 재현하거나 브라우저 SSH 전송을 구현하지 않습니다. 비공개 구현 테스트가 모든 운영 체제나 서버에 대한 인증을 의미하지는 않습니다.

## 관련 문서 {#see-also}

- [연결 및 실패](./connections.md)
- [채널 및 파일](./channels-and-files.md)
- [신뢰 및 암호화](./security.md)
- [ssh2와의 비교 및 마이그레이션](./comparison.md)
