---
title: "Docker 컨테이너 배포"
description: "명시적인 준비 상태 확인 및 복구와 함께 불변 컨테이너 이미지 배포하기"
slug: "/ko/docs/recipes/deployment/docker-deploy"
locale: "ko"
canonicalId: "recipes/deployment/docker-deploy"
canonicalSha256: "906d0396dcf29228"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Docker 컨테이너 배포 {#docker-container-deployment}

## 문제 {#problem}

영구 데이터를 보존하고 사용 가능한 복구 이미지를 유지하면서 정확한 컨테이너 이미지를 배포해야 합니다.

## 해결 방법 {#solution}

서비스 선언은 Docker Compose가 담당하고, 명령 실행과 인수 검증(acceptance)은 Xec이 담당하도록 구성합니다. 기록된 이미지 다이제스트, 이름이 지정된 Compose 프로젝트, 그리고 실제 애플리케이션 헬스체크를 사용하세요. 실행 중인 컨테이너가 자동으로 정상(healthy) 상태인 것은 아닙니다.

## 빠른 예제 {#quick-example}

```typescript
const image = process.env.APP_IMAGE;
if (!image || !/@sha256:[a-f0-9]{64}$/.test(image)) throw new Error('APP_IMAGE must be a pinned image digest');
const docker = $.env({ APP_IMAGE: image });
await docker`docker compose --project-name myapp -f compose.production.yaml pull`;
await docker`docker compose --project-name myapp -f compose.production.yaml up -d --wait --wait-timeout 120`;
await docker`npm run verify:container-release -- ${image}`;
```

프로젝트는 서비스 중인 애플리케이션의 ID와 동작을 확인하는 `verify:container-release`를 제공합니다. [Compose의 wait 옵션](https://docs.docker.com/reference/cli/docker/compose/up/)은 서비스에 선언된 헬스 계약을 사용합니다.

## 전체 Docker 배포 레시피 {#complete-docker-deployment-recipes}

### 구성 {#configuration}

```yaml
# compose.production.yaml — the Node application exposes /health.
services:
  app:
    image: ${APP_IMAGE:?Set the accepted image digest}
    ports:
      - 127.0.0.1:3000:3000
    restart: unless-stopped
    healthcheck:
      test:
        - CMD
        - node
        - --input-type=module
        - -e
        - "const r = await fetch('http://127.0.0.1:3000/health', {signal: AbortSignal.timeout(2000)}); if (!r.ok) process.exitCode = 1"
      interval: 5s
      timeout: 3s
      retries: 12
```

검토된 볼륨, 리소스 제한 및 애플리케이션 시크릿을 프로젝트 선언에 추가하세요. 재사용 가능한 예제에는 데이터베이스 비밀번호나 가변적인 `latest` 이미지를 넣지 마세요.

### 멀티 스테이지 Docker 빌드 및 배포 {#multi-stage-docker-build-and-deploy}

애플리케이션의 멀티 스테이지 Dockerfile로 한 번만 빌드한 다음 해당 아티팩트를 게시하세요. 소스 커밋은 검색용 태그로 사용되며, 배포 전에 레지스트리 다이제스트를 확인하고 기록하세요.

```typescript
const repository = process.env.IMAGE_REPOSITORY;
const commit = (await $`git rev-parse HEAD`.text()).trim();
if (!repository || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Repository and full commit are required');
const image = `${repository}:${commit}`;
await $`docker build --tag ${image} .`;
await $`docker push ${image}`;
console.log(`Published ${image}; resolve its registry digest for APP_IMAGE`);
```

의존성 설치와 빌드 입력은 Dockerfile과 잠금 파일(lockfile)이 소유합니다. Xec은 별도의 애플리케이션 빌드 프로세스를 생성하지 않습니다.

### 블루-그린 배포 {#blue-green-deployment}

블루-그린 배포에는 두 개의 독립적인 서비스 슬롯, 검토된 트래픽 전환 및 드레이닝(draining)이 필요합니다. 이러한 정의는 애플리케이션의 오케스트레이터에 두세요. 다음 Deployer 훅은 기존 슬롯 프로토콜을 조율하며, Xec의 전략 이름만으로는 로드 밸런서가 생성되지 않습니다.

```typescript
import { Deployer } from '@xec-sh/ops';
const image = process.env.APP_IMAGE;
if (!image || !/@sha256:[a-f0-9]{64}$/.test(image)) throw new Error('Pin APP_IMAGE');
const result = await Deployer.create({
  name: 'container-slots', targets: ['myapp'], strategy: 'blue-green', timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await ctx.exec`npm run slot:prepare -- ${ctx.version}`; },
    deploy: async ctx => { await ctx.exec`npm run slot:activate -- ${ctx.version}`; },
    verify: async ctx => (await ctx.exec`npm run slot:verify -- ${ctx.version}`).ok,
    rollback: async ctx => { await ctx.exec`npm run slot:restore-reviewed`; }
  }
}).deploy(image);
if (!result.success) throw new Error(JSON.stringify(result));
```

지정된 패키지 스크립트는 영구적인 슬롯 ID, 준비 상태, 라우팅, 드레이닝 및 복구를 구현해야 합니다. 애플리케이션 인수 검증이 성공할 때까지 이전 슬롯을 유지하세요.

### Docker 레지스트리 관리 {#docker-registry-management}

CI 러너의 자격 증명 메커니즘을 사용하여 인증한 다음 고정된(pinned) 리포지토리 참조를 사용하세요. 비밀번호를 출력하거나 셸 명령에 포함하지 마세요. 이미지 폐기는 별도의 보존 정책입니다. 배포의 일부로 호스트의 모든 이미지를 정리(prune)하거나 이전에 승인된 다이제스트를 삭제하지 마세요.

### 컨테이너 모니터링 및 로깅 {#container-monitoring-and-logging}

```typescript
await $`docker compose --project-name myapp -f compose.production.yaml ps`;
await $`docker compose --project-name myapp -f compose.production.yaml logs --tail 100 app`;
```

명시적인 준비 상태 확인은 [헬스체크 레시피](../maintenance/health-checks.md)를, 소스 출처 추적은 [로깅 레시피](../maintenance/log-aggregation.md)를 참고하세요.

## 사용 예제 {#usage-examples}

```bash
APP_IMAGE=registry.example.com/myapp@sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef01234567 xec run scripts/deploy-container.ts
```

빠른 예제를 해당 경로에 저장하고 예시 다이제스트를 승인된 레지스트리 다이제스트로 교체하세요.

## 모범 사례 {#best-practices}

이미지 ID, Compose 프로젝트 이름 및 볼륨 소유권을 명시적으로 유지하세요. 애플리케이션을 교체하기 전에 스키마 호환성을 확인하세요. 이전 다이제스트를 보존하세요. `up`은 컨테이너를 교체할 수 있으며, 본질적으로 중단 없는(no-pause) 작업이 아닙니다.

## 문제 해결 {#troubleshooting}

### 컨테이너가 시작되지 않음 {#container-wont-start}

```bash
docker compose --project-name myapp -f compose.production.yaml ps
docker compose --project-name myapp -f compose.production.yaml logs --tail 100 app
```

재시작 정책을 변경하기 전에 정확한 이미지 다이제스트, 명령, 환경 변수 및 선언된 헬스체크를 확인하세요.

### 높은 메모리 사용량 {#high-memory-usage}

대상 컨테이너의 메트릭과 구성된 제한을 점검하세요. 테스트를 통과시키기 위해 다른 프로젝트의 컨테이너를 종료하지 마세요.

### 네트워크 문제 {#network-issues}

선언된 네트워크, 루프백 게시(loopback publications) 및 대상 리스너를 확인하세요. Docker 네트워크 연결과 HTTP 헬스 응답은 서로 다른 조건을 검증합니다.

## 관련 주제 {#related-topics}

- [Node.js 배포](node-app-deploy.md)
- [Kubernetes 배포](k8s-deploy.md)
- [백업 및 복원](../maintenance/backup-restore.md)
