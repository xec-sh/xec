---
sidebar_position: 1
sidebar_label: "개요"
title: "@xec-sh/ops — DevOps 작업 라이브러리"
description: "배포, 파이프라인, 워크플로, 헬스 체크, 디스커버리를 하나의 라이브러리로 제공합니다"
slug: "/ko/docs/ops"
locale: "ko"
canonicalId: "ops/index"
canonicalSha256: "2e91a933f5aad7e8"
---

# @xec-sh/ops {#xec-shops}

Node.js 프로그램에서 Ops를 직접 사용하거나 [Xec 프로젝트 명령어](../guides/automation/workflow-design.md)에서 동일한 함수를 가져와(import) 사용하십시오. 호출자 측에 프로젝트 입력을 두고 여러 저장소에서 구현을 공유할 수 있습니다.

## 설치 {#installation}

pnpm 12용 [프로젝트 레지스트리](../introduction/installation.md#project-installation)를 설정하십시오.

```bash
pnpm add --save-exact @xec-sh/ops@0.13.10
```

## 모듈 {#modules}

| 모듈 | 용도 | 진입점 |
|--------|---------|-----------|
| [배포](./deploy) | 전략 및 롤백을 지원하는 배포 | `Deployer` |
| [파이프라인](./pipeline) | 매트릭스 빌드를 지원하는 CI/CD 파이프라인 | `Pipeline` |
| [워크플로](./workflow) | DAG 기반 태스크 오케스트레이션 | `Workflow` |
| [헬스 체크](./health) | HTTP/TCP/명령어 상태 확인 | `HealthChecker` |
| [디스커버리](./discovery) | Docker/K8s/SSH 인프라 탐색 | `Discovery` |
| [릴리스](./release) | 불변 패키지 준비 및 게시 조정 | `@xec-sh/ops/release` |
| [사이트](../guides/automation/workflow-design.md) | 라우트 계약에 대해 빌드된 사이트 검사 | `@xec-sh/ops/site` |
| [의존성 감사](#design-principles) | OSV에 대해 모든 pnpm 락파일 문서 검사 | `@xec-sh/ops/audit` |
| [재시도](./retry) | 백오프를 지원하는 재시도 정책 | `RetryPolicy` |
| [설정](./config) | 설정 관리 | `ConfigurationManager` |
| [시크릿](./secrets) | 암호화된 시크릿 저장소 | `SecretManager` |

## 빠른 예제 {#quick-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

// Read-only checks on the current machine; each step owns its executable.
const result = await Pipeline.create('toolchain')
  .step('node', { run: 'node --version' })
  .step('git', { run: 'git --version' })
  .run();

if (!result.success) throw new Error('Toolchain check failed');
console.log(result.summary);
```

원격 작업의 경우 SSH, Docker 또는 Kubernetes 실행기를 명시적으로 바인딩하십시오. 배포 대상 이름은 레이블일 뿐이며, 로컬 실행기를 원격 연결로 전환하지 않습니다. [배포 대상 바인딩](./deploy.md)을 참조하십시오.

## 프로젝트 작업 재사용 {#design-principles}

고정된 시퀀스에는 [태스크](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)를 사용하십시오. 여러 저장소에서 동일한 검증이 필요한 경우 프로젝트 명령어에서 공개 API를 호출하십시오. 예를 들어, 다음 온라인 검사는 작업 디렉터리에서 커밋된 pnpm 락파일을 읽습니다.

```typescript
import { readFile } from 'node:fs/promises';
import { auditPnpmLock } from '@xec-sh/ops/audit';

const lock = await readFile('pnpm-lock.yaml', 'utf8');
const count = await auditPnpmLock(lock);
console.log('Checked ' + count + ' locked package versions');
```

감사(audit)에는 현재 머신이 설치하지 않은 경우에도 패키지 관리자와 플랫폼 패키지가 포함됩니다. 패키지 이름과 버전을 OSV로 전송하므로 비공개 패키지 이름에 대해 이것이 허용되는지 확인하십시오. 취약점 발견, 불완전한 응답 또는 네트워크 오류는 작업을 거부(reject)시킵니다. Xec 체크아웃에서는 `pnpm exec xec verify --audit`가 이 검사를 실행합니다.

[사이트 예제](../guides/automation/workflow-design.md)는 생성된 HTML을 오프라인으로 검사합니다. pnpm 워크스페이스 릴리스의 경우 `@xec-sh/cli/release`의 [`workspaceRelease`](./release.md#use-the-library-in-another-workspace)를 사용하여 워크플로와 아카이브 정책을 한 번만 선언하십시오. 해당 구현은 동일한 Ops 릴리스 API를 사용합니다.

## 공유 로컬 빌드 캐시 {#shared-local-build-caches}

`withKernelFileLock`은 동일한 로컬 잠금 파일을 사용하는 프로세스를 직렬화합니다. macOS의 `lockf`와 Linux의 `flock`을 지원합니다. 다른 플랫폼에서는 명시적 오류가 발생합니다.

```typescript
import { mkdir } from 'node:fs/promises';
import { $ } from '@xec-sh/core';
import { withKernelFileLock } from '@xec-sh/ops/utils/file-lock';

await mkdir('.build-cache', { recursive: true, mode: 0o700 });
await withKernelFileLock('.build-cache/runtime.lock', async () => {
  await $`pnpm run build`;
}, 30);
```

상위 디렉터리는 현재 사용자 소유여야 하며 비공개 권한(private permissions)을 가져야 합니다. 심볼릭 링크, 하드 링크된 잠금 파일 및 다른 사용자가 쓸 수 있는 파일은 거부됩니다. 획득 제한 시간(acquisition timeout)은 초 단위로 지정합니다. 0은 즉시 시도를 요청합니다.

열린 파일 디스크립터는 콜백이 완료될 때까지 잠금을 유지합니다. 프로세스가 종료되면 커널에서 잠금이 해제됩니다. 모든 참여자가 동일한 inode를 획득할 수 있도록 작업 사이에 잠금 파일을 제자리에 유지하십시오. 콜백의 결과와 실패는 호출자에게 전파됩니다.

## 스크립트 유틸리티 {#script-utilities}

Xec 스크립트는 `@xec-sh/ops`가 노출하는 것과 동일한 유틸리티를 전달받습니다.

```typescript
import { which, ps, parseArgs } from '@xec-sh/ops';

const executable = await which('node');
const processes = await ps();
const args = parseArgs(['--format=json', '--verbose', '--', '-literal']);
console.log({ executable, count: processes.length, args });
```

0.12.0부터 `which`는 비동기입니다. 공유 실행 엔진을 사용하며 부재가 확인된 경우에만 `null`을 반환합니다. 실행 및 전송 실패는 전파됩니다. `ps` 또한 명령어 및 파싱 실패를 호출자에게 보고합니다.

`parseArgs`는 `_`에 위치 인수를 보존하며, `=`가 포함된 값, 음수 숫자 값 및 `--` 뒤의 인수를 유지합니다. 반환되는 딕셔너리에는 객체 프로토타입이 없습니다. `_` 옵션 이름은 위치 인수를 위해 예약되어 있습니다. 선언된 옵션 스키마와 짧은 옵션 그룹이 필요한 경우 Node의 `util.parseArgs`를 사용하십시오.
