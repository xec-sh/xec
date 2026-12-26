---
title: "GitHub Actions 통합"
description: "GitHub 러너에서 잠금된 Xec 프로젝트를 부트스트랩하고 로컬에서 사용하는 것과 동일한 검증 작업 호출하기"
slug: "/ko/docs/recipes/integration/github-actions"
locale: "ko"
canonicalId: "recipes/integration/github-actions"
canonicalSha256: "e07200996bef6dec"
source_files:
  - .github/actions/setup-pnpm/action.yml
  - .github/actions/setup-pnpm/setup.mjs
  - .github/workflows/test.yml
  - .xec/commands/verify.ts
  - apps/xec/src/commands/run.ts
---

# GitHub Actions 통합 {#github-actions-integration}

## 문제 {#problem}

워크플로가 별도의 두 번째 검사 목록을 유지 관리하면 개발자의 로컬 명령에 추가된 테스트가 CI에서 누락될 수 있습니다. 작업에 단일 프로젝트 진입점을 제공하고 러너 설정은 GitHub Actions에 유지하세요.

## 해결 방법 {#solution}

검사에 커밋된 `.xec/config.yaml`을 사용하고 `@xec-sh/cli`에 잠금된 개발 종속성을 사용하세요. 그러면 풀 리퀘스트(PR)가 게시 자격 증명 없이 읽기 전용 리포지토리 액세스만으로 동일한 코드를 실행할 수 있습니다.

## 빠른 예제 {#quick-example}

[`ci` 작업](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)으로 시작하세요.
체크아웃과 고정(frozen) 설치 후 한 단계로 호출하세요.

```yaml
- name: Verify the checkout
  run: pnpm exec xec run ci
```

`ci`는 프로젝트의 작업 이름입니다. 타입이 지정된 검증 명령이 있는 리포지토리에서는 대신 선언된 인터페이스를 사용하세요. 예를 들어 Xec 리포지토리는 자동화 검사에 `pnpm exec xec verify --ci`를 사용합니다.

## 전체 GitHub Actions 레시피 {#complete-github-actions-recipes}

### Xec 액션 설정 {#xec-action-setup}

[setup-pnpm 액션](https://github.com/xec-sh/xec/tree/main/.github/actions/setup-pnpm)은 Xec이 설치되기 전에 Node 내장 기능으로 실행됩니다. 체크아웃된 프로젝트의 `package.json`에서 정확한 `packageManager` 버전을 읽고 `pnpm-lock.yaml`의 첫 번째 문서에 일치하는 항목이 있는지 확인합니다. 러너의 플랫폼과 아키텍처에 따라 `@pnpm/exe.*` 아카이브가 선택됩니다. 이 액션은 `https://registry.omnitron.dev/`에서 익명으로 다운로드하고, 추출 전 SHA-512를 검증하며, 실행 파일의 버전을 확인합니다.

먼저 `actions/setup-node`를 실행하세요. 레지스트리 자격 증명을 생략하고 **다음** 단계에서 고정 설치를 실행하여 새 `PATH`와 격리된 npm 구성을 인식하도록 하세요. Linux의 네이티브 종속성의 경우 `with` 아래에 `node-gyp: 'true'`를 설정하여 선택한 Node 런타임과 함께 제공되는 심(shim)과 헤더를 사용하세요. 다른 플랫폼에서는 이 옵션을 무시합니다.

이 예제는 검토된 Xec 커밋의 액션을 사용합니다. 리포지토리에 스크립트를 복사하지 않고도 재사용할 수 있습니다. Xec 자체에서는 워크플로가 체크아웃된 리비전을 테스트하기 위해 `./.github/actions/setup-pnpm`을 사용합니다.
워크플로를 활성화하기 전에 [레지스트리 액세스](../../introduction/installation.md#project-installation)를 구성하고 잠금 파일을 커밋하세요.

### 전체 CI/CD 워크플로 {#complete-cicd-workflow}

`ci` 작업이 포함된 프로젝트에 `.github/workflows/ci.yml`로 저장하세요.
이 작업은 검증을 다룹니다. 배포는 검토된 커밋에서 승인된 아티팩트를 소비하는 보호된 작업에 유지하세요.

```yaml
name: Verify project
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

permissions:
  contents: read

jobs:
  verify:
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    strategy:
      fail-fast: false
      matrix:
        node: ['22.23.4', '24.13.0']
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          persist-credentials: false
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce
        with:
          node-version: ${{ matrix.node }}
          package-manager-cache: false
      - uses: xec-sh/xec/.github/actions/setup-pnpm@e35983cf7c5ac9a5758e99f61207b5c2121bbdf6
      - name: Install dependencies
        run: pnpm install --frozen-lockfile
      - name: Verify the checkout
        run: pnpm exec xec run ci
```

이 예제는 액션 리비전을 고정(pin)합니다. 프로젝트의 지원되는 런타임 변경 사항과 함께 해당 고정 버전과 Node 매트릭스를 검토하세요.

### CI/CD용 Xec 스크립트 {#xec-scripts-for-cicd}

작업에 타입이 지정된 옵션이나 구조화된 출력이 필요한 경우 `.xec/commands/`에 명령을 등록하세요. 명령이 인수 검증, 단계 순서, 제한 시간 및 실패 전파를 소유하도록 하세요. 작업에서 사용하기 전에 생성된 도움말을 검사하세요. 프로젝트가 해당 옵션을 구현하는 경우 자동화 명령은 실행하지 않고 계획만 보고할 수 있습니다.

### 매트릭스 테스트 {#matrix-testing}

각 매트릭스 작업은 자체 런타임에 잠금된 그래프를 설치합니다. `fail-fast: false`를 사용하면 이전 Node 버전이 실패하더라도 최신 Node 작업이 계속 완료될 수 있습니다. 아티팩트 이름에 런타임과 플랫폼을 포함하세요. 별도의 실행이 서로 경쟁하는 바이트를 게시할 수 없도록 릴리스 배치에 대해 지정된 단일 생산자(producer)를 유지하세요.

### 재사용 가능한 워크플로 {#reusable-workflows}

여러 프로젝트가 동일한 계약을 사용하는 경우 `workflow_call`을 통해 러너 설정을 공유하세요. 명령을 고정된 상태로 유지하고 지원되는 런타임 버전과 같은 제한된 입력만 전달하세요. 임의의 셸 텍스트를 수락하거나 호출자로부터 모든 시크릿을 전달하지 마세요.

## 사용 예제 {#usage-examples}

고정된 pnpm을 이미 사용할 수 있는 상태에서, 동일한 Node 버전의 클린 체크아웃에서 실패한 매트릭스 작업을 재현하세요.

```bash
pnpm install --frozen-lockfile
pnpm exec xec run ci --dry-run
pnpm exec xec run ci
```

미리보기는 순서를 검사하는 데 도움이 됩니다. 마지막 호출만 실제로 검사를 실행합니다. 이 예제에서 `pnpm exec xec run ci:unit`은 테스트를 격리합니다.

## 모범 사례 {#best-practices}

권한 있는 게시는 풀 리퀘스트와 분리하여 유지하세요. 게시에 `main`에서의 성공적인 `push`가 필요한 경우 첫 번째 업로드 전에 워크플로, 이벤트, 브랜치, 커밋 및 결론(conclusion)을 확인하세요. Ops [릴리스 API](../../ops/release.md)는 프로젝트 명령을 위한 공유 게시 경로를 제공합니다. PR 병합 ref에 대한 성공적인 테스트는 다른 소스 식별자를 다룹니다.

## 문제 해결 {#troubleshooting}

### 워크플로 디버깅 {#workflow-debugging}

| 증상 | 확인 대상 |
| --- | --- |
| 패키지 관리자 잠금 불일치 | 정확한 `packageManager` 및 잠금 파일의 첫 번째 YAML 문서. |
| `pnpm` 누락 | 부트스트랩 단계, 종료 상태 및 설치가 이후 단계에서 시작되는지 여부. |
| `Task 'ci' not found` | 체크아웃 디렉터리, `.xec/config.yaml` 및 작업 이름. |
| 테스트 실패 후 작업이 성공을 보고함 | 단계 오류 처리, 건너뛴 조건 및 명령이 실패 결과를 전파하는지 여부. |

### 권한 문제 {#permission-issues}

종속성 설치 중 읽기 실패가 발생하면 레지스트리 URL, 범위(scope) 구성 및 요청된 버전을 확인해야 합니다. 공개 Xec 패키지는 게시자 토큰 없이 사용할 수 있습니다. 아티팩트 또는 배포 권한 오류의 경우 영향을 받는 작업과 보호된 환경을 별도로 검사하세요.

## 관련 주제 {#related-topics}

- [CI/CD 파이프라인](../../guides/automation/ci-cd-pipelines.md)
- [프로젝트 명령](../../commands/custom/creating-commands.md)
- [배포 자동화](../../guides/automation/deployment.md)
