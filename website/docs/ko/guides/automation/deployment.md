---
sidebar_position: 3
title: "배포 자동화"
description: "배포 대상에 연결하기 전에 로컬에서 Xec 카나리 배포를 리허설하고 아티팩트를 검증하며 롤백을 테스트합니다."
slug: "/ko/docs/guides/automation/deployment"
locale: "ko"
canonicalId: "guides/automation/deployment"
canonicalSha256: "25c04a843814c157"
source_files:
  - packages/ops/src/deploy/index.ts
  - .xec/commands/verify.ts
---

# 배포 자동화 {#deployment-automation}

재현 가능한 [CI 확인](./ci-cd-pipelines.md)과 불변(immutable) 아티팩트로 시작하세요.
변경할 수 있는 대상을 결정하고, 결과를 검증하며, 언제 중단할지 판단하려면 프로젝트
명령을 사용하세요. 공유 환경에 대한 접근 권한을 명령에 부여하기 전에 실패 경로를
리허설하세요.

## 개요 {#overview}

`.xec/config.yaml`의 작업은 기존 배포 도구를 직접 호출할 수 있습니다.
프로젝트에 옵션과 대상별 복구 로직이 필요할 때는 구현을 `.xec/commands/`에 두고
`@xec-sh/ops/deploy`의 [`Deployer`](../../ops/deploy.md)를 사용하세요.
CI와 터미널에서 해당 명령을 직접 호출할 수 있습니다.

`Deployer`는 대상을 스케줄링하고 사용자가 정의한 훅(hook)을 실행합니다. 대상은
해당 훅에 전달되는 문자열입니다. 서버 이름을 지정하는 것만으로는 연결이 열리지 않습니다.
훅이 전송 수단을 선택하고, 대상의 신원을 확인하며, 변경 사항을 적용합니다.

## 기본 배포 패턴 {#basic-deployment-patterns}

### 단순 파일 기반 배포 {#simple-file-based-deployment}

로컬 빌드로 생성된 비어 있지 않은 `dist/index.html`로 이 예제를 실행해 보세요.
이 예제에는 프로젝트에 `@xec-sh/cli`, `@xec-sh/ops` 및 `commander`가 필요합니다.
`.xec/commands/rehearse.ts`로 저장하세요. 두 대상 모두 새 임시 디렉터리의 파일입니다.
이 명령은 빌드를 변경하거나 서버에 접속하지 않습니다.

```typescript
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Command } from 'commander';
import { Deployer } from '@xec-sh/ops/deploy';

const digest = (bytes: Uint8Array) =>
  createHash('sha256').update(bytes).digest('hex');

export function command(program: Command): void {
  program
    .command('rehearse')
    .description('Verify a static build in two temporary locations')
    .option('--fail-canary', 'Write an empty first copy to exercise recovery')
    .allowExcessArguments(false)
    .action(async (options: { failCanary?: boolean }) => {
      const bytes = await readFile('dist/index.html');
      if (!bytes.length) throw new Error('Empty build');
      const root = await mkdtemp(join(tmpdir(), 'xec-preview-'));
      try {
        const preview = Deployer.create({
          name: 'preview',
          targets: ['canary', 'second'],
          strategy: 'canary',
          maxConcurrent: 1,
          abortOnFirstFailure: true,
          timeout: 10_000,
          hooks: {
            deploy: async ({ target, signal }) => {
              const corrupt = target === 'canary' && options.failCanary;
              await writeFile(join(root, target), corrupt ? Buffer.alloc(0) : bytes,
                { flag: 'wx', signal });
            },
            verify: async ({ target, version, signal }) => {
              const copy = await readFile(join(root, target), { signal });
              return digest(copy) === version;
            },
            rollback: async ({ target }) => {
              await rm(join(root, target), { force: true });
            },
          },
        });
        const result = await preview.deploy(digest(bytes));
        console.log(JSON.stringify(result));
        if (!result.success) throw new Error('Preview failed');
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    });
}
```

프로젝트 루트에서 각 사례를 실행하세요. 두 번째 호출은 의도적으로 실패합니다.

```bash
pnpm exec xec rehearse
pnpm exec xec rehearse --fail-canary
```

| 사례 | 첫 번째 대상 | 두 번째 대상 | 프로세스 |
| --- | --- | --- | --- |
| 유효한 빌드 | 다이제스트 일치 | 다이제스트 일치 | 성공적으로 종료 |
| 손상된 첫 번째 복사본 | 검증 실패, `rolledBack: true` | `skipped: true` | 오류와 함께 종료 |

영수증(receipt)은 건너뛴 대상도 `summary.failed`에 포함합니다. 실패한 검사와
전혀 건드리지 않은 대상을 구분하려면 `targets`를 검사하세요. 프로젝트 명령은
실패한 결과를 CI용 실패 프로세스 종료 코드로 변환합니다.

### Git 기반 배포 {#git-based-deployment}

빌드 다이제스트와 함께 소스 커밋을 기록하세요. 프로덕션에서는 쓰기 작업 전에
바이트를 승인된 빌드의 다이제스트와 비교해야 합니다. 로컬 리허설은 자체
다이제스트를 계산하므로 복사 오류만 감지할 수 있습니다. 패키지 릴리스에는
[릴리스 API](../../ops/release.md)를 사용하세요.

## 무중단 배포 {#zero-downtime-deployments}

후보가 실제 준비 상태(readiness) 프로브를 통과할 때까지 현재 릴리스를 계속 사용할 수
있도록 유지하세요. 트래픽을 라우팅하기 전에 용량, 데이터베이스 호환성 및 연결 드레이닝을
확인하세요. 대상 외부에서도 오류와 지연 시간을 측정하세요.

### 블루-그린 배포 {#blue-green-deployment}

`blue-green`과 `all-at-once`는 대상을 동시에 시작합니다. 애플리케이션은 여전히
비활성 환경을 준비하고 검증한 다음, 활성 리비전이 예상된 리비전인 경우에만 라우터를
전환해야 합니다. 롤백 기간이 끝날 때까지 이전 라우트와 해당 자산을 유지하세요.

### 롤링 배포 {#rolling-deployment}

하나의 복제본만 사용 불가능 상태가 될 수 있는 경우에는 `maxConcurrent: 1`과
`abortOnFirstFailure: true`를 설정해 `rolling`을 사용하세요. 상한이 더 높으면
다른 대상이 실패한 후에도 이미 진행 중인 작업이 완료될 수 있습니다.

## 컨테이너 배포 {#container-deployments}

배포 레코드에 이미지 다이제스트를 사용하세요. 서비스 내부의 스케줄링은 플랫폼이
소유하도록 하고, Xec는 독립적인 환경 간의 순서를 제어하는 데 사용하세요.

### Docker 배포 {#docker-deployment}

실행 중인 컨테이너의 이미지 신원과 상태를 확인하세요. 상태를 소유한 컨테이너를
교체하기 전에 영구 마운트를 검증하세요.

### Docker Compose 배포 {#docker-compose-deployment}

해석된 프로젝트와 영향을 받는 서비스를 검토하세요. 일상적인 애플리케이션 롤백에서
데이터베이스 볼륨과 공유 네트워크는 제외하세요.

### Kubernetes 배포 {#kubernetes-deployment}

의도한 워크로드 세대가 준비될 때까지 기다리세요. 이전 리비전의 정상 파드는
후보가 요청을 처리하고 있음을 입증하지 못합니다.

## 클라우드 플랫폼 배포 {#cloud-platform-deployments}

배포 작업에서 얻은 공급자의 리비전 ID를 검증 단계로 전달하세요. 응답이 손실된 경우
다른 쓰기 작업을 시도하기 전에 해당 작업을 먼저 조회하세요.

### AWS ECS 배포 {#aws-ecs-deployment}

후보 태스크 정의를 식별하고 이전 배포와 분리하여 정상 서비스 태스크를 검증하세요.

### Google Cloud Run 배포 {#google-cloud-run-deployment}

후보 리비전을 확인하고 트래픽 할당을 변경하기 전에 기존 할당을 기록하세요.
새 라우트가 실패하면 기록해 둔 할당을 복원하세요.

### Azure App Service 배포 {#azure-app-service-deployment}

스왑 전에 스테이징 슬롯과 슬롯별 설정을 검증하세요. 이후 공용 엔드포인트를 프로브하여
어떤 빌드가 제공되는지 확인하세요.

## 배포 전략 {#deployment-strategies}

### 카나리 배포 {#canary-deployment}

`canary`는 `targets`의 첫 번째 항목만 단독으로 실행합니다. 성공한 결과일 때만
나머지 대상에 대한 롤링 배포를 시작합니다. 첫 번째 항목을 신중하게 선택하세요.
트래픽 비율이나 관찰 기간이 필요하다면 라우팅 및 검증 훅에 해당 정책을 구현하세요.

### 피처 플래그 배포 {#feature-flag-deployment}

릴리스와 플래그 상태를 별도로 추적하세요. 이전 플래그 값으로 복원하는 것이
새 코드가 이미 기록한 데이터에 대해 안전한지 테스트하세요.

## 롤백 전략 {#rollback-strategies}

### 자동 롤백 {#automated-rollback}

대상의 훅이 실패하면 Xec는 구성된 `rollback`을 호출한 다음 별도의 복구 스코프로
`onError`를 호출합니다. 롤백은 `beforeDeploy` 실패 후에도 실행될 수 있으므로
변경된 사항이 있는지 확인하세요. 다른 운영자가 수행한 이후 배포를 절대로 되돌리지 마세요.
하나의 대상이 실패하더라도 다른 대상에서 이전에 성공한 배포가 자동으로 되돌려지지는 않습니다.

`deployer.rollback()`은 동일한 인스턴스를 통해 알려진 정상 버전을 재배포하며 롤백 훅이
필요합니다. 버전 이력은 메모리에 저장됩니다. 이후 CI 작업을 위해서는 이전 버전,
대상 식별자 및 배포 결과를 접근이 제어된 저장소에 영구 저장하세요. 자동 롤백을 활성화하기
전에 실제 데이터 호환성 검사로 복원을 연습하세요.

## 배포 구성 {#deployment-configuration}

### 환경 기반 구성 {#environment-based-config}

검토된 환경 이름을 허용된 대상 목록으로 해석하세요. 시크릿은 배포 환경에 보관하세요.
대상별 `timeout`을 밀리초 단위로 설정하고, 취소를 지원하는 작업에는 훅의 `signal`을
전달하세요.

## 모범 사례 {#best-practices}

### 1. 배포 전 확인 {#1-pre-deployment-checks}

첫 번째 변경 전에 의도한 신원, 아티팩트 다이제스트, 현재 리비전, 용량 및 복구 경로를
확인하세요. 알 수 없는 대상이면 실패 처리하세요.

### 2. 배포 알림 {#2-deployment-notifications}

기록된 결과를 사용하여 소유자에게 알리세요. 배포 실패, 롤백 실패 및 알림 실패를
별도로 보고하세요.

### 3. 배포 로깅 {#3-deployment-logging}

버전, 대상, 소요 시간 및 결과를 보존하세요. 리허설은 전체 로컬 결과를 출력합니다.
프로덕션에서는 보고서를 게시하기 전에 오류와 자격 증명을 편집(redact)하세요.

## 문제 해결 {#troubleshooting}

### 자주 발생하는 문제 {#common-issues}

| 관찰 현상 | 확인 사항 |
| --- | --- |
| 모든 대상이 즉시 통과함 | `verify` 또는 `healthCheck`가 없으면 기본 상태 확인이 성공합니다. |
| 구성된 프로브가 전혀 실행되지 않음 | 사용자 정의 `verify`는 내장 검사를 대체합니다. 포함하려면 해당 훅에서 `await ctx.healthCheck()`를 호출하세요. |
| 분산 롤아웃이 부분적으로 실패함 | `skipped`, `rollbackError`, `handlerError`를 포함한 각 대상을 검사하세요. 재시도하기 전에 라이브 상태를 조정(reconcile)하세요. |
| 타임아웃된 요청이 대상을 변경했을 수 있음 | 활성 리비전과 작업 상태를 읽으세요. 무작정 재시도하지 마세요. |

## 다음 단계 {#next-steps}

명령 등록은 [사용자 정의 명령](../../commands/custom/creating-commands.md)을,
실패 경로 테스트는 [테스트 자동화](./testing.md)를 참조하세요.

## 요약 {#summary}

성공과 실패를 모두 리허설할 때 동일한 명령을 사용하세요. 프로덕션에 적용하기 전에
임시 파일 작업을 검증된 배포 메커니즘으로 교체하고, 실패한 후보가 정상 작동하는
릴리스를 그대로 유지함을 입증하세요.
