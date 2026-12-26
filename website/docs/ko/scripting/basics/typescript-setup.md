---
title: "TypeScript 설정"
description: "Xec 스크립트의 TypeScript 구성, 공개 타입 및 유효성 검증"
slug: "/ko/docs/scripting/basics/typescript-setup"
locale: "ko"
canonicalId: "scripting/basics/typescript-setup"
canonicalSha256: "a52807b6e2a2a272"
---

# Xec 스크립트의 TypeScript 구성 {#typescript-configuration-for-xec-scripts}

Xec는 TypeScript 스크립트를 직접 로드합니다. 트랜스파일을 통해 스크립트가 실행 가능해지며, `tsc --noEmit`은 실행 전에 별도로 타입을 검증합니다.

## 별도 구성 없는 TypeScript {#zero-configuration-typescript}

```bash
xec run script.js
xec run script.ts
```

스크립트 로더는 `.ts`, `.mts` 및 JavaScript 확장자를 지원합니다. 스크립트는 JSX 렌더링 환경이 아닙니다.

## 내장 타입 정의 {#built-in-type-definitions}

로컬에 인터페이스를 복제하는 대신 패키지의 공개 타입을 사용하세요.

```typescript
import { $, type ProcessPromise, type ExecutionResult } from '@xec-sh/core';

const pending: ProcessPromise = $`node --version`;
const result: ExecutionResult = await pending;
console.log(result.stdout);
```

## TypeScript 프로젝트 생성 {#creating-a-typescript-project}

### 기본 설정 {#basic-setup}

스크립트 프로젝트에서 직접 가져오는(import) 패키지를 선언하세요. 전역으로 설치된 CLI는 관련 없는 프로젝트에 자신의 TypeScript 선언을 제공하지 않습니다.

```bash
npm init -y
npm pkg set type=module
npm config set registry=https://registry.omnitron.dev/ --location=project
npm install --save-exact @xec-sh/core@0.13.10 @xec-sh/ops@0.13.10
npm install --save-exact --save-dev @xec-sh/cli@0.13.10 typescript @types/node
```

`tsconfig.json`에서 ESM 인식 해석(resolution)을 사용하세요.

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "types": ["node"]
  },
  "include": ["scripts/**/*.ts", "xec-env.d.ts"],
  "exclude": ["node_modules", "dist"]
}
```

다음 섹션의 임포트를 포함하여 `xec-env.d.ts`를 생성한 다음 검증 및 실행하세요.

```bash
npx tsc --noEmit
npx xec run scripts/inspect.ts
```

## 전역 컨텍스트용 타입 정의 {#type-definitions-for-global-context}

```typescript
import '@xec-sh/cli/globals';
```

이는 Xec 테스트에서 실제 CLI를 대상으로 검증되는 것과 동일한 선언을 로드합니다.

- `$`: 로컬 호출 가능 Core 엔진.
- `$target`: `xec run`, `xec on` 또는 `xec in`에 대해 선택된 엔진.
- `$targetInfo`: 로더 `TargetInfo` 메타데이터; `name` 및 `type`은 필수입니다.
- `args` 및 `argv`: 스크립트 인수 및 호출 컨텍스트.
- `use` 및 `x`: 동적 모듈 로딩 헬퍼.
- `fs`, `path`, `glob`, `which`, `sleep`, `retry`, `within`, `parseArgs`, `log`, `prism`, `kit`을 포함한 Ops 유틸리티.
- `Xec` 타입 네임스페이스와 그 공개 Core/구성 타입.

`__filename`과 `__dirname`은 런타임에 주입되며 Node의 타입에 의해 선언됩니다. `fetch`는 런타임에서 제공합니다. `$config`, `chalk`, `_`, `dayjs`는 Xec 전역 변수가 아닙니다. 애플리케이션 의존성은 명시적으로 임포트하세요. 패키지의 선언과 별도로 두 번째 `declare global` 목록을 유지 관리하지 마세요.

```typescript
import '@xec-sh/cli/globals';
import type { TargetInfo } from '@xec-sh/loader';

const target: TargetInfo = $targetInfo;
console.log(target.type, target.name);
await $target`node --version`;
```

이러한 선언은 Xec로 실행되는 스크립트를 설명합니다. 선언 파일을 임포트한다고 해서 일반 `node` 실행에 전역 변수가 주입되지는 않습니다.

## 고급 타입 패턴 {#advanced-type-patterns}

### 사용자 정의 명령 빌더 {#custom-command-builders}

또 다른 명령 빌더 클래스를 도입하는 대신 기존의 구성된 엔진을 사용하세요. 각 구성 호출은 실행 컨텍스트를 반환합니다.

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

const build: CallableExecutionEngine = $.cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30_000);
await build`npm run build`;
```

### 결과 타입 가드 {#result-type-guards}

실제 결과는 이미 상태를 포함하고 있습니다. `ok`는 성공적인 종료 코드와 종료 시그널 없음 모두를 요구합니다.

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

function report(result: ExecutionResult): void {
  if (result.ok) console.log(result.stdout);
  else console.error(result.exitCode, result.signal, result.cause, result.stderr);
}
report(await $`npm test`.nothrow());
```

### 제네릭 명령 래퍼 {#generic-command-wrappers}

공유 `retry` 헬퍼는 팩토리 함수를 받아 추론된 결과 타입을 유지합니다. 기존 `ProcessPromise`를 반복해서 `await`해도 실행이 반복되지는 않습니다.

```typescript
import { $ } from '@xec-sh/core';
import { retry } from '@xec-sh/ops';

const result = await retry(
  () => $`curl --fail https://api.example.com/health`,
  { maxAttempts: 3, initialDelay: 1000 },
);
console.log(result.stdout);
```

반복 실행되어도 무방한 작업만 재시도하세요. 원격 변경(mutation)의 완료 여부가 불분명할 때는 자동 재실행이 아니라 상태 조정(reconciliation)이 필요합니다.

## 모듈 임포트 및 NPM 패키지 {#module-imports-and-npm-packages}

### 타입이 포함된 동적 임포트 {#dynamic-imports-with-types}

일반 동적 임포트는 패키지의 내보낸 타입을 그대로 유지합니다.

```typescript
const { join } = await import('node:path');
const output = join(process.cwd(), 'dist');
console.log(output);
```

`use()`는 런타임에 로컬 또는 원격 모듈을 해석할 수 있지만, 선언되지 않은 원격 패키지에 대한 컴파일 타임 선언을 만들어낼 수는 없습니다. 스크립트에 정적 타입 검사가 필요한 경우 패키지를 설치하고 고정(pin)하세요. 원격 API를 단순히 가정하여 임의로 만든 앰비언트(ambient) 인터페이스는 피하세요.

공개된 0.13.0 소스에서 누락된 베어(bare) 임포트는 로컬에서 실패합니다. 로더는 내부 패키지 이름을 CDN에 노출하거나 해당 이름의 공개 패키지를 가져오지 않습니다. 원격 해석에는 명시적 URL이나 `npm:`과 같은 원격 접두사가 필요합니다. 이러한 모듈은 애플리케이션이 선택한 것이며 Xec 자체의 런타임 의존성이 아닙니다.

### 원격 모듈 무결성 {#remote-module-integrity}

가져온(fetched) 모듈은 프로세스의 권한으로 실행됩니다. 로더는 실행 전에 원격 바이트를 검증하고 해당 다이제스트를 모듈 잠금 파일(module lockfile)에 기록합니다. 이 무결성 검사는 모듈 동작을 샌드박싱하지는 않습니다.

| 모드 | 동작 |
| --- | --- |
| `lockfile` | 첫 번째 가져오기 시 다이제스트를 기록하고 이후 바이트가 일치해야 함을 요구합니다. |
| `strict` | 이전에 기록된 URL/다이제스트를 필수로 요구합니다. |
| `off` | 다이제스트 검사만 비활성화하며, 프로토콜 및 호스트 정책은 계속 적용됩니다. 신뢰할 수 있는 빌드나 배포 입력에는 적합하지 않습니다. |

```typescript
import { ModuleLoader } from '@xec-sh/loader';

const options: ConstructorParameters<typeof ModuleLoader>[0] = {
  cacheDir: '.xec/module-cache',
  integrity: {
    mode: 'strict',
    allowedHosts: ['esm.sh'],
    lockfilePath: './module-lock.json',
  },
};
const loader = new ModuleLoader(options);
```

검토된 릴리스 입력과 함께 `module-lock.json` 및 그 형제 디렉터리인 `module-lock.json.pins/`를 모두 유지하세요. 공개된 0.13.0에서 JSON 파일은 v2 스토어 디스크립터이며, 디렉터리 내 각 파일은 하나의 정규 URL을 초기 BOM을 포함한 정확한 UTF-8 바이트에 고정합니다. 동시 작성자(concurrent writers)는 서로 다른 핀을 추가할 수 있지만 기존 다이제스트를 교체할 수는 없습니다. URL 식별에는 쿼리 문자열이 포함되며, 저장된 진단 URL에서는 자격 증명과 쿼리 값이 생략됩니다.

불일치가 발생한 후에는 신뢰 입력을 변경하기 전에 의도한 업스트림 소스를 검토하세요. 오류를 잠재우기 위해 핀을 제거하면 다음 사용 시 새 코드를 그대로 수락하게 됩니다. 이전 변환 소스 잠금(transformed-source locks)과 가변 v2 스냅샷은 변경 없이 거부되므로, 불변 스토어를 명시적으로 생성하기 전에 해당 소스를 검토하세요.

HTTP 검색(retrieval)은 재시도, 리디렉션, 응답 본문 전체에 걸쳐 하나의 데드라인을 가집니다. 모든 홉(hop)은 호스트 정책을 충족해야 하며, 사용자 지정 헤더는 원래 출처(origin)에만 유지되고 공유 응답 캐시를 우회합니다. 각 소스는 Content-Length가 없는 응답을 포함하여 8 MiB로 제한됩니다. 네이티브 그래프 준비는 기본적으로 30초, 128개 URL, 총 소스 32 MiB, 동시 가져오기 4개로 설정됩니다. 다른 한도를 설정하려면 로더의 `graph` 옵션을 구성하세요.

### 네이티브 모듈 그래프 {#native-module-graphs}

공개된 0.13.0 로더는 엔트리를 평가하기 전에 모든 리터럴 원격 의존성을 준비합니다. 네이티브 ESM은 순환 참조, 라이브 바인딩, 기본 내보내기(default exports) 및 최상위 `await`를 보존합니다. 잘못된 의존성은 모듈 부작용이 발생하기 전에 실패합니다. 일반 JavaScript는 번들링되거나 재작성되지 않으며, TypeScript/JSX는 공유 트랜스포머를 사용합니다.

원격 그래프에는 HTTP(S) ESM 의존성 또는 명시적 `node:` 내장 모듈이 필요합니다. 베어 패키지, CommonJS, import attributes 및 애셋은 거부됩니다. 공급자 접두사는 URL을 선택할 뿐 임의의 패키지를 지원되는 ESM으로 변환하지는 않습니다. 검토된 ESM 엔드포인트를 사용하세요. JSR 패키지 메타데이터/export-map 해석은 구현되어 있지 않습니다.

평가하지 않고 원격 대상을 검증하려면 `ModuleLoader.prepare(specifier, { signal })`를 사용하세요. 계산된(computed) 동적 임포트의 경우, 내보낸 함수를 호출하기 전에 가능한 대상을 미리 준비하세요. 준비되지 않은 대상은 네트워크 요청 없이 `MODULE_NOT_PREPARED`로 실패합니다. 런타임 오류 래핑은 사용자 정의 코드 없이 메시지만 유지할 수 있습니다.

`ModuleGraph`는 로컬 명령 그래프도 소유합니다. 여기에는 네이티브 동기식 `module.registerHooks`(해당 기능을 갖춘 Node 22.15 이상)가 필요합니다. 네이티브 테스트는 Node 22/24 및 Deno 2.9.8을 다룹니다. Node 20 및 Bun은 가져오기 전에 그래프 생성을 거부하며, 기존 스크립트 API는 선언된 런타임 지원을 유지합니다.

내보낸 콜백이 완료될 때까지 로더 또는 그래프를 활성 상태로 유지한 다음 `dispose()`를 호출하세요. 해제는 활성 준비/평가가 진행 중이면 거부됩니다. `AbortSignal`은 준비를 취소하고 요청을 드레인(drain)하지만, 이미 실행 중인 JavaScript나 최상위 `await`를 중단시킬 수는 없습니다. 실행 자체에 엄격한 데드라인이 필요한 경우 프로세스 격리를 사용하세요.

하나의 소유자(owner)에서 반복 임포트하면 동일한 네임스페이스와 부작용을 공유합니다. `clearCache()`는 핀, 호출자 파일 및 활성 모듈 식별을 유지하면서 HTTP 응답만 지우며, 활성 모듈 작업 중에는 거부됩니다. `cache: false`는 응답 보관을 비활성화하지만 해당 네이티브 식별은 유지합니다. 해제(disposal)가 런타임의 ESM 레지스트리를 언로드하지는 않으므로, 제한 없는 리로드에는 새 프로세스를 사용하세요.

별도의 `ModuleExecutor`는 기본적으로 ESM을 사용하며 명시적인 CommonJS/UMD 선택이 필요합니다. 실행 오류는 다른 형식으로 재시도되지 않습니다. 인라인 평가에는 임포트가 프로젝트 상대 의미를 유지할 수 있도록 쓰기 가능한 작업 디렉터리가 필요합니다.

### NPM 패키지 타입 {#npm-package-types}

플랫폼의 `fetch`를 사용하고 런타임에 외부 데이터를 검증하세요. 타입 단언(type assertion)만으로는 JSON이 검증되지 않습니다.

```typescript
interface ApiResponse { id: number; name: string }

function isApiResponse(value: unknown): value is ApiResponse {
  if (typeof value !== 'object' || value === null) return false;
  return 'id' in value && typeof value.id === 'number'
    && 'name' in value && typeof value.name === 'string';
}

async function fetchData(): Promise<ApiResponse> {
  const response = await fetch('https://api.example.com/data');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const value: unknown = await response.json();
  if (!isApiResponse(value)) throw new Error('Invalid API response');
  return value;
}
```

## 구성 타입 {#configuration-types}

### 타입이 지정된 구성 접근 {#typed-configuration-access}

공개 구성 API를 명시적으로 로드하고 실제 구성 타입을 사용하세요.

```typescript
import { config, type Configuration } from '@xec-sh/ops';

await config.load();
const targets = config.get<Configuration['targets']>('targets');
const production = targets?.hosts?.production;
if (production) console.log(production.host);
```

명명된 대상은 `hosts`, `containers`, `pods` 아래에 그룹화됩니다. 이들은 평면 맵(flat map)이 아니며, `$targetInfo.config`는 선택된 대상의 구성만을 가리킵니다.

## 타입을 활용한 오류 처리 {#error-handling-with-types}

### 사용자 정의 오류 타입 {#custom-error-types}

애플리케이션 컨텍스트를 추가할 때 원래의 원인(`cause`)을 보존하세요.

```typescript
import { $, CommandError } from '@xec-sh/core';

class DeploymentError extends Error {
  constructor(readonly stage: string, cause: unknown) {
    super(`Deployment failed during ${stage}`, { cause });
    this.name = 'DeploymentError';
  }
}

async function build(): Promise<void> {
  try { await $`npm run build`; }
  catch (error) { throw new DeploymentError('build', error); }
}

try { await build(); }
catch (error) {
  if (error instanceof DeploymentError && error.cause instanceof CommandError) {
    console.error(error.stage, error.cause.exitCode);
  }
  throw error;
}
```

## IDE 통합 {#ide-integration}

### VS Code 설정 {#vs-code-setup}

프로젝트에 설치된 TypeScript와 CI와 동일한 `tsconfig.json`을 사용하세요. 표준 TypeScript 패키지의 경우 워크스페이스 SDK는 `node_modules/typescript/lib`입니다. 컴파일러 별칭이나 네이티브 컴파일러를 사용하는 경우 해당 경로가 존재한다고 가정하지 말고 에디터가 지원하는 SDK를 구성하세요.

로컬 CLI 설치는 셸 래퍼 간접 호출 없이 디버깅할 수 있습니다.

```json
{
  "version": "0.2.0",
  "configurations": [{
    "type": "node",
    "request": "launch",
    "name": "Debug Xec Script",
    "program": "${workspaceFolder}/node_modules/@xec-sh/cli/bin/xec",
    "args": ["run", "${file}"],
    "skipFiles": ["<node_internals>/**"],
    "console": "integratedTerminal"
  }]
}
```

## TypeScript 스크립트 테스트 {#testing-typescript-scripts}

### 단위 테스트 {#unit-testing-with-jest}

동일한 애플리케이션 함수를 선택한 테스트 러너에서 테스트할 수 있습니다. Xec의 공개 픽스처 헬퍼에는 **Vitest**가 필요하므로 여기의 예제도 해당 러너를 사용합니다.

```typescript
import { expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

it('rejects unsafe fixture names', () => {
  expect(() => validateShellName('fixture; exit 0', 'container')).toThrow();
});
```

### 통합 테스트 {#integration-testing}

`ProcessPromise`를 인위적으로 만들어내지 말고 실제 실행 API를 테스트하세요.

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('reports a real child exit code', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
  expect(result.ok).toBe(false);
});
```

CLI 경계 및 격리된 SSH 테스트는 [명령어 테스트](../../commands/custom/command-testing.md)를 참조하세요. 통합 테스트 건너뛰기(skip) 사유는 눈에 띄게 유지하세요.

## 모범 사례 {#best-practices}

1. 부작용이 있는 스크립트를 실행하기 전에 타입을 검증하세요.
2. 복사본이나 포괄적인 `any` 선언을 유지 관리하는 대신 공개 타입을 임포트하세요.
3. 사용자 입력과 외부 JSON은 타입을 좁히기(narrowing) 전에 검증하세요.
4. 작업과 리소스 정리를 `await`하고, 취소 및 오류 원인을 보존하세요.
5. 배포, 릴리스 및 재시도 로직은 기존의 공유 API에 유지하세요.

## 전체 TypeScript 예제 {#complete-typescript-example}

`pnpm exec xec release VERSION --prepare --dry-run`을 [워크스페이스 릴리스 명령어](../../ops/release.md#use-the-library-in-another-workspace)와 함께 사용하여 릴리스를 검사할 수 있습니다. 유용한 TypeScript 확장 중 하나는 실제 아카이브에 대한 프로젝트별 검사입니다. 카탈로그 패키지가 `exports`에는 없더라도 스키마를 반드시 포함하여 배포해야 한다고 가정해 봅시다.

이 코드를 `.xec/lib/verify-catalog.ts`로 저장하세요. 이 예제는 Xec 0.13.10에서 사용 가능한 검증된 패키지 상대 파일 목록을 사용합니다. CLI와 함께 `@xec-sh/ops`를 정확한 워크스페이스 개발 의존성으로 고정하세요.

```typescript
import type { PrepareReleaseOptions } from '@xec-sh/ops/release';

export const verifyCatalog: NonNullable<PrepareReleaseOptions['verifyArtifact']> =
  async ({ artifact, files }) => {
    if (artifact.name === '@example/catalog' && !files.has('schema.json')) {
      throw new Error('Missing schema.json in ' + artifact.name);
    }
  };
```

명령에서 `../lib/verify-catalog.ts`로부터 `verifyCatalog`를 임포트하고 `workspaceRelease`에 `verifyArtifact: verifyCatalog`를 설정하세요. Xec는 이미 매니페스트를 확인하고 아카이브 콘텐츠 목록을 나열한 상태입니다. 경로에서 `package/` 접두사는 생략됩니다.

일회용 워크스페이스에서 패키지의 `files` 목록에서 `schema.json`을 제외하여 테스트해 보세요. 소스 파일이 존재하더라도 준비 단계에서 아카이브가 거부되어야 합니다.
