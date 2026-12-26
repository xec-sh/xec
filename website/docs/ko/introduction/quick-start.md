---
sidebar_position: 2
sidebar_label: "빠른 시작"
title: "빠른 시작"
description: "스크립트를 실행하고, 작업을 정의하며, 설정을 검사하고 대상을 선택합니다"
slug: "/ko/docs/introduction/quick-start"
locale: "ko"
canonicalId: "introduction/quick-start"
canonicalSha256: "1afbd2f5f3c82993"
---

# 빠른 시작 {#quick-start}

Node.js 22.18.0 이상을 사용하세요. 기존 명령 하나만 빠르게 실행하려면 Xec을 설치한 뒤 [작업 예시](#project-configuration)로 바로 이동하세요. 아래 스크립트는 인자를 읽고 명령의 출력을 처리하는 방법을 보여줍니다.

## 프로젝트에 설치하기 {#installation}

npm 또는 pnpm 12용 [프로젝트 레지스트리](./installation.md#project-installation)를 설정하세요. 공개 설치에는 토큰이 필요하지 않습니다. npm 명령은 `package.json`이 있는 디렉터리에서 실행하세요.

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npx xec --version
```

프로젝트 레지스트리 설정, 매니페스트 및 록파일을 커밋하세요. 아래 예시에서는 로컬 CLI를 실행하기 위해 `npx xec`를 사용합니다. pnpm을 사용하는 경우에는 `pnpm exec xec`를 사용하세요.

## 스크립트 실행하기 {#execute-a-script}

`inspect.ts` 파일을 생성하세요:

```typescript
/// <reference types="@xec-sh/cli/globals" />

const label = args[0] ?? 'local';
const version = await $`node --version`.text();
console.log({ label, version });
```

```bash
npx xec run inspect.ts workstation
```

Xec은 `$`, `args` 및 문서화된 기타 스크립트 전역 변수를 제공합니다. 타입 참조(type reference)는 편집기가 이를 인식하도록 도울 뿐 Xec을 실행하지는 않습니다. 기존 애플리케이션 내부에서 코드를 실행하는 경우에는 `@xec-sh/core`에서 `$`를 명시적으로 임포트하세요.

워크플로에 데이터 파싱, 타입이 지정된 입력, 분기 또는 `try`/`finally`가 필요하다면 TypeScript를 사용하세요. Xec이 로드하는 파일은 CLI 프로세스의 권한으로 실행되며 샌드박스화되지 않습니다.

## 반복 작업에 이름 붙이기 {#project-configuration}

`.xec/config.yaml` 파일을 생성하세요:

```yaml
version: "1.0"
name: first-xec-project

tasks:
  check-node:
    description: Report the local Node.js version
    command: node --version

  greet:
    description: Greet a named operator
    params:
      - name: name
        type: string
        default: engineer
    env:
      GREETING: "Hello, ${params.name}"
    command: node -e "console.log(process.env.GREETING)"

  check:
    description: Run the project checks in order
    steps:
      - name: Node version
        task: check-node
      - name: Greeting
        task: greet
```

```bash
npx xec inspect tasks
npx xec inspect tasks check --explain
npx xec run check
npx xec run greet -p name=Ada
```

`check-node`, `greet`, `check`는 이 프로젝트에 속한 작업입니다. `xec run`은 이를 실행하는 내장 명령어입니다. 인사말 문자열은 셸 명령의 일부가 되지 않고 환경 변수를 통해 전달됩니다. Xec 0.13.10은 지원되는 YAML 명령 치환도 Core의 인자 이스케이핑을 거쳐 전달합니다. 작성된 설정은 신뢰할 수 있는 상태로 관리하세요. 리터럴 명령과 스크립트는 실행 가능한 코드입니다.

## 대상 선택하기 {#working-with-different-environments}

기존 SSH 서버의 경우 동일한 설정을 다음과 같이 확장하세요:

```yaml
targets:
  hosts:
    build:
      host: build.example.com
      user: deploy
      privateKey: ~/.ssh/deploy_key
      hostKeyChecking: strict
```

엄격 모드(strict mode)를 사용하기 전에 SSH 신뢰 절차를 통해 서버의 호스트 키를 검증하고 기록해 두세요. 그런 다음 아래 명령을 실행합니다:

```bash
npx xec inspect targets
npx xec on hosts.build "node --version"
```

기존 Docker 컨테이너 또는 Kubernetes 파드에 대응하는 내장 명령어는 다음과 같습니다:

```bash
npx xec in containers.app "node --version"
npx xec in pods.api "node --version"
```

뒤의 두 명령을 실행하려면 일치하는 대상 정의와 실행 중인 리소스가 필요합니다. Xec은 명령줄에 이름이 나타났다는 이유만으로 대상에 애플리케이션을 생성하거나 Node를 설치하지 않습니다.

## 결과를 명시적으로 처리하기 {#error-handling}

Xec 스크립트에서:

```typescript
/// <reference types="@xec-sh/cli/globals" />

const result = await $`node -e "process.exit(3)"`.nothrow();
if (!result.ok) {
  console.error(`The check exited with ${result.exitCode}`);
}
```

명령은 0이 아닌 종료 코드에서 기본적으로 거부(reject)됩니다. `.nothrow()`를 사용하면 완료된 명령 결과를 직접 검사할 수 있지만, 전송 실패나 불확실한 원격 완료 상태는 여전히 별도로 처리해야 합니다. 호출자가 응답을 받지 못했다는 이유만으로 상태를 변경하는 명령을 그대로 재실행하지 마세요.

## 프로젝트 인터페이스 확장하기 {#creating-custom-commands}

운영자에게 구조화된 옵션, 맥락에 맞는 도움말 또는 확인 절차가 필요하다면 [동적 명령어](../commands/custom/creating-commands.md)를 선택하세요. 구현은 재사용 가능한 함수에 두고, 단계 간에 명시적인 의존성 그래프가 필요하다면 [Ops 파이프라인](../ops/pipeline.md)을 사용하세요. 어느 쪽도 별도의 셸 러너를 필요로 하지 않습니다.

`--dry-run`은 선택한 명령어에 따라 동작이 다릅니다. 0.13.10에서 스크립트와 작업의 미리보기는 프로그램을 실행하지 않습니다. 실행 가능한 값을 평가해야 하는 설정은 미리보기 중 거부됩니다. 미리보기는 연결 상태, 서비스 정상 여부 또는 최종 결과를 증명할 수 없습니다. [`run` 계약](../commands/built-in/run.md)을 참고하세요.

## 참고 문서 {#see-also}

- [첫 번째 자동화](../guides/automation/first-automation.md)에서는 무인 카탈로그 테스트를 실행합니다.
- [프로젝트 워크플로 설계하기](../guides/automation/workflow-design.md)에서는 타입이 지정된 옵션을 가진 Ops 검사를 추가합니다.
- [핵심 개념](./core-concepts.md): 실행, 대상 및 소유권.
- [설정](../configuration/overview.md): 파일, 프로필 및 변수.
- [작업](../configuration/tasks/overview.md): 지원되는 작업 동작 및 제한 사항.
- [`run` 레퍼런스](../commands/built-in/run.md): 인자 및 실행 모드.
