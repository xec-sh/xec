---
title: "API 모킹"
description: "개발 및 테스트를 위한 목 API 서버 및 서비스 구성"
slug: "/ko/docs/recipes/development/api-mocking"
locale: "ko"
canonicalId: "recipes/development/api-mocking"
canonicalSha256: "1ca0dd694e66cdac"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/health/index.ts
---

# API 모킹 레시피 {#api-mocking-recipe}

## 구현 참조 {#implementation-reference}

이 레시피는 Xec의 공개 실행 API와 표준 Node API를 사용합니다. 사용되는 Xec 진입점은 다음과 같습니다:

- `packages/core/src/core/execution-engine.ts`
- `packages/ops/src/health/index.ts`

## 개요 {#overview}

선택한 목(mock) 도구를 애플리케이션 락파일에 선언하고 실행 명령어를 package.json에 정의합니다. 아래 예제는 프로젝트 소유의 mock:json, mock:wiremock, mock:express 및 mock:graphql 스크립트를 사용합니다. 이는 Xec 오케스트레이션을 보여주며, 목 구현과 라우트/스키마 테스트는 애플리케이션에 속합니다. 런타임에 암묵적으로 설치되는 의존성은 없습니다.

## JSON Server 목 {#json-server-mock}

### 빠른 JSON Server 설정 {#quick-json-server-setup}

```typescript
import { mkdir, writeFile } from 'node:fs/promises';

await mkdir('.fixtures', { recursive: true });
await writeFile('.fixtures/api.json', JSON.stringify({
  users: [
    { id: '1', name: 'Alice', email: 'alice@example.invalid' },
    { id: '2', name: 'Bob', email: 'bob@example.invalid' }
  ]
}, null, 2));
// The project's mock:json script starts its pinned JSON Server on loopback.
// Keep it in the foreground so failure and cancellation propagate through Xec.
await $`npm run mock:json`;
```

### Docker와 함께 JSON Server 사용 {#json-server-with-docker}

```typescript
// docker-compose.mock.yml belongs to the project: pin its image, publish only
// a loopback test port, and mount .fixtures/api.json read-only.
await $`docker compose -f docker-compose.mock.yml up -d --wait`;
await $`docker compose -f docker-compose.mock.yml ps`;
```

## WireMock 설정 {#wiremock-setup}

### 복잡한 모킹을 위한 WireMock {#wiremock-for-complex-mocking}

```typescript
import { mkdir, writeFile } from 'node:fs/promises';

await mkdir('.fixtures/wiremock/mappings', { recursive: true });
const login = {
  request: {
    method: 'POST',
    url: '/api/auth/login',
    bodyPatterns: [
      { matchesJsonPath: '$.email' },
      { matchesJsonPath: '$.password' }
    ]
  },
  response: {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
    jsonBody: { token: 'synthetic-test-token' }
  }
};
await writeFile('.fixtures/wiremock/mappings/login.json', JSON.stringify(login, null, 2));
// The application owns the pinned WireMock dependency/container and its mount.
await $`npm run mock:wiremock`;
```

## 사용자 정의 Express 목 서버 {#custom-express-mock-server}

### TypeScript 기반 Express 서버 {#express-server-with-typescript}

```typescript
// Keep the mock server as an ordinary application module, with declared
// Express dependencies and its own route tests. Xec orchestrates that module.
await $`npm run typecheck:mock`;
await $`npm run mock:express`;
```

### 사용자 정의 서버 실행 {#running-the-custom-server}

```typescript
// mock:express must bind 127.0.0.1 and honor PORT; do not expose test fixtures publicly.
await $`npm run mock:express`.env({ HOST: '127.0.0.1', PORT: '3001' });
```

## GraphQL 목 서버 {#graphql-mock-server}

### Apollo Server 목 {#apollo-server-mock}

```typescript
// The project's GraphQL schema/resolvers remain in a tested module. Do not
// generate source strings or install dependencies at runtime in the orchestrator.
await $`npm run test:mock-schema`;
await $`npm run mock:graphql`;
```

## 목 API로 테스트하기 {#testing-with-mock-apis}

### 통합 테스트 예제 {#integration-test-example}

```typescript
import { HealthChecker } from '@xec-sh/ops';
import { getExecutionSignal } from '@xec-sh/core';

const stop = new AbortController();
const inherited = getExecutionSignal();
const signal = inherited ? AbortSignal.any([stop.signal, inherited]) : stop.signal;
const server = $`npm run mock:json`.env({ HOST: '127.0.0.1', PORT: '3001' })
  .signal(signal).nothrow().start();
try {
  await HealthChecker.create().http('http://127.0.0.1:3001/users', { timeout: 1000 })
    .waitUntilHealthy({ timeout: 10_000, interval: 100, signal });
  const response = await fetch('http://127.0.0.1:3001/users', { signal: AbortSignal.any([signal, AbortSignal.timeout(2000)]) });
  if (!response.ok) throw new Error(`Mock returned HTTP ${response.status}`);
  const users: unknown = await response.json();
  if (!Array.isArray(users) || users.length !== 2) throw new Error('Expected both configured fixture users');
  await $`npm run test:api`.env({ API_URL: 'http://127.0.0.1:3001' }).signal(signal);
} finally {
  stop.abort();
  await server; // Terminate only the process owned here; never pkill by command name.
}
```

## 목 서비스 구성 {#mock-service-configuration}

### Xec 구성 {#xec-configuration}

통합 예제를 `scripts/test-api.ts`로 저장하십시오. 각 서버 명령어는 포그라운드에서 실행되며, 해당 프로세스의 소유자가 종료도 소유합니다. 프로세스 이름 검색이나 전역 `pkill`은 필요하지 않습니다.

```yaml
version: '1.0'
tasks:
  mock:json:
    command: npm run mock:json
  mock:wiremock:
    command: npm run mock:wiremock
  mock:graphql:
    command: npm run mock:graphql
  test:api:
    description: Start one owned mock, await health, test and clean up
    command: xec run scripts/test-api.ts
```

## 성능 특성 {#performance-characteristics}

### 목 서버 성능 {#mock-server-performance}

애플리케이션의 실제 픽스처 형태와 요청 동시성으로 선택한 목 구현을 측정하십시오.

### 응답 시간 {#response-times}

명시적 준비 상태(readiness) 확인과 요청 데드라인을 사용하십시오. 인위적인 지연 시간은 서버 수락을 대신하는 고정 sleep이 아니라 선언된 목 시나리오여야 합니다.

### 리소스 사용량 {#resource-usage}

목 서버를 루프백(loopback)에 바인딩하고 소유한 프로세스와 컨테이너만 정리하십시오. Xec는 애플리케이션 HTTP 라우터를 제공하지 않으며 Express, Apollo, JSON Server 또는 WireMock을 번들링하지 않습니다.

## 모범 사례 {#best-practices}

1. **목 데이터 버전 관리**
   - `db.json`을 git에 보관하십시오
   - 생성된 데이터에는 `.gitignore`를 사용하십시오
   - 시드(seed) 스크립트를 유지 관리하십시오

2. **일관된 목 응답**
   - 결정론적 ID를 사용하십시오
   - 일관된 타임스탬프를 사용하십시오
   - 예측 가능한 오류 시나리오를 구성하십시오

3. **환경 분리**
   - 목 서비스마다 서로 다른 포트를 사용하십시오
   - 환경별 구성을 분리하십시오
   - 명확한 명명 규칙을 사용하십시오

4. **목 상태 관리**
   - 테스트 실행 사이에 상태를 초기화하십시오
   - 스냅샷 및 복원 기능을 갖추십시오
   - 상태 초기화 엔드포인트를 제공하십시오

## 문제 해결 {#troubleshooting}

### 일반적인 문제 {#common-issues}

1. **포트 충돌**
   ```bash
   # Find process using port
   lsof -i :3000
   # Kill process
   kill -9 <PID>
   ```

2. **목 데이터 손상**
   ```bash
   # Restore from backup
   cp db.backup.json db.json
   # Restart server
   ```

3. **Docker 네트워크 문제**
   ```bash
   # Use host network
   docker run --network host ...
   ```

## 관련 레시피 {#related-recipes}

- [데이터베이스 설정](./database-setup.md) - 데이터베이스 구성
- [테스트 데이터](./test-data.md) - 테스트 데이터 생성
- [핫 리로드](./hot-reload.md) - 개발 워크플로
- [GitHub Actions](../integration/github-actions.md) - 목을 활용한 CI/CD

## 참고 항목 {#see-also}

- [HTTP 작업](../../scripting/basics/command-execution.md)
- [Docker 타깃](../../targets/docker/overview.md)
- [테스트 가이드](../../guides/automation/testing.md)
