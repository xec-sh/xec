---
title: "핫 리로드 개발 워크플로"
description: "Xec를 사용하여 핫 리로드 및 실시간 개발 워크플로를 구현합니다"
slug: "/ko/docs/recipes/development/hot-reload"
locale: "ko"
canonicalId: "recipes/development/hot-reload"
canonicalSha256: "5e1217d7ccc785ae"
source_files:
  - apps/xec/src/commands/watch.ts
  - packages/loader/src/watch/file-watcher.ts
---

# 핫 리로드 개발 워크플로 {#hot-reload-development-workflows}

## 문제 {#problem}

여러 서비스와 환경에 걸쳐 자동 재빌드, 핫 모듈 교체(HMR) 및 동기화된 브라우저 새로 고침을 갖춘 효율적인 개발 워크플로를 설정하는 것입니다.

## 해결 방법 {#solution}

Xec는 통합된 파일 감시와 명령 실행 기능을 제공하며, 선택된 개발 서버가 HMR과 백엔드 재시작을 담당합니다. 두 번째 감시기나 리로드 프로토콜을 도입하는 대신 추가 빌드 단계에 공유 Xec 감시기를 사용하세요.

## 빠른 예제 {#quick-example}

```typescript
// The package scripts own their framework's HMR/restart behavior.
// Xec awaits both programs and propagates failure and cancellation.
await $.parallel.all([
  $`npm run dev:frontend`,
  $`npm run dev:backend`
], { maxConcurrency: 2 });
```

## 전체 핫 리로드 레시피 {#complete-hot-reload-recipes}

### 설정 {#configuration}

```yaml
version: '1.0'
tasks:
  dev:
    description: Start the project development servers
    command: xec run scripts/dev-server.ts
  watch-assets:
    description: Rebuild additional assets through Xec's shared watcher
    command: xec watch local "src/assets/**/*" --command "npm run build:assets"
```

### 풀스택 개발 서버 {#full-stack-development-server}

```typescript
// scripts/dev-server.ts
import { $ } from '@xec-sh/core';

// Vite/React/your backend runtime own HMR and process replacement. Xec does not
// create another WebSocket protocol or rewrite the application's configuration.
// Define these scripts in package.json before starting this orchestrator.
await $.parallel.all([
  $`npm run dev:frontend`,
  $`npm run dev:backend`,
  $`xec watch local "src/assets/**/*" --command "npm run build:assets"`
], { maxConcurrency: 3 });
```

### 모바일 개발 핫 리로드 {#mobile-development-hot-reload}

```typescript
// Let the project's installed mobile toolchain own hot reload and device selection.
// Start the desired emulator separately; do not start every device implicitly.
const platform = args[0];
if (platform === 'react-native') {
  await $`npm run dev:mobile`;
} else if (platform === 'flutter') {
  await $`flutter run --hot`;
} else {
  throw new Error('Select react-native or flutter');
}
```

## 사용 예제 {#usage-examples}

```bash
# Start full development environment
xec dev

# Watch specific files
xec watch local "src/**/*.ts" --command "npm run build"

# Run the full-stack script directly
xec run scripts/dev-server.ts

# Mobile development
xec run scripts/mobile-dev.ts react-native
```

## 모범 사례 {#best-practices}

1. 적절한 무시(ignore) 패턴으로 **파일 감시를 효율적으로 사용**하세요
2. 과도한 재빌드를 피하기 위해 **빠른 변경을 디바운스(debounce)**하세요
3. 모든 프로세스에 대해 **우아한 종료(graceful shutdown)를 구현**하세요
4. 가능한 경우 **핫 모듈 교체(HMR)를 사용**하세요
5. **빌드 프로세스와 서빙 프로세스를 분리**하세요
6. 장시간 개발 세션 동안 **메모리 사용량을 모니터링**하세요
7. 더 빠른 재빌드를 위해 **종속성을 캐싱**하세요

## 문제 해결 {#troubleshooting}

### 포트가 이미 사용 중 {#port-already-in-use}

리스너와 구성된 서버 포트를 검사하세요. 자신이 소유한 개발 프로세스만 중지하거나, 해당 서버의 설정을 통해 다른 포트를 선택하세요.

```bash
lsof -i :3000
```

### 핫 리로드가 작동하지 않음 {#hot-reload-not-working}

먼저 개발 서버의 출력을 확인하세요. 감시 대상 경로, 무시된 디렉터리 및 도구가 전체 재시작을 기대하는지 아니면 HMR을 지원하는지 확인하세요. 해당 프레임워크의 감시 그래프 외부에 있는 파일에는 Xec의 감시기를 사용하되, 두 도구가 동일한 출력 디렉터리를 재빌드하지 않도록 하세요.

## 관련 주제 {#related-topics}

- [데이터베이스 설정](database-setup.md)
- [API 모킹](api-mocking.md)
- [테스트 데이터 생성](test-data.md)
- [Docker 개발](../deployment/docker-deploy.md)
