---
title: "로그 수집 및 집계"
description: "Xec의 구성된 대상을 통해 로그 검사 및 상관관계 분석하기"
slug: "/ko/docs/recipes/maintenance/log-aggregation"
locale: "ko"
canonicalId: "recipes/maintenance/log-aggregation"
canonicalSha256: "4000ad360e6f2b9f"
source_files:
  - apps/xec/src/commands/logs.ts
  - packages/ops/src/config/target-resolver.ts
---

# 로그 수집 및 집계 {#log-aggregation}

## 문제 {#problem}

장애는 로컬 파일, SSH 호스트, Docker 컨테이너, Kubernetes 파드에 걸쳐 발생할 수 있습니다. 운영자는 배포 스크립트 내부에 애플리케이션의 로깅 시스템을 다시 구축하지 않고도 명시적인 소스 선택과 유용한 타임스탬프가 필요합니다.

## 해결 방법 {#solution}

검사를 위해 Xec의 `logs` 명령어를 사용하세요. 별도로 구성된 수집기와 스토리지 서비스가 지속적인 전달, 보존 및 알림을 담당합니다. 스트림을 조회하는 것만으로는 모든 레코드가 영구 스토리지에 도달했다는 증거가 되지 않습니다.

## 빠른 예제 {#quick-example}

```bash
xec logs hosts.web-1 /var/log/app.log --tail 100 --timestamps
xec logs containers.app --tail 100 --timestamps
xec logs pods.api --tail 100 --timestamps
```

## 전체 로그 수집 레시피 {#complete-log-aggregation-recipes}

### 구성 {#configuration}

```yaml
version: '1.0'
targets:
  hosts:
    web-1:
      type: ssh
      host: web-1.example.com
      user: observer
    web-2:
      type: ssh
      host: web-2.example.com
      user: observer
  containers:
    app:
      type: docker
      container: app-container
  pods:
    api:
      type: kubernetes
      pod: api-server
      namespace: production
      context: production-cluster
tasks:
  follow-logs:
    command: xec run scripts/follow-logs.ts
  setup-logging:
    command: xec run scripts/setup-logging.ts
```

대상 자격 증명과 읽기 권한은 별도로 프로비저닝하세요. Docker 및 Kubernetes 로그 명령어는 해당 클라이언트가 있는 컨트롤러에서 실행되며, 대상 컨테이너 내부에서 실행되지 않습니다.

### 다중 소스 로그 집계 {#multi-source-log-aggregation}

제한된 장애 뷰를 보려면 따옴표로 감싼 대상 패턴을 사용하세요:

```bash
xec logs 'hosts.web-*' /var/log/app.log --tail 100 --aggregate --prefix
```

집계는 인식된 타임스탬프 순서대로 정렬할 뿐, 클록 동기화를 만들어내지는 않습니다. 인식된 타임스탬프가 없는 줄은 해당 소스와 연결된 상태로 유지됩니다. 다중 대상 검사는 성공한 출력을 보존하며, 선택된 소스 중 하나라도 실패하면 명령어를 실패 처리합니다. 완전한 커버리지를 주장하기 전에 각 소스의 진단 정보를 검토하세요.

엄격한 스크립트를 작성하려면 선언된 소스별로 하나의 명령어를 await하세요. 단일 대상 실패 시 명령어가 거부(reject)됩니다:

```typescript
// scripts/collect-logs.ts
await $`xec logs hosts.web-1 /var/log/app.log --tail 100 --timestamps`;
await $`xec logs containers.app --tail 100 --timestamps`;
await $`xec logs pods.api --tail 100 --timestamps`;
```

동일한 소스를 계속 추적(follow)하려면 공유 실행 수명 주기가 세 CLI 프로세스를 모두 소유하도록 하세요:

```typescript
// scripts/follow-logs.ts
await $.parallel.all([
  $`xec logs hosts.web-1 /var/log/app.log --follow --prefix`,
  $`xec logs containers.app --follow --prefix`,
  $`xec logs pods.api --follow --prefix`
], { maxConcurrency: 3 });
```

### 중앙 집중식 로깅 스택 설정 {#setup-centralized-logging-stack}

검토된 배포 선언을 애플리케이션에 유지하세요. 수집기와 스토리지 이미지를 고정하고, 수신 주소를 제한하며, 인증을 구성하고, 상태 점검과 영구 볼륨을 거기에 정의하세요. Xec는 해당 선언을 시작하고 검증합니다:

```typescript
// scripts/setup-logging.ts
await $`docker compose -f observability/compose.yaml config --quiet`;
await $`docker compose -f observability/compose.yaml up -d --wait --wait-timeout 120`;
// This project-owned command sends a unique probe and verifies it in the store.
await $`npm run verify:log-delivery`;
```

`up --wait`는 선언된 컨테이너 상태 점검을 검증합니다. 종단 간 수집(ingestion)을 입증할 수 있는 것은 애플리케이션의 전달 프로브뿐이며, Xec가 암묵적으로 ELK나 Loki 구성을 생성하지는 않습니다.

### 로그 분석 및 알림 {#log-analysis-and-alerting}

이미 수집된 애플리케이션 NDJSON 파일의 경우 각 레코드를 집계하기 전에 유효성을 검사하세요. 이 예제는 개수만 보고하며, 잠재적으로 민감한 로그 메시지를 다른 서비스로 전달하지 않습니다.

```typescript
// scripts/analyze-logs.ts
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

const file = args[0];
if (!file) throw new Error('Pass an application NDJSON log file');
const input = createReadStream(file, { encoding: 'utf8' });
const lines = createInterface({ input, crlfDelay: Infinity });
const counts = new Map<string, number>();
let records = 0;
try {
  for await (const line of lines) {
    if (!line.trim()) continue;
    const record: unknown = JSON.parse(line);
    if (!record || typeof record !== 'object' || !('level' in record) || typeof record.level !== 'string') {
      throw new Error(`Invalid structured record after ${records} accepted records`);
    }
    counts.set(record.level, (counts.get(record.level) ?? 0) + 1);
    records++;
  }
} finally {
  lines.close();
  input.destroy();
}
console.log(JSON.stringify({ records, counts: Object.fromEntries(counts) }));
```

알림 임계값, 알림 자격 증명 및 중복 제거는 모니터링 시스템의 몫입니다. 형식이 잘못된 파일은 관찰된 오류 개수를 조용히 줄이는 대신 이 분석을 실패 처리합니다.

## 사용 예제 {#usage-examples}

```bash
xec logs hosts.web-1 /var/log/app.log --grep ERROR --context 3
xec logs pods.api --previous --tail 100
xec follow-logs
xec run scripts/analyze-logs.ts .observations/app.ndjson
```

## 모범 사례 {#best-practices}

- 소스, 타임스탬프 및 상관관계 ID가 포함된 구조화된 애플리케이션 레코드를 사용하세요.
- 이벤트 타임스탬프와 수집 시간을 구분하고 클록 불확실성을 기록하세요.
- 임시 셸 정리 작업이 아니라 수집기/스토어에 보존 및 마스킹(redaction) 정책을 유지하세요.
- 로깅 배포를 수락하기 전에 고유한 프로브를 사용하여 전달 여부를 검증하세요.
- 장애 쿼리 범위를 제한하고 로그 읽기 접근 권한을 제한하세요.

## 문제 해결 {#troubleshooting}

### 높은 로그 볼륨 {#high-log-volume}

수집기 백프레셔, 수집 지연 및 디스크 사용량을 점검하세요. 지원되는 구성을 통해 애플리케이션의 로그 수준을 변경하세요. 실행 중인 작성자(writer)가 여전히 소유하고 있는 파일을 압축하거나 삭제하지 마세요.

```bash
docker compose -f observability/compose.yaml ps
docker compose -f observability/compose.yaml logs --tail 100
```

### 누락된 로그 {#missing-logs}

먼저 지정된 단일 소스를 확인하고, 그다음 수집기, 마지막으로 스토리지 쿼리를 확인하세요. 실패한 소스, 잘못된 타임스탬프, 그리고 비어 있는 성공 쿼리는 서로 다른 관찰 결과입니다. 장애 보고서에서 이러한 구분을 유지하세요.

## 관련 주제 {#related-topics}

- [상태 점검](health-checks.md)
- [백업 및 복구](backup-restore.md)
- [GitHub Actions 통합](../integration/github-actions.md)
