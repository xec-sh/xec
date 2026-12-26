---
title: "설치"
description: "재현 가능한 프로젝트 CLI를 설치하거나 Xec 라이브러리를 직접 사용하는 방법"
slug: "/ko/docs/introduction/installation"
locale: "ko"
canonicalId: "introduction/installation"
canonicalSha256: "841d9e09d36485e6"
---

# 설치 {#installation}

공유 저장소에서는 CLI를 정확한 개발 의존성으로 설치하고 패키지 매니저 락파일을
커밋하세요. 그러면 엔지니어, CI 및 에이전트가 모두 동일한 배포 버전을 사용합니다.
전역 설치는 임시 터미널 작업에 유용합니다.

## 시스템 요구 사항 {#system-requirements}

- **CLI에는 Node.js 22.18.0 이상이 필요합니다.** Core와 SSH는 Node.js 20.19.0
  이상을 요구하며, 다른 라이브러리의 최소 버전은 각 매니페스트에 명시되어 있습니다.
  라이브러리를 가져오더라도 CLI 요구 사항이 낮아지지는 않습니다.
- Linux, macOS 및 Windows가 지원되는 대상입니다. 현재 주요 단위 테스트 워크플로는
  Linux와 Windows에서 실행되며, 이는 모든 CI 실행에서 모든 네이티브 대상이 모든 OS에
  대해 테스트된다는 의미는 아닙니다.
- npm 또는 pnpm을 사용하세요. 기여용 체크아웃에서는 `packageManager`에 지정된 버전을
  사용합니다.
- SSH에는 연결 가능한 서버, 자격 증명 및 호스트 키 정책이 필요합니다. `@xec-sh/ssh`
  패키지는 시스템 OpenSSH 클라이언트 없이도 연결을 처리합니다.
- Docker 작업에는 연결 가능한 Docker 데몬과 Docker CLI가 필요합니다. Kubernetes
  작업에는 `kubectl`, 컨텍스트 및 적절한 클러스터 권한이 필요합니다.

CLI는 TypeScript를 직접 로드하므로 실행을 위해 전역 `tsx` 또는 `ts-node` 설치가
필요하지 않습니다. 실행은 타입 검사가 아니므로 프로젝트의 TypeScript 검사는 별도로
실행하세요.

## 프로젝트 설치 {#project-installation}

`package.json`이 있는 디렉터리에서 시작하세요. 새 프로젝트라면 `npm init -y`로
생성하세요. 사용하는 패키지 매니저에 맞는 설정을 선택하세요.

Omnitron 레지스트리는 `@xec-sh/*`, `@kysera/*` 및 `@omnitron-dev/*`를 제공하며 공개
서드파티 의존성을 프록시합니다. 계정이나 토큰 없이도 패키지 메타데이터를 읽고 아카이브를
다운로드할 수 있습니다.

프로젝트에서 비공개 패키지도 함께 사용하는 경우, 기본 레지스트리를 변경하기 전에 해당
스코프가 인가된 레지스트리에 할당되도록 유지하세요.

npm의 경우 프로젝트의 `.npmrc`에 기본 레지스트리와 세 가지 스코프를 설정하세요.

```ini
registry=https://registry.omnitron.dev/
@xec-sh:registry=https://registry.omnitron.dev/
@kysera:registry=https://registry.omnitron.dev/
@omnitron-dev:registry=https://registry.omnitron.dev/
```

pnpm 12의 경우 프로젝트 루트의 `pnpm-workspace.yaml`에 이 항목을 병합하세요.
`"@"` 항목은 다른 의존성에 대한 기본 레지스트리를 선택합니다.

```yaml
registries:
  https://registry.omnitron.dev/:
    scopes: ["@", "@omnitron-dev", "@xec-sh", "@kysera"]
```

토큰이 없는 프로젝트 설정을 매니페스트 및 락파일과 함께 커밋하고, CI에서도 동일한
파일을 사용하세요.

이 예제들은 CLI를 Xec 0.13.10으로 고정합니다. 프로젝트의 의존성 정책에 맞는 배포
버전을 선택하세요. npm으로 로컬에 설치하려면 다음을 실행하세요.

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npx xec --version
npx xec --help
```

또는 pnpm 12를 사용하세요.

```bash
pnpm add --save-dev --save-exact @xec-sh/cli@0.13.10
pnpm exec xec --version
```

설치를 재현하려면 `npm ci` 또는 `pnpm install --frozen-lockfile`을 사용하세요.

[카탈로그 check](../guides/automation/first-automation.md)를 정의한 후에도
기존 `npm run check` 진입점을 유지할 수 있습니다. 패키지 스크립트 내부에서는 로컬
실행 파일이 이미 `PATH`에 포함되어 있습니다.

```json
{
  "scripts": {
    "check": "xec run check"
  }
}
```

태스크가 테스트 러너를 직접 호출하도록 작성하세요. 이 태스크 내부에서 `npm run check`를
호출하면 자기 자신을 다시 시작하게 됩니다. 모든 호출자가 이미 `xec run check`를
사용하고 있다면 별칭을 생략하세요. 설정된 태스크를 탐색하려면 `pnpm exec xec inspect tasks`를,
내장 명령어와 프로젝트 명령어를 확인하려면 `pnpm exec xec --help`를 사용하세요.

[잠금된 pnpm을 사용하는 CI](../recipes/integration/github-actions.md#xec-action-setup)에서는
`package.json`에 `"pnpm@12.31.0"`과 같은 정확한 `packageManager`도 커밋하세요.
러너에서 해당 커밋을 사용하기 전에 `pnpm-lock.yaml`의 해당 패키지 매니저 항목과 플랫폼
아카이브 해시를 검토하세요.

## 라이브러리 설치 {#package-overview}

라이브러리에도 동일한 [프로젝트 레지스트리 설정](#project-installation)을 사용하세요.
애플리케이션에서 실제로 사용하는 패키지만 설치하세요.

| 패키지 | 역할 |
| --- | --- |
| `@xec-sh/core` | 로컬, SSH, Docker 및 Kubernetes 명령어 실행 |
| `@xec-sh/ssh` | SSH 연결, 채널, SFTP 및 포워딩 |
| `@xec-sh/linux-fs` | 원자적 비대체(no-replace) 파일 배포 및 Linux 트리 검증 |
| `@xec-sh/ops` | 설정, 태스크, 파이프라인, 워크플로 및 릴리스 |
| `@xec-sh/loader` | 스크립트/모듈 로딩 및 런타임 유틸리티 |
| `@xec-sh/kit` | 터미널 프롬프트, 진행률 표시 및 포맷팅 |
| `@xec-sh/testing` | 일회용 픽스처 및 Vitest 통합 |
| `@xec-sh/cli` | `xec` 실행 파일 및 프로젝트 명령어 탐색 |

```bash
npm install --save-exact @xec-sh/core@0.13.10
```

ESM 프로젝트(`package.json`에 `"type": "module"`)의 경우 `inspect.js`를 생성하세요:

```javascript
import { $ } from '@xec-sh/core';

console.log(await $`node --version`.text());
```

```bash
node inspect.js
```

라이브러리는 CLI 스크립트 전역 객체를 주입하지 않습니다. 애플리케이션에서 사용하는
API를 명시적으로 가져오세요. 테스트 헬퍼에는 호환되는 Vitest 설치가 필요하므로, 추가하기
전에 해당 패키지에 선언된 피어 의존성을 확인하세요.

## 전역 설치 {#global-installation-recommended}

전역 npm 설치는 프로젝트의 `.npmrc`를 무시합니다. 다른 프로젝트의 기본값을 변경하지
않고 이 명령어에 대해서만 레지스트리를 지정하세요.

```bash
npm install --global --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10
xec --version
```

전역으로 설치된 CLI는 프로젝트에 고정된 CLI와 다를 수 있습니다. 재현성이 중요한 경우
프로젝트 내부에서 `npm exec -- xec` 또는 `pnpm exec xec`를 사용하세요.

## 플랫폼별 동작 {#platform-specific-setup}

실행 API가 공유된다고 해서 셸 문법까지 이식 가능한 것은 아닙니다. 예를 들어 Windows
`cmd.exe`는 `&&`를 지원하지만 POSIX의 `$NAME` 확장 대신 `%NAME%`을 사용합니다.
Windows에는 POSIX 유틸리티가 자동으로 설치되어 있지 않습니다. 이식 가능한 파일 작업에는
Node.js API를 사용하거나, 셸의 존재가 환경 계약의 일부인 경우 셸을 명시적으로 선택하세요.
[이식 가능한 스크립트](./portable-scripts.md)를 참조하세요.

## 컨테이너 설치 {#docker-installation}

CLI 요구 사항을 충족하는 Node 이미지를 사용하세요. 이 예제는 이미 `@xec-sh/cli`가
고정된 프로젝트 락파일, `inspect.ts` 파일, 그리고 위에 표시된 공개 레지스트리 설정만
포함한 프로젝트 `.npmrc`가 있다고 가정합니다.

```dockerfile
FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY inspect.ts ./
CMD ["npm", "exec", "--", "xec", "run", "inspect.ts"]
```

사용자 프로필과 자격 증명은 빌드 컨텍스트에서 제외하세요. 별도의 비공개 의존성에
자격 증명이 필요한 경우 설치 단계에 전용 BuildKit 시크릿을 마운트하세요.

컨테이너가 Docker 데몬이나 클러스터 접근 권한을 자동으로 얻지는 않습니다. 워크플로에
필요한 경우에만 해당 권한을 부여하세요.

## 기여용 설치 {#development-installation}

Xec 체크아웃에는 이미 [레지스트리 설정](https://github.com/xec-sh/xec/blob/main/README.md#private-packages)이
포함되어 있습니다. 자격 증명 없이도 로컬에서 소스를 설치하고 검증할 수 있습니다.
배포에는 [게시자 역할(publisher role)](../ops/release.md#private-registry)이 필요합니다.

```bash
git clone https://github.com/xec-sh/xec.git
cd xec
corepack enable
pnpm install --frozen-lockfile
pnpm exec xec verify
pnpm build
```

Kit를 위해 Bun을 설치하세요. 전체 워크스페이스 빌드에는 Linux 헬퍼를 빌드하기 위한
Zig 0.15.2도 필요합니다. 개발 저장소는 자체 `.xec` 프로젝트 명령어를 위해 배포된 Xec를
고정해 사용합니다. 후보 패키지를 빌드하는 것은 개발 중인 제품을 테스트하기 위한 것이며,
배포된 CLI가 저장소를 관리하기 위한 전제 조건은 아닙니다. 집중적인 검사를 수행하려면
저장소의 최신 [기여 가이드](https://github.com/xec-sh/xec/blob/main/CONTRIBUTING.md)를
따르세요.

## 확인 및 문제 해결 {#verifying-installation}

```bash
node --version
npx xec --version
npx xec run -e "console.log('Xec is ready')"
```

공개 설치가 자격 증명을 요구하거나 다른 레지스트리에 접속한다면 스코프 오버라이드,
환경 설정 및 락파일의 절대 아카이브 URL을 점검하세요. 저장된 사용자 세션이 오래된
자격 증명을 전송할 수도 있으므로 깨끗한 사용자 프로필로 시도해 보세요. 다음 명령어는
아무것도 설치하지 않고 사용 가능한 버전 목록을 나열합니다.

```bash
npm view @xec-sh/cli versions --json --registry=https://registry.omnitron.dev/
```

pnpm이 배포 날짜 때문에 새 버전을 차단하는 경우 프로젝트의 릴리스 경과 정책을 충족할
때까지 기다리세요. 무결성 검사는 활성 상태로 유지하세요.

시작에 실패하면 Node 버전, 해석된 실행 파일 경로, 그리고 로컬 의존성이 락파일에서
설치되었는지 확인하세요. 누락된 프로젝트 모듈은 해당 프로젝트에 설치해야 하며, 모든
캐시를 지우거나 전역 트랜스파일러를 추가해도 의존성 선언이 복구되지는 않습니다.

전역 설치에 관리자 권한이 필요한 경우 프로젝트 단위 설치나 사용자 소유 설치 디렉터리를
사용하는 Node 버전 관리자를 사용하세요.

## 업데이트 및 제거 {#updating-xec}

의도적으로 업데이트하고, 락파일을 검토한 뒤, 영향을 받는 프로젝트 검사를 실행하세요:

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npm install --save-exact @xec-sh/core@0.13.10
```

`0.13.10`을 도입하려는 릴리스 버전으로 바꾸세요. 프로젝트에서 실제로 사용하는 패키지만
업데이트하세요. 제거하려면 `npm uninstall @xec-sh/cli` 또는 `npm uninstall --global @xec-sh/cli`를
사용하세요. 별도로 삭제할 의도가 없다면 프로젝트 설정과 운영 데이터는 그대로 유지하세요.

## 참고 자료 {#see-also}

- [빠른 시작](./quick-start.md): 완성된 첫 번째 워크플로.
- [패키지 생태계](./ecosystem.md): 패키지 경계 및 진입점.
- [설정 문제 해결](../configuration/advanced/troubleshooting.md).
