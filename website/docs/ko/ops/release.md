---
title: "검증된 패키지 릴리스"
description: "릴리스 정책을 한 번만 선언하세요. 봉인된 아티팩트를 준비하고 레지스트리 바이트를 확인한 뒤 동일한 Git 태그에서 GitHub 릴리스를 조정합니다."
slug: "/ko/docs/ops/release"
locale: "ko"
canonicalId: "ops/release"
canonicalSha256: "4a767c56b197e928"
---

# 검증된 패키지 릴리스 {#verified-package-releases}

워크스페이스에는 하나의 릴리스 명령어가 있습니다. 입력은 목표 버전, 깨끗한(clean) 커밋, 그리고 정책입니다. 완료된 릴리스에는 독립적으로 검증된 두 가지 출력, 즉 게시된 패키지 인벤토리와 동일한 태그에 대한 공개 GitHub 릴리스가 존재합니다. 푸시된 태그 하나만으로는 둘 중 어느 것도 증명되지 않습니다.

새 프로젝트의 경우 먼저 [워크스페이스 명령어를 등록](#use-the-library-in-another-workspace)하세요. 프로젝트의 락파일이 있는 저장소 루트에서 실행해야 합니다.

## Xec 릴리스하기 {#release-xec}

워크스페이스 루트에서 버전이 고정된 배포 드라이버를 사용하세요. CLI는 `.xec/commands/release.ts`를 자동으로 탐색합니다. 패키지 그래프는 pnpm에서 관리하고 빌드는 프로젝트의 기존 태스크에서 유지하세요. Git, npm, pnpm, tar 및 인증된 GitHub CLI를 사용할 수 있어야 합니다. Xec 자체는 Bun 및 Zig 0.15.2로도 빌드됩니다.

### Omnitron 레지스트리에 게시 {#private-registry}

프로젝트는 레시피에서 대상 레지스트리를 지정합니다. Omnitron 어댑터는 공개 읽기(public reads)와 승인된 쓰기를 위한 로컬 퍼블리셔를 사용합니다. 이 레지스트리는 토큰 없이도 세 가지 프로젝트 스코프 모두에 대한 읽기를 허용합니다. 사용자는 [설치 안내](../introduction/installation.md#project-installation)를 참고하면 됩니다.

안정화된 관리형(managed) 릴리스를 수행하려면 게시 단계에서 `--managed-registry`를 전달하세요. 로컬 컨트롤러는 승인된 업로드에만 사용할 수 있는 단기 자격 증명을 제공합니다. 퍼블리셔는 CI, 저장소 및 패키지 빌드 외부에 유지하세요.

### GitHub 및 레지스트리 릴리스 완료 {#full-release}

사용되지 않은 버전을 선택하고 인벤토리와 계획을 검토하세요. 다음 명령어는 프로젝트가 Omnitron 레지스트리를 사용한다고 가정합니다. `VERSION`을 선행 `v`가 없는 정확한 버전으로 바꾸세요.

```sh
pnpm exec xec release --list-packages
pnpm exec xec release VERSION --prepare --dry-run
pnpm exec xec release VERSION --prepare --yes
pnpm exec xec release VERSION --push --dry-run
pnpm exec xec release VERSION --push --yes
```

준비(preparation) 단계에서는 버전 및 변경 로그(changelog) 업데이트를 커밋합니다. 설치 스크립트를 비활성화한 상태로 고정(frozen) 스냅샷을 설치하고, 선택된 빌드를 실행한 뒤, 태그를 생성하기 전에 아티팩트를 검사합니다. pnpm 스토어에 모든 의존성이 이미 있다면 준비 명령에 `--offline`을 전달할 수 있습니다. 푸시하기 전에 생성된 커밋과 다이제스트를 검토하세요. 푸시는 브랜치와 정확한 태그를 원자적으로(atomically) 전송합니다. 해당 커밋에 대해 구성된 push 워크플로가 통과할 때까지 기다리세요.

```sh
pnpm exec xec release VERSION --ship --managed-registry --dry-run
pnpm exec xec release VERSION --ship --managed-registry --yes
```

드라이런(dry run)은 로컬 증거만 보고합니다. 원격 권한, CI 상태 또는 레지스트리 상태는 예측할 수 없습니다. 실제 출하(shipping) 단계에서는 이러한 항목들을 별도로 확인하고, 누락된 패키지를 업로드하며, 아티팩트를 검증한 뒤 GitHub의 릴리스를 조정(reconcile)합니다. 최종 영수증에는 두 소스(레지스트리 및 GitHub), 버전, 커밋, 패키지 수 및 URL이 기록됩니다.

Xec의 경우 최신 안정 GitHub 릴리스가 별도의 Pages 배포도 요청합니다. `main`의 **Deploy Website** 실행에서 **verify** 작업을 확인하여 사이트가 정상 배포되었는지 확인하세요. 재시도나 문서 업데이트가 필요한 경우 [웹사이트 배포 가이드](https://github.com/xec-sh/xec/blob/main/website/README.md#deploy)를 따르세요.

## 변경 로그 및 릴리스 노트 {#changelog-and-release-notes}

적용 대상이 되는 각 `CHANGELOG.md`의 첫 번째 `## Unreleased` 제목 아래에 변경 사항을 커밋하세요. 버전이 변경되면 준비 단계에서 해당 항목들을 날짜가 지정된 섹션으로 이동합니다. 버전 커밋에서 결과를 검토하세요.

GitHub 릴리스 노트는 Git 이력과 패키지 인벤토리에서 생성됩니다. 기준점(baseline)이 없으면 커밋된 전체 이력을 다룹니다. 이전 릴리스 이후의 변경분(delta)만 포함하려면 출하 또는 복구 시 `--notes-from`에 이전에 게시된 릴리스의 전체 커밋 ID를 전달하세요. 재시도 시에도 동일한 기준점을 유지해야 합니다. 기존 GitHub 릴리스와 본문이 다르면 작업이 중단됩니다.

## 배포된 드라이버 및 프로듀서 재사용 {#published-driver}

드라이버는 빌드되는 패키지들과 독립적으로 버전을 고정해 두세요. 검증이 완료될 때까지 `.release-artifacts/VERSION/COMMIT`과 해당 저널을 보존하세요. 복구 시에는 원본 아티팩트를 사용합니다. 여러 승인 시도 간에 비용이 큰 프로듀서(producer) 결과를 재사용해야 하는 프로젝트는 저수준 `prepareReleaseArtifacts` 옵션인 `retainProducer`를 사용할 수 있습니다. 이 옵션은 모든 외부 입력의 다이제스트와 소스 전용 스냅샷에서 실행되는 별도의 승인 함수를 필요로 합니다.

## 실패 및 복구 {#failure-and-recovery}

| 증거 | 조치 |
| --- | --- |
| 봉인(sealing) 전 준비 단계 실패 | 원인을 수정하고 버전 커밋을 점검한 뒤 준비 단계를 반복합니다. |
| 푸시된 후보 버전이 필수 CI에서 실패 | 원인을 수정합니다. 변경된 소스에는 새 버전을 사용하고 기존 태그는 변경 불가능하게 유지합니다. |
| 업로드 또는 GitHub 응답 유실 | 동일한 출하 명령어를 반복하거나 `--ship` 대신 `--resume`을 사용합니다. 레지스트리 플래그와 노트 범위를 그대로 유지하세요. |
| 레지스트리 패키지는 모두 존재하지만 GitHub 릴리스가 누락됨 | 원본 봉인 배치를 사용하여 `--github-only --yes`를 실행합니다. GitHub에 쓰기 전에 모든 레지스트리 아티팩트가 검증되어야 합니다. |

모든 업로드가 이미 성공한 경우에만 `--github-only`를 사용하세요. 이 작업은 GitHub 릴리스를 조정하기 전에 정확한 태그와 모든 레지스트리 바이트를 확인합니다. push 워크플로 검사는 건너뛰며 레지스트리 퍼블리셔를 절대 요청하지 않습니다. Omnitron 레지스트리를 사용하는 경우에도 `--managed-registry`는 생략하세요.

과거 릴리스를 복구하려면 원본 릴리스 증거가 포함된 깨끗한 태그 체크아웃을 가리키도록 `--workspace` 옵션을 주어 설치된 드라이버를 실행하세요.

```sh
pnpm exec xec release VERSION --github-only --workspace ../original --dry-run
pnpm exec xec release VERSION --github-only --workspace ../original --yes
```

미리보기가 성공했더라도 실제 확인 시에는 여전히 봉인된 아티팩트, 정확한 원격 태그 및 레지스트리 재조회(readback) 검증이 필요합니다.

### 업로드가 레지스트리 반영을 대기 중인 경우 {#an-upload-is-still-awaiting-the-registry}

저널을 보존하세요. 레지스트리의 무결성 정보 및 다운로드한 바이트를 봉인된 아티팩트와 비교하세요. 네트워크 타임아웃은 결과를 알 수 없는 상태로 남깁니다. 다른 쓰기를 시도하기 전에 먼저 상태를 대조(reconcile)하세요. 기존 버전을 다른 바이트로 덮어쓰지 마세요.

제출된 패키지가 타임아웃 후에도 아직 보이지 않으면 `--resume`이 `Upload outcome unknown`으로 중지될 수 있습니다. 레지스트리가 아티팩트를 노출할 때까지 기다린 후 동일한 명령어를 다시 시도하세요. 패키지가 보이지 않는다는 이유만으로는 또 다른 업로드를 승인할 수 없습니다. 일치하는 인가 거부 응답(`E401`, `ENEEDAUTH`, `E403` 또는 `EOTP`)이 있는 경우에만 새로운 시도가 허용됩니다. 저널에 상충되는 결과가 포함되어 있으면 조사를 위해 저널과 원본 아티팩트를 보존하세요. 재시도를 강제하기 위해 저널 항목을 삭제하지 마세요.

### GitHub가 SSH 키를 거부할 때 재개하기 {#resume-when-github-rejects-the-ssh-key}

`git ls-remote --tags origin`과 `gh auth status`를 각각 확인하세요. Git 전송과 GitHub API 액세스는 서로 독립적입니다. 승인된 인증 ID를 복원한 뒤 원래 입력을 사용하여 중단된 단계를 반복하세요.

## 다른 워크스페이스에서 라이브러리 사용하기 {#use-the-library-in-another-workspace}

pnpm 워크스페이스가 `@example/catalog`를 npm에 게시한다고 가정해 보겠습니다. 루트 패키지가 워크스페이스 관리만 담당한다면 루트를 `private`으로 표시하세요. 각 공개 패키지에는 버전과 `build` 스크립트를 지정하세요. `.gitignore`에 `node_modules/`, `.release-artifacts/`, `.xec/cache/`, `.xec/.tmp/`를 추가하여 생성된 증거물이 Git에 포함되지 않도록 하세요. 재시도를 위해 승인된 아티팩트와 저널은 계속 보관해 두세요.

[패키지 읽기를 구성](../introduction/installation.md#project-installation)하고 워크스페이스 루트에 드라이버 버전을 고정하세요.

```sh
pnpm add --workspace-root --save-dev --save-exact @xec-sh/cli@0.13.10
```

다음 내용을 `.xec/commands/release.ts`로 저장하세요. 스코프, 필수 패키지 및 GitHub 저장소를 프로젝트에 맞게 함께 변경하세요. 릴리스 브랜치에 대한 push 시 실행되는 워크플로를 선택해야 합니다. 태그나 풀 리퀘스트(PR)에 의해서만 트리거되는 워크플로는 이 검사를 충족할 수 없습니다.

```ts
import { fileURLToPath } from 'node:url';
import { workspaceRelease } from '@xec-sh/cli/release';

export const command = workspaceRelease({
  root: fileURLToPath(new URL('../../', import.meta.url)),
  scope: '@example',
  requiredPackages: ['@example/catalog'],
  repository: 'example/sample',
  requiredCI: { workflow: 'ci.yml', branch: 'main' },
});
```

기본 빌드는 공개 워크스페이스들을 의존성 순서대로 실행합니다. 해당 빌드를 교체하려는 경우에만 `build`를 제공하세요. 봉인하기 전에 실제로 패킹된 파일들을 검사하려면 `verifyArtifact`로 [타입이 지정된 아티팩트 검증기](../scripting/basics/typescript-setup.md#complete-typescript-example)를 사용하세요.

pnpm이 미러(mirror)에서 의존성을 설치하더라도 릴리스 대상의 기본값은 npm입니다. 승인된 Omnitron 스코프를 사용하려면 `registry`를 `https://registry.omnitron.dev/`로 설정하고 [관리형 릴리스](#full-release) 절차를 따르세요. 관리형 게시는 안정 버전을 요구하며 CI 외부에서 실행됩니다.

## Xec을 통해 레시피 실행하기 {#run-the-recipe-through-xec}

명령어, 매니페스트, 락파일 및 무시(ignore) 규칙을 커밋하세요. 깨끗한 체크아웃 상태에서 다음 로컬 검사를 실행하세요. `1.2.0`을 제안하는 버전으로 바꾸세요.

```sh
pnpm exec xec release --help
pnpm exec xec release --list-packages
pnpm exec xec release 1.2.0 --prepare --dry-run
```

인벤토리, 저장소, 레지스트리 및 워크플로를 확인하세요. 목록에는 모든 공개 워크스페이스가 표시됩니다. 계획(plan) 단계에서는 스코프와 필수 패키지도 함께 검사합니다. 각 단계를 개별적으로 확인하세요. 예제의 npm 대상에 대해서는 구성된 npm 퍼블리셔와 인증된 GitHub CLI를 사용하여 다음 명령어들을 실행하세요.

```sh
pnpm exec xec release 1.2.0 --prepare --yes
pnpm exec xec release 1.2.0 --push --yes
# Wait for ci.yml to succeed on main at the exact pushed commit.
pnpm exec xec release 1.2.0 --ship --yes
```

## 공개 API 선택하기 {#public-release-api}

| 필요한 기능 | 공개 API |
| --- | --- |
| 기본 도움말과 옵션을 갖춘 전체 pnpm 워크플로 등록 | `@xec-sh/cli/release`의 `workspaceRelease` |
| 로컬 Git 및 패키지 증거를 프로그래밍 방식으로 검사 | `@xec-sh/ops/release`의 `planRelease(root, version)`. 결과의 `blockers`를 확인하세요. |
| 프로젝트별 아티팩트 승인 검사 | `@xec-sh/ops/release`의 `PrepareReleaseOptions['verifyArtifact']` |
| 자체 릴리스 잠금 하에서 기존 프로듀서 통합 | `@xec-sh/ops/release`의 `shipRelease` |

마지막 경우를 사용할 때는 승인된 인벤토리, 정확한 커밋, 저장소, 릴리스 노트 및 CI 정책을 전달하세요. 호출자의 `publish` 콜백은 누락된 업로드를 조정(reconcile)합니다. 별도의 `verifyRegistry` 콜백은 전체 배치를 검사하고 불일치가 있으면 예외를 던져야 합니다. GitHub 릴리스 생성은 해당 검증이 성공한 후에만 실행됩니다.

### 아티팩트 검사 또는 배치 승인하기 {#accept-a-batch}

이 API들은 Xec 0.13.10부터 사용할 수 있습니다. 사용하기 전에 고정된 드라이버와 Ops 라이브러리를 함께 업그레이드하세요.

단일 패키지를 검사할 때는 `verifyArtifact`를 사용하세요. 전달되는 `manifest`와 `files`는 패킹된 진입점을 검증한 동일한 패스에서 생성됩니다. 예를 들어 `files.has('binding.gyp')`를 사용하면 별도의 `tar` 프로세스를 실행하지 않고도 암시적 네이티브 설치 입력을 감지할 수 있습니다. 경로는 패키지 루트 기준 상대 경로이며 디렉터리는 제외됩니다. 독립적인 소비자는 `inspectPackedPackage(root, file, pkg, run)`을 호출하여 동일한 쌍을 얻을 수 있습니다. 이전에 봉인된 파일을 읽을 때는 `verifyReleaseArtifact(artifact)`로 예상 SHA-512를 확인하세요.

하나의 빌드에서 생성된 여러 패키지가 필요한 통합 검사에는 `verifyArtifacts({ workspace, artifacts, run, signal })`를 사용하세요. 이는 모든 개별 검증기가 성공한 후 한 번 실행됩니다. 불변 목록에서 패키지 이름으로 아티팩트를 선택하고, `run`을 통해 컨슈머를 실행하며, 실패 시 예외를 던지세요. Xec은 아티팩트를 보존하기 전에 인벤토리와 모든 아티팩트의 무결성을 다시 확인합니다. 검사가 취소되거나 실패하면 봉인이 방지됩니다. `retainProducer`를 사용하는 경우에는 승인 검사를 대신 `verify` 콜백에 두세요. 해당 콜백은 새로운 소스 스냅샷을 받으며 워크스페이스 검증기 두 가지 중 어느 것과도 함께 사용할 수 없습니다.

### 로컬 진행 상황 및 CI 증거 확인하기 {#release-evidence}

`publicationProgress(prepared, registry)`는 단일 대상에 대한 로컬 저널을 읽습니다. 이 함수는 `total`, `confirmed`, `unattempted` 개수와 `waiting`, `uncertain`에 해당하는 이름 목록, 그리고 각 `rejected` 항목의 패키지 이름과 거부 코드를 반환합니다. 이 함수는 절대 업로드를 수행하거나 레지스트리에 접속하지 않습니다. 독립적인 레지스트리 재조회 검증에는 `verifyPublishedRelease`를 사용하세요.

건너뛴 작업(skipped jobs)이 있어도 워크플로가 성공으로 처리될 수 있는 경우 `requiredCI.jobs`에 정확한 작업 표시 이름(display names)을 지정하세요. Xec은 최신 푸시에서 이름당 하나의 성공 결과를 확인하고 게시 전에 해당 실행(run)과 시도(attempt)가 변경되지 않았는지 검증합니다. 별도로 선택된 워크플로 시도를 확인하려면 소스를 검증한 후 `verifyReleaseJobs(root, { repository, id, attempt, jobs }, run)`을 호출하세요. 중복 일치, 불완전한 작업 목록 및 100개를 초과하는 작업이 있는 워크플로는 검사를 중단시킵니다.

## 관련 문서 {#see-also}

- [Ops 모듈](./index.md)
- [첫 번째 자동화](../guides/automation/first-automation.md)
