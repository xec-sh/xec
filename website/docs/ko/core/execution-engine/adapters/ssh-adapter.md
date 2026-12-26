---
title: "SSH 어댑터"
description: "Xec SSH API, 소유권 규칙 및 전체 사용 가이드 링크"
slug: "/ko/docs/core/execution-engine/adapters/ssh-adapter"
locale: "ko"
canonicalId: "core/execution-engine/adapters/ssh-adapter"
canonicalSha256: "ca5af09f43ea8d07"
---

# SSH 어댑터 {#ssh-adapter}

명령어 실행, 파일 전송 및 터널링을 위해 SSH 타깃을 사용하세요. 어댑터는 명령어 구성, 출력 전달 및 실행 결과를 담당하고, `@xec-sh/ssh`는 호스트 신뢰 검증, 연결 풀링 및 채널 수명 주기를 담당합니다. 배포된 0.13.0 경계에서는 Core에 중복되어 있던 저수준 메커니즘을 제거했습니다.

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'app.example.com', username: 'deploy', hostKeyChecking: 'strict' });
await remote.cd('/srv/app').timeout('30s')`./check-health`;
await remote.uploadDirectory('./dist', '/srv/app/candidate', { concurrency: 4 });
await remote.downloadDirectory('/srv/app/reports', './reports', { operationTimeoutMs: 30_000 });
```

| API | 소유권 및 결과 |
| --- | --- |
| `$.ssh(target)` | 호출 가능한 타깃 컨텍스트. 구성 메서드는 타깃과 SSH 헬퍼를 보존합니다. |
| `uploadFile`, `downloadFile` | 취소, 비활성 제한(inactivity limits) 및 유지된 풀 리스(pool lease)를 지원하는 SFTP 전송. |
| `uploadDirectory`, `downloadDirectory` | 숨김 파일과 빈 디렉터리를 포함한 제한된 동시 복사. 불완전한 전송은 거부됩니다. |
| `tunnel`, `reverseTunnel` | 명시적 타깃, 종료 확인(close acknowledgement), `closed` 프로미스 및 유지된 연결 리스. |
| `@xec-sh/ssh`의 `SSHClient` | 채널, SFTP, 커스텀 인증, 서브시스템 및 포워딩을 위한 고급 클라이언트. |
| `SSHAgent`, `SSHChannel`, `SFTPClient` | 공개 Xec 계약. 추가 전송 타입 의존성이 없습니다. |

중단된 명령어는 결과를 알 수 없는(unknown outcome) 상태가 될 수 있습니다. Xec은 이러한 상태를 보고하며 자동으로 명령을 재실행하지 않습니다. 파일 전송이 중단되면 대상 위치에 일부 파일만 남을 수 있습니다. 복구 로직을 설계하기 전에 [신뢰성 및 소유권](../../../targets/ssh/reliability.md)을 참조하세요.

- [타깃 개요](../../../targets/ssh/overview.md): 명령어, 파일 작업 및 이벤트.
- [연결 구성](../../../targets/ssh/connection-config.md): 풀 수명 및 타임아웃.
- [인증](../../../targets/ssh/authentication.md): 키, 에이전트 및 호스트 검증.
- [대화형 셸](../../../targets/ssh/interactive-shell.md): PTY, 크기 조정 및 취소.
- [터널링](../../../targets/ssh/tunneling.md): 로컬 및 역방향(reverse) 포워딩.
- [배치 작업](../../../targets/ssh/batch-operations.md): 다중 타깃 및 동시성.
- [Sudo 보안](../../../targets/ssh/sudo-security.md): 권한 상승 및 자격 증명 전달.
