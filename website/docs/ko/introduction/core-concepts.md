---
title: "핵심 개념"
description: "명령, 대상, 결과 및 오케스트레이션 경계를 이해합니다"
slug: "/ko/docs/introduction/core-concepts"
locale: "ko"
canonicalId: "introduction/core-concepts"
canonicalSha256: "ddb9962158af8204"
---

# 핵심 개념 {#core-concepts}

네 가지 개념이 Xec의 계층을 연결합니다. 실행 컨텍스트는 대상을 선택하고, 명령은 작업을 설명하며, 결과는 관측된 산출물을 나타내고, 워크플로는 다음에 수행할 작업을 결정합니다.

## 실행 컨텍스트와 명령 {#execution-engine}

`@xec-sh/core`의 `$`는 기본 실행 컨텍스트입니다. 이를 태그드 템플릿(tagged template)으로 호출하면 `ProcessPromise`가 반환되며, 이를 await하면 명령이 실행되어 실행 결과가 생성됩니다.

```typescript
import { $ } from '@xec-sh/core';

const file = 'report with spaces.txt';
const pending = $`git status --short -- ${file}`.timeout(5_000);
const result = await pending;
console.log(result.stdout, result.exitCode);
```

보간된 값은 선택된 셸에 맞게 이스케이프됩니다. 리터럴 명령 자체는 신뢰할 수 있는 상태로 유지하십시오. 이스케이프는 작업에 권한을 부여하거나 경로를 검증하거나 값이 대상 프로그램의 옵션으로 해석되는 것을 막지 못하므로, 적절한 곳에 프로그램의 `--` 구분자를 사용하십시오.

`.cd()`, `.env()`, `.timeout()`과 같은 메서드는 실행을 구성합니다. 도구를 설치하거나 원격 머신으로 파일을 복사하지는 않습니다.

## 대상과 어댑터 {#targets}

어댑터는 하나의 환경에 대한 실행을 구현합니다.

| 대상 | 명령이 실행되는 위치 | 사전 요구 사항 |
| --- | --- | --- |
| Local | CLI/애플리케이션 호스트 | 실행 파일 및 적절한 로컬 권한 |
| SSH | 원격 호스트 | 연결, 자격 증명 및 호스트 키 검증 |
| Docker | 기존 또는 명시적으로 요청된 임시 컨테이너 내부 | Docker 데몬/CLI 및 컨테이너 또는 이미지 |
| Kubernetes | 파드 내부 | `kubectl`, 클러스터 컨텍스트 및 파드 권한 |

```typescript
import { $ } from '@xec-sh/core';

const server = $.ssh({ host: 'build.example.com', username: 'deploy' });
try {
  console.log(await server`node --version`.text());
} finally {
  await $.dispose();
}
```

SSH는 프로그래밍 API에서 `username`을 사용합니다. YAML 호스트 정의에서는 `user`를 사용합니다. Docker 컨테이너 이름은 Docker 호스트가 아니며, Kubernetes 파드 이름은 클러스터 컨텍스트가 아닙니다. 명령과 파일 시스템 경로는 선택된 대상에 속합니다.

## 프로젝트 구성 {#configuration-system}

구성은 대상과 태스크에 안정적인 프로젝트 이름을 부여합니다.

```yaml
version: "1.0"
name: example

targets:
  hosts:
    build:
      host: build.example.com
      user: deploy
      hostKeyChecking: strict

tasks:
  runtime-version:
    description: Inspect Node.js on the build host
    target: hosts.build
    command: node --version

profiles:
  staging:
    targets:
      hosts:
        build:
          host: staging-build.example.com
```

`xec run runtime-version`을 실행하거나, POSIX 셸에서 `XEC_PROFILE=staging xec run runtime-version`으로 프로필을 선택하십시오. 프로필은 구성을 병합하며, 별도의 권한 스코프가 아닙니다.

실행 기본값은 최상위 `defaults` 키가 아니라 `targets.defaults` 아래에 둡니다. 우선순위는 [구성 레퍼런스](../configuration/config-file.md)를, 게시된 실행기의 제한 사항은 [태스크 레퍼런스](../configuration/tasks/overview.md)를 참조하십시오.

## 결과와 오류 {#error-handling}

성공한 명령은 `stdout`, `stderr`, `exitCode` 및 `ok`를 제공합니다. 명령은 실패 시 기본적으로 거부(reject)됩니다. 예상되는 0이 아닌 명령 종료를 검사하려면 다음과 같이 하십시오.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`node -e "process.exit(3)"`.nothrow();
console.log({ ok: result.ok, exitCode: result.exitCode });
```

`.text()`는 앞뒤 공백이 제거된 stdout을 반환하고, `.json()`은 stdout을 JSON으로 파싱합니다. 공백이나 분리된 stderr이 중요할 때는 전체 결과를 사용하십시오.

로컬 타임아웃이나 닫힌 네트워크 연결은 원격 효과가 완료되었는지 여부를 입증하지 못합니다. 이러한 불확실성은 알려진 명령 실패와 별도로 취급하십시오. 읽기 전용 관측을 재시도하는 것과 데이터베이스 마이그레이션을 재시도하는 것은 서로 다른 정책입니다.

태스크 API 역시 명시적인 성공 값을 보고합니다.

```typescript
import { tasks } from '@xec-sh/ops';

const result = await tasks.run('check');
if (!result.success) {
  throw result.error ?? new Error('Project check failed');
}
```

여기서 `check`는 프로젝트에 의해 정의되어 있어야 합니다. `tasks.run()`을 await하는 것만으로는 성공을 단언할 수 없으며, 실행 실패가 결과 객체 안에 반환될 수 있습니다.

## 시퀀스, 스트림 및 동시성 {#parallel-execution}

개별 `await` 표현식이 실행 순서를 정합니다.

```typescript
import { $ } from '@xec-sh/core';

await $`npm run build`;
await $`npm test`;
```

파이프는 출력을 다른 명령의 입력으로 연결하며, 무관한 빌드 명령 간의 종속성 에지가 아닙니다. 독립적인 작업에는 제한된 동시성을 사용하십시오.

```typescript
import { $ } from '@xec-sh/core';

const results = await $.parallel.all([
  $`node --version`,
  $`git --version`,
], { maxConcurrency: 2 });
console.log(results.map(result => result.stdout.trim()));
```

스트리밍, 출력 제한 및 백프레셔(backpressure)에 대해서는 [실행 엔진 가이드](../core/execution-engine/overview.md)를 참조하십시오. 스트리밍 출력을 사용한다고 해서 모든 버퍼링 제한이 비활성화되는 것은 아닙니다.

## 리소스 소유권 {#connection-pooling}

구성된 엔진은 자신이 소유한 작업 동안 재사용하십시오. 작업이 끝나면 `finally`에서 연결과 리소스를 닫으십시오. 다른 호출자가 아직 사용 중인 공유 엔진을 헬퍼 함수에서 해제하지 마십시오.

취소 시에는 작업 자체의 정리가 해제(unwind)되어야 합니다. 정리를 확인할 수 없는 경우 실패 또는 알 수 없는 결과(unknown outcome)를 보존하십시오. 클라이언트가 취소되었다고 해서 원격 명령이 중지되었다는 증거는 아닙니다.

## 워크플로 계층 선택 {#architecture-overview}

- **Core**는 기존 애플리케이션에 명령 실행을 내장합니다.
- **Scripts**는 TypeScript로 데이터 흐름, 검증 및 정리를 표현합니다.
- **YAML tasks**는 간단한 프로젝트 명령과 순서/병렬 단계에 이름을 부여합니다.
- **Dynamic commands**는 인자, 옵션 및 도움말을 갖춘 프로젝트 CLI를 노출합니다.
- **Ops pipelines/workflows/releases**는 각각의 오케스트레이션 계약을 소유합니다.
- **Kit**은 공유 터미널 인터페이스를 제공합니다.

CLI가 주입하는 전역 변수는 Xec로 실행하는 스크립트를 위한 편의 기능입니다. 단순히 Core만 임포트하는 프로그램에는 암묵적 전역 변수로 존재하지 않습니다. YAML 태스크 보간 또한 태그드 템플릿 인자 이스케이프와는 별개입니다.

## 관련 문서 {#see-also}

- [아키텍처](./architecture.md): 구현 및 패키지 책임 범위
- [Xec를 사용해야 하는 경우](./when-to-use.md): 진입점 선택하기
- [이식 가능한 스크립트](./portable-scripts.md): 런타임 및 셸 경계
- [태스크](../configuration/tasks/overview.md): 0.13.0에서 지원되는 동작
