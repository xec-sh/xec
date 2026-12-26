---
sidebar_position: 1
title: "SSH 타깃 개요"
description: "연결 풀링, sudo 및 터널링을 지원하는 SSH 원격 명령어 실행"
slug: "/ko/docs/targets/ssh/overview"
locale: "ko"
canonicalId: "targets/ssh/overview"
canonicalSha256: "cb68d800bb592637"
---

# SSH 타깃 개요 {#ssh-target-overview}

## 개요 {#overview}

SSH 타깃은 Xec의 연결 풀, 호스트 검증, 명령어 수명 주기, SFTP 및 포워딩 API를 통해 원격 호스트에서 명령어를 실행합니다. 배포된 0.13.0 어댑터는 연결 및 프로토콜 수명을 [SSH 라이브러리](../../ssh/overview.md)에 위임합니다. 디스패치(dispatch) 전의 연결 실패는 재시도할 수 있지만, 유실된 명령어 응답은 안전하게 재실행할 수 없습니다. [SSH 신뢰성 및 소유권](./reliability.md)을 참고하십시오.

```typescript
import { $ } from '@xec-sh/core';
import path from 'node:path';
import os from 'node:os';

// Shorthand: user@host[:port] — omitted user defaults to the local OS user
await $.ssh('deploy@web-1')`systemctl status nginx`;

// Object form — username is required here
await $.ssh({ host: 'web-1', username: 'deploy', privateKeyPath: path.join(os.homedir(), '.ssh/id_ed25519') })`uptime`;
```

## 타깃 구성 {#target-configuration}

`.xec/config.yaml`에 정의된 타깃은 CLI(`xec on`, `xec in`, 스크립트 내 `$target`)에 의해 정확히 아래 필드로 해석됩니다. 타깃 YAML의 그 외 항목은 연결로 전달되지 않습니다:

```yaml
# .xec/config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      port: 22                    # optional, default 22
      privateKey: ~/.ssh/id_ed25519
      passphrase: ${SSH_KEY_PASSPHRASE}
      hostKeyChecking: strict     # strict (default) | accept-new | off
      knownHostsPath: ~/.ssh/known_hosts
      env:
        NODE_ENV: production
```

```bash
xec on hosts.production "systemctl status nginx"
xec on "hosts.web-*" "uptime" --parallel
```

연결 풀링, sudo 및 SFTP 동시성은 타깃별 YAML 설정이 아니라 프로세스 전역 어댑터 구성입니다. [연결 구성](./connection-config.md)을 참고하십시오.

## 명령어 실행 {#command-execution}

`$.ssh(target)`은 호출 가능한 컨텍스트를 반환합니다. 이를 템플릿 리터럴로 호출하면 SSH를 통해 실행되며, 호출 전에 메서드를 체이닝하여 명령어를 구성할 수 있습니다:

```typescript
const web = $.ssh('deploy@web-1');

await web`ls -la`;
await web.env({ NODE_ENV: 'production' })`npm run build`;
await web.cd('/app')`git pull`;
await web.timeout(60_000)`./long-script.sh`;

// sudo prepends `sudo` to the command — do not write `sudo` yourself
await web`sudo systemctl restart nginx`.nothrow(); // fails without NOPASSWD; see sudo-security.md
```

각 메서드는 새 컨텍스트를 반환하므로 `$.ssh(target).cd('/app').timeout('30s')`처럼 조합할 수 있습니다. 타임아웃은 밀리초 또는 기간 문자열을 받습니다.

타깃 컨텍스트는 태그가 지정된(tagged) 명령어 실행과 플루언트 명령어 구성을 공유합니다. 단계에서 명령어 실행만 필요한 경우 명령어 함수를 받도록 작성하십시오:

```typescript
import type { CallableExecutionEngine } from '@xec-sh/core';

const restart = (target: CallableExecutionEngine['run'], service: string) =>
  target`systemctl restart ${service}`;

await restart($.ssh('deploy@web-1'), 'api');
await restart($.docker('api'), 'nginx');
```

여기에 더해 SSH 컨텍스트는 `.tunnel()`, `.reverseTunnel()`, `.uploadFile()`, `.downloadFile()`, `.uploadDirectory()` 및 `.downloadDirectory()`처럼 SSH에서만 가능한 기능을 추가합니다. 이들은 `.with()` 이후에도 유지되므로 타깃을 구성하더라도 SSH를 선택한 이점을 잃지 않습니다.

### 스트리밍 {#streaming}

컨텍스트를 호출하여 반환되는 객체는 일반 `ProcessPromise`입니다:

```typescript
await $.ssh('deploy@web-1')`tail -f /var/log/app.log`.stdout(process.stdout);

for await (const line of $.ssh('deploy@web-1')`cat large-file.txt`) {
  console.log(line);
}

// Pipe between two hosts
await $.ssh('deploy@host1')`cat data.csv`
  .pipe($.ssh('deploy@host2')`import-data`);
```

## 파일 전송 {#file-transfer}

SFTP 작업은 별도의 클라이언트가 아니라 SSH 컨텍스트의 메서드입니다:

```typescript
const web = $.ssh('deploy@web-1');

await web.uploadFile('./dist/app.js', '/var/www/app.js');
await web.downloadFile('/var/log/app.log', './app.log');
await web.uploadDirectory('./dist', '/var/www/html');
await web.downloadDirectory('/var/log/app', './logs');
```

디렉터리 전송은 `validate` 콜백이 제외하지 않는 한 빈 디렉터리를 보존하고 숨김 파일을 포함합니다. 심볼릭 링크와 특수 파일은 탐색하거나 복사하지 않습니다. SFTP는 어댑터 전역에서 비활성화할 수 있으며(`sftp: { enabled: false }`), 자세한 내용은 [연결 구성](./connection-config.md)을 참고하십시오.

## Sudo {#sudo}

```typescript
await $.ssh({
  host: 'web-1',
  username: 'deploy',
  sudo: { enabled: true, password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' }
})`apt-get update`;
```

`sudo.enabled`를 설정하면 전체 명령어가 `sudo`(또는 `sudo -u <user>`)로 감싸지므로 작성하는 명령어 자체가 `sudo`로 시작해서는 안 됩니다. 비밀번호 전달 방식과 실제 보안 특성은 [안전한 Sudo 비밀번호 처리](./sudo-security.md)를 참고하십시오.

## 포트 포워딩 {#port-forwarding}

```typescript
const tunnel = await $.ssh('deploy@bastion').tunnel({
  localPort: 5432,
  remoteHost: 'db.internal',
  remotePort: 5432,
});
// localhost:5432 now reaches db.internal:5432 through bastion
await tunnel.close();
```

동적(SOCKS) 포워딩과 점프 호스트 체이닝은 지원되지 않습니다. 지원되는 두 가지 터널 유형이 실제로 수행하는 작업은 [터널링](./tunneling.md)을 참고하십시오.

## 오류 처리 {#error-handling}

```typescript
import { ConnectionError, TimeoutError, CommandError } from '@xec-sh/core';

try {
  await $.ssh('deploy@web-1')`command`;
} catch (error) {
  if (error instanceof ConnectionError) {
    console.error(`Could not reach ${error.host}:`, error.originalError.message);
  } else if (error instanceof TimeoutError) {
    console.error(`Timed out after ${error.timeout}ms`);
  } else if (error instanceof CommandError) {
    console.error(`Exit ${error.exitCode}:`, error.stderr);
  }
}
```

어댑터가 던지는 모든 오류는 `ExecutionError`를 확장하며, 안정적인 `.kind`(`'connection-lost' | 'connection-refused' | 'timeout' | 'authentication' | 'host-key-mismatch' | 'command-failed' | ...`)와 `.recoverable` getter를 제공합니다. 버전마다 변경되는 `.message`가 아니라 `.kind`로 분기하십시오. `error.code`는 OS errno가 아니라 `'CONNECTION_FAILED'` 같은 고정 문자열이며, `ConnectionError`의 errno(`ECONNREFUSED` 등)는 `error.originalError`에 있습니다.

완료를 확인할 수 없는 명령어는 `kind: 'outcome-unknown'` 및 `recoverable: false`로 실패합니다. Xec는 `.retry()`를 포함해 이를 재실행하지 않습니다. 명시적으로 재시도하기 전에 원격 효과를 먼저 검증하십시오. 취소 및 채널 종료가 분리된(detached) 원격 프로세스의 종료를 입증하지는 못합니다.

## 이벤트 {#events}

```typescript
$.on('ssh:connect', ({ host, port }) => console.log(`connected to ${host}:${port}`));
$.on('ssh:reconnect', ({ host, attempts }) => console.log(`reconnecting to ${host}, attempt ${attempts}`));
$.on('ssh:pool-metrics', ({ metrics }) => console.log(metrics));
```

다른 실제 이벤트로는 `ssh:disconnect`, `ssh:execute`, `ssh:key-validated`, `ssh:pool-cleanup`, `ssh:tunnel-created`, `ssh:tunnel-closed`와 어댑터에 독립적인 `connection:open` / `connection:close`가 있습니다.

## 대화형 터미널 {#interactive-terminals}

[대화형 PTY 셸](./interactive-shell.md), 독립적으로 검증된 호스트 핀(pin), 취소 가능한 설정 및 제한된 셸 요청에는 `@xec-sh/ssh`의 기존 `SSHClient` 클래스를 사용하십시오.

## 관련 문서 {#related-documentation}

- [인증](./authentication.md) - 비밀번호 및 개인 키 인증, 호스트 키 검증
- [연결 구성](./connection-config.md) - 풀링, 타임아웃 및 어댑터 전역 설정
- [터널링](./tunneling.md) - 로컬 및 역방향 포트 포워딩
- [배치 작업](./batch-operations.md) - 여러 호스트에 걸쳐 명령어 실행
- [안전한 Sudo 비밀번호 처리](./sudo-security.md) - sudo 비밀번호 전달 방식
- [SSH 어댑터 API](../../core/execution-engine/adapters/ssh-adapter.md) - API 레퍼런스
