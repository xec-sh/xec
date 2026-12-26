---
title: "채널과 파일"
description: "명시적인 소유권과 제한된 정리로 타입이 지정된 PTY, SFTP 스트림 및 포워딩 사용하기."
slug: "/ko/docs/ssh/channels-and-files"
locale: "ko"
canonicalId: "ssh/channels-and-files"
canonicalSha256: "df41c98cd07f508a"
---

# 채널과 파일 {#channels-and-files}

명령, 대화형 터미널, 파일 전송 및 포워딩은 하나의 SSH 연결 구현을 공유합니다. 리소스의 수명을 이를 소유한 콜백 내부에 유지하거나, 반환된 핸들을 명시적으로 해제(dispose)하세요.

## 대화형 채널 {#interactive-channels}

`withShell`은 콜백의 수명 동안 PTY를 소유합니다. 반환하기 전에 원격 채널이 닫힐 때까지 기다리세요. 요청 타임아웃은 여는 작업(opening)의 상한을 정하며, 애플리케이션은 반환된 채널의 사용을 별도로 제한합니다:

```typescript
import { once } from 'node:events';
import { SSHClient } from '@xec-sh/ssh';

async function terminalProbe(ssh: SSHClient): Promise<void> {
  const signal = AbortSignal.timeout(10_000);
  await ssh.withShell(async channel => {
    channel.setWindow(40, 120, 0, 0);
    const closed = once(channel, 'close', { signal });
    channel.end('exit\n');
    await closed;
  }, { term: 'xterm-256color' }, { timeoutMs: 5_000, signal });
}
```

콜백 범위를 넘어 다른 소유자가 채널을 필요로 하는 경우 `requestShell`을 사용하세요. 채널은 stdout, stderr, 크기 조정(resize) 및 시그널(signal) 작업을 갖춘 타입이 지정된 양방향 스트림입니다. 시그널 전송은 원격 동작을 요청할 뿐이며, 전달이나 종료를 증명하지는 않습니다. 쓰기 전에 오류 및 종료 리스너를 연결하세요. 요청 시그널은 열기를 중단시키며, 핸드오프 후에는 채널 소유자가 지속적인 수명을 관리해야 합니다. 예제에서는 동일한 시그널이 종료 대기 시간을 제한하며, 콜백이 정산(settle)되면 `withShell`이 채널을 파괴합니다.

터미널 애플리케이션의 전체 연결 및 고정 키(pinned-key) 예제는 [대화형 SSH](../targets/ssh/interactive-shell.md)를 참조하세요.

## SFTP 스트림 {#sftp-streams}

읽기 오류, 쓰기 오류 및 백프레셔가 동일한 소유자에게 도달하도록 Node 스트림 합성을 사용하세요:

```typescript
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { SSHClient } from '@xec-sh/ssh';

async function download(ssh: SSHClient, destination: string): Promise<void> {
  await ssh.withSFTP(async sftp => {
    await pipeline(
      sftp.createReadStream('/srv/export/data.csv'),
      createWriteStream(destination, { flags: 'wx', mode: 0o600 }),
    );
  }, {
    signal: AbortSignal.timeout(60_000),
    operationTimeoutMs: 15_000,
    maxPendingRequests: 32,
  });
}
```

데드라인은 전체 시간의 상한을 정하고, SFTP 비활성 제한은 멈춘 요청의 상한을 정합니다. 정상적인 다운스트림 백프레셔는 네트워크 정체(stall)로 간주되지 않습니다. 다운로드가 중단되면 불완전한 로컬 파일이 남을 수 있습니다. 게시(publication)를 위해서는 애플리케이션이 소유한 임시 파일에 쓰고, 이를 검증한 다음, 애플리케이션이 의도한 커밋 작업을 수행하세요.

`requestSFTP`는 콜백 소유권이 불편할 때 사용할 수 있는 타입이 지정된 콜백/스트림 인터페이스를 노출합니다. 호출자는 해당 서브시스템을 종료하거나 파괴해야 합니다. 세션 종료는 대기 중인 작업을 정산(settle)하며, 뒤늦은 콜백이 소유권을 되살릴 수는 없습니다.

작은 파일의 경우 `sftp.readFile(path, options, callback)`은 기본적으로 최대 64 MiB까지 수집합니다. `maxBytes` 옵션은 0에서 1 GiB 사이의 정수를 허용하며 파일을 열기 전에 확인됩니다. 제한을 초과하면 읽기가 실패하고 소유한 핸들을 닫습니다. 이 제한은 서버가 주장하는 파일 크기가 아니라 실제로 수신된 바이트 수에 적용됩니다. 더 큰 파일에는 스트림을 사용하세요. 전송 워커 수와 청크 크기는 제한되어 있으며, 실패한 핸들 작업은 경로에 대해 조용히 재시도되지 않습니다.

## 편의 전송 메서드 {#convenience-transfers}

```typescript
import { SSHClient } from '@xec-sh/ssh';

async function transferAssets(ssh: SSHClient): Promise<void> {
  await ssh.putFile('./dist/app.js', '/srv/assets/app.js');
  await ssh.getFile('./downloaded.log', '/srv/log/app.log');
  await ssh.putFiles([
    { local: './dist/index.html', remote: '/srv/assets/index.html' },
    { local: './dist/app.css', remote: '/srv/assets/app.css' },
  ], { concurrency: 2 });
}
```

`putFile`과 `getFile` 모두 **로컬 경로를 첫 번째 인자**로 받습니다. 개별 전송의 데드라인이나 SFTP 허용 제한을 제어하려면 `withSFTP` 내부에서 호출하고 해당 서브시스템을 세 번째 인자로 전달하세요. 네 번째 인자에는 서브시스템 생명주기 옵션이 아니라 전송 옵션이 들어갑니다. 전송 메서드는 배포 트랜잭션, 콘텐츠 검증 또는 롤백을 제공하지 않습니다. 성공적인 쓰기 확인 응답(acknowledgement)이 원격 파일시스템에 대한 내구성(durability)을 보장하는 것은 아닙니다. 서버와 애플리케이션이 이를 요구하는 경우 지원되는 SFTP fsync 확장을 사용하고 실제 결과를 검사하세요.

디렉터리 전송 메서드는 빈 디렉터리를 보존하고, 심볼릭 링크나 특수 파일을 따라가지 않으며, 경로를 결합하기 전에 안전하지 않은 원격 항목 이름을 거부합니다. 순회는 필터링된 항목까지 포함하여 기본적으로 최대 깊이 64와 최대 10,000개 항목으로 제한되며, 이는 디렉터리 옵션을 통해 구성할 수 있습니다. 다운로드는 교체 전에 각 파일을 비공개로 스테이징하고, 기존 심볼릭 링크 대상을 거부하며, 관찰된 디렉터리 ID를 확인합니다. 작업 중 대상 디렉터리는 호출자가 독점적으로 소유해야 합니다. 이식 가능한 파일시스템 API만으로는 다른 로컬 작성자에 의한 임의의 동시 상위 디렉터리 교체로부터 이를 안전하게 보호할 수 없으며, 디렉터리 전체가 하나의 원자적 트랜잭션으로 처리되지는 않습니다.
`mkdir`은 SFTP를 사용하며 폴백(fallback)으로 셸 명령을 구성하지 않습니다.

## 포워딩 {#forwarding}

| API | 소유권 |
| --- | --- |
| `forwardOut` | 호출자가 소유하는 발신 TCP 채널 |
| `forwardOutStreamLocal` | 발신 Unix 소켓 채널 |
| `forwardIn` / `forwardInStreamLocal` | `dispose()` 및 `closed`를 갖는 확인된 원격 리스너 |
| `SSHConnectionPool.tunnel` | 로컬 리스너 및 해당 연결 임대(lease) |
| `SSHConnectionPool.reverseTunnel` | 전용 연결 및 원격 리스너 소유권 |

두 StreamLocal 메서드 모두 OpenSSH 호환 피어가 필요합니다. 기본 벤더 검사를 사용하는 경우 피어는 OpenSSH 5 이상을 알려야 합니다. 또한 피어는 Unix 소켓 포워딩을 지원하고 서버 구성에서 이를 허용해야 합니다.

명령 자동화에는 [Core의 대상 바인딩 터널링 API](../targets/ssh/tunneling.md)를 우선 사용하세요. 풀의 직접 포워딩 메서드는 명시적인 연결 구성이 필요합니다.

원격 리스너 요청은 SSH 응답 FIFO에 애플리케이션 요청 ID를 갖지 않습니다. 할당 확인 응답을 잃으면 해당 연결이 무효화되고 알 수 없는 결과(unknown outcome)를 보고하며, 조용히 두 번째 할당을 발행해서는 안 됩니다. 원격 리스너를 닫을 때는 바인딩 해제(unbind) 확인 응답을 기다립니다. 거부되거나 타임아웃된 바인딩 해제는 조정(reconciliation) 또는 의도적인 재시도를 위해 소유권을 유지합니다.

## 참고 항목 {#see-also}

- [연결 및 실패](./connections.md)
- [신뢰 및 암호화](./security.md)
- [Core의 파일 작업](../core/execution-engine/features/file-operations.md)
