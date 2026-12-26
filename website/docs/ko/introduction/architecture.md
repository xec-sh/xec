---
title: "아키텍처"
description: "Xec의 기술 아키텍처 및 설계"
slug: "/ko/docs/introduction/architecture"
locale: "ko"
canonicalId: "introduction/architecture"
canonicalSha256: "e4c6bee7c15e42bc"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/adapters/base-adapter.ts
  - apps/xec/src/main.ts
---

# 아키텍처 {#architecture}

## 시스템 개요 {#system-overview}

Xec는 동일한 실행 모델에 대해 세 가지 진입점을 제공합니다. 직접 작업을 위한 CLI, 프로그래밍 방식의 제어를 위한 TypeScript 스크립트 및 라이브러리 호출, 반복 가능한 워크플로를 위한 프로젝트 태스크입니다. Core는 명령 실행을 담당하고 Ops는 작업 조합을 담당합니다. CLI는 별도의 실행 엔진을 만들지 않고 파싱, 설정, 상호작용 기능만 추가합니다.

이 문서는 저장소 아키텍처를 설명합니다. 설치된 버전은 게시된 API만 노출하므로, 문서가 변경되었다고 해서 미출시 소스 변경 사항을 바로 사용할 수 있는 것은 아닙니다. [Xec 사용 시점](./when-to-use.md)에서는 각 진입점 간의 선택 기준과 경계를 설명합니다.

## 모노레포 구조 {#monorepo-structure}

게시된 Xec 명령어가 저장소 워크플로를 관리하며, Turborepo가 워크스페이스 빌드 그래프와 캐시를 관리합니다:

:::filetree{title="xec/"}
- `apps/`
  - `xec/` — CLI 애플리케이션 (@xec-sh/cli) — 얇은 래퍼
- `packages/`
  - `core/` — 셸 실행 엔진 (@xec-sh/core)
  - `ssh/` — SSH 프로토콜, 신뢰 검증 및 연결 소유권 (@xec-sh/ssh)
  - `ops/` — DevOps 작업 라이브러리 (@xec-sh/ops)
  - `kit/` — TUI/CLI 컴포넌트 (@xec-sh/kit)
  - `loader/` — 스크립트 로딩 및 모듈 (@xec-sh/loader)
  - `testing/` — 공유 테스트 유틸리티 (@xec-sh/testing)
- `.xec/`
  - `commands/` — 네이티브 프로젝트 명령어 및 인수 스키마
  - `lib/` — 공유 저장소 명령어 구현
  - `config.yaml` — 프로젝트 워크플로
- `website/` — Lumen + Prism 문서 사이트
- `turbo.json` — 워크스페이스 태스크 그래프 및 캐시
:::
### 패키지 의존성 {#package-dependencies}

화살표는 각 패키지가 런타임에 임포트하는 패키지를 가리킵니다. `@xec-sh/testing`은 다른 Xec 패키지에 의존하지 않으며 필수 러너 피어를 통해 Vitest 스위트에서 사용되므로 표시되지 않았습니다.

```mermaid
flowchart TD
    CLI["@xec-sh/cli"] --> OPS["@xec-sh/ops"]
    CLI --> CORE["@xec-sh/core"]
    CLI --> KIT["@xec-sh/kit"]
    CLI --> LOADER["@xec-sh/loader"]
    CORE --> SSH["@xec-sh/ssh"]
    OPS --> CORE
    OPS --> KIT
    OPS --> LOADER
    LOADER --> KIT
```

## 핵심 컴포넌트 {#core-components}

### 1. 실행 엔진 {#1-execution-engine}

실행 엔진(`packages/core/src/core/execution-engine.ts`)은 다음을 수행하는 핵심 컴포넌트입니다:

- 명령 템플릿 파싱
- 적절한 어댑터 선택
- 실행 수명 주기 관리
- 스트리밍 및 버퍼링 처리
- 오류 처리 제공

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  const result = await engine.execute({ command: 'printf ready' });
  console.log(result.stdout);
} finally {
  await engine.dispose();
}
```

### 2. 어댑터 시스템 {#2-adapter-system}

어댑터(`packages/core/src/adapters/`)는 환경별 구현을 제공합니다:

#### 기본 어댑터 인터페이스 {#base-adapter-interface}

```typescript
import type { LocalAdapter } from '@xec-sh/core';

// Inspect the real adapter contract rather than copying a second interface.
type ExecuteCommand = Parameters<LocalAdapter['execute']>[0];
type ExecuteResult = Awaited<ReturnType<LocalAdapter['execute']>>;
```

#### 어댑터 구현 {#adapter-implementations}

- **LocalAdapter**: 네이티브 프로세스 실행
- **SSHAdapter**: SSH를 통한 원격 실행
- **DockerAdapter**: Docker API를 통한 컨테이너 실행
- **KubernetesAdapter**: kubectl을 통한 파드 실행

### 3. 명령 빌더 {#3-command-builder}

엔진은 태그된 템플릿을 파싱하고 보간된 값을 이스케이프한 뒤 선택한 어댑터에 `Command`를 전달합니다. 문자열 셸 구문은 명시적으로 유지되며, 값은 셸 프로그램으로 취급되지 않습니다:

```typescript
import { $ } from '@xec-sh/core';

const filename = 'report with spaces.txt';
await $`printf '%s\n' ${filename}`;
```

### 4. 연결 관리 {#4-connection-management}

#### 연결 풀 {#connection-pool}

```typescript
import { $ } from '@xec-sh/core';

const target = $.ssh('deploy@server.example.com');
try {
  await target`uptime`;
  await target`df -h`;
} finally {
  await $.dispose();
}
```

#### SSH 연결 풀 {#ssh-connection-pool}

게시된 0.13.0 아키텍처에서는 `@xec-sh/ssh`가 이 풀을 소유합니다. Core는 두 번째 연결 레지스트리 없이 명령 정책과 결과 매핑만 담당합니다. [연결 및 실패](../ssh/connections.md)를 참고하세요.

- 영구 SSH 연결 유지
- 풀 크기 및 유휴 타임아웃 설정 가능
- 끊어진 연결은 폐기되며, 결과가 불확실한 원격 작업은 조용히 재실행되지 않음
- 연결 상태 확인

### 5. CLI 계층 {#5-cli-layer}

CLI(`apps/xec/src/`)는 다음을 제공합니다:

- 명령어 파싱 및 라우팅
- 설정 로딩
- 스크립트 실행
- 태스크 관리
- 대화형 기능

```bash
xec run scripts/inspect.ts
xec on deploy@server.example.com 'uptime'
xec in app 'node --version'
```

## 데이터 흐름 {#data-flow}

### 명령 실행 흐름 {#command-execution-flow}

명령은 CLI에서 엔진을 거쳐 선택된 어댑터로 전달되며, 결과는 같은 경로를 거슬러 반환됩니다:

```mermaid
sequenceDiagram
    participant User
    participant CLI
    participant Engine
    participant Adapter
    participant Target
    
    User->>CLI: xec command
    CLI->>Engine: execute(command)
    Engine->>Adapter: select & prepare
    Adapter->>Target: execute
    Target-->>Adapter: output/result
    Adapter-->>Engine: process result
    Engine-->>CLI: return result
    CLI-->>User: display output
```

### 설정 로딩 {#configuration-loading}

실행이 시작되기 전에 세 가지 소스에서 설정이 병합됩니다:

```mermaid
flowchart LR
    A["CLI args"] --> D["Config resolver"]
    B["Config file"] --> D
    C["Env vars"] --> D
    D --> E["Merged config"]
    E --> F["Execution context"]
```

## 템플릿 리터럴 처리 {#template-literal-processing}

### 파싱 단계 {#parse-phase}

```typescript
import { $ } from '@xec-sh/core';

const value = 'one argument; not another command';
await $`printf '%s\n' ${value}`;
```

### 컴파일 단계 {#compilation-phase}

```typescript
import { ExecutionEngine, type Command } from '@xec-sh/core';

const command: Command = {
  command: process.execPath,
  args: ['-e', 'console.log("ready")'],
  shell: false,
};
const engine = new ExecutionEngine();
try { console.log((await engine.execute(command)).stdout); }
finally { await engine.dispose(); }
```

## 오류 아키텍처 {#error-architecture}

### 오류 계층 {#error-hierarchy}

실행 실패는 `packages/core/src/core/error.ts`에 내보내진 오류 클래스를 사용합니다. 입력 오류나 애플리케이션 오류는 일반 JavaScript 오류일 수도 있습니다. 실제 클래스와 안정적인 `code`/`kind` 필드를 사용하세요:

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try { await $`exit 7`; }
catch (error) {
  if (error instanceof CommandError) console.error(error.exitCode);
  else if (error instanceof ExecutionError) console.error(error.code, error.kind);
  else throw error;
}
```

### 오류 흐름 {#error-flow}

실패한 실행은 발생한 문제에 해당하는 하위 클래스로 표면화됩니다:

```mermaid
flowchart TD
    A["Command execution"] --> B{"Succeeded?"}
    B -->|"exit code 0"| C["ExecutionResult"]
    B -->|"non-zero exit"| D["CommandError"]
    B -->|"timeout"| E["TimeoutError"]
    B -->|"connection failure"| F["ConnectionError"]
```

## 성능 최적화 {#performance-optimizations}

### 1. 연결 풀링 {#1-connection-pooling}

- **SSH**: 여러 명령에 걸쳐 SSH 연결 재사용
- **Docker**: Docker 클라이언트 연결 유지
- **Kubernetes**: 모든 작업에 대해 명시적으로 선택된 컨텍스트와 kubeconfig 유지

### 2. 지연 로딩 {#2-lazy-loading}

```typescript
// A project can load a library only when the operation needs it.
const { Pipeline } = await import('@xec-sh/ops/pipeline');
const plan = Pipeline.create('inspect').step('version', { run: 'node --version' });
const result = await plan.run();
if (!result.success) throw new Error('Inspection failed');
```

### 3. 스트림 처리 {#3-stream-processing}

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`printf 'one\ntwo\n'`) {
  console.log(line);
}
```

### 4. 병렬 실행 {#4-parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const results = await $.parallel.all([
  $`node --version`,
  $`git --version`,
], { maxConcurrency: 2 });
console.log(results.map(result => result.exitCode));
```

## 보안 아키텍처 {#security-architecture}

### 1. 입력 정제 {#1-input-sanitization}

```typescript
import { $ } from '@xec-sh/core';

const untrustedFilename = 'file; echo not-a-command';
await $`printf '%s\n' ${untrustedFilename}`;
// $.raw deliberately disables interpolation escaping. Use it only with trusted shell text.
```

### 2. 비밀 정보 관리 {#2-secret-management}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const project = new ConfigurationManager();
await project.load();
const secrets = project.getSecretManager();

const apiToken = await secrets.get('API_TOKEN');
if (!apiToken) throw new Error('API_TOKEN is not configured');
// Pass it to the intended authenticated operation; do not print it.
```

### 3. 권한 모델 {#3-permission-model}

Xec는 로컬 프로세스와 설정된 원격 ID의 권한으로 실행됩니다. 운영체제 수준의 샌드박스가 아닙니다. 제한된 서비스 ID와 대상 자격 증명을 사용하고, 애플리케이션에 필요한 어댑터와 작업만 활성화하세요. 명령 이스케이프와 진단 정보 마스킹이 권한 부여를 대신하지는 않습니다.

## 확장 포인트 {#extension-points}

### 1. 사용자 지정 어댑터 {#1-custom-adapters}

어댑터 구현은 내부 `BaseAdapter` 계약과 엔진 레지스트리를 따릅니다. 이는 별도의 공개 플러그인 API가 아니라 Core 기여 영역입니다. [어댑터 개발 가이드](../core/execution-engine/adapters/concept.md)에서 검증, 스트리밍, 오류 및 리소스 해제를 설명합니다. 문서에 요약된 인터페이스를 별도의 실행 메커니즘으로 복사해 사용하지 마세요.

### 2. 명령 훅 {#2-command-hooks}

관찰을 위해 엔진에 선언된 훅과 이벤트 타입을 사용하세요. 텔레메트리는 실행 입력과 분리하고 오류 전파와 취소를 유지하세요. 공개 표면은 [execution-engine 레퍼런스](../api/execution-engine.md)에 문서화되어 있습니다.

### 3. 플러그인 시스템 {#3-plugin-system}

CLI는 `.xec/commands`에서 프로젝트 명령어를 검색하며, 라이브러리는 일반 임포트와 함수를 통해 조합됩니다. 별도의 공개 `Plugin.install(xec)` 계약은 없습니다. [명령어 만들기](../commands/custom/creating-commands.md)를 참고하세요.

## 테스트 아키텍처 {#testing-architecture}

### 단위 테스트 {#unit-testing}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('retains the command exit code', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
});
```

### 통합 테스트 {#integration-testing}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH output', () => {
  it('preserves output from the fixture', async () => {
    const target = $.ssh(getSSHConfig('alpine-apk'));
    expect(await target`printf ready`.text()).toBe('ready');
  });
}, { containers: ['alpine-apk'], skipIfNoDocker: true });
```

### 테스트 유틸리티 {#test-utilities}

`@xec-sh/testing`은 명명된 SSH/Docker 픽스처, Kind 클러스터 관리자, 바이너리 검색 및 셸 이름 검증을 제공합니다. 선언된 Vitest 러너가 필요하며, 픽스처 건너뛰기(skip)는 테스트 결과에 계속 표시되어야 합니다.

## 빌드 시스템 {#build-system}

### Turborepo 파이프라인 {#turborepo-pipeline}

저장소는 고정된 게시 Xec CLI를 사용하여 `.xec/config.yaml`의 프로젝트 태스크를 실행합니다. Xec는 워크플로와 릴리스 정책을 소유하고, Turbo는 워크스페이스 의존성 그래프, 빌드 순서 및 태스크 캐시를 소유합니다. `pnpm build`는 `xec run build`를 호출하며, 이는 `turbo run build --filter=@xec-sh/cli`를 실행합니다. 이를 통해 CLI와 선행 빌드가 선택됩니다. `pnpm build:full`은 모든 워크스페이스를 빌드합니다.

빌드는 워크스페이스 의존성의 빌드에 의존합니다. 타입 검사는 이렇게 빌드된 공개 선언을 기다린 뒤 Turbo의 태스크 캐시를 재사용합니다. 공유 TypeScript 설정과 컴파일러 런처는 명시적인 전역 캐시 입력이므로, 패키지 컴파일 방식을 변경하면 영향을 받는 캐시 결과가 무효화됩니다. 저장소 명령어는 `.xec/tsconfig.json`에서 별도의 타입 검사를 수행하며 패키지 소스와 함께 린트됩니다.

각 패키지 스크립트는 저장소 루트에서 게시된 드라이버를 호출합니다(예: `pnpm --dir ../.. run package:build packages/core`). 루트 스크립트는 새로 설치된 의존성을 갖춘 격리된 릴리스 스냅샷을 포함하여 Node로 고정된 Xec CLI를 직접 실행합니다. 공통 Ops 파이프라인은 컴파일러 설정을 검증하고 `dist`의 비공개 형제 디렉터리에 결과물을 생성하며, 선택적으로 Bun으로 Kit을 번들링한 뒤 출력을 검사하고 `dist`를 교체합니다. 소스 맵 경로를 유지하고 컴파일러 캐시 파일은 아티팩트에서 제외합니다. `xec package clean`은 해당 패키지의 생성된 `dist`만 제거합니다. 두 작업 모두 릴리스 준비와 동일한 패키지별 잠금을 획득합니다.

컴파일에 실패하면 이전 아티팩트는 그대로 유지됩니다. 설치에 실패하면 파일 시스템이 복구를 확인한 경우 이전 아티팩트를 복원하며, 복구에도 실패하면 검사를 위해 이전 디렉터리, 새 디렉터리 및 소유권 잠금을 유지합니다. 이 두 번의 이름 변경 기반 게시는 크래시 원자적 파일 시스템 트랜잭션이 아니므로, 이름 변경 사이에 프로세스가 종료되면 해당 경로를 직접 조정해야 합니다. 정리 오류는 원래 실패를 가리지 않고 그대로 보존합니다.

Turbo 캐시 히트는 재사용 가능한 태스크 결과일 뿐 릴리스 승인이 아닙니다. 릴리스 API는 게시 전에 소스 ID, 아카이브 바이트 및 컨슈머 계약을 별도로 검사합니다. 네이티브 통합 검사는 여전히 실제 런타임과 외부 픽스처가 필요하며, 이전에 캐시된 단위 테스트 결과로 대체할 수 없습니다.

### TypeScript 설정 {#typescript-configuration}

빌드와 타입 검사는 선언된 `@typescript/native` 별칭을 통해 **TypeScript 7**을 사용합니다. 패키지 스크립트와 공유 컴파일러 런처가 해당 `tsc` 실행 파일을 선택합니다. `typescript` 임포트는 소스 AST를 검사하는 도구를 위해 TypeScript 6 JavaScript Compiler API에 별도로 바인딩되어 있으며, 빌드 컴파일러를 선택하지는 않습니다.

루트 `tsconfig.json`은 엄격한 검사와 NodeNext 모듈 시맨틱을 제공합니다. 패키지 설정은 각자의 소스/출력 경계를 선언합니다. JavaScript 생성과 선언 파일 생성은 패키지 빌드의 일부이며, `typecheck`는 `--noEmit`을 사용합니다. 정확한 설치 버전은 고정된 lockfile에서 결정됩니다.

오케스트레이터를 바꾼다고 해서 컴파일러가 빨라지지는 않습니다. 변경 없는 빌드와 단일 패키지 변경 사례를 포함하여 동일한 소스, 컴파일러, 머신 및 캐시 상태로 종단 간 빌드 속도를 평가하세요. 프로젝트 명령어 내부에 두 번째 빌드 스케줄러를 추가하지 말고 그래프/캐시 소유자를 명시적으로 유지하세요.

## 배포 아키텍처 {#deployment-architecture}

### 패키지 게시 {#package-publishing}

저장소는 `@xec-sh/cli/release`에서 `workspaceRelease`를 등록합니다. 해당 정책은 Core, SSH 및 Linux 헬퍼에 대한 패키지 범위, GitHub 저장소, 레지스트리, 필수 CI 및 아카이브 검사를 지정합니다.

```mermaid
flowchart LR
    A["--prepare"] --> B["Checked archives, SHA-512 inventory and local tag"]
    B --> C["--push"]
    C --> D["main and tag on origin"]
    D --> E["Required push CI passes on that commit"]
    E --> F["--ship --managed-registry"]
    F --> G["Registry archives verified"]
    G --> H["GitHub release verified"]
```

재시도는 봉인된 바이트와 원래 노트 범위를 사용합니다. GitHub 복구만 남은 경우 `--github-only`는 릴리스를 작성하기 전에 전체 레지스트리 인벤토리를 검증합니다. 사전 요구 사항, 인증 및 복구에 대해서는 [검증된 패키지 릴리스](../ops/release.md)를 참고하세요.

### 배포 채널 {#distribution-channels}

Omnitron 레지스트리는 SSH 클라이언트를 포함한 공개 npm 패키지를 제공합니다. GitHub Releases는 검증된 태그, 릴리스 노트 및 패키지 인벤토리를 기록합니다. 워크스페이스 레시피는 독립 실행형 바이너리, Docker 이미지 또는 Homebrew 포뮬러를 게시하지 않습니다.

## 문서 아키텍처 {#future-architecture}

### Lumen 및 Prism {#planned-enhancements}

웹사이트는 `website/package.json`에 고정된 게시된 Lumen 및 Prism 패키지로 빌드됩니다. Lumen은 Markdown 컴파일, 코드 하이라이팅, 코퍼스 링크 검사, 검색 인덱싱 및 선택적 React 하이드레이션을 담당합니다. Prism은 공유 테마, 컨트롤 및 접근 가능한 상호작용 프리미티브를 제공합니다.

Xec는 사이트 빌드를 실행하고 공개 라우트/앵커 계약을 검증합니다. 홈페이지 예제는 서버 렌더링, 대화형 탭, 복사 동작 및 문서 컴파일러 검사에서 공유하는 단일 소스 인벤토리에서 가져옵니다. 네이티브 `xec docs check` 명령어는 빌드된 워크스페이스 공개 내보내기를 기준으로 예제를 컴파일하며, 예제를 실행하거나 API 스텁으로 대체하지 않습니다. 브라우저 테스트는 생성된 페이지를 검증합니다. [기여 안내](https://github.com/xec-sh/xec/blob/main/CONTRIBUTING.md)에서 범위가 지정된 검사와 게시된 드라이버 및 후보 워크스페이스 선언 간의 차이를 설명합니다.

태스크 의존성, 파이프라인 및 워크플로 오케스트레이션은 기존의 [Ops](../ops/index.md) 기능이며, 웹사이트는 별도의 태스크 엔진을 구현하지 않습니다.

## 아키텍처 책임 {#summary}

각 보장은 소유자에게 유지하세요. Core는 실행 ID, 결과, 스트림 및 수명 주기 시맨틱을 보존합니다. Ops는 이러한 기능을 명시적 실패 및 복구 정책을 갖춘 작업으로 조합합니다. CLI는 네이티브 인수 검증과 함께 이러한 작업을 사용자와 에이전트에게 노출합니다. 문서와 테스트는 동일한 공개 경로를 실행해야 하며, 보고된 성공은 건너뛰었거나 구현되지 않은 작업이 아니라 관찰된 결과를 설명해야 합니다.


## 참고 항목 {#related-documentation}

- [핵심 개념](./core-concepts.md).
- [실행 엔진](../core/execution-engine/overview.md).
- [어댑터 개발](../core/execution-engine/adapters/concept.md).
- [성능 및 최적화](../core/execution-engine/performance/optimization.md).
