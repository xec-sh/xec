---
sidebar_position: 5
title: "SSH 배치 작업"
description: "여러 SSH 호스트에서 명령 실행"
slug: "/ko/docs/targets/ssh/batch-operations"
locale: "ko"
canonicalId: "targets/ssh/batch-operations"
canonicalSha256: "5a3da9f5184f7339"
---

# SSH 배치 작업 {#ssh-batch-operations}

## 개요 {#overview}

전용 "N개 호스트에서 실행" API는 따로 없습니다. 다중 호스트 실행은 `$.ssh(host)` 컨텍스트 목록에 대한 일반 `Promise.all`/`Promise.allSettled` 또는 대상 패턴을 사용하는 CLI의 `xec on`으로 처리합니다. (`$.batch()`가 존재하기는 하지만 이와는 무관합니다. 이는 단일 대상에 대해 명령 문자열이나 `Command` 객체 배열을 병렬화하며, `$.batch(hosts)\`cmd\``처럼 태그된 템플릿으로 호출할 수 있는 것이 아니라 직접 `Promise`를 반환합니다.)

## 모든 호스트에서 실행 {#running-on-every-host}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com', 'web3.example.com'];

// Fails fast: rejects as soon as any host fails
const uptimes = await Promise.all(
  hosts.map(host => $.ssh(`deploy@${host}`)`uptime`.text())
);
uptimes.forEach((up, i) => console.log(`${hosts[i]}: ${up}`));
```

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

// Resilient: every host runs regardless of others failing
const settled = await Promise.allSettled(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl status nginx`.text())
);

for (const [i, result] of settled.entries()) {
  if (result.status === 'fulfilled') {
    console.log(`${hosts[i]}: ${result.value}`);
  } else {
    console.error(`${hosts[i]} failed:`, result.reason.message);
  }
}
```

거부된 Promise를 일일이 풀지 않고 모든 호스트의 결과만 얻고 싶다면 보통 `Promise.allSettled`보다 `.nothrow()`가 더 적합합니다:

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

const results = await Promise.all(hosts.map(host => $.ssh(`deploy@${host}`)`uptime`.nothrow()));
const failed = results.filter(r => !r.ok);
```

## 동시성 제한 {#limiting-concurrency}

수백 대의 호스트에 `Promise.all`을 실행하면 그만큼의 SSH 연결이 한꺼번에 열립니다. 대신 작업을 청크(chunk)로 나누어 실행하세요:

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

async function runWithConcurrency<T>(items: string[], limit: number, fn: (item: string) => Promise<T>): Promise<T[]> {
  const results: T[] = [];
  for (let i = 0; i < items.length; i += limit) {
    const chunk = items.slice(i, i + limit);
    results.push(...await Promise.all(chunk.map(fn)));
  }
  return results;
}

await runWithConcurrency(hosts, 5, host => $.ssh(`deploy@${host}`)`apt-get update`);
```

## 실패한 호스트 재시도 {#retrying-failed-hosts}

`$.ssh(target).retry({ maxRetries, initialDelay, maxDelay })`는 실패 시 단일 호스트의 명령을 재시도합니다([SSH 개요](./overview.md) 참조). 부수 효과를 안전하게 반복할 수 있는 작업에 재시도를 사용하세요. 여기서 `command`는 애플리케이션이 소유한 셸 스크립트입니다. 배치에서 실패한 호스트만 다시 시도하려면 settled된 모든 결과를 검사하세요.

```typescript
async function withHostRetry(hosts: string[], command: string, maxAttempts = 3) {
  let remaining = hosts;
  const succeeded: string[] = [];

  for (let attempt = 1; attempt <= maxAttempts && remaining.length > 0; attempt++) {
    const results = await Promise.allSettled(
      remaining.map(host => $.ssh(`deploy@${host}`)`sh -c ${command}`)
    );

    const stillFailing: string[] = [];
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') succeeded.push(remaining[i]!);
      else stillFailing.push(remaining[i]!);
    });

    remaining = stillFailing;
    if (remaining.length > 0 && attempt < maxAttempts) {
      await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
    }
  }

  return { succeeded, failed: remaining };
}
```

## 롤링 / 순차 실행 {#rolling--sequential-execution}

모든 호스트에 동시에 적용되면 안 되는 변경 사항은 순서대로 실행하고 첫 번째 실패 시 중단하세요:

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

for (const host of hosts) {
  console.log(`Deploying to ${host}...`);
  await $.ssh(`deploy@${host}`)`
    cd /app &&
    git pull &&
    npm ci &&
    npm run build &&
    pm2 reload app
  `;
}
```

한 호스트가 실패한 후에도 나머지 호스트를 계속 실행해야 한다면 루프 본문을 `try`/`catch`로 감싸세요.

## CLI에서 실행하기 {#from-the-cli}

`xec on`은 구성된 하나 이상의 호스트에서 명령을 실행합니다. `*` 또는 `{...}`가 포함된 대상 패턴은 `.xec/config.yaml`의 `targets.hosts`를 기준으로 확장됩니다:

```bash
xec on hosts.web-1 "uptime"
xec on "hosts.web-*" "systemctl status nginx" --parallel
xec on "hosts.*" --task deploy --parallel --max-concurrent 5 --fail-fast
```

`--parallel`은 일치하는 호스트 전반에서 명령을 동시에 실행하며(기본 최대 동시 실행 10개, `--max-concurrent`로 설정), 이 옵션이 없으면 호스트를 한 번에 하나씩 실행합니다. `--fail-fast`는 하나가 실패하면 새 호스트 실행을 중단합니다(이미 실행 중인 호스트는 취소되지 않습니다). 대상 패턴은 호스트 이름과 일치시키며 태그 기반 선택 기능은 없습니다.

## 관련 문서 {#related-documentation}

- [SSH 개요](./overview.md) - `.retry()` 및 기타 명령별 체인 메서드
- [연결 구성](./connection-config.md) - 많은 호스트로 팬아웃할 때의 풀 크기 조정
- [인증](./authentication.md) - 호스트별 자격 증명
