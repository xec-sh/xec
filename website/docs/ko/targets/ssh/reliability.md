---
sidebar_position: 8
title: "SSH 안정성 및 소유권"
description: "연결 정책, 제한된 작업 및 명확한 실패 보고를 소유하는 Xec의 SSH 처리 방식"
slug: "/ko/docs/targets/ssh/reliability"
locale: "ko"
canonicalId: "targets/ssh/reliability"
canonicalSha256: "bc489996c07a4235"
---

# SSH 안정성 및 소유권 {#ssh-reliability-and-ownership}

대상 중심 작업에는 `@xec-sh/core`를 사용하고, 애플리케이션에서 대화형 채널이나 전체 SFTP 클라이언트가 필요한 경우에는 `@xec-sh/ssh`를 사용하세요. 공개 타입, 인증 어댑터 및 작업 수명은 Xec이 소유합니다. 애플리케이션은 소유된 SSH 패키지와 그 계약을 임포트하며, 비공개 프로토콜은 ssh2에서 파생되었습니다. 시스템 SSH 실행 파일이나 별도의 전송 타입은 필요하지 않습니다. 이 페이지는 게시된 0.13.0 API를 설명합니다.

## 명령 및 불확실한 결과 {#commands-and-uncertain-outcomes}

명령이 성공하려면 종료 상태 또는 시그널과 완료된 채널 전달이 필요합니다. 둘 중 하나 없이 닫힌 채널은 `EXECUTION_OUTCOME_UNKNOWN`, `kind: 'outcome-unknown'`, `recoverable: false`로 실패합니다. 명령 디스패치 후 연결이나 확인 응답(acknowledgement)이 손실된 경우에도 마찬가지입니다. 어댑터도 `.retry()`도 해당 작업을 다시 실행하지 않습니다. 이는 응답이 손실되었다는 이유만으로 배포나 데이터베이스 변경이 두 번 실행되는 것을 방지합니다.

연결 수립은 디스패치 전에 재시도할 수 있습니다. 명시적인 채널 열기 거부는 명령이 시작되지 않았기 때문에 제한된 예산 내에서 재시도할 수 있습니다. 실행이 이미 시작되었을 가능성이 있는 시점부터는 복구를 위해 실제 효과를 검사하거나 애플리케이션 수준의 작업 ID와 영구 수신 확인(durable receipt)을 사용해야 합니다.

`SSHClient.exec`는 기본적으로 스트림당 보관되는 출력을 10 MiB로 제한합니다. `maxBuffer`를 구성하거나 스트리밍 소비자와 함께 `collectStdout: false` / `collectStderr: false`를 사용하세요. UTF-8 출력은 패킷 조립 후 디코딩되며, `Buffer` 입력은 바이트를 그대로 유지합니다. `AbortSignal`은 대기 중인 작업과 실행 중인 작업을 모두 취소하지만, 원격 프로세스나 그 하위 프로세스가 종료되었음을 보장하지는 않습니다.

## 관리형 파일 전송 {#managed-file-transfers}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'storage.example.com', username: 'deploy', hostKeyChecking: 'strict' });
const controller = new AbortController();
await remote.downloadDirectory('/srv/assets', './assets', {
  signal: controller.signal,
  timeoutMs: 15_000,
  operationTimeoutMs: 30_000,
  maxPendingRequests: 64,
  concurrency: 4,
  validate: path => !path.endsWith('.tmp'),
});
```

동일한 요청 옵션이 `uploadFile`, `downloadFile`, `uploadDirectory`에 적용됩니다. `timeoutMs`는 서브시스템 열기를 제한하고, `operationTimeoutMs`는 요청 비활성 시간을 측정합니다. 전송 진행 상황은 비활성 데드라인을 갱신합니다. 취소 또는 멈춘 요청은 관련 없는 SSH 채널을 닫지 않으면서 해당 SFTP 서브시스템을 닫고 대기 중인 모든 작업을 종료 처리합니다. 스트림은 소비자 백프레셔를 준수하므로, 열려 있는 유휴 라이터는 호출자가 더 많은 데이터를 공급하지 않았다는 이유만으로 타임아웃되지 않습니다.

기본값은 서브시스템 열기 15초, 요청 진행 없음 30초, 서브시스템당 대기 요청/스트림 256개입니다. 파일 작업은 정리가 완료될 때까지 풀링된 연결을 유지하며, 유휴 풀 축출(eviction)이 작업을 중단시킬 수 없습니다. 실패한 배치는 새 작업 디스패치를 중지하고 서브시스템을 해제하기 전에 이미 디스패치된 작업을 드레인합니다. 고수준 디렉터리 전송은 부분 복사를 성공으로 조용히 처리하는 대신 불완전한 전송에서 거부(reject)합니다.

중단된 쓰기는 알 수 없는 결과(unknown outcome)를 보고합니다: 대상에 바이트가 이미 존재할 수 있습니다. 전송은 원자적 교체, 스냅샷, 재개 가능한 트랜잭션 또는 자동 교차 서버 복제가 아닙니다. 재시도하기 전에 애플리케이션 정책에 따라 부분 대상을 확인하거나 제거하세요. 숨김 파일과 빈 디렉터리는 포함되며, 심볼릭 링크와 특수 파일은 복사되지 않습니다. 경로 구분자가 포함된 다운로드된 디렉터리 이름은 거부됩니다. 호출자는 여전히 신뢰할 수 있는 로컬 대상을 선택해야 합니다: 이 헬퍼들은 파일시스템 샌드박스가 아니며 동시에 수정되는 로컬 디렉터리를 심볼릭 링크 치환으로부터 보호하지 않습니다.

## 연결 및 리버스 리스너 {#connections-and-reverse-listeners}

`connectionPool.maxConnections`는 준비된 연결**과 진행 중인 핸드셰이크**를 제한합니다(기본값 10). 명령, 전송 및 로컬 터널은 연결이 축출되기 전에 임대(lease)를 획득합니다. 용량이 찼을 때 Xec은 유휴 연결을 교체할 수 있지만, 모든 슬롯이 사용 중이면 새 작업은 `ENOBUFS`로 실패합니다. 작업을 취소하거나 완료하거나 예산을 명시적으로 늘리세요. 재사용을 비활성화해도 연결을 추적하고 예산을 적용하며 마지막 작업 후 연결을 닫습니다. `dispose()`는 최종적이며 대기 중인 핸드셰이크를 취소하므로, 새 수명 주기를 위해서는 새 어댑터를 생성하세요.

풀 진단은 활성 임대가 있는 연결을 활성(active)으로, 임대되지 않은 연결을 유휴(idle)로 계산합니다. SSH 프로토콜 킵얼라이브는 대상에서 명령을 실행하지 않고 활성 상태를 확인합니다. 만료된 유휴 연결과 해당 대상별 잠금 상태는 회수되며, 정리는 활성 잠금 큐를 분리할 수 없습니다.

리버스 터널은 다른 작업과 동일한 대상, 자격 증명, 호스트 검증 및 연결 예산을 사용하여 **전용 연결**을 소유합니다. 이는 불확실한 전역 SSH 요청을 명령 및 전송으로부터 격리합니다. `reverseTunnel({ remotePort: 0, localPort: 3000, timeoutMs: 15_000, signal })`은 서버가 확인한 포트를 기다립니다. `timeoutMs`는 인증 후 할당 확인 응답을 제한하고, 연결의 `readyTimeout`은 인증을 제한합니다. 취소는 이미 반환된 터널이 아니라 연결 수립 및 할당에 적용되므로 해당 터널은 명시적으로 닫으세요.

`SSHClient.forwardIn(address, port, onConnection, request)`와 `forwardInStreamLocal(path, onConnection, request)`는 동일한 15초 기본 확인 응답 데드라인을 사용합니다. 명시적인 서버 거부는 저수준 연결을 재사용 가능한 상태로 남깁니다. 디스패치 후 타임아웃, 연결 끊김 또는 취소는 `SSH_OUTCOME_UNKNOWN`(Core에서는 `EXECUTION_OUTCOME_UNKNOWN`으로 매핑됨)을 보고하고 해당 연결을 무효화합니다. 리스너가 원격에 이미 존재할 수 있고 SSH 전역 응답에는 요청 ID가 없기 때문입니다. 지연된 응답이 리스너를 되살릴 수는 없습니다. 클라이언트를 공유하는 저수준 호출자는 이러한 연결 전체 실패를 고려해야 하며, 리버스 리스너에는 전용 클라이언트를 사용하세요.

성공적인 `close()`는 바인딩 해제 확인 응답을 기다립니다. 바인딩 해제가 거부되거나 타임아웃되면 핸들은 소유된 상태로 유지되며 닫기를 재시도할 수 있습니다. `closed`는 전송이 사라질 때도 리졸브되는데, 이는 네트워크 분할 중 즉각적인 원격 정리에 대한 증명이 아니라 **로컬 소유권** 해제를 의미합니다. 결과가 불명확한 할당을 맹목적으로 반복하지 마세요.

## 대화형 및 고급 클라이언트 {#interactive-and-advanced-clients}

```typescript
import { SSHClient, type SFTPClient, type SSHChannel } from '@xec-sh/ssh';

const ssh = await new SSHClient().connect({
  host: 'storage.example.com', username: 'deploy',
  agent: process.env['SSH_AUTH_SOCK'], hostKeyChecking: 'strict',
});
try {
  ssh.connection?.once('close', () => console.error('SSH connection closed'));
  await ssh.withSFTP(async (sftp: SFTPClient) => {
    await new Promise<void>((resolve, reject) => sftp.stat('/srv/assets', error => error ? reject(error) : resolve()));
  }, { operationTimeoutMs: 10_000 });
  await ssh.withShell(async (channel: SSHChannel) => {
    channel.setWindow(40, 120, 0, 0);
    await new Promise<void>((resolve, reject) => {
      channel.once('close', () => resolve()); channel.once('error', reject);
      channel.end('exit\n');
    });
  }, { term: 'xterm-256color' });
} finally { ssh.dispose(); }
```

클라이언트는 셸, exec, 서브시스템, TCP 및 Unix 소켓 포워딩, 리버스 포워딩, SFTP 스트림/핸들/메타데이터/확장, 키보드 대화형 인증, 호스트 키 핀(pin), 사용자 지정 에이전트를 제공합니다. 하드웨어 기반 또는 애플리케이션 제어 서명자를 구현하려면 `SSHAgent`를 임포트하세요. Xec이 이를 전송에 맞게 어댑팅합니다. `connection`은 수명 주기 이벤트만 노출합니다. 직접 전송 호출은 `requestSubsystem`, `setNoDelay`, `denyNewSessions`, `requestSFTP`, 포워딩 또는 명령 메서드로 대체하세요. 기존 클라이언트를 다른 호스트에 연결하기 전에 폐기(dispose)하세요. 직접적인 `SSHAdapter.tunnel` 및 `reverseTunnel` 호출에는 명시적 대상 인수가 필요하며, 자동 대상 바인딩에는 `$.ssh(target).tunnel(...)`을 사용하세요. 사전에 명령을 실행하는 방식은 더 이상 포워딩 대상을 선택하지 않습니다.

누락된 파일과 연결 오류를 구별하려면 `stat`을 사용하세요. 호환성 `exists` 콜백도 두 번째 인수로 선택적 오류를 제공합니다. 부정 불리언 값만으로는 파일이 부재함을 입증할 수 없습니다.

## 단일 연결 계약 {#one-connection-contract}

`$.ssh(...)`, `SSHAdapter` 대상 및 `SSHClient.connect(...)`는 Xec의 `SSHConnectionConfig`를 공유합니다. 에이전트 소켓과 일반 `SSHAgent` 객체, 키보드 대화형 핸들러, 명시적 호스트 지문(fingerprint), 알고리즘 및 핸드셰이크 취소에는 전송 라이브러리 임포트가 필요하지 않습니다. 어댑터 기본값은 공통 정책을 제공하며, 정의된 대상 옵션이 이를 재정의합니다.

```typescript
import { $ } from '@xec-sh/core';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const host = $.ssh({
  host: 'build.example.net',
  username: 'builder',
  agent,
  expectedHostFingerprint: 'SHA256:replace-with-an-independently-verified-pin',
  readyTimeout: 10_000,
});
await host`uname -s`;
```

풀 ID는 에이전트/콜백 ID 및 알고리즘 제약을 포함한 유효 연결 정책을 포괄합니다. 키 파일은 획득 전에 읽히므로 교체된 키 바이트가 이전 연결을 대여할 수 없습니다. 제공된 소켓은 배타적으로 유지됩니다. 취소된 대여는 기존의 인증된 소켓을 획득할 수 없습니다. 명령 타임아웃은 해당 채널을 취소하며, 반복된 실패는 남은 사용자가 끝난 후 연결을 회수(retire)합니다. 현재 호스트 신뢰는 각 재사용 전에 다시 검증되며, 에이전트나 권한을 해지해도 활성 작업이 소급 중지되지는 않습니다. 애플리케이션 정책에 따라 해당 세션을 폐기하세요.

## 소유된 전송 및 릴리스 아티팩트 {#transport-patches-and-release-artifacts}

프로토콜과 저수준 수명 주기는 `@xec-sh/ssh`에 속합니다. Core는 해당 패키지에 위임하며, 루트 전용 종속성 패치, 전송 번들링 및 특수 프리팩(prepack) 복사는 제거되었습니다. 소스 출처, 구체적인 수정 사항 및 의도적인 호환성 변경 사항은 [비교 문서](../../ssh/comparison.md)를 참조하세요.

SSH 릴리스 게이트는 게시용으로 승인된 정확한 Core 및 SSH 아카이브를 설치하고 공개 API, 엄격한 선언 및 적대적 피어(hostile-peer) 동작을 확인합니다. 개발 체크아웃에서는 동일한 명령으로 기존 빌드를 한 번 패키징할 수 있습니다. 릴리스 준비 단계는 이미 패키징된 파일을 제공하며, 승인 단계에서는 이를 다시 빌드하거나 다시 패키징하지 않습니다. 합성 네트워크 검사는 Docker나 작동하는 애플리케이션 자격 증명 없이 루프백과 외부 데드라인을 사용합니다.

## 검증 및 한계 {#verification-and-limits}

네이티브 프로토콜 테스트는 암호화, 키, 에이전트 프레이밍, 리키잉(rekeying), 채널 크레딧 및 SFTP 확인 응답을 검증합니다. 수명 주기 테스트는 누락된 콜백, 취소, 손실된 응답, 제한된 큐 및 파일시스템 경로를 다룹니다. OpenSSH 상호운용성 픽스처는 별도의 스위트이며, 필요한 픽스처를 사용할 수 없으면 통과한 테스트가 아니라 설정 실패로 처리됩니다.

이는 시나리오별 검사이지 가능한 모든 프로토콜 결함이 제거되었다는 주장은 아닙니다. 게시와 플릿(fleet) 활성화에는 별도의 증거 및 권한 경계가 있습니다.

## 참고 자료 {#see-also}

- [SSH 라이브러리](../../ssh/overview.md)
- [신뢰 및 암호화](../../ssh/security.md)
- [ssh2와의 비교](../../ssh/comparison.md)
