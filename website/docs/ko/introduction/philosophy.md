---
sidebar_position: 3
sidebar_label: "철학"
title: "철학 및 설계 원칙"
description: "테스트, 태스크 또는 명령 중 어디에 무엇을 둘지 결정하고 실행 실패를 처리하는 방법을 안내합니다."
slug: "/ko/docs/introduction/philosophy"
locale: "ko"
canonicalId: "introduction/philosophy"
canonicalSha256: "37defeb11d789f73"
---

# 철학 및 설계 원칙 {#philosophy--design-principles}

한 상점이 무료 샘플은 허용하지만 1센트 미만의 소수점 금액은 거부합니다. 이 규칙은 어디에 두어야 할까요? 카탈로그 테스트에 두세요. 그리고 Xec 태스크로 그 테스트에 안정적인 이름을 부여하세요. 이제 개발자와 CI 모두 규칙을 다시 구현하지 않고도 `xec run check`를 실행할 수 있습니다.

## 핵심 철학 {#core-philosophy}

### 한 번 작성하고 어디서나 실행하기 {#write-once-execute-anywhere}

Xec는 로컬, SSH, Docker 및 Kubernetes 명령에 공통 실행 API를 제공합니다. 물론 어떤 프로그램, 파일 및 권한을 사용할 수 있는지는 여전히 대상 환경이 결정합니다. 결과를 재현하려면 동일한 입력과 도구를 각 대상에 전달하세요.

## 설계 원칙 {#design-principles}

### 1. 작게 시작하기 {#1-simplicity-without-sacrifice}

테스트를 실행하는 데는 하나의 `command`가 포함된 이름 있는 태스크면 충분합니다. 다음 동작이 결과에 따라 달라질 때 TypeScript를 도입하세요.

### 2. 명령과 데이터 분리하기 {#2-safety-by-default}

파일명 같은 값에는 인수 배열을 사용하세요. 프로그램에 전달하기 전에 호출자가 선택할 수 있는 파일인지 검증하세요.

### 3. 기존 도구 조합하기 {#3-composability}

단언문(assertion) 보고는 테스트 러너에, 패키지 정렬은 빌드 도구에 맡기세요. Xec는 이러한 경계를 넘나드는 작업을 조율합니다.

### 4. 재현 가능한 실행 만들기 {#4-predictable-behavior}

태스크, 테스트, 잠금 파일(lockfile)을 함께 커밋하세요. 작업 디렉터리와 필요한 런타임을 문서화하세요.

### 5. 다음 단계를 명확히 보여주기 {#5-developer-ergonomics}

실패한 규칙과 영향을 받은 항목의 이름을 명시하세요. "Invalid price for mug" 같은 메시지는 카탈로그 편집자가 어디를 확인해야 할지 알려줍니다.

### 6. 필요에 따라 기능 추가하기 {#6-progressive-enhancement}

상점에 두 번째 카탈로그가 생기면 태스크 매개변수를 추가하세요. 호출자에게 고유한 플래그와 도움말이 필요해지면 [커스텀 명령](../commands/custom/creating-commands.md)을 추가하세요.

### 7. 필수 실패 시 즉시 중단하기 {#7-fail-fast-fail-clearly}

카탈로그 검사에 실패하면 게시를 반드시 막아야 합니다. 선택적 보고서에는 다른 정책을 적용할 수 있습니다. 이러한 선택이 호출 지점에 명확히 드러나도록 하세요.

### 8. 소유한 리소스 정리하기 {#8-resource-management}

리소스를 획득할 때 정리 작업도 등록하세요. 직접 소유한 엔진은 명령이 모두 확정(settle)된 후 닫으세요. 공유 엔진은 소유자에게 맡기세요.

### 9. 공개 인터페이스 재사용하기 {#9-extensibility}

터미널 선택기에는 [Kit](../kit/index.md)을, 의존 단계에는 [Ops](../ops/pipeline.md)를 사용하세요. 프로젝트별 선택 사항은 프로젝트 안에 두세요.

### 10. 동시성을 추가하기 전에 측정하기 {#10-performance-consciousness}

개별 검사의 소요 시간을 측정하세요. 충분한 메모리와 분리된 출력 경로가 확보된 경우에만 독립적인 검사를 함께 실행하세요.

## Xec 방식 {#the-xec-way}

### 실행 파일 선택하기 {#think-in-commands-not-apis}

[첫 번째 자동화](../guides/automation/first-automation.md)에서는 태스크를 사용합니다. 기존 Node 애플리케이션이 동일한 테스트를 실행해야 할 때는 Core를 직접 호출할 수 있습니다. 이 독립 실행형 예제는 `@xec-sh/core`가 설치된 프로젝트 루트에서 실행됩니다.

```typescript
import { $ } from '@xec-sh/core';

try {
  const result = await $.execute({
    command: process.execPath,
    args: ['--test', 'test/catalog.test.mjs'],
    shell: false,
  });
  process.stdout.write(result.stdout);
} finally {
  await $.dispose();
}
```

### 한 번에 하나의 작업씩 조합하기 {#compose-dont-complicate}

이 예제는 현재 Node 실행 파일과 동일한 테스트 파일을 사용합니다. 비즈니스 규칙은 단 하나의 구현만 가집니다.

### 기본 동작 이해하기 {#trust-the-defaults}

0이 아닌 종료 코드는 기본적으로 명령을 거부(reject)합니다. 호출자가 성공을 필수로 요구할 때는 해당 거부가 그대로 전파되도록 두세요.

### 예상된 종료 처리하기 {#handle-errors-explicitly}

도구가 0이 아닌 상태를 정상적인 예상 응답으로 문서화하고 있다면 `.nothrow()`를 사용하고 결과를 검사하세요. 그 외의 실패는 별도로 처리하세요. [오류 처리](../core/execution-engine/features/error-handling.md)를 참고하세요.

### 타입과 동작 확인하기 {#leverage-type-safety}

TypeScript는 Core에 전달하는 옵션을 검사할 수 있습니다. 알려진 실패 사례를 대상으로 명령을 실행해 구축한 정책을 테스트하세요.

## 흔한 실수 {#anti-patterns-to-avoid}

### 두 도구에 같은 일 맡기기 {#dont-fight-the-abstraction}

CI가 태스크의 명령을 그대로 복제해 실행하면 로컬 수정이 반영되지 않아 CI가 뒤처질 수 있습니다. CI가 태스크를 직접 호출하도록 하세요.

### 실패 정보 유실하기 {#dont-ignore-errors}

오류를 로그로만 남기고 반환하는 catch 블록은 검사가 실패했는데도 릴리스가 계속 진행되게 만들 수 있습니다. 컨텍스트를 추가할 때도 실패 자체는 보존하세요.

### 너무 일찍 정리 시작하기 {#dont-assume-synchronous-behavior}

거부된 프로미스는 다른 작업이 여전히 실행 중인 상태로 남길 수 있습니다. 작업 공간을 삭제하기 전에 모든 쓰기 작업이 확정(settle)될 때까지 기다리세요.

### 임의의 입력 신뢰하기 {#dont-bypass-security-features}

셸을 실행하지 않더라도 프로그램은 `-`로 시작하는 파일명을 옵션으로 취급할 수 있습니다. 입력을 검증하고, 실행 파일이 지원하는 경우 옵션 끝 표시자(`--`)를 사용하세요.

## 결론 {#conclusion}

[작동하는 검사](../guides/automation/first-automation.md)부터 시작하세요. 대상 환경, 빌드 그래프 또는 배포 단계를 언제 추가할지 결정할 때는 [워크플로 가이드](../guides/automation/workflow-design.md)를 참고하세요.
