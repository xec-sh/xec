---
sidebar_position: 6
sidebar_label: "디스커버리"
title: "인프라 디스커버리"
description: "Docker 컨테이너, Kubernetes 파드 및 TCP 대상에 대한 제한된 비동기 탐색"
slug: "/ko/docs/ops/discovery"
locale: "ko"
canonicalId: "ops/discovery"
canonicalSha256: "c6dcf5c0891e3233"
---

# 인프라 디스커버리 {#infrastructure-discovery}

`Discovery`는 설정된 소스를 읽고 타입이 지정된 대상 설명을 반환합니다. 리터럴 인수 벡터를 사용하여 공통 Xec 실행 엔진을 통해 로컬 Docker 및 kubectl 명령어를 실행합니다. 리소스를 배포하거나 이후 명령어를 위해 대상을 자동으로 선택하지는 않습니다.

## 사용법 {#usage}

```typescript
import { Discovery } from '@xec-sh/ops';

const targets = await Discovery.create()
  .docker({ label: 'env=prod', status: 'running' })
  .kubernetes({ namespace: 'production', label: 'app=web', context: 'production' })
  .scan({ timeout: 30_000 });
console.log(targets);
```

## 소스 {#sources}

### Docker {#docker}

옵션으로는 `label`, `name`, `status`(`running`, `exited` 또는 `all`) 및 `network`가 있습니다. 이들은 개별 Docker 필터 인수로 변환됩니다. `exited` 또는 `all` 컨테이너를 요청하면 중지된 컨테이너도 쿼리에 포함됩니다.

```typescript
import { Discovery } from '@xec-sh/ops';

const containers = await Discovery.create()
  .docker({ status: 'exited', label: 'managed-by=xec' })
  .scan();
console.log(containers.map(target => target.container));
```

### Kubernetes {#kubernetes}

옵션으로는 `namespace`, `label`, `fieldSelector` 및 `context`가 있습니다. Discovery는 파드 목록 응답을 파싱하고 네임스페이스, 파드 ID, 레이블, 단계(phase), 노드 및 컨테이너 이름을 보존합니다. 형식이 잘못된 응답은 빈 클러스터가 아니라 실패로 처리됩니다.

```typescript
import { Discovery } from '@xec-sh/ops';

const pods = await Discovery.create().kubernetes({
  namespace: 'production', context: 'prod-cluster',
  label: 'app=api', fieldSelector: 'status.phase=Running',
}).scan();
console.log(pods);
```

### SSH {#ssh}

`ssh({ hosts, port, timeout })`은 명시된 각 호스트에 대한 TCP 연결성을 프로브(probe)합니다. 기본 포트는 22이고 호스트당 제한 시간은 2초입니다. CIDR 범위를 확장하거나, SSH 핸드셰이크를 수행하거나, 인증하거나, 호스트 키를 검증하지는 않습니다. 따라서 탐색에 성공했다고 해서 SSH 명령이 승인된다는 것을 보장하지는 않습니다.

```typescript
import { Discovery } from '@xec-sh/ops';

const hosts = await Discovery.create()
  .ssh({ hosts: ['10.0.1.1', '10.0.1.2'], port: 22, timeout: 2000 })
  .scan({ timeout: 10_000 });
console.log(hosts);
```

### 사용자 정의 {#custom}

사용자 정의 소스는 작업의 취소 시그널을 전달받고 `DiscoveredTarget[]`를 반환합니다. 반환하기 전에 작업과 정리를 완료해야 합니다.

```typescript
import { Discovery, type DiscoveredTarget } from '@xec-sh/ops';

const discovery = Discovery.create().custom('inventory', async signal => {
  const response = await fetch('https://inventory.example.com/targets', { signal });
  if (!response.ok) { await response.body?.cancel(); throw new Error(`Inventory HTTP ${response.status}`); }
  const records = await response.json() as Array<{ id: string; host: string }>;
  return records.map((record): DiscoveredTarget => ({ id: record.id, type: 'custom', host: record.host }));
});
console.log(await discovery.scan());
```

## 그룹화된 결과 {#grouped-results}

```typescript
import { Discovery } from '@xec-sh/ops';

const grouped = await Discovery.create().docker({ status: 'running' }).scanGrouped();
console.log(grouped.docker ?? []);
```

## 취소 및 실패 {#cancellation-and-failures}

`scan`과 `scanGrouped`는 `timeout`(기본값 30초), `signal`, `env` 및 `cwd`를 허용합니다. 환경 변수를 통해 특정 도구 설치를 선택할 수 있으며, Kubernetes `context`는 클러스터를 명시적으로 선택합니다. 작업이 반환되기 전에 명령어와 소켓이 모두 정리(settle)됩니다.

소스는 동시에 실행됩니다. 어느 소스라도 실패하면 디스커버리는 시작된 모든 소스가 완료될 때까지 기다린 후 거부(reject)합니다. 오류의 원인(causes)을 확인하십시오. 성공적인 빈 결과는 질의된 소스가 일치하는 대상을 반환하지 않았음을 의미합니다. 더 이상 누락된 바이너리, 권한 오류, 0이 아닌 명령어 종료 또는 잘못된 JSON을 숨기지 않습니다. 사용자 정의 소스는 전달된 시그널에 협조해야 합니다.

## 대상 구조 {#target-structure}

모든 대상은 `id`와 `type`(`docker`, `kubernetes`, `ssh` 또는 `custom`)을 포함합니다. 소스에 따라 `host`, `port`, `container`, `pod`, `namespace`, `labels` 및 `meta`를 포함할 수도 있습니다. 레이블을 포함한 프로토콜 값은 정확히 보존되며, 오류와 진단 이벤트는 별도로 정제(sanitize)됩니다.
