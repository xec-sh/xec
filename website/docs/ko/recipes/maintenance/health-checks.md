---
title: "서비스 상태 모니터링"
description: "여러 환경에 걸쳐 서비스 상태와 가용성을 모니터링합니다"
slug: "/ko/docs/recipes/maintenance/health-checks"
locale: "ko"
canonicalId: "recipes/maintenance/health-checks"
canonicalSha256: "65a70c786eca0905"
source_files:
  - packages/ops/src/health/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# 서비스 상태 모니터링 {#service-health-monitoring}

## 문제 {#problem}

여러 환경(로컬, 컨테이너, Kubernetes, 원격 서버)에서 서비스의 상태와 가용성을 모니터링하려면 서로 다른 도구와 접근 방식이 필요합니다. 팀에는 일관된 헬스 체크, 자동화된 알림 및 이력 추적이 필요합니다.

## 해결 방법 {#solution}

Xec는 동일한 API를 사용하여 모든 대상 유형에서 헬스 체크를 실행함으로써 통합된 상태 모니터링 방식을 제공하며, 배포 환경에 관계없이 일관된 모니터링을 가능하게 합니다.

## 빠른 예제 {#quick-example}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .http('http://127.0.0.1:3000/health', { timeout: 2000, status: 200 })
  .tcp('127.0.0.1', 5432, { timeout: 1000 })
  .run();
console.log(report);
if (!report.healthy) process.exitCode = 1;
```

## 전체 상태 모니터링 시스템 {#complete-health-monitoring-system}

### 1. 다중 환경 헬스 체크 {#1-multi-environment-health-checks}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const checker = HealthChecker.create()
  .http('https://staging.example.com/health', { timeout: 5000 })
  .custom('production-service', async () => {
    const result = await $.ssh({ host: 'prod.example.com', username: 'observer' })
      `curl --fail --silent http://localhost:3000/health`.timeout(5000).nothrow();
    return result.ok;
  });
const report = await checker.run();
for (const check of report.checks) console.log(check.name, check.healthy, check.error ?? check.message);
if (!report.healthy) throw new Error('One or more services failed their declared check');
```

### 2. Docker 컨테이너 상태 모니터링 {#2-docker-container-health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const checker = HealthChecker.create().custom('app-container', async () => {
  const result = await $`docker inspect --format=${'{{.State.Health.Status}}'} app-container`.timeout(5000).nothrow();
  return result.ok && result.stdout.trim() === 'healthy';
});
const report = await checker.run();
console.log(report);
// Running without a declared healthcheck is not evidence of application health.
if (!report.healthy) process.exitCode = 1;
```

### 3. Kubernetes 파드 상태 모니터링 {#3-kubernetes-pod-health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .command('kubectl --context staging --namespace myapp wait --for=condition=Ready pod --all --timeout=10s', { timeout: 15_000 })
  .http('https://staging.example.com/health', { timeout: 3000 })
  .run();
console.log(report);
if (!report.healthy) process.exitCode = 1;
// Pod readiness and application health are separate observations.
```

### 4. 연속 상태 모니터링 {#4-continuous-health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
import { getExecutionSignal } from '@xec-sh/core';
import { setTimeout as delay } from 'node:timers/promises';
const signal = getExecutionSignal();
const checker = HealthChecker.create().http('http://127.0.0.1:3000/health', { timeout: 2000 });
while (true) {
  signal?.throwIfAborted();
  const report = await checker.run({ signal });
  console.log(JSON.stringify(report));
  await delay(10_000, undefined, { signal });
}
// A supervisor owns this process; alert routing belongs to the monitoring system.
```

### 5. 설정 파일 {#5-configuration-file}

대상의 이름을 지정할 때는 일반 Xec 설정을 사용하고, 실제 프로브(probe)는 타입이 지정된 `HealthChecker` 스크립트에서 정의하십시오. 별도의 암묵적 상태 YAML 로더는 존재하지 않습니다.

```yaml
version: '1.0'
targets:
  hosts:
    production:
      type: ssh
      host: prod.example.com
      user: observer
```

위의 사용자 정의 SSH 프로브는 호스트를 명시적으로 지정합니다. 대신 설정된 이름을 사용하려면 [설정 가이드](../../configuration/overview.md)에 표시된 대로 `ConfigurationManager`와 `TargetResolver`를 통해 해석하십시오.

### 6. Xec 태스크 설정 {#6-xec-task-configuration}

```yaml
version: '1.0'
tasks:
  health:check:
    description: Run the bounded health-check script once
    command: xec run scripts/health-check.ts
  health:monitor:
    description: Run the continuous monitor in the foreground
    command: xec run scripts/continuous-monitor.ts
```

해당 예제를 이 경로에 저장하십시오. 연속 태스크는 외부 슈퍼바이저가 관리할 수 있으며, `daemon: true`는 Xec 태스크 옵션이 아닙니다.

## 모범 사례 {#best-practices}

### 1. 헬스 체크 설계 {#1-health-check-design}
- **빠른 검사**: 헬스 체크를 5초 이내로 유지하십시오.
- **의존성 검사**: 중요한 의존성(DB, 캐시 등)을 검증하십시오.
- **우아한 성능 저하(Graceful degradation)**: 치명적 실패와 비치명적 실패를 구분하십시오.
- **상세한 응답**: 버전, 가동 시간(uptime) 및 의존성 상태를 포함하십시오.

### 2. 모니터링 전략 {#2-monitoring-strategy}
- **다중 수준 검사**: 애플리케이션, 시스템 및 인프라 상태를 확인하십시오.
- **적절한 간격**: 최신성과 부하 사이의 균형을 맞추십시오.
- **이력 추적**: 추세 분석을 위해 메트릭을 저장하십시오.
- **자동 복구**: 가능한 경우 자가 치유(self-healing)를 구현하십시오.

### 3. 알림 관리 {#3-alert-management}
- **스마트 알림**: 적절한 임계값으로 알림 피로(alert fatigue)를 방지하십시오.
- **에스컬레이션 경로**: 명확한 에스컬레이션 절차를 정의하십시오.
- **런북 통합**: 알림을 복구 가이드에 연결하십시오.
- **상관관계 분석**: 관련 알림을 그룹화하여 근본 원인을 파악하십시오.

## 일반적인 패턴 {#common-patterns}

### 상태 엔드포인트 구현 {#health-endpoint-implementation}
```typescript
// The application owns /health and its DB/cache checks. Xec consumes that contract.
import { HealthChecker } from '@xec-sh/ops';
await HealthChecker.create().http('http://127.0.0.1:3000/health', { status: 200, timeout: 2000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 500 });
```

### 로드 밸런서 통합 {#load-balancer-integration}
```bash
# HAProxy health check
backend web_servers
    option httpchk GET /health
    http-check expect status 200
    server web1 10.0.1.10:3000 check
    server web2 10.0.1.11:3000 check
```

## 문제 해결 {#troubleshooting}

### 일반적인 문제 {#common-issues}

1. **거짓 양성(False positives)**: 헬스 체크는 통과하지만 서비스 성능이 저하된 경우
   - 더 포괄적인 검사를 추가하십시오.
   - 단순 프로세스 존재 여부가 아니라 실제 기능을 검증하십시오.

2. **플래핑(Flapping) 서비스**: 서비스가 반복적으로 실패와 복구를 거듭하는 경우
   - 검사 간격을 늘리십시오.
   - 급격한 상태 변화를 방지하기 위해 히스테리시스(hysteresis)를 추가하십시오.

3. **연쇄 장애(Cascading failures)**: 하나의 실패가 여러 알림을 트리거하는 경우
   - 의존성 매핑을 구현하십시오.
   - 서킷 브레이커(circuit breaker)를 사용하십시오.

## 관련 주제 {#related-topics}

- [로그 집계](./log-aggregation.md) - 중앙 집중식 로깅
- [백업 및 복원](./backup-restore.md) - 데이터 보호
- [인증서 갱신](./certificate-renewal.md) - SSL 관리
- [GitHub Actions 통합](../integration/github-actions.md) - CI/CD 헬스 체크
