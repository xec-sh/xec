---
title: "설정 검증"
description: "배포를 실행하지 않고도 설정을 확인하고, 결과를 이해하며, 명시적인 사전 점검을 추가합니다."
slug: "/ko/docs/configuration/advanced/validation"
locale: "ko"
canonicalId: "configuration/advanced/validation"
canonicalSha256: "2ffc2465c3fd1ac8"
---

# 설정 검증 {#configuration-validation}

작업을 실행하기 전에 설정을 확인하세요. 문서를 로드할 수 있는지, 설정이 지원되는 형식인지, 그리고 의도한 대상이 해당 작업을 수행할 수 있는지 세 가지 질문을 구분해야 합니다. 설정 확인이 성공하더라도 실제로 실행한 검사 항목만 통과했음을 의미할 뿐이며, 배포 완료 증명이 아닙니다.

:::warning Xec 0.13.0 제한 사항
비엄격(non-strict) 로더가 잘못된 형식의 YAML 파일을 건너뛴 뒤 CLI가 기본 설정을 유효한 것으로 보고할 수 있습니다. 신뢰할 수 없거나 새로 편집한 파일에 대해 실패 시 즉시 차단(fail-closed)하는 허용 검사로 `xec config validate`만 단독으로 사용하지 마세요. 아래의 명시적 엄격 라이브러리 검사는 로드 실패를 거부합니다. 이 제한 사항은 0.13.0에 남아 있습니다. 다음 릴리스에서는 모든 로더 모드에서 잘못된 형식이거나 읽을 수 없는 설정 파일을 거부하며, 명시적으로 선택된 파일이 없는 경우도 거부합니다. 선택적 탐색 경로는 여전히 존재하지 않을 수 있습니다. 해당 릴리스가 설치되기 전까지는 아래의 엄격 검사를 사용하세요.
:::

## 검사 항목 {#validation-levels}

| 계층 | 검사 항목 | 보장하지 않는 항목 |
| --- | --- | --- |
| 로딩 | YAML 파싱, 소스 선택, 프로필 확인 및 값 보간 | 비엄격 호출자가 예상한 모든 파일을 로드했는지 여부 |
| 설정 | 버전 구문, 대상 필드, 작업 정의, 프로필 상속, 지원되는 시크릿 공급자 및 CLI 명령어 기본값 | 원격 연결성 또는 애플리케이션 준비 상태 |
| 작업 사전 점검 | 작업 또는 애플리케이션에서 명시적으로 구현한 검사 | 자동 롤백, 정확히 한 번(exactly-once) 실행 또는 대상을 변경할 권한 |

검증 과정에서 설정이 로드될 수 있습니다. 작성된 `${cmd:...}`는 실행 가능한 코드이며, 시크릿 공급자는 외부 상태를 읽을 수 있습니다. 이러한 평가를 거부해야 하는 라이브러리 검사에는 `evaluateCommands: false`를 사용하세요. 거부는 해당 정책 아래에서 값을 확정할 수 없었음을 의미합니다.

### 스키마 검증 {#1-schema-validation}
검증기는 지원되는 설정 필드를 검사합니다. `vars` 아래의 모든 임의 값에 대해 완전한 JSON Schema 검사를 보장하지는 않습니다.

### 의미 검증 {#2-semantic-validation}
작업 파싱, 프로필 상속 및 명령어 기본값 스키마는 서로 다른 검사를 제공합니다. 누락된 런타임 값이나 대상 확인은 이후 실행 시점에 실패할 수 있습니다.

### 런타임 검증 {#3-runtime-validation}
의도한 대상을 상대로 명시적이고 범위가 제한된 프로브를 실행하세요. 설정 검증 자체는 원격 준비 상태 테스트를 실행하지 않습니다.

## 설정 구조 {#configuration-schema}

### 구조 {#schema-structure}
설정은 `version`과 선택적인 `vars`, `targets`, `tasks`, `profiles`, `scripts`, `commands` 및 `secrets`를 가집니다. 지원되는 각 계약은 [설정 참조](../config-file.md)를 확인하세요.

### 타입 {#type-validation}
YAML에서 숫자와 불리언의 타입을 유지하세요. 환경 변수 재정의는 문자열이므로, 암묵적인 강제 변환을 가정하지 말고 애플리케이션별 변환을 검증하세요.

## 설정 검사하기 {#validation-commands}

### 기본 검증 {#basic-validation}

검토된 설정이 있는 프로젝트에서 다음 명령어를 실행하세요:

```bash
pnpm exec xec config validate
pnpm exec xec config --output json validate
pnpm exec xec config --config .xec/config.yaml --profile staging validate
pnpm exec xec config tasks validate
```

`--config`는 파일을 선택하고 `--profile`은 환경을 선택합니다. `tasks validate`는 작업 정의를 검사하며, 작업을 실행하지는 않습니다. `config validate`에는 `--runtime`, `--strict`, `--targets`, `--errors-only` 또는 `--report` 옵션이 없습니다. 설치된 명령어 스키마를 확인하려면 `xec config --help`와 하위 명령어 도움말을 사용하세요.

### 상세 검증 {#detailed-validation}
JSON 결과는 오류와 경고를 구분합니다. 이는 사람이 읽을 수 있는 출력과 동일한 검증 경로를 따르며 동일한 제한을 가집니다.

해석된 값은 별도로 확인하세요:

```bash
pnpm exec xec config list --path targets
pnpm exec xec config get vars.region
pnpm exec xec config --profile staging view
pnpm exec xec inspect tasks check --explain
```

해석된 설정에는 민감한 값이 포함될 수 있습니다. 공유 CI 로그에 전체 설정을 수집하지 말고 진단에 필요한 필드만 선택하세요.

### 선택적 검증 {#selective-validation}
`config tasks validate`는 작업 정의를 검사합니다. 다른 섹션을 검사하려면 `config list --path`로 해당 섹션을 선택한 다음 소유 애플리케이션의 타입 검사를 추가하세요. 범용 `--targets` 또는 `--variables` 검증 스위치는 없습니다.

## 로드 실패를 명시적으로 거부하기 {#custom-validation}

### 검증 스크립트 {#validation-scripts}

`@xec-sh/ops`를 고정된(pinned) 프로젝트 의존성으로 설치하세요. 다음 코드를 `.xec/check-config.ts`로 저장하고 `pnpm exec xec run .xec/check-config.ts`를 실행하세요:

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  projectRoot: process.cwd(),
  configFilePath: '.xec/config.yaml',
  strict: true,
  evaluateCommands: false,
});

await manager.load();
const diagnostics = await manager.validate();
if (diagnostics.length > 0) {
  throw new Error(diagnostics.map(item => `${item.path}: ${item.message}`).join('\n'));
}
console.log('Configuration loaded and validated');
```

선택된 파일이 없거나 형식이 잘못된 경우 거부됩니다. 엄격 로딩은 오류뿐만 아니라 검증 경고도 거부합니다. 이 Ops 검사는 내장 명령어 옵션에 대한 CLI 검증을 대체하지 않으므로, 설정에 `commands`가 선언된 경우 두 검사를 함께 사용하세요. 검증에 시크릿이나 실행 가능한 공급자가 필요한 경우 빈 값으로 대체하지 말고 허용되는 범위를 명시적으로 결정하세요.

### 실행 전 검증 {#pre-execution-validation}

YAML 스크립트 작업은 해당 파일을 참조하며, 인라인 JavaScript를 포함하지 않습니다:

```yaml
version: "1.0"
tasks:
  check-config:
    script: .xec/check-config.ts
  check:
    steps:
      - task: check-config
      - command: pnpm typecheck
```

### 애플리케이션 규칙 {#validation-rules}

사전 점검을 위해 명시적인 첫 번째 단계를 사용하세요. 작업의 `hooks`, `dependsOn`, `schedule` 및 임의의 `validation` 규칙은 구현되어 있지 않습니다. 의존성 그래프에는 [Pipeline API](../../ops/pipeline.md)를 사용하고, 애플리케이션별 규칙에는 작업에서 호출하는 타입이 지정된 함수를 작성하세요.

## 거부된 설정 진단하기 {#common-validation-errors}

| 진단 항목 | 확인 사항 |
| --- | --- |
| YAML 로드 실패 | 구문 및 `--config` 또는 `configFilePath`로 선택된 정확한 파일 |
| 누락되거나 잘못된 버전 | `"1.0"`과 같은 설정 `version` (이는 Xec 패키지 버전과 별개임) |
| 잘못된 SSH 포트 | 1에서 65535 사이의 숫자 |
| 누락된 컨테이너 또는 파드 참조 | `container`/`image` 또는 `pod`/`selector` 대상 필드 |
| 잘못된 작업 | `command`, `script` 또는 `steps` 중 정확히 하나와 지원되는 작업 필드 |
| 프로필 상속 오류 | 지정된 기본 프로필이 존재하며 상속에 순환이 없는지 여부 |
| 지원되지 않는 시크릿 공급자 | 구현된 공급자: `local`, `env` 또는 `git` |
| 잘못된 명령어 기본값 | 해당 명령어의 실제 CLI 스키마에 있는 옵션 이름과 타입 |

### 필수 필드 누락 {#missing-required-fields}
유효한(effective) 설정을 검증하고 의도한 소스가 로드되었는지 확인하세요. 기본값이 값을 채워줄 수 있으므로 값이 존재한다고 해서 파일에 해당 값이 선언되었다는 뜻은 아닙니다.

### 잘못된 참조 {#invalid-references}
의도한 설정을 기준으로 대상 또는 중첩된 작업 식별자를 확인하세요. 유효한 형식만으로는 원격 리소스의 실제 존재를 보장할 수 없습니다.

### 순환 의존성 {#circular-dependencies}
프로필 상속과 중첩된 작업 호출에서 순환을 제거하세요. 의존성 DAG를 구성하려면 지원되지 않는 작업 단계의 `dependsOn` 필드 대신 Pipeline API를 사용하세요.

### 타입 불일치 {#type-mismatches}
선언된 작업 매개변수 타입을 사용하고 외부 입력을 명시적으로 변환하세요. `"8080"`과 같은 문자열이 자동으로 애플리케이션 수준의 포트 값이 되는 것은 아닙니다.

변수는 스키마 선언이 아니라 데이터입니다. `vars.port`를 정의한다고 해서 최솟값, 최댓값 또는 비즈니스 규칙이 설정되는 것은 아닙니다. 해당되는 경우 작업 매개변수 타입을 선언하고 도메인 제약 조건은 코드에서 검증하세요. 정의되지 않은 값의 경우 유효한 운영상의 의미를 가질 때만 의도적인 기본값을 사용하세요.

## 변수 {#variable-validation}

### 정의되지 않은 변수 {#undefined-variables}
필수 값을 명시적으로 제공하세요. 기본값은 유효한 선택지를 나타내야 하며, 누락된 자격 증명, 대상 또는 릴리스 식별자를 숨기는 용도로 사용해서는 안 됩니다.

### 변수 해석 {#variable-resolution}
선택한 값을 확인하려면 `config get vars.NAME`을 사용하세요. 작업 매개변수는 호출 컨텍스트에서 해석되므로 정의를 검사하는 것만으로는 런타임 입력이 제공되지 않습니다.

### 순환 참조 {#circular-references}
작성된 변수 참조에 순환이 없도록 유지하세요. 검증기의 직접 자기 참조 검사는 가능한 모든 보간 그래프가 해석됨을 증명하지는 않습니다.

## 대상 {#target-validation}

### 연결성 {#connectivity-testing}
읽기 전용 프로브와 데드라인을 명시적으로 선택하세요. 프로브가 성공하면 해당 시점에 관찰된 기능과 대상만 입증됩니다.

### SSH {#ssh-target-validation}
스키마는 호스트와 포트를 검사합니다. 인증, 호스트 키 신뢰 및 명령어 권한은 YAML 검증이 아니라 SSH 작업에 의해 확인됩니다.

### Docker {#docker-target-validation}
컨테이너 또는 이미지와 올바른 타입의 볼륨/포트 목록을 선언하세요. Docker 어댑터가 인벤토리, 데몬 오류 및 준비 상태를 관리하며, 검증 단계에서는 이미지를 풀(pull)하지 않습니다.

### Kubernetes {#kubernetes-target-validation}
파드 또는 셀렉터와 의도한 네임스페이스/컨텍스트를 선언하세요. Kubernetes 작업이 클러스터 접근, 리소스 선택 및 권한을 확인합니다.

## 작업 {#task-validation}

### 실행 형태 {#task-structure}
각 작업은 명령어, 스크립트 경로 또는 단계 목록 중 하나의 형태를 선택합니다. 지원되지 않는 실행 가능 필드는 기능으로 취급되지 않고 거부됩니다.

### 단계 의존성 {#step-dependencies}
순서대로 실행되는 단계나 작업의 제한된 병렬 모드를 사용하세요. YAML 단계에는 `dependsOn` DAG 계약이 없으며, 별도의 Pipeline API가 이를 제공합니다.

### 매개변수 {#parameter-validation}
`required`, `type` 및 열거형 `values`나 숫자 `min`/`max`와 같은 적용 가능한 제약 조건을 선언하세요. 필드 간 비즈니스 규칙은 소유 함수에서 검사하세요.

## 프로필 {#profile-validation}

### 상속 {#inheritance-chain}
기본 프로필이 정의되어 있는지 확인하고 `extends` 체인에 순환이 없도록 유지하세요. 별도의 프로필 파일을 포함하여 운영자가 실제로 선택한 프로필을 검증하세요.

### 병합 {#profile-merging}
선택된 유효 뷰를 확인하려면 `config --profile staging view`를 사용하세요. 이 로더에서는 프로필이 프로젝트 및 환경에서 파생된 설정을 재정의합니다. 자세한 내용은 [소스 우선순위](../../ops/config.md#config-sources-priority-order)를 참조하세요.

## 의도한 환경 확인하기 {#environment-validation}

### 환경 검사 {#environment-checks}

설정 검증은 SSH 서버에 연결하거나, Docker 이미지를 풀하거나, Kubernetes를 쿼리하거나, 애플리케이션 상태를 검사하지 않습니다. 작업을 수행할 때와 동일한 명시적 대상을 사용하여 읽기 전용 검사를 추가하세요. 예를 들어, SSH 호스트 키를 검토하고 기록한 후 다음과 같이 작성할 수 있습니다:

```typescript
import { $, dispose } from '@xec-sh/core';

try {
  const server = $.ssh({ host: 'build.example.com', username: 'deploy' });
  const result = await server`node --version`.timeout('10s');
  console.log(result.stdout.trim());
} finally {
  await dispose();
}
```

이 독립 실행형 스크립트는 `finally` 블록에서 기본 엔진을 해제합니다. 공유 애플리케이션에서는 해당 엔진의 소유자가 해제를 제어합니다. 작업에 필요한 기능만 프로브하세요. 서버에 연결할 수 있다고 해서 디스크 공간이 충분하거나, 권한이 있거나, 서비스가 정상 상태임을 의미하지는 않습니다. 이러한 사항은 소유 애플리케이션 API를 통해 확인하세요. 실패한 프로브가 로컬 실행으로 폴백(fallback)되어서는 안 됩니다.

### 리소스 검사 {#resource-validation}
필요한 디스크, 메모리 또는 서비스 용량을 대상의 일반 API를 통해 측정하세요. 로컬 머신의 용량을 원격 대상의 증거로 사용하지 마세요.

## 자동화 및 보고서 {#continuous-validation}

### 사전 커밋 피드백 {#pre-commit-hooks}
사전 커밋(pre-commit) 검사는 편집 후 피드백 속도를 높일 수 있습니다. 변경된 입력으로 범위를 제한하세요. 이 검사의 성공이 이후 배포를 승인하는 것은 아닙니다.

### CI 통합 {#cicd-integration}

변경을 가하기 전에 명시적 엄격 검사와 영향받는 프로젝트 검사를 실행하세요. 잠금 파일(lockfile)에 CLI와 라이브러리를 고정하고, 동결된(frozen) 의존성을 설치하며, 검사한 정확한 입력에 대해서만 성공 결과를 재사용하세요. 사전 커밋 검사는 유용한 피드백이지만, 허용 결정의 소유권은 여전히 배포 경로에 있습니다.

### 작업 인수 검사 {#automated-testing}
성공 경로뿐만 아니라 누락된 파일, 잘못된 YAML, 지원되지 않는 작업 필드, 거부된 신뢰 및 사용할 수 없는 대상과 같은 실패 경로도 검사하세요. 일회용 픽스처를 사용하세요. 설정 테스트가 부작용으로 프로덕션에 배포되어서는 안 됩니다.

### 구조화된 CLI 결과 {#validation-reports}

#### 보고서 저장 {#generate-reports}

```bash
pnpm exec xec config --output json validate > validation.json
```

#### 결과 필드 {#report-format}

결과는 다음과 같은 형태를 가집니다:

```json
{
  "valid": true,
  "errors": [],
  "warnings": []
}
```

보고된 오류가 있으면 CLI는 0이 아닌 종료 코드를 설정합니다. 경고는 오류와 분리됩니다. 종료 상태와 진단 정보를 그대로 보존하세요. 출력 파일이 존재한다는 사실만으로 성공을 추론해서는 안 됩니다. 위의 0.13.0 로더 제한 사항은 이 JSON 결과에도 적용됩니다. 내장 HTML 보고서나 암묵적인 연결 테스트는 제공되지 않습니다.

## 검증 정책 {#best-practices}

### 입력 경계에서 검증 {#1-validate-early-and-often}
효과를 시작하기 전에 잘못된 입력을 거부하고, 나중에 다른 데이터를 다시 파싱하지 말고 검증된 값을 작업으로 그대로 전달하세요.

### 명시적 엄격 로더 사용 {#2-use-strict-mode}
0.13.0에서는 건너뛴 파일을 하드 실패(hard failure)로 처리해야 할 때 위의 라이브러리 검사를 사용하세요. CLI에 `config validate --strict`와 동일한 옵션은 없습니다.

### 재현 가능한 검사 유지 {#3-automate-validation}
도구 체인과 의존성을 고정하세요. 재사용 가능한 인수 검사 결과를 단순한 타임스탬프가 아닌 실제 설정 및 아티팩트 식별자에 바인딩하세요.

### 각 규칙 설명 {#4-document-validation-rules}
소유 작업이나 API 옆에 실패 원인과 시정 조치를 설명하세요. 임의의 `vars.validation` 데이터를 실행 가능한 정책으로 선언하지 마세요.

### 정적 검사와 라이브 검사 분리 {#5-progressive-validation}
준비 단계에서 정적 검사를 실행하세요. 변경되지 않은 빌드나 테스트를 반복하지 말고, 변화하는 대상 상태는 이에 의존하는 작업 직전에 확인하세요.

## 문제 해결 {#troubleshooting}

### 실패 위치 찾기 {#validation-failures}

먼저 설치된 버전, 선택된 파일 및 활성 프로필을 확인하세요. 실패 원인을 YAML 로딩, 설정 검증, 대상 확인, 작업 실행 순으로 소유 계층에 따라 좁혀 나가세요. 미리 보기(preview)는 작업을 실행하지 않으므로 런타임 결과를 증명할 수 없습니다. 진단 첨부 파일에 시크릿이 포함되지 않도록 하세요.

### 소유 입력 수정 {#common-solutions}
선택된 문서, 대상 또는 매개변수를 수정하세요. 설정 오류가 사라졌는지 확인하기 위해 변경 작업을 재시도하지 말고, 로드 경고를 숨기지 마세요.

## 결과 적용 {#next-steps}
필수 입력과 대상 관찰 결과가 확정된 경우에만 진행하세요. 알 수 없는 작업 결과에 대해서는 명시적인 복구 결정을 유지하세요. 성공적인 검증이 확인되지 않은 배포를 알려진 실패 상태로 바꿀 수는 없습니다.

## 참고 자료 {#see-also}

- [설정 소스 및 필드](../config-file.md)
- [CLI 설정 명령어](../../commands/built-in/config.md)
- [작업과 실행 제한](../tasks/overview.md)
- [환경 값](../variables/environment.md)
- [설정 문제 해결](./troubleshooting.md)
