---
title: "Node.js 애플리케이션 배포"
description: "명시적 릴리스 및 인수 계약을 통해 Node.js 서비스 배포하기"
slug: "/ko/docs/recipes/deployment/node-app-deploy"
locale: "ko"
canonicalId: "recipes/deployment/node-app-deploy"
canonicalSha256: "e0c36e193119b77b"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Node.js 애플리케이션 배포 {#nodejs-application-deployment}

## 문제 {#problem}

소스 업데이트, 의존성 설치, 프로세스 전환, 그리고 정상 동작하는 애플리케이션은 서로 다른 상태입니다. 배포는 이러한 구분을 유지하고 알려진 복구 경로를 제공해야 합니다.

## 해결 방법 {#solution}

공유 `Deployer`를 사용하여 대상을 조율하세요. 애플리케이션은 자체 릴리스 설치, 프로세스 관리자, 데이터베이스 호환성 및 지속적인 이전 릴리스 기록을 소유합니다. Xec는 훅을 조율하고 각 대상의 결과를 보고할 뿐, `git pull`이나 프로세스 이름으로부터 해당 프로토콜을 추론하지 않습니다.

## 빠른 예제 {#quick-example}

대상에는 이미 검토된 `deploy:release` 및 `verify:release` 패키지 스크립트가 포함되어 있습니다. `latest` 대신 불변 릴리스 식별자를 전달하세요.

```typescript
const version = args[0];
if (!version || !/^[a-f0-9]{40}$/.test(version)) throw new Error('Pass a full release commit');
const server = $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app');
await server`npm run deploy:release -- ${version}`;
await server`npm run verify:release -- ${version}`;
```

이 두 패키지 스크립트는 실제로 해당 릴리스를 설치/활성화하고 검증해야 합니다. Xec는 이러한 애플리케이션별 이름의 명령어를 제공하지 않습니다.

## 전체 배포 레시피 {#complete-deployment-recipe}

### 구성 {#configuration}

```yaml
version: '1.0'
targets:
  hosts:
    staging:
      type: ssh
      host: staging.example.com
      user: deploy
      hostKeyChecking: strict
    production:
      type: ssh
      host: production.example.com
      user: deploy
      hostKeyChecking: strict
tasks:
  deploy:
    description: Deploy and verify a prepared release
    params:
      - name: commit
        required: true
    command: xec run scripts/deploy.ts ${params.commit}
```

실행 전에 예상 호스트 키와 자격 증명을 프로비저닝하세요. 애플리케이션의 배포 진입점은 동일한 설치 위치에 대한 충돌하는 업데이트를 직렬화해야 합니다.

### 배포 스크립트 {#deployment-script}

```typescript
// scripts/deploy.ts
import { ConfigurationManager, TargetResolver, createTargetEngine, Deployer } from '@xec-sh/ops';
const version = args[0] ?? process.env.RELEASE_COMMIT;
const environment = process.env.DEPLOY_TARGET ?? 'staging';
if (environment !== 'staging' && environment !== 'production') throw new Error('Select staging or production');
if (!version || !/^[a-f0-9]{40}$/.test(version)) throw new Error('Pass a full release commit');
const config = new ConfigurationManager();
await config.load();
const target = await new TargetResolver(config.getConfig()).resolve(`hosts.${environment}`);
const server = (await createTargetEngine(target)).cd('/srv/app');
const result = await Deployer.create({
  name: 'node-service',
  targets: [target.id],
  strategy: 'rolling',
  maxConcurrent: 1,
  abortOnFirstFailure: true,
  timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await server`npm run deploy:prepare -- ${ctx.version}`.signal(ctx.signal); },
    deploy: async ctx => { await server`npm run deploy:activate -- ${ctx.version}`.signal(ctx.signal); },
    verify: async ctx => (await server`npm run verify:release -- ${ctx.version}`.signal(ctx.signal).nothrow()).ok,
    rollback: async ctx => { await server`npm run deploy:restore-reviewed`.signal(ctx.signal); }
  }
}).deploy(version);
console.log(result);
if (!result.success) throw new Error('Deployment failed; inspect target and rollback results');
```

`deploy:prepare`는 프로세스를 전환하지 않고 아카이브, 호환성 및 사용 가능한 복구 릴리스를 확인합니다. `deploy:activate`는 설치를 전환합니다. `verify:release`는 ID와 동작을 모두 검증합니다. `deploy:restore-reviewed`는 이전에 승인된 지속 상태를 복원하고 검증하며, 활성화 이전에 준비가 실패한 경우에도 안전하게 동작해야 합니다. 이러한 스크립트는 대상 프로젝트에 정의하세요. 인메모리 `Deployer` 결과는 영구적인 릴리스 원장이 아닙니다.

### 배포 전 점검 {#pre-deployment-checks}

첫 번째 변경(mutation) 전에 대상 ID, 사용 가능한 디스크 공간, 정확한 아티팩트 다이제스트, 스키마 호환성 및 복구 아티팩트를 확인하세요. 프로젝트에 선언된 점검을 실행하세요:

```typescript
const server = $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app');
await server`node --version`;
await server`npm run deploy:preflight`;
```

사전 점검(preflight probe) 용도로 활성 디렉터리에 프로덕션 의존성을 재설치하지 마세요.

### 배포 후 검증 {#post-deployment-validation}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const expected = args[0];
if (!expected) throw new Error('Pass the expected release identity');
await HealthChecker.create().http('https://staging.example.com/health', { status: 200, timeout: 3000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 1000 });
await $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app')
  `npm run verify:release -- ${expected}`;
```

HTTP 200만으로는 새 릴리스와 여전히 트래픽을 처리 중인 이전 프로세스를 구분할 수 없습니다.

## 무중단 배포 {#zero-downtime-deployment}

가용성은 애플리케이션의 준비 상태 계약, 여유 용량, 연결 드레이닝(connection draining) 및 호환 가능한 상태 전환에 달려 있습니다. 롤링 전략은 대상 순서만 제어할 뿐 단일 프로세스나 호환되지 않는 마이그레이션을 무중단 업데이트로 바꿔주지는 못합니다. 그러한 보장을 하기 전에 실제 전환과 복구를 테스트하세요.

## Docker 기반 배포 {#docker-based-deployment}

불변 이미지와 명시적인 Compose 프로젝트를 사용하려면 [Docker 배포 레시피](docker-deploy.md)를 활용하세요. 각 프로덕션 호스트에서 빌드하거나 알 수 없는 이미지를 이전 릴리스로 다시 태깅하지 마세요.

## 사용 예제 {#usage-examples}

```bash
xec run scripts/deploy.ts 0123456789abcdef0123456789abcdef01234567
```

예제 식별자는 대상에서 사용할 수 있는 실제 준비된 릴리스로 교체해야 합니다.

## 모범 사례 {#best-practices}

준비, 활성화 및 인수를 분리해서 유지하세요. 이전 아티팩트와 데이터 복구 정책을 보존하세요. 설치별 잠금, 제한된(bounded) 작업 및 명시적 애플리케이션 ID 검사를 사용하세요. 결과가 확인될 때까지 부분적으로 완료된 변경을 재시도하지 마세요.

## 공통 패턴 {#common-patterns}

### 환경별 구성 {#environment-specific-configuration}

환경 이름을 호스트 이름으로 해석하지 말고 선언된 구성을 확인(resolve)하세요:

```typescript
import { ConfigurationManager, TargetResolver, createTargetEngine } from '@xec-sh/ops';
const environment = args[0];
if (environment !== 'staging' && environment !== 'production') throw new Error('Select staging or production');
const config = new ConfigurationManager();
await config.load();
const target = await new TargetResolver(config.getConfig()).resolve(`hosts.${environment}`);
const engine = await createTargetEngine(target);
await engine`hostname`;
```

프로덕션 대상이 누락되면 실패하며, 절대로 조용히 로컬 머신을 선택하지 않습니다.

### 병렬 배포 {#parallel-deployment}

독립적인 설치 환경의 경우 `strategy: 'rolling'`과 검토된 `maxConcurrent` 제한으로 `Deployer`를 구성하세요. 훅은 `ctx.target`을 해당 설치의 엔진으로 확인해야 합니다. 이미 관리되고 있는 배포 주변을 또 다른 무제한 `Promise.all`로 감싸지 마세요.

### 검증이 포함된 순차 배포 {#sequential-deployment-with-validation}

`maxConcurrent: 1`과 `abortOnFirstFailure: true`를 사용하세요. 다음 대상은 이전 대상의 훅과 검증이 완료된 후에만 시작되며, 실패한 대상과 건너뛴 대상은 결과에 그대로 표시됩니다.

## 문제 해결 {#troubleshooting}

### 배포 실패 {#deployment-fails}

재시도하기 전에 결과와 지정된 대상을 점검하세요:

```typescript
await $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app')`npm run deploy:status`;
```

애플리케이션의 `deploy:status`는 선택된 릴리스와 완료되지 않은 전환을 식별해야 합니다.

### 롤백 절차 {#rollback-procedure}

추측한 Git 리비전이 아니라 기록된 복구 릴리스와 검증된 아티팩트를 사용하세요. 롤백 훅은 자체적인 제한된 복구 범위를 가지며 그 실패는 별도로 보고됩니다. 코드를 복원해도 데이터베이스 변경 사항이 되돌려지지는 않으므로, 호환되지 않는 데이터 마이그레이션에는 별도의 복구 계획이 필요합니다.

## 관련 주제 {#related-topics}

- [Docker 배포](docker-deploy.md)
- [상태 점검](../maintenance/health-checks.md)
- [백업 및 복구](../maintenance/backup-restore.md)
- [배포 API](../../ops/deploy.md)
