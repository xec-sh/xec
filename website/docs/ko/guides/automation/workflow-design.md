---
title: "프로젝트 워크플로 설계하기"
description: "작업 또는 명령어를 선택하고, Ops로 생성된 사이트를 검증하며, 워크스페이스 빌드 그래프를 재사용합니다."
slug: "/ko/docs/guides/automation/workflow-design"
locale: "ko"
canonicalId: "guides/automation/workflow-design"
canonicalSha256: "3848dddc093ddd44"
source_files:
  - packages/ops/src/site.ts
  - .xec/commands/docs.ts
  - .xec/tests/first-automation.test.js
---

# 프로젝트 워크플로 설계하기 {#design-a-project-workflow}

개발자에게 필요한 결과물에서 출발하세요. [카탈로그 검사](./first-automation.md)에는 테스트 하나와 작업 하나로 충분합니다. 스토어가 워크스페이스로 커지면 `xec run check`를 진입점으로 유지하고, 어떤 패키지를 테스트할지는 워크스페이스 도구가 결정하도록 하세요.

## 진입점 선택하기 {#choose-an-entry-point}

| 프로젝트에 필요한 것 | 적합한 위치 |
| --- | --- |
| 데드라인이 있는 명명된 명령 | [`.xec/config.yaml`](../../configuration/overview.md)의 작업(task) |
| 기존 애플리케이션이나 테스트 내부의 자식 프로세스 | [`@xec-sh/core`](../../core/execution-engine/overview.md) |
| 결과에 따라 다음 동작을 계산하는 TypeScript 코드 | [`xec run`](../../commands/built-in/run.md)으로 실행하는 스크립트 |
| 프로젝트 전용 옵션 및 도움말 | `.xec/commands/`의 [커스텀 명령어](../../commands/custom/creating-commands.md) |
| 명시적 의존성을 가진 여러 작업 | [파이프라인](../../ops/pipeline.md) 또는 [워크플로](../../ops/workflow.md) |
| 터미널 입력 및 진행률 표시 | [`@xec-sh/kit`](../../kit/index.md) |
| 패키지 배포 및 복구 | [릴리스 워크플로](../../ops/release.md) |

작업마다 하나의 진입점을 선택하세요. 작업(task)이 도구를 직접 호출할 수 있다면, 인자를 전달하기만 하는 스크립트를 추가하는 것은 유지보수할 대상만 하나 더 늘릴 뿐입니다.

## 기존 작업에 프로젝트 명령어 부여하기 {#give-an-existing-operation-a-project-command}

스토어가 제품 가이드를 게시한다고 가정해 봅시다. 편집자는 로컬 빌드를 미리 보고, CI는 다른 출력 디렉터리를 검사합니다. 프로젝트는 도메인, 필수 파일 및 문서화된 섹션을 제공합니다. 공유 [Ops 사이트 검증기](../../ops/index.md#modules)는 이미 HTML을 파싱하고 로컬 링크를 따라가는 방법을 알고 있습니다.

[프로젝트 레지스트리](../../introduction/installation.md#project-installation)를 구성한 상태에서 `@xec-sh/ops@0.13.10`을 정확한 개발 의존성으로 추가하세요. `@xec-sh/cli`도 동일한 버전으로 유지하세요. 프로젝트 명령어를 타입 검사한다면 타입 임포트를 위해 `commander`도 선언하세요. 아래 내용을 `.xec/commands/check-site.ts`로 저장합니다.

```typescript
import type { Command } from 'commander';
import { verifyStaticSite } from '@xec-sh/ops/site';

export function command(program: Command) {
  program
    .command('check-site')
    .description('Verify links and sections in the published guide')
    .requiredOption('--output <directory>', 'Directory containing the generated HTML')
    .allowExcessArguments(false)
    .action(({ output }: { output: string }) => {
      const { routes, anchors, links } = verifyStaticSite({
        output,
        origin: 'https://shop.example',
        baseline: [{ route: '/', anchors: ['prices'] }],
        requiredFiles: ['/guide.css'],
      });
      console.log(JSON.stringify({ pages: routes.length, anchors, links }));
    });
}
```

간단한 리허설을 위해 빈 `preview/guide.css` 파일을 만들고 아래 내용을 `preview/index.html`로 저장하세요.

```html
<!doctype html>
<link rel="stylesheet" href="/guide.css">
<h1 id="prices">Prices</h1>
<a href="#prices">Price guide</a>
```

```bash
pnpm exec xec check-site --help
pnpm exec xec check-site --output preview
```

`{"pages":1,"anchors":1,"links":2}` 출력을 예상할 수 있습니다. 이제 링크만 `#missing`으로 바꿔 보세요. 명령은 실패해야 하며 해당 참조를 식별해 알려주어야 합니다. 링크를 원래대로 복원한 다음 `--output`이 실제 빌드 디렉터리를 가리키도록 하세요. 기준선(baseline)은 보존된 섹션 수를 계산합니다. 링크 검사는 새로 추가된 페이지를 포함해 렌더링된 모든 페이지를 검사합니다. 다른 오리진의 절대 URL은 건너뜁니다. CI에서도 동일한 정책이 적용되도록 오리진과 필수 라우트를 명령어 안에 유지하세요.

명령을 등록하는 코드에서는 인터페이스를 선언하는 것 외에 어떠한 부수 효과도 발생시키지 않아야 합니다. 입력을 읽고 검사를 수행하는 작업은 액션 핸들러 내부에서 처리하세요. 그래야 새로 체크아웃한 상태에서도 `--help`가 정상 동작합니다. 작업에서 여러 고정 검사를 실행해야 한다면 빌드 단계 이후에 `command: xec check-site --output build`를 호출하는 하나의 [작업](./ci-cd-pipelines.md#simple-build-pipeline)으로 구성하세요.

## 실행 주체와 실행 대상 분리하기 {#separate-execution-from-destination}

CLI는 TypeScript 스크립트를 로컬에서 실행합니다. 대상(target)은 Xec 명령이 실행되는 위치를 선택합니다. 로컬 파일 읽기는 여전히 CLI 호스트의 파일 시스템을 사용합니다.

| 대상 | 실행 전 확인 사항 |
| --- | --- |
| Local | 작업 디렉터리, 권한 및 사용 가능한 실행 파일 |
| SSH | 호스트 신원, 자격 증명 및 원격 입력 파일 경로 |
| Docker | 데몬 접근 권한, 이미지 내용 및 마운트된 파일 |
| Kubernetes | 컨텍스트, 네임스페이스, 파드, 컨테이너 및 권한 |

예를 들어 컨테이너 안에서 테스트를 실행하려면 로컬 검사에서 사용한 것과 동일한 카탈로그의 복사본이나 마운트가 필요합니다. 테스트 결과가 다르게 나올 때는 원인을 추적하기 전에 먼저 입력 리비전을 비교하세요.

## 빌드 그래프는 빌드 도구가 맡도록 유지하기 {#keep-the-build-graph-where-it-belongs}

스토어가 이미 Turbo를 사용하고 있다고 가정해 봅시다. `turbo.json`에는 어떤 테스트에 컴파일된 의존성이 필요한지를 포함해 `build`와 `test`가 정의되어 있습니다. `.xec/config.yaml`의 단일 프로젝트 작업을 다음과 같은 워크스페이스 작업으로 교체하세요.

```yaml
version: '1.0'
tasks:
  check:
    description: Build and test the workspace
    command: pnpm exec turbo run build test
```

먼저 록파일(lockfile)로부터 의존성을 설치하세요. 그런 다음 개발자와 CI 모두 `pnpm exec xec run check`를 실행합니다. Turbo가 패키지 작업을 스케줄링하고 선언된 입력을 기준으로 출력을 재사용합니다. `test` 같은 패키지 스크립트는 개별 패키지에만 집중하도록 유지하세요. 패키지의 테스트 안에서 루트 `check`를 호출하면 빌드 그래프가 처음부터 다시 시작됩니다.

## 매트릭스와 캐시의 역할 구분하기 {#matrices-and-caches-have-different-jobs}

매트릭스는 테스트할 조합을 명시합니다. `node: 24`로 표시된 행에는 실제로 Node 24를 제공하는 러너나 이미지가 필요합니다. CI가 각 런타임을 선택하고 결과와 함께 `node --version`을 기록하도록 하세요.

빌드 캐시는 아티팩트를 복원합니다. 컴파일러 버전처럼 출력을 바꾸는 입력들을 캐시 키에 포함하세요. 캐시된 프로세스 결과만으로는 누락된 `dist/` 디렉터리를 복원할 수 없습니다.

## 배포 전에 실패 시나리오 설계하기 {#design-failure-before-deployment}

1. 테스트를 일부러 실패하게 만들어 배포가 전혀 시작되지 않는지 검증하세요.
2. 동시 작업에 제한을 두세요. 공유 디렉터리를 정리하기 전에 시작된 작업이 모두 완료되거나 중지될 때까지 기다리세요.
3. 원격 명령이 타임아웃되면 대상 환경을 점검하세요. 연결이 끊긴 뒤에 작업이 완료되었을 수도 있습니다.
4. 재시도하거나 롤백하기 전에 배포된 아티팩트와 검토된 리비전이 일치하는지 대조하세요. 현재 어떤 리비전이 활성 상태인지 확인할 수 없다면 작업을 중단하고 불확실한 결과를 보고하세요.
