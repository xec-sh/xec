---
sidebar_position: 4
title: "SSH 터널링"
description: "로컬 및 리버스 SSH 포트 포워딩"
slug: "/ko/docs/targets/ssh/tunneling"
locale: "ko"
canonicalId: "targets/ssh/tunneling"
canonicalSha256: "5f30f99e6cf32c35"
---

# SSH 터널링 {#ssh-tunneling}

## 개요 {#overview}

SSH 컨텍스트는 로컬 포워딩(`ssh -L`)과 리버스 포워딩(`ssh -R`) 두 가지 터널 유형을 제공합니다. 두 기능 모두 `@xec-sh/ssh`가 소유하며 향후 출시될 0.13 릴리스의 Core 어댑터를 통해 노출됩니다. 동적/SOCKS 포워딩과 내장 점프 호스트 체이닝은 어댑터 어디에도 존재하지 않으며 지원되지 않습니다.

예시를 실행하려면 올바른 키가 로드된 실행 중인 SSH 에이전트와 `known_hosts`의 검증된 항목이 필요합니다. 에이전트가 없다고 해서 암묵적 인증으로 이어지지 않습니다. 두 메서드 모두 필요할 때 연결을 수립합니다. 서로 다른 대상이 동시에 터널을 여는 경우를 포함해 두 포워딩 방식 모두 SSH 컨텍스트의 대상에 직접 바인딩되며, 사전 준비 명령은 필요하지 않습니다.

## 로컬 포워딩 {#local-forwarding}

로컬 포트를 원격 호스트에서 접근 가능한 대상으로 포워딩합니다:

```typescript
const tunnel = await $.ssh({ host: 'bastion', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({
  localPort: 5432,           // 0 picks a free port — read back tunnel.localPort
  localHost: '127.0.0.1',    // default; the bind address for the local listener
  remoteHost: 'db.internal', // reachable from bastion, not necessarily from you
  remotePort: 5432,
});

console.log(`listening on localhost:${tunnel.localPort}`);
// connect to localhost:5432 locally — it reaches db.internal:5432 via bastion

await tunnel.close();
```

`tunnel.isOpen`은 현재 상태를 반영합니다. `tunnel()`이 해결(resolve)될 때 터널은 이미 수신 대기 중입니다. 기존에 아무 동작도 하지 않던 `open()` 메서드는 0.13에서 제거되었습니다. 다른 리스너를 만들려면 새 터널을 여세요.

동일한 호스트를 통과하는 여러 터널을 포함해 여러 터널을 동시에 열어 둘 수 있습니다:

```typescript
const [http, db] = await Promise.all([
  $.ssh({ host: 'host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({ localPort: 8080, remoteHost: 'localhost', remotePort: 80 }),
  $.ssh({ host: 'host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({ localPort: 5432, remoteHost: 'localhost', remotePort: 5432 }),
]);
```

## 수명 및 복구 {#lifetime-and-recovery}

각 로컬 또는 리버스 터널은 닫힐 때까지 풀링된 SSH 연결에 대한 리스(lease)를 보유합니다. 터널이 열려 있는 동안에는 유휴 상태 정리나 최대 수명 정리가 해당 연결을 제거할 수 없습니다. `connectionPool.maxLifetime`의 기본값은 1시간이며, 수명 기반 순환을 비활성화하려면 `0`으로 설정하세요. 순환은 연결이 더 이상 사용되지 않을 때 적용됩니다.

`await tunnel.close()`는 멱등적입니다. 새 클라이언트 수락을 중지하고, 대기 중인 포워딩 요청을 취소하며, 기존의 포워딩된 소켓을 파기합니다. 반개방(half-open) 상태의 클라이언트가 자체 FIN을 보낼 때까지 기다리지 않습니다. 터널을 더 이상 사용하지 않을 때는 명시적으로 닫으세요. 기본 SSH 전송이 실패해도 `closed` 프로미스가 해결되며 `isOpen`은 `false`가 됩니다:

```typescript
const tunnel = await $.ssh({ host: 'bastion', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({
  localPort: 0, remoteHost: 'db.internal', remotePort: 5432,
});
await tunnel.closed;
// Stop using the old endpoint. Open and authenticate a new connection if needed.
```

포워딩되는 각 채널을 여는 데는 15초의 데드라인이 있습니다. 저수준 `SSHClient.forwardOut` API는 선택적 `{ timeoutMs, signal }` 인자를 허용하며, 취소, 타임아웃 또는 전송 종료가 발생하면 요청을 거부하고 취소 이후 반환된 모든 채널을 해제합니다. 닫힌 터널은 암묵적으로 다시 생성되지 않습니다. 재연결/백오프 정책을 소유하고 어떤 작업을 안전하게 재시도할 수 있는지 결정하는 것은 호출자의 몫입니다.

## 리버스 포워딩 {#reverse-forwarding}

로컬 서비스를 원격 호스트에서 접근할 수 있도록 만듭니다:

```typescript
const tunnel = await $.ssh({ host: 'public-host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).reverseTunnel({
  remotePort: 8080,        // 0 asks the server to pick a free port — read tunnel.remotePort
  remoteHost: '127.0.0.1', // default; binds loopback-only on the remote side
  localHost: 'localhost',  // default; where the remote's connections are forwarded to
  localPort: 3000,
});

console.log(`remote :${tunnel.remotePort} now reaches local :3000`);

await tunnel.close();
```

`remoteHost`의 기본값은 `0.0.0.0`이 아니라 `127.0.0.1`이므로, 명시적으로 더 넓게 바인딩하지 않는 한 원격 리스너는 루프백 전용입니다. 로컬 서비스를 전체 원격 네트워크에 노출하는 것은 기본값이 아니라 사용자가 명시적으로 선택해야 하는 동작입니다.

리버스 터널은 자신의 SSH 컨텍스트 대상에 바인딩됩니다. 서로 다른 서버의 동일한 원격 포트는 동시에 열더라도 별개의 리소스로 유지됩니다. 사전에 명령을 실행할 필요가 없습니다. 리버스 터널은 독점 연결 리스를 소유하므로 불확실한 전역 할당이 다른 명령의 전송을 무효화하지 않습니다. 로컬 포워딩과 마찬가지로 `closed`를 노출합니다.

리버스 포워딩에서 `close()`는 서버가 리스너 제거를 확인 응답한 후에 해결됩니다. 또한 로컬 브리지 소켓도 파기합니다. 확인 응답이 실패하면 `isOpen`은 `true`로 유지되고 연결 리스도 유지되므로 동일한 핸들로 재시도해야 합니다. 응답 없는 닫기 요청은 결과를 확인할 수 없으므로 15초 후 `ETIMEDOUT`으로 거부됩니다. 늦게 도착한 성공 확인 응답도 여전히 `closed`를 완료시킵니다. SSH 전송이 끊어지면 로컬 리소스가 해제되고 `closed`가 해결되지만, 이는 로컬 터널을 사용할 수 없다는 증거일 뿐 연결이 끊긴 서버가 언제 손실을 인지했는지에 대한 증거는 아닙니다. Xec은 리버스 리스너를 절대로 암묵적으로 재연결하지 않습니다.

저수준 TCP 및 Unix 원격 포워딩(`SSHClient.forwardIn` 및 `forwardInStreamLocal`)도 동일한 `dispose()`/`closed` 계약을 사용합니다. 로컬 포워딩의 종료는 로컬 리스너를 닫음으로써 확인되며, 닫기에 실패하면 마찬가지로 재시도가 성공하거나 전송이 종료될 때까지 리스를 유지합니다.

## 관련 문서 {#related-documentation}

- [SSH 개요](./overview.md) - 기본 사항 및 명령 실행
- [연결 설정](./connection-config.md) - 터널이 사용하는 풀링된 연결
- [인증](./authentication.md) - 터널이 통과하는 호스트에 연결하기
