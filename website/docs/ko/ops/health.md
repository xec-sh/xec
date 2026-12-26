---
sidebar_position: 5
sidebar_label: "상태 점검"
title: "상태 점검 프레임워크"
description: "명시적 취소를 지원하는 비동기 HTTP, TCP, 명령어 및 사용자 정의 점검"
slug: "/ko/docs/ops/health"
locale: "ko"
canonicalId: "ops/health"
canonicalSha256: "3c5364b479a33a79"
---

# 상태 점검 프레임워크 {#health-check-framework}

`HealthChecker`는 선언된 관찰 항목을 평가하고 각 점검에 대한 결과를 반환합니다. 점검은 기본적으로 동시에 실행되며, `run({ sequential: true })`를 사용하면 선언된 순서대로 실행됩니다.

## 사용법 {#usage}

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .http('https://api.example.com/health', { status: 200, timeout: 5000 })
  .tcp('db.example.com', 5432, { timeout: 3000 })
  .command({ command: 'docker', args: ['ps', '--format', '{{.Names}}'], shell: false }, { contains: 'api' })
  .run();
console.log(report.healthy, report.checks);
```

## 점검 유형 {#check-types}

### HTTP {#http}

`http(url, options)`는 응답 상태를 `status`(기본값 200)와 비교합니다. 선택 사항인 `contains`는 응답 본문도 확인합니다. `method`, `headers`, `body`는 fetch에 전달됩니다. 타임아웃은 응답 헤더와 본문 읽기를 포함하며 기본값은 10초입니다.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .http('https://api.example.com/health', { status: 200, contains: '"ok":true', timeout: 5000 })
  .run();
console.log(report.summary);
```

### TCP {#tcp}

`tcp(host, port, { timeout })`는 TCP 연결을 수립할 수 있는지 보고합니다. 서비스 프로토콜을 인증하거나 검증하지는 않습니다. 소켓은 점검이 완료되기 전에 닫힙니다. 기본 타임아웃은 5초입니다.

### 명령어 {#command}

`command(source, options)`는 신뢰할 수 있는 셸 소스 또는 리터럴 `args`를 가진 core `Command`를 받습니다. 이 명령어는 공통 비동기 Xec 실행 엔진을 사용합니다. 기본 제한 시간은 10초입니다.

`exitCode`(기본값 0)와 선택 사항인 `contains`가 모두 일치해야 합니다. 0이 아닌 상태 코드를 기대할 수도 있지만, 그것이 출력 조건자(predicate)를 우회하지는 않습니다. 취소되었거나 시그널로 종료된 명령어는 정상(healthy)으로 간주되지 않습니다. 조건자는 정확한 프로토콜 출력을 읽으며, 진단 메시지는 정제된(sanitized) 상태로 유지됩니다.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .command({ command: 'git', args: ['rev-parse', '--is-inside-work-tree'], shell: false }, {
    exitCode: 0, contains: 'true', timeout: 5000, cwd: process.cwd(),
  }).run();
console.log(report.healthy);
```

명령어 옵션은 `env`, `cwd`, `signal`도 허용합니다. 구성이나 사용자 입력에서 값이 오는 경우 보간된 셸 문자열보다 인자 벡터(argument vector)를 우선 사용하세요.

### 사용자 정의 {#custom}

사용자 정의 점검은 불리언(boolean)을 반환하거나, 해당 메시지와 함께 정상 결과를 뜻하는 문자열을 반환합니다. 실행의 선택적 취소 시그널을 전달받습니다. 사용자 정의 비동기 작업은 취소에 협조적으로 동작해야 합니다.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .custom('version', async signal => {
    const response = await fetch('https://api.example.com/version', { signal });
    if (!response.ok) { await response.body?.cancel(); return false; }
    return (await response.text()).startsWith('1.');
  }).run({ signal: AbortSignal.timeout(5000) });
console.log(report.healthy);
```

## 정상 상태까지 대기 {#wait-until-healthy}

```typescript
import { HealthChecker } from '@xec-sh/ops';

const checker = HealthChecker.create().tcp('127.0.0.1', 8080);
const report = await checker.waitUntilHealthy({ timeout: 60_000, interval: 1000 });
console.log(report.summary);
```

폴링은 활성 점검과 재시도 지연을 포함해 하나의 전체 제한 시간을 사용합니다. 제한 시간 이후에 무제한 추가 점검을 수행하지 않습니다. 호출자의 `signal`은 폴링과 활성 명령어를 취소합니다. 취소되면 일반적인 비정상 관찰 결과로 위장하지 않고 실행을 거부(reject)합니다.

## 리포트 구조 {#report-structure}

리포트에는 `healthy`, `timestamp`, 전체 `duration`, 순서가 지정된 `checks`, 그리고 정상/비정상 개수의 요약이 포함됩니다. 각 점검은 `name`, `healthy`, `duration` 및 선택 사항인 `message` 또는 `error`를 가집니다. 비어 있는 체커에는 관찰 항목이 없으므로, 리포트를 준비 상태 증거로 취급하기 전에 준비 상태 정책에 필요한 점검을 선언하세요.
