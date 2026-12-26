---
sidebar_position: 4
title: "테스트 자동화"
description: "Xec 작업을 통해 집중 테스트를 실행하고 실패한 사전 조건이 후속 작업을 차단하는지 검증합니다."
slug: "/ko/docs/guides/automation/testing"
locale: "ko"
canonicalId: "guides/automation/testing"
canonicalSha256: "99284f8027e99fdd"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
  - website/tests/cli-examples.test.js
---

# 테스트 자동화 {#test-automation}

유용한 테스트 명령은 로컬에서 실패를 재현할 수 있게 해주고 CI에 언제 중단해야 하는지 알려줍니다. 자동화 자체도 함께 테스트하세요. 특히 실패한 검사는 이에 의존하는 후속 작업이 실행되지 않도록 반드시 차단해야 합니다.

## 개요 {#overview}

테스트 스위트에 맞는 가장 작은 인터페이스를 선택하세요.

| 필요 사항 | 담당 주체 |
| --- | --- |
| 어설션, 픽스처, 스냅샷 및 테스트 리포트 | 기존 테스트 러너 |
| 이름이 지정된 명령 또는 순서가 있는 검사 | `.xec/config.yaml`의 작업(task) |
| 옵션, 머신 판독 가능 플랜 또는 의존성 그래프 | Ops를 사용하는 `.xec/commands/`의 프로젝트 명령 |
| 런타임 버전, 서비스 컨테이너 및 리포트 보관 | CI 공급자 |

## 단위 테스트 자동화 {#unit-testing-automation}

### 기본 테스트 러너 {#basic-test-runner}

[CI 예제](./ci-cd-pipelines.md#simple-build-pipeline)에서는 `ci:unit`과 이를 포함하는 `ci` 작업을 정의합니다. 공개된 CLI가 설치된 프로젝트에서는 가장 작은 실패 스위트를 먼저 실행한 다음 전체 경로를 검증하세요.

```bash
pnpm exec xec run ci:unit
pnpm exec xec run ci
```

패키지가 이미 자체 단위 테스트 명령을 정의하고 있다면 작업이 해당 명령을 가리키도록 하세요. 테스트 러너 구성과 파일 선택은 한곳에서 관리해야 합니다.

### 테스트 스위트 관리자 {#test-suite-manager}

의존성 그래프의 경우 실패 시 관찰 가능한 결과를 테스트하세요. 프로젝트의 개발 의존성에 `@xec-sh/ops`가 설치된 상태에서 이 내용을 `.xec/tests/gate.test.mjs`로 저장합니다. 이 테스트는 종료 코드 7로 끝나는 실제 Node 프로세스를 실행하여 의존 함수가 절대 실행되지 않는지 확인합니다.

```javascript
import assert from 'node:assert/strict';
import test from 'node:test';
import { Pipeline } from '@xec-sh/ops/pipeline';

test('a failed check blocks acceptance', async () => {
  let accepted = false;
  const result = await Pipeline.create('candidate')
    .step('check', {
      run: { command: process.execPath, args: ['-e', 'process.exitCode = 7'], shell: false },
      timeout: 10_000,
    })
    .step('accept', {
      dependsOn: ['check'],
      run: async () => { accepted = true; },
    })
    .run();

  assert.equal(result.status, 'failed');
  assert.equal(result.steps.find(step => step.name === 'check')?.exitCode, 7);
  assert.equal(result.steps.find(step => step.name === 'accept')?.skipped, true);
  assert.equal(accepted, false);
});
```

`.xec/config.yaml`의 기존 `tasks` 매핑에 작업을 추가하세요.

```yaml
version: '1.0'
tasks:
  test:automation:
    command: node --test .xec/tests/gate.test.mjs
    timeout: 1m
```

```bash
pnpm exec xec run test:automation
```

내부 파이프라인이 예상한 방식으로 실패하면 테스트가 통과합니다. 임시 복사본에서 `dependsOn`을 제거하여 테스트가 해당 실수를 감지하는지 확인한 뒤, `ci` 단계에 `- task: test:automation`을 추가하기 전에 복원하세요. 프로덕션 검사에서는 실패한 파이프라인 결과를 호출자에게 전파해야 합니다. 취소 및 옵저버에 대해서는 [Pipeline API](../../ops/pipeline.md) 문서도 참고하세요.

## 통합 테스트 {#integration-testing}

### API 테스트 {#api-testing}

고유한 포트에서 일회용 인스턴스를 시작하세요. 기한(deadline) 내에 예상되는 서비스 ID와 준비 상태(readiness)가 확인될 때까지 대기합니다. 공개 요청을 실행하여 응답을 검증하고, 두 번째 요청을 통해 영속화된 효과를 확인하세요. 포트가 연결을 수락한다는 사실만으로는 무언가가 수신 대기 중이라는 것 외에는 증명되지 않습니다.

### 데이터베이스 테스트 {#database-testing}

각 워커에 자체 소유 데이터베이스 또는 스키마를 할당하세요. 실제 마이그레이션을 실행하고 애플리케이션에서 사용하는 것과 동일한 드라이버를 통해 트랜잭션을 수행합니다. 재시도된 쓰기의 경우 최종 행 개수와 값을 검증하세요. 작업이 통합 테스트 커버리지를 보장해야 하는 상황에서 데이터베이스가 누락된 경우 미충족 요구 사항으로 기록해야 합니다.

## 엔드투엔드 테스트 {#end-to-end-testing}

### Playwright를 사용한 브라우저 테스트 {#browser-testing-with-playwright}

한 번 빌드하고 생성된 라우트를 확인한 다음 동일한 출력물을 브라우저에 제공하세요. 직접 URL 접근, 새로고침, 클라이언트 내비게이션 및 키보드 포커스를 테스트합니다. 제품이 서버 렌더링 콘텐츠를 보장해야 한다면 하이드레이션(hydration) 이전 상태도 검사에 포함하세요.

Xec 저장소의 `docs:build` 작업은 Lumen과 라우트 검사를 실행합니다. 이어서 웹사이트 워크플로가 문서화된 CLI 예제와 브라우저 스위트를 실행합니다. 브라우저 작업은 Chromium을 명시적으로 프로비저닝합니다. 실패 시 트레이스(trace)를 보관하고 공유하기 전에 자격 증명과 개인 데이터를 제거하세요.

### 모바일 테스트 {#mobile-testing}

터치 입력과 키보드 내비게이션을 사용하여 작은 뷰포트를 테스트하세요. 열린 메뉴, 라우트 변경 및 이전 페이지로의 복귀 동작을 포함합니다. 실제 기기 테스트 커버리지는 브라우저 에뮬레이션과 별도로 추적하세요.

## 성능 테스트 {#performance-testing}

### 부하 테스트 {#load-testing}

아티팩트, 머신, 데이터 세트 및 요청 구성을 고정하세요. 기준선(baseline)을 측정하고 서비스를 워밍업한 다음 대상 후보에 동일한 워크로드를 실행합니다. 콜드 샘플과 웜 샘플을 분리하세요. 샘플 수, 오류율, 처리량 및 지연 시간 백분위수를 함께 보고합니다.

### 스트레스 테스트 {#stress-testing}

격리된 환경을 사용하고 동시성을 높이기 전에 중단 조건을 정의하세요. 트래픽이 정상으로 돌아왔을 때 서비스가 어떻게 복구되는지 확인합니다. 낮은 처리량이 지연 시간 개선처럼 잘못 보이지 않도록 리소스 사용량과 미완료 요청을 함께 수집하세요.

## 보안 테스트 {#security-testing}

### 취약점 스캔 {#vulnerability-scanning}

잠긴 의존성 그래프(lockfile)를 기준으로 프로젝트의 의존성 감사를 실행하세요. 감사 리포트는 해당 lockfile 다이제스트와 연결해 보관합니다. 보안 권고 데이터를 사용할 수 없는 경우 미완료 검사로 추적하세요. 접근 거부 테스트에서는 응답 확인뿐만 아니라 보호된 레코드가 변경되지 않았는지도 검증해야 합니다.

## 테스트 데이터 관리 {#test-data-management}

### 테스트 데이터 생성기 {#test-data-generator}

합성 데이터는 러너 픽스처에 보관하세요. 각 실패마다 시드(seed)와 워커 식별자를 함께 기록합니다. 테스트에서 시간을 앞당겨야 하는 경우 클록을 주입하거나 러너의 시간 제어 기능을 사용하세요. 기한 및 취소 테스트에서는 실제 클록을 사용해야 합니다.

## 지속적 테스트 {#continuous-testing}

### 워치 모드 테스트 {#watch-mode-testing}

테스트 러너의 워치(watch) 명령을 위한 별도의 로컬 작업을 제공하세요. CI에는 기한이 있는 유한 실행이 필요합니다. 통과 결과를 출력한 워치 프로세스라도 종료되기 전까지는 여전히 리소스를 점유합니다.

### 테스트 영향 분석 {#test-impact-analysis}

영향을 받는 패키지를 파악하려면 워크스페이스 도구의 의존성 그래프를 활용하세요. 변경된 공개 인터페이스의 의존 패키지도 포함해야 합니다. lockfile, 공유 구성 또는 자동화 변경 사항은 여러 패키지에 영향을 줄 수 있으므로, 영향 범위가 불확실한 경우 더 넓은 스위트를 실행하세요.

## 테스트 리포팅 {#test-reporting}

### 종합 테스트 리포터 {#comprehensive-test-reporter}

어설션 세부 정보는 테스트 러너의 리포트를 유지하고, 어느 단계가 실행되었는지 설명하는 데에는 파이프라인 결과를 사용하세요.

| 필드 | 해석 |
| --- | --- |
| `status` | 전체 상태 (`success`, `failed` 또는 `cancelled`) |
| `steps[].skipped` | 조건 또는 실패한 사전 조건을 확인하세요. 건너뛴 단계(skip)는 테스트 통과 증거가 되지 않습니다. |
| `steps[].continued` | 실패한 단계가 계속 진행되도록 허용되었습니다. 결과를 수락하기 전에 검토하세요. |
| `steps[].outputTruncated` | 보관된 출력이 일부만 남아 있습니다. 적절한 러너 리포트를 별도로 보존하세요. |

## 모범 사례 {#best-practices}

### 1. 테스트 격리 {#1-test-isolation}

실행마다 리소스를 생성하고 소유권이 확정되는 즉시 정리(cleanup) 작업을 등록하세요. 서비스를 중지하기 전에 클라이언트를 먼저 닫아야 합니다. 정리 실패도 원래 테스트 실패와 함께 드러나도록 하세요.

### 2. 불안정한 테스트 관리 {#2-flaky-test-management}

첫 번째 실패와 그 시드 및 정확한 입력값을 보존하세요. 읽기 전용 준비 상태(readiness) 검사는 기한 내에서 재시도할 수 있습니다. 응답이 손실된 쓰기 작업의 경우 새 요청을 보내기 전에 원래 작업을 먼저 조정(reconcile)해야 합니다.

### 3. 테스트 병렬화 {#3-test-parallelization}

계층 전반에 걸쳐 워커 예산을 계획하세요. 각각 4개의 워커로 3개의 스위트를 실행하는 CI 작업 2개는 총 24개의 워커를 사용할 수 있습니다. 작업이 스케줄링되는 지점에서 제한을 설정하고 데이터베이스 연결, 메모리 및 디스크 경합을 측정하세요.

## 문제 해결 {#troubleshooting}

### 일반적인 문제 {#common-issues}

| 증상 | 진단 |
| --- | --- |
| 실패 후에도 의존 작업이 실행됨 | `dependsOn` 이름과 `continueOnError` 설정을 확인하세요. |
| 테스트 통과 후 작업이 멈춤 | 워치 모드, 열려 있는 소켓 및 정리(teardown) 훅을 확인하세요. |
| 시간 초과된 함수가 계속 실행됨 | 대기 중인 작업에 `ctx.signal`을 전달하고 정리를 기다리세요. 함수 단계에서는 중단 협조가 필요합니다. |
| 브라우저 테스트가 이전 출력물로 통과함 | 제공되는 디렉터리와 빌드 단계의 리비전을 확인하세요. |

## 다음 단계 {#next-steps}

- [프로젝트 명령 테스트](../../commands/custom/command-testing.md)
- [GitHub Actions 연동](../../recipes/integration/github-actions.md)
- [배포 실패 리허설](./deployment.md#simple-file-based-deployment)

## 요약 {#summary}

유용한 테스트 리포트는 실패한 어설션, 건너뛴 작업 및 아직 정리가 필요한 리소스를 명확히 식별합니다. 배포 게이트로 신뢰하고 사용하기 전에 해당 리포팅 경로를 먼저 검증하세요.
