---
sidebar_position: 1
title: "소개"
description: "워크플로에 맞는 Xec CLI, TypeScript 실행 API, 태스크 또는 오케스트레이션 선택하기"
slug: "/ko/docs/introduction"
locale: "ko"
canonicalId: "introduction/index"
canonicalSha256: "64b1c64f01a4ff86"
---

# Xec {#universal-command-execution-for-the-modern-stack}

Xec은 운영 명령어를 재사용 가능한 TypeScript 워크플로로 전환합니다. 로컬 점검을 실행하거나, 여러 SSH 호스트를 검사하거나, 컨테이너 내부에서 명령을 실행하거나, 프로젝트에 전용 CLI를 제공할 수 있습니다. 동일한 실행 API가 이러한 모든 타깃에 걸쳐 출력, 종료 상태 및 오류를 일관되게 전달합니다. 다만 타깃 환경의 셸, 권한 및 설치된 도구는 여전히 중요합니다.

## 진입점 선택하기 {#choose-an-entry-point}

| 작업 유형 | 사용할 기능 | 이유 |
| --- | --- | --- |
| 호스트, 컨테이너 또는 파드에서 명령어 실행 | [내장 CLI 명령어](../commands/overview.md) | 프로그램을 작성하지 않고도 타깃을 선택할 수 있습니다. |
| 파싱, 조건문 또는 정리 작업과 명령어 결합 | [TypeScript 스크립트](./quick-start.md) | 일반적인 제어 흐름과 타입이 지정된 실행 결과를 사용합니다. |
| 기존 애플리케이션 내부에서 명령어 실행 | [`@xec-sh/core`](../core/execution-engine/overview.md) | CLI를 도입하지 않고 라이브러리만 임포트합니다. |
| 저장소에 이름 있는 반복 가능 작업 제공 | [YAML 태스크](../configuration/tasks/overview.md) | 명령어와 매개변수를 프로젝트 구성 파일에 유지합니다. |
| 옵션, 도움말 및 체계적인 운영자 인터페이스 제공 | [동적 프로젝트 명령어](../commands/custom/creating-commands.md) | `.xec/commands/`에 명령어를 등록합니다. |
| 의존성 그래프, 매트릭스 또는 릴리스 조율 | [Ops](./ecosystem.md) | 전담 오케스트레이션 API를 통해 실행 엔진을 조합합니다. |
| 터미널 애플리케이션 구축 | [Kit](../kit/index.md) | 프롬프트, 진행률 표시, 포맷팅 및 키보드 상호작용을 재사용합니다. |

이들은 조합 가능한 계층입니다. 프로젝트 명령어가 Ops 파이프라인을 호출하고, 그 파이프라인의 각 스텝은 Core를 사용할 수 있습니다. 태스크는 기존의 패키지 빌드 도구를 호출할 수 있습니다. 터미널, CI 및 AI 에이전트마다 별도의 구현을 둘 필요가 없습니다.

## 관측 가능한 작업으로 시작하기 {#your-first-script}

`@xec-sh/core`가 설치된 프로젝트에서 다음 ESM 스크립트는 현재 Git 리비전과 커밋되지 않은 변경 사항을 보고합니다.

```typescript
import { $ } from '@xec-sh/core';

const revision = await $`git rev-parse --short HEAD`.text();
const changes = await $`git status --short`.text();
console.log({ revision, changes });
```

`xec run inspect.ts`로 TypeScript 파일을 실행하거나 기존 TypeScript 애플리케이션에서 Core를 임포트하세요. 전체 설치, 파일 및 명령어 순서는 [빠른 시작](./quick-start.md)에서 확인할 수 있습니다.

## 명령어 실행 위치 선택하기 {#execution-engine}

```typescript
import { $ } from '@xec-sh/core';

const localVersion = await $`node --version`.text();
console.log(localVersion);

// Requires an existing SSH host with a configured credential and trusted key.
const host = $.ssh({ host: 'build.example.com', username: 'deploy' });
try {
  console.log(await host`node --version`.text());
} finally {
  await $.dispose();
}
```

Docker 실행은 컨테이너 내부에서 수행되고, Kubernetes 실행은 파드 내부에서 수행됩니다. `kubectl rollout`과 같은 명령어는 일반적으로 애플리케이션 파드 내부가 아니라 클러스터 자격 증명을 가진 운영자의 머신에서 실행됩니다. 이러한 경계에 대해서는 [타깃](../configuration/targets/overview.md)을 참조하세요.

## Xec이 책임지는 영역 {#-architecture}

Xec은 명령어 구성, 타깃 어댑터 및 사용자가 선택한 워크플로 메커니즘을 소유합니다. 셸 명령어만으로 애플리케이션의 배포 정책을 추론하지는 않습니다. 명령어가 성공했다고 해서 서비스가 준비되었거나, 백업을 복원할 수 있거나, 롤아웃을 되돌릴 수 있다는 것이 자동으로 증명되지는 않습니다.

각 구성 요소가 본래의 책임을 유지하도록 하세요.

- Turbo 또는 다른 빌드 도구는 패키지 의존성 그래프와 빌드 캐시를 관리합니다.
- Omnitron 또는 서비스 관리자는 장기 실행(long-running) 애플리케이션 수명 주기를 관리합니다.
- 프로비저닝 시스템은 원하는 인프라 상태를 관리합니다.
- Xec은 이러한 도구들을 오케스트레이션하고 하나의 프로젝트 인터페이스를 통해 결과를 가시화합니다.

중요한 변경 작업에서는 워크플로 내에 타깃, 예상되는 사전 상태, 승인 검사 및 복구 동작을 명시적으로 정의하세요. 불확실한 원격 실행 결과는 동일한 효과를 반복 적용하기 전에 반드시 정합성을 확인(reconcile)해야 합니다. TypeScript 타입과 이스케이프된 인자가 도움을 주지만, 권한 부여나 상태 검증을 대신할 수는 없습니다.

## 목적별 문서 읽기 {#-next-steps}

- [설치](./installation.md) 및 [빠른 시작](./quick-start.md): 첫 번째 프로젝트 실행하기.
- [핵심 개념](./core-concepts.md): 실행, 타깃 및 결과 이해하기.
- [Xec 사용 시점](./when-to-use.md): 적절한 계층과 경계 선택하기.
- [프로젝트 워크플로 설계](../guides/automation/workflow-design.md): 스크립트에서 프로젝트 인터페이스로 발전시키기.
- [패키지 에코시스템](./ecosystem.md): 애플리케이션에 필요한 API 선택하기.
