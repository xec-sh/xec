---
title: "명령어 테스트"
description: "Vitest, 공개 Xec API 및 실제 CLI를 통해 동적 명령어를 검증합니다"
slug: "/ko/docs/commands/custom/command-testing"
locale: "ko"
canonicalId: "commands/custom/command-testing"
canonicalSha256: "2109ad49e2d9b2d1"
source_files:
  - apps/xec/test/globals-parity.test.ts
  - packages/testing/src/index.ts
  - packages/testing/src/helpers/ssh-test-helpers.ts
---

# 명령어 테스트 {#command-testing}

Vitest로 애플리케이션 로직을 테스트한 다음, 설치된 CLI를 호출하여 명령어 탐색, 인자 파싱, 출력 및 종료 상태를 검증합니다. `@xec-sh/testing`은 일회용 SSH 및 Kubernetes 픽스처와 바이너리 감지를 제공합니다. 이 패키지는 명령어 목(mock), `createTestConfig`, `captureOutput` 또는 대체 테스트 러너를 내보내지 않습니다.

## 구현 참조 {#implementation-reference}

공개 내보내기(export)는 `packages/testing/src/index.ts`에 있습니다. CLI 자체의 `apps/xec/test/globals-parity.test.ts`는 빌드된 진입점을 테스트하는 방법을 보여줍니다. 애플리케이션은 비공개 CLI 명령어 클래스를 가져오지 않고 공개 `.xec/commands` 계약을 테스트해야 합니다.

## 테스트 아키텍처 {#testing-architecture}

### 테스트 구조 {#test-structure}

[프로젝트 레지스트리](../../introduction/installation.md#project-installation)를 구성하고 필요한 Vitest 러너와 함께 헬퍼 패키지를 설치합니다.

```bash
npm install --save-exact --save-dev @xec-sh/testing@0.13.10 vitest@^5.1.0
npx vitest run
```

러너에는 Node `^22.12.0 || ^24.0.0 || >=26.0.0`이 필요하며, Xec CLI 실행에도 Node 22.18 이상이 필요합니다. 예제는 일반 `*.test.ts` 파일에 작성하십시오.

```typescript
import { describe, expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

describe('fixture names', () => {
  it('rejects shell syntax in a container name', () => {
    expect(() => validateShellName('fixture; exit 0', 'container')).toThrow();
  });
});
```

## 단위 테스트 {#unit-testing}

### 명령어 로직 테스트 {#testing-command-logic}

파싱과 비즈니스 규칙은 애플리케이션 함수에 유지합니다. 관찰 가능한 결과 또는 오류를 테스트하고, 구현 코드를 단언(assertion)에 그대로 복사하지 마십시오.

### 의존성 모킹 {#mocking-dependencies}

격리가 필요할 때는 애플리케이션 의존성을 주입합니다. `$`이나 가짜 Xec 타깃에 임의의 메서드를 만들어 붙이지 말고 실제 호출 가능한 계약을 모킹하십시오.

```typescript
import { expect, it, vi } from 'vitest';

async function readiness(read: () => Promise<string>) {
  return (await read()).trim() === 'ready';
}

it('reports an unavailable service', async () => {
  const read = vi.fn(async () => 'starting');
  expect(await readiness(read)).toBe(false);
  expect(read).toHaveBeenCalledOnce();
});
```

## 통합 테스트 {#integration-testing}

### 실제 실행을 통한 테스트 {#testing-with-real-execution}

`describeSSH`는 지정된 픽스처를 선택하고 필요할 때 이를 시작하며 Vitest 수명 주기 훅을 등록합니다. 아래 예제는 통합 테스트로, Docker가 필요하며 헬퍼의 `alpine-apk` 픽스처를 사용합니다.

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH command', () => {
  it('preserves the remote command result', async () => {
    const target = $.ssh(getSSHConfig('alpine-apk'));
    const result = await target`printf fixture-ready`;
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe('fixture-ready');
  });
}, { containers: ['alpine-apk'], skipIfNoDocker: true });
```

### Docker를 활용한 테스트 {#testing-with-docker}

`dockerManager`는 패키지의 지정된 SSH 컨테이너 픽스처를 관리하며, 범용 `DockerTestContainer` 생성자가 아닙니다. 애플리케이션 컨테이너의 경우 일반 Xec Docker API를 호출하여 테스트가 생성한 정확한 리소스를 직접 소유하고 관리하십시오.

비활성화된 스위트나 사용할 수 없는 Docker 환경은 `describeSSH`에 의해 건너뛰어질 수 있습니다. 러너의 건너뛰기(skip) 횟수를 확인하십시오. 건너뛴 통합 테스트는 전송 계층이 정상 작동한다는 증거가 아닙니다. `SKIP_SSH_DOCKER_TESTS=true`는 이러한 픽스처를 명시적으로 비활성화합니다. 기본적으로 픽스처는 재사용을 위해 유지되며, `STOP_CONTAINERS_AFTER_TESTS=true`를 설정하면 이 관리자가 시작한 픽스처를 정리하도록 요청합니다.

## 테스트 유틸리티 {#test-utilities}

### 구성 헬퍼 {#configuration-helpers}

애플리케이션 픽스처에는 공개 `Configuration` 타입을 사용합니다. 실제 CLI를 실행할 때는 격리된 `.xec/config.yaml`을 작성하고 작업 디렉터리를 해당 격리 프로젝트로 설정하십시오. 픽스처 정리가 개발자의 활성 프로젝트를 대상으로 실행되지 않도록 주의하십시오.

```typescript
import type { Configuration } from '@xec-sh/ops';

const fixture: Configuration = {
  version: '1.0',
  tasks: { inspect: { command: 'printf fixture-ready' } },
};
```

### 목 타깃 {#mock-targets}

실행 정책 테스트에는 공개 Core 목 어댑터를, 전송 동작 테스트에는 실제 격리된 타깃을 사용하십시오. 목(mock)으로는 SSH 호스트 키 검증, 원격 취소 또는 실제 파일 보존 여부를 입증할 수 없습니다.

### 출력 캡처 {#output-capture}

CLI 경계에서 자식 프로세스의 stdout/stderr를 캡처합니다. 이 예제는 테스트 프로젝트에 설치된 CLI를 확인하고 로컬 표현식만 실행합니다:

```typescript
import { expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { dirname, join } from 'node:path';

it('exposes the default local target through the real CLI', async () => {
  const require = createRequire(import.meta.url);
  const cli = join(dirname(require.resolve('@xec-sh/cli/package.json')), 'bin/xec');
  const result = await promisify(execFile)(process.execPath, [
    cli, 'run', '-e', 'console.log($targetInfo.type)',
  ]);
  expect(result.stdout.trim()).toBe('local');
  expect(result.stderr).toBe('');
});
```

## 오류 테스트 {#error-testing}

### 오류 조건 테스트 {#testing-error-conditions}

거부(rejection)와 그 원인을 모두 단언합니다. 의도적으로 `ExecutionResult`를 반환하는 실패의 경우 `exitCode`, `stderr` 및 `cause`를 검사하십시오. `.nothrow()`를 사용했다고 해서 명령어가 성공한 것은 아닙니다.

### 종료 코드 검증 {#exit-code-verification}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('retains a failed command status', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
  expect(result.ok).toBe(false);
});
```

## 플래그 테스트 {#flag-testing}

### 명령어 플래그 테스트 {#testing-command-flags}

허용된 인자, 누락된 인자 및 잘못된 인자로 공개 명령어를 실행합니다. `--help`가 등록된 옵션을 설명하는지 확인합니다. `--dry-run`의 경우 의도한 애플리케이션 부작용이 발생하지 않았음을 단언하십시오. 계획만 출력하는 것으로는 드라이 런(dry run)이 입증되지 않습니다.

## 성능 테스트 {#performance-testing}

### 명령어 성능 테스트 {#testing-command-performance}

격리된 벤치마크에서 `performance.now()`로 반복 실행을 측정합니다. 동시에 실행되는 단위 테스트 스위트에서는 엄격한 경과 시간(wall-clock) 임계값을 피하십시오.

### 메모리 사용량 테스트 {#memory-usage-testing}

지속적인 워크로드 동안 메모리를 추적하고 유지된 리소스를 비교하기 전에 정리가 완료될 때까지 대기합니다. `process.memoryUsage()`의 단일 차이만으로는 메모리 누수를 입증할 수 없습니다.

## 테스트 커버리지 {#test-coverage}

### 커버리지 요구사항 {#coverage-requirements}

성공, 거부된 입력, 명령어 실패 및 취소를 모두 다룹니다. 전송 테스트에서는 정확한 타깃 선택, 스트림 완료 및 소유한 리소스 정리도 다루어야 합니다.

### 커버리지 리포트 {#coverage-reports}

```bash
npm install --save-dev @vitest/coverage-v8
npx vitest run --coverage
```

### 커버리지 구성 {#coverage-configuration}

설치된 Vitest와 호환되는 커버리지 프로바이더 버전을 사용하십시오. 단위 커버리지는 실제 SSH, Docker 또는 Kubernetes 동작에 대한 검증 증거와 분리하여 유지하십시오.

## 모범 사례 {#best-practices}

### 테스트 구성 {#test-organization}

픽스처는 테스트 실행마다 격리하여 유지하고 모든 프로세스 소유자가 종료를 대기하도록 하십시오. 내부 코드만 호출하지 말고 최소 한 번은 표준 공개 경로를 테스트하십시오.

### 테스트 데이터 {#test-data}

가상의 자격 증명과 작은 픽스처를 사용합니다. 정리 테스트에서 프로덕션 데이터베이스, 시크릿 또는 컨테이너 이름을 절대 재사용하지 마십시오.

### 비동기 테스트 {#async-testing}

모든 작업과 정리 프로미스를 대기(await)합니다. 관련 없는 작업이 끝난 뒤가 아니라 스트림과 장기 실행 프로세스에 즉시 거부(rejection) 핸들러를 연결하십시오.

## 일반적인 테스트 패턴 {#common-testing-patterns}

### 매개변수화된 테스트 {#parameterized-tests}

```typescript
import { expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

it.each(['fixture-one', 'fixture_two'])('accepts fixture %s', name => {
  expect(() => validateShellName(name, 'container')).not.toThrow();
});
```

### 스냅샷 테스트 {#snapshot-testing}

사용자에게 노출되는 안정적인 계획이나 도움말 텍스트를 스냅샷으로 저장합니다. 무작위 ID, 타임스탬프 및 시크릿은 제외하고 중요한 상태와 타깃 필드는 직접 단언하십시오.

### 스파이 및 목 패턴 {#spy-and-mock-patterns}

각 테스트가 끝난 후 Vitest 스파이를 복원합니다. 목을 사용하여 통합 경계를 검증한 다음, 그 이면의 실제 동작을 검증하기 위해 실제 CLI 또는 전송 테스트를 유지하십시오.

## 문제 해결 {#troubleshooting}

### 일반적인 문제 {#common-issues}

- `describe` 또는 `it`가 정의되지 않음: 테스트 파일에서 `vitest`로부터 가져오십시오.
- 누락된 픽스처: Docker 가용성과 러너의 건너뛰기(skip) 사유를 확인하십시오.
- 멈춘 스위트: 대기하지 않은(unawaited) 스트림, 자식 프로세스 및 정리 프로미스를 점검하십시오.
- 러너 외부에서 `@xec-sh/testing`을 가져옴: Vitest로 파일을 실행하십시오.

### 디버깅 전략 {#debug-strategies}

```bash
npx vitest run test/command.test.ts --reporter=verbose
```

## 관련 주제 {#related-topics}

- [명령어 만들기](./creating-commands.md)
- [명령어 구조](./command-structure.md)
- [CLI 레퍼런스](../cli-reference.md)
