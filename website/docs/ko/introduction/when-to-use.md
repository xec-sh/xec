---
sidebar_position: 4
sidebar_label: "Xec를 사용해야 할 때"
title: "Xec를 사용해야 할 때"
description: "명령어 실행, 스크립트, 프로젝트 작업 및 운영 오케스트레이션 중 선택하기"
slug: "/ko/docs/introduction/when-to-use"
locale: "ko"
canonicalId: "introduction/when-to-use"
canonicalSha256: "de015752e06da9f2"
---

# Xec를 사용해야 할 때 {#when-to-use-xec}

로컬 개발자 도구, 원격 진단, 컨테이너 점검, 릴리스 배포 또는 이들의 조합처럼 운영 명령어에 재사용 가능하고 검사 가능한 인터페이스가 필요할 때 Xec를 선택하세요. 요구 사항을 소유한 가장 작은 계층부터 시작하세요.

## 진입점 선택하기 {#choose-your-entry-point}

| 요구 사항 | 시작 지점 | 경계 |
| --- | --- | --- |
| 단발성 원격 관찰 실행 | [`xec on` / `xec in`](../commands/overview.md) | 대상과 명령어가 이미 의미가 있어야 합니다. |
| 출력을 파싱하고 판단 내리기 | [TypeScript 스크립트](./quick-start.md) | 입력을 검증하고 정리(cleanup)를 명시적으로 소유해야 합니다. |
| 서비스/도구 내부에서 명령어 실행 | [`@xec-sh/core`](../core/execution-engine/overview.md) | CLI 전역 변수나 작업(task) 설정이 필요하지 않습니다. |
| 반복 가능한 프로젝트 작업 이름 지정 | [YAML 작업](../configuration/tasks/overview.md) | 단순 실행용이며 영구 스케줄링이나 자동 롤백은 제공하지 않습니다. |
| 사람과 에이전트에게 구조화된 옵션/도움말 제공 | [동적 명령어](../commands/custom/creating-commands.md) | 명령어 코드가 정책과 검증을 소유합니다. |
| 의존성 또는 매트릭스 실행 조율 | [파이프라인](../ops/pipeline.md) / [워크플로](../ops/workflow.md) | 선택한 API의 캐싱, 취소 및 재시도 계약을 검토하세요. |
| 이미 승인된 npm 아티팩트 배포 | [릴리스 워크플로](../ops/release.md) | 준비, 승인 및 게시가 분리되어 유지됩니다. |
| 터미널 인터페이스 구축 | [Kit](../kit/index.md) | UI가 동일한 기본 작업 API를 함께 사용합니다. |

## 로컬 프로젝트 자동화 {#development-tooling}

프로젝트에 고정(pin)된 CLI를 사용하면 모든 개발자와 CI가 동일한 명령어를 사용할 수 있습니다. 작업(task)은 빌드나 점검에 이름을 붙일 수 있고, TypeScript는 경로를 다루거나 JSON을 파싱하거나 결과를 결합할 수 있습니다. 원격 인프라가 없어도 이점을 얻을 수 있습니다.

Turbo가 이미 패키지 그래프와 캐시를 소유하고 있다면 그대로 두세요. Xec 작업이 Turbo를 호출할 수 있으며, 별도의 패키지 의존성 스케줄러를 추가하면 서로 충돌하는 진실의 원천(source of truth)이 생기게 됩니다.

## 원격 진단 및 유지보수 {#system-administration}

명시적 대상, 최소 권한 계정 및 제한된 동시성을 사용하세요. 상태 변경(mutation)을 추가하기 전에 읽기 전용 점검으로 첫 번째 워크플로를 시작하는 것이 유용합니다.

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

async function inspectServer(host: string) {
  const engine = createCallableEngine(new ExecutionEngine());
  const server = engine.ssh({ host, username: 'deploy' });
  try {
    return {
      host,
      node: await server`node --version`.text(),
      disk: await server`df -h`.text(),
    };
  } finally {
    await engine.dispose();
  }
}

console.log(await inspectServer('build.example.com'));
```

이 예제는 해당 호스트에 Node와 POSIX `df` 유틸리티가 있다고 가정합니다. SSH를 선택하면 실행 위치가 바뀔 뿐, 로컬 경로와 프로그램이 원격에서 사용 가능해지는 것은 아닙니다.

## 컨테이너 및 테스트 환경 {#container-management}

테스트가 임시 컨테이너를 소유하거나 기존 컨테이너 내부에서 실행해야 할 때 Core가 유용합니다. 헬퍼가 적합하다면 임시 픽스처용으로 [테스팅](../guides/automation/testing.md)을 사용하세요. 컨테이너의 파일시스템과 호스트의 파일시스템을 구분하고, 애플리케이션 명령어를 Docker 데몬 관리와 혼동하지 마세요.

실제 서비스 중인 애플리케이션 배포에는 여전히 수명 주기 소유자, 준비(readiness) 기준 및 복구 정책이 필요합니다. `docker exec`가 한 번 성공했다는 것은 하나의 관찰 결과일 뿐입니다.

## CI, 릴리스 및 에이전트 워크플로 {#cicd-pipelines}

사람, CI 및 에이전트에게 동일한 프로젝트 명령어를 노출하세요. 구조화된 입력과 검사 가능한 결과를 갖추고 작업 자체에 검증과 상태 점검을 유지하세요. 에이전트가 일반적인 릴리스를 수행하기 위해 문서화되지 않은 일련의 셸 명령어를 재구성해서는 안 됩니다.

프로덕션 워크플로는 준비와 활성화를 구분하고, 정확한 아티팩트를 식별하며, 롤백 입력을 보관하고, 재시도 전에 불확실한 원격 효과를 조정(reconcile)해야 합니다. 이러한 보장은 `deploy`라는 이름의 작업에 임의의 명령어를 감싸서 얻어지는 것이 아니라 워크플로의 구현에서 나옵니다.

## 다른 소유자가 필요한 경우 {#when-not-to-use-xec}

- **인프라의 바람직한 상태(desired state) 관리:** 프로비저닝/구성 관리 시스템을 사용하고, 필요한 경우 Xec에서 그 공개 인터페이스를 오케스트레이션하세요.
- **장기 실행 애플리케이션 감독(supervision):** 재시작 정책과 지속적인 수명 주기 소유권에는 Omnitron이나 플랫폼의 서비스 관리자를 사용하세요.
- **영구 분산 작업:** 프로세스/머신 장애를 넘어 작업을 기록하고 복구하는 스케줄러를 사용하세요. 0.12.0의 YAML `schedule:`은 이를 제공하지 않습니다.
- **엄격한 실시간 또는 인프로세스(in-process) 연산:** 타이밍에 민감하거나 데이터 집약적인 작업은 적합한 런타임 내부에 두세요. Xec는 프로세스 경계에서 이를 조율할 수 있습니다.
- **사소한 단발성 셸 명령어:** 추가 도구가 전혀 필요하지 않을 수 있습니다.

이러한 경계가 있다고 해서 로컬 스크립트나 애플리케이션 백엔드에서 Xec를 배제할 필요는 없습니다. Core를 가져와 사용하는 것은 UI 프레임워크나 슈퍼바이저 선택과 무관합니다.

## 성능 및 보안 {#performance-considerations}

시작, 연결 설정, 명령어 실행 시간 및 정리를 각각 분리하여 측정하세요. 소유자 범위 내에서 연결을 재사용하고, 동시성을 제한하며, 승인된 입력과 출력이 바뀌지 않은 빌드를 반복하지 마세요. 모든 호스트와 대상에 보편적으로 유효한 지연 시간이나 메모리 수치는 존재하지 않습니다.

태그드 템플릿 이스케이프는 권한 부여가 아니라 인수 구성을 보호합니다. 프로젝트 명령어 모듈과 YAML 셸 텍스트를 코드로 취급하세요. 자격 증명은 인수와 진단 정보에 포함하지 말고, SSH 호스트 키를 검증하며, 대상 계정을 제한하세요. 스크립트 실행이나 `--dry-run`을 보안 샌드박스로 사용하지 마세요.

## 참고 자료 {#see-also}

- [프로젝트 워크플로 설계하기](../guides/automation/workflow-design.md).
- [핵심 개념](./core-concepts.md).
- [다른 도구와의 비교](./comparison.md).
- [작업 기능 및 배포된 제한 사항](../configuration/tasks/overview.md).
