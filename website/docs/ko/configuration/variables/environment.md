---
title: "환경 변수"
description: "암묵적 권한 없는 구성 입력, 자식 프로세스 환경 및 시크릿"
slug: "/ko/docs/configuration/variables/environment"
locale: "ko"
canonicalId: "configuration/variables/environment"
canonicalSha256: "5017ea94d93283dd"
---

# 환경 변수 {#environment-variables}

워크스테이션, CI 러너 또는 서비스 관리자가 제공하는 값에는 환경 변수를 사용하세요. 작업 정의, 대상 선택 및 검증은 검토된 프로젝트 구성에 유지하세요. 값은 명령을 실행할 수 있는 권한이 아닙니다.

Xec을 실행하는 프로세스, Xec이 해석한 구성, 그리고 자식 프로세스 또는 원격 대상이라는 세 가지 환경은 서로 구분됩니다. 구성 변수를 설정한다고 해서 자식 프로세스나 원격 호스트로 자동 내보내지지는 않습니다.

:::note 버전 범위
런타임 입력의 리터럴 처리, 안전한 작업 보간, 명령 없는 미리보기 및 `envMode: 'replace'`는 0.13.0 구현을 기준으로 설명합니다.
게시된 Xec 0.12.0에서는 이러한 보장이 적용된다고 가정하지 마세요. 해당 릴리스에서는 신뢰할 수 없는 값을 실행 가능한 구성에 넣지 말고, 이러한 경계에 의존하기 전에 업그레이드하세요. 일반적인 환경 변수 값만 읽는 예제에는 교체(replace) 모드가 필요하지 않습니다.
:::

## 환경 변수 유형 {#environment-variable-types}

### Xec 설정 {#1-xec-system-variables}

| 변수 | 용도 |
| --- | --- |
| `XEC_CONFIG` | 프로젝트 구성 위에 병합되는 추가 구성 파일 |
| `XEC_PROFILE` | 호출자가 명시적으로 선택하지 않았을 때 선택되는 프로필 |
| `XEC_HOME_DIR` | 전역 구성 디렉터리; 기본값은 `~/.xec` |
| `XEC_COMMANDS_PATH` | 추가 프로젝트 명령 디렉터리 |
| `XEC_DEBUG` | 진단 출력 활성화; 일반 작업 시에는 설정 해제 |
| `NO_COLOR` | 색상 없는 터미널 출력 요청 |

개발 버전에서는 명령 경로에 플랫폼별 경로 목록 구분 기호를 사용합니다(POSIX에서는 `:`, Windows에서는 `;`). Xec 0.12.0은 이 설정을 `:`로 분할하므로 Windows 드라이브 문자 경로에는 적합하지 않습니다. 명령 디렉터리에는 실행 가능한 코드가 포함되므로 신뢰할 수 있는 디렉터리만 추가하세요. `XEC_NO_INTERACTIVE`는 스캐폴딩에서 사용되며, 모든 명령이 프롬프트를 피한다는 보편적인 보장은 **아닙니다**. 각 명령의 명시적 비대화형 옵션과 문서화된 CI 동작을 사용하세요.

### 구성 변수 {#2-configuration-variables}

구성 데이터에는 `XEC_VARS_`를 사용하세요. 각 밑줄은 경로 구분 기호가 되며 값은 문자열로 유지됩니다:

```bash
XEC_VARS_DATABASE_HOST=db.example.com pnpm exec xec config get vars.database.host
```

이는 `vars.database_host`가 아니라 `vars.database.host`를 재정의합니다. 밑줄을 포함하는 키의 경우 YAML에 키를 선언하고 `${env.NAME}`으로 일반 환경 변수를 참조하세요. 애플리케이션 설정에 임의의 `XEC_` 이름을 사용하지 마세요. 로더는 접두사가 붙은 이름을 구성 경로에 매핑하며, 지원되지 않는 경로는 검증에 실패할 수 있습니다. 개발 버전에서는 환경 재정의를 통해 `tasks` 또는 `profiles`를 정의하려는 시도를 거부합니다.

### 시크릿 {#3-secret-variables}

`env` 시크릿 공급자는 기본적으로 `SECRET_`을 읽습니다. 예를 들어 `${secrets.api-key}`는 `SECRET_API_KEY`를 읽습니다. 즉, 키가 대문자로 변환되고 점과 하이픈은 밑줄이 됩니다. 커밋된 파일이나 명령줄 인수가 아닌 Xec 프로세스의 환경을 통해 값을 제공하세요. [시크릿 관리](#secret-management)를 참조하세요.

### 애플리케이션 변수 {#4-user-environment-variables}

`APP_API_URL`, `NODE_ENV`, `PATH`와 같은 이름은 애플리케이션이나 호스트에 속합니다. Xec은 구성에서 `${env.NAME}`을 통해, 로컬 스크립트에서 `process.env.NAME`을 통해 이를 읽습니다. 예약된 `XEC_` 접두사 대신 애플리케이션 접두사를 사용하세요. 작업에 명시적으로 다른 값이 필요한 경우가 아니라면 `HOME` 및 `PATH`와 같은 호스트 변수를 유지하세요.

## 환경 변수 사용 {#using-environment-variables}

### 구성 값 {#in-configuration-files}

```yaml
version: '1.0'
vars:
  apiUrl: ${env.APP_API_URL:http://localhost:3000}
  mode: ${env.NODE_ENV:development}
```

기본값 없이 설정되지 않은 값은 오류입니다. 빈 문자열은 제공된 값으로 간주되므로 기본값을 활성화하지 않습니다. 개발 버전 보간기는 동일한 **설정되지 않은 경우에만(unset-only)** 적용되는 의미 체계로 `${env.NAME:default}`와 `${env.NAME:-default}`를 모두 허용합니다. 이는 셸의 비어 있거나 설정되지 않은 경우를 처리하는 `:-` 연산자가 아닙니다.

환경 값, 작업 매개변수, 시크릿 결과 및 명령 출력은 텍스트에 `${cmd:...}`가 포함되어 있더라도 개발 버전에서 리터럴로 유지됩니다. 검토된 구성 템플릿은 다른 변수를 참조할 수 있지만, 런타임 데이터는 재귀적으로 실행 가능한 템플릿 텍스트가 될 수 없습니다. 이것이 구성 파일을 샌드박스로 만드는 것은 아닙니다. 작성된 `${cmd:...}` 표현식은 실행 가능한 코드이므로 [구성 신뢰](../../commands/built-in/config.md)가 필요합니다.

### 명령 작업 {#in-tasks}

```yaml
version: '1.0'
tasks:
  show-mode:
    command: node -e 'console.log(process.env.NODE_ENV)'
    env:
      NODE_ENV: ${env.APP_MODE:development}
```

`pnpm exec xec run show-mode`를 실행하세요. 작업의 `env`는 자식 프로세스 값을 제공하며, 로컬에서 상속된 환경을 대체하지 않습니다. 다중 단계 작업에서는 단계 값이 작업 값을 재정의하고 명시적 실행 옵션이 두 값을 모두 재정의합니다. 대상 기본값은 작업/실행 값보다 먼저 적용됩니다. 원격 대상은 선언된 값을 받으며, 전체 로컬 환경이 전달된다고 가정하지 마세요.

보간된 명령 인수의 경우 Xec이 이스케이프를 처리하도록 하세요. 개발 버전에서는 일반적인 POSIX/PowerShell 따옴표로 묶인 단어 내부를 포함하여 `${params.name}`이 데이터로 취급됩니다. 셸 이스케이프 뒤, 주석 내부 또는 모호한 중첩 셸 프로그램 내의 참조는 거부되며, 인수 배열은 따옴표 안에 나타날 수 없습니다. 가능하면 따옴표 없는 보간과 명시적 argv를 선호하세요. 신뢰할 수 없는 문자열로 셸 명령 텍스트를 구성하지 마세요.

### 스크립트 {#in-scripts}

작업의 `script`는 인라인 JavaScript 본문이 아니라 파일 경로입니다. 이 스크립트는 자격 증명을 출력하지 않고 존재 여부만 확인합니다:

```ts
// verify-environment.ts
const required = ['APP_API_URL', 'SECRET_API_KEY'];
const missing = required.filter((name) => !process.env[name]);
if (missing.length) {
  throw new Error(`Missing environment variables: ${missing.join(', ')}`);
}
console.log('Required environment variables are present');
```

`pnpm exec xec run ./verify-environment.ts`를 실행하세요. 스크립트는 Xec 프로세스 내에서 로컬로 실행됩니다. 작업/대상 환경 기본값은 `$target` 명령 엔진에 적용되며, `process.env`를 재작성하거나 스크립트를 원격 머신으로 이동하거나 임포트를 격리하지 않습니다. 별도로 소유된 자식 프로세스에는 명령 작업을 사용하세요.

## 환경 변수 우선순위 {#environment-variable-precedence}

구성 소스는 가장 낮은 우선순위부터 가장 높은 우선순위 순으로 병합됩니다:

1. 내장 기본값.
2. `XEC_HOME_DIR`(일반적으로 `~/.xec`)의 전역 구성.
3. 프로젝트 구성.
4. `XEC_CONFIG`로 선택된 파일.
5. `XEC_VARS_PORT`와 같은 접두사 기반 환경 재정의.
6. 활성 프로필의 변수 및 대상 재정의.

따라서 프로필 값은 `XEC_VARS_PORT`를 재정의할 수 있습니다. 이는 자식 프로세스 환경 병합과는 별개인 구성 우선순위입니다. 비밀이 아닌 값의 경우 `pnpm exec xec config get vars.port`로 결과를 확인하세요. 자격 증명이 포함된 해석된 구성을 CI 로그에 덤프하지 마세요.

## 환경 변수 설정 {#setting-environment-variables}

### 현재 호출 또는 셸 {#shell-export}

POSIX 셸에서는 단일 호출 앞에 접두사로 붙입니다:

```bash
APP_MODE=development pnpm exec xec run show-mode
```

PowerShell에서는 동일한 명령을 호출하기 전에 프로세스 환경을 설정합니다:

```powershell
$env:APP_MODE = 'development'
pnpm exec xec run show-mode
```

이 예제들은 위의 `show-mode` 작업을 가정합니다. 영구적인 호스트 설정을 생성하거나 애플리케이션을 배포하지는 않습니다.

### `.env` 파일 {#env-files}

Xec은 `.env` 파일을 자동으로 로드하지 않으며 `dotenv`는 구현된 시크릿 공급자가 아닙니다. Xec을 시작하기 전에 CI/서비스 관리자의 환경 주입 기능이나 명시적이고 신뢰할 수 있는 환경 파일 로더를 사용하세요. 셸 `source`는 파일을 코드로 실행하므로 안전한 dotenv 파서가 아닙니다. 따옴표가 손실되고 값이 노출될 수 있는 `export $(cat .env | xargs)` 사용을 피하세요. 실제 `.env` 파일은 버전 관리 외부에 보관하고, `.env.example`에는 이름과 무해한 기본값만 포함해야 합니다.

### CI 작업 {#cicd-systems}

시크릿이 필요한 단계로 범위를 지정하여 CI 시스템의 보호된 환경을 사용해 시크릿을 제공하세요. `pnpm exec xec run <task>` 전에 잠금된 프로젝트 종속성을 설치하세요. 어떤 워크플로 개정 버전과 신뢰할 수 없는 기여가 해당 값에 액세스할 수 있는지 검토하세요. Xec은 CI 권한을 구성하거나 시크릿을 프로비저닝하지 않으며, 작업이라는 이유만으로 반복적인 배포를 안전하게 만들지 않습니다.

### GitHub Actions {#github-actions}

비밀이 아닌 입력은 작업/단계 `env` 맵에 설정하고 자격 증명은 리포지토리 또는 환경 시크릿 저장소에서 주입하세요. Xec과 독립적으로 배포 환경 및 권한을 제한하세요. 체크아웃, 종속성 설치 및 명시적 `run` 단계가 필수이며, `env` 블록만으로는 워크플로가 되지 않습니다.

### GitLab CI {#gitlab-ci}

의도된 환경과 작업으로 범위가 지정된 보호된 CI 변수를 사용하세요. 로그 마스킹은 작업이 환경을 읽는 것을 막지 못하므로 자격 증명을 제공하기 전에 작업 코드와 러너 신뢰도를 검토하세요.

### Jenkins {#jenkins}

해당 파이프라인 스테이지 내부에서 자격 증명을 바인딩하세요. 거기서 동일한 고정된 Xec 프로젝트 명령을 호출하세요. 셸 명령 문자열에 자격 증명 값을 넣거나 생성된 프로젝트 구성에 유지하지 마세요.

## 환경을 통한 프로필 선택 {#profile-selection-via-environment}

### 세션 기본값 {#default-profile}

`XEC_PROFILE`은 프로젝트 구성을 로드하는 명령에 대해 선언된 프로필을 선택합니다. 단순히 설정되어 있다는 이유만으로 독립적인 스크립트에 영향을 미치지는 않습니다. 사용자 이름, 브랜치 이름 또는 `CI` 존재 여부에서 프로덕션 프로필을 추측하는 대신 명시적 환경이나 검토된 CI 작업을 사용하세요.

### 단일 호출 {#override-profile}

```bash
XEC_PROFILE=staging pnpm exec xec run show-mode
```

이는 `staging` 프로필이 존재한다고 가정합니다. API 호출자가 전달한 명시적 프로필은 `XEC_PROFILE`보다 우선합니다. 선언 및 상속에 대해서는 [프로필](../profiles/overview.md)을 참조하세요.

### 자동화에서 명시적 선택 {#dynamic-profile-selection}

CI 작업은 선언된 환경 입력에서 검토된 프로필을 선택할 수 있습니다. Xec을 호출하기 전에 해당 선택을 검증하고 알 수 없는 값은 거부하세요. 인식되지 않은 브랜치나 사용자에 대한 대체(fallback)로 프로덕션을 사용하지 마세요.

## 시크릿 관리 {#secret-management}

### 환경 변수 공급자 {#environment-based-secrets}

```yaml
version: '1.0'
secrets:
  provider: env
  config:
    prefix: SECRET_
vars:
  apiKey: ${secrets.api-key}
```

이 구성을 로드하기 전에 `SECRET_API_KEY`를 제공하세요. 빈 공급자 값은 누락된 것으로 처리되므로 빈 시크릿을 센티넬(sentinel)로 사용하지 마세요. 구현된 공급자는 `local`, `env` 및 `git`이며, Vault, AWS Secrets Manager, 1Password 및 dotenv는 구현되어 있지 않습니다. 시크릿 조회에는 `SECRET_` 환경 대체(fallback)도 있으므로 사용자 지정 공급자 접두사는 격리 경계가 아닙니다.

`env`에 대한 공급자 쓰기는 현재 프로세스만 변경합니다. 호출 간에 유지되거나 CI 시크릿 저장소를 업데이트하지 않습니다. 소비자가 해당 해석된 값을 필요로 하지 않는 한 `vars`에 시크릿을 넣지 말고, 전체 결과를 절대 출력하지 마세요.

## 환경 변수 디버깅 {#debugging-environment-variables}

### 비밀이 아닌 입력 추적 {#trace-variable-resolution}

호스트 환경, 구성 참조 및 자식 프로세스 `env` 할당을 통해 명명된 입력을 추적하세요. 모든 환경이나 구성 값을 출력하는 대신 각 경계에서 존재 여부를 검사하세요. [우선순위 목록](#environment-variable-precedence)은 작성된 어떤 프로필이 이를 재정의할 수 있는지 설명합니다.

### 재정의 테스트 {#test-variable-override}

```bash
XEC_VARS_PORT=3000 pnpm exec xec config get vars.port
```

무해한 값과 프로젝트의 의도된 프로필을 사용하세요. 이는 애플리케이션이 해당 포트를 수락하는지 또는 원격 프로세스가 이를 수신했는지가 아니라 구성 해석을 검증합니다.

## 일반 패턴 {#common-patterns}

### 개발 환경 {#development-environment}

로컬 API 주소 및 모드는 개발 프로필이나 비밀이 아닌 기본값에 보관하세요. 자격 증명은 명시적으로 요구하세요. 공유 환경으로 복사될 수 있는 예제에서는 포괄적인 `DEBUG=*`를 피하세요.

### 프로덕션 환경 {#production-environment}

서비스 관리자나 보호된 CI 환경이 런타임 시크릿을 제공하도록 하세요. 배포 대상과 프로필을 명시적으로 선택하세요. 자격 증명이 포함된 해석된 구성을 재사용 가능한 릴리스 아티팩트로 저장하지 마세요.

### Docker {#docker-environment}

Docker 대상 또는 소유 배포 구성을 통해 컨테이너 환경을 선언하세요. Dockerfile `ENV` 지침이나 이미지 레이어에 시크릿을 구워 넣지 마세요. 로컬 `process.env`는 컨테이너의 환경이 아닙니다.

### Kubernetes {#kubernetes-environment}

워크로드의 검토된 환경/Secret 참조 및 Kubernetes 액세스 제어를 사용하세요. `kubectl exec` 명령에 값을 전달해도 Deployment가 업데이트되거나 파드(Pod)가 순환되지 않습니다. Xec은 이러한 수명 주기 효과를 암묵적으로 제공하지 않습니다.

## 보안 모범 사례 {#security-best-practices}

### 소스 코드에 자격 증명 제외 {#1-never-commit-secrets}

자격 증명, 실제 환경 파일 및 해석된 구성은 Git에서 제외하세요. 커밋한 후에 파일을 무시(ignore)하더라도 기록은 제거되지 않으므로 노출된 자격 증명은 소유자를 통해 교체(rotate)하세요. 명령 텍스트에 포함하지 않고 데이터를 제공하려면 [시크릿 공급자](#secret-management)를 사용하세요.

### 시크릿 소유자 선택 {#2-use-secret-management}

작업으로 범위가 지정된 액세스 권한과 함께 자격 증명을 소유한 공급자를 사용하세요. 환경 변수는 값을 위한 전송 수단이지 암호화된 스토리지나 영구적인 시크릿 관리 서비스가 아닙니다.

### 적용 전 검증 {#3-validate-required-variables}

변경을 시작하기 전에 필수 이름, 값 형식 및 선택한 대상을 확인하세요. 작업 종속성이나 명시적 스크립트 검사가 이 검증을 담당할 수 있으며, `hooks.before` 작업 계약은 없습니다. 드라이 런(dry-run)은 미리보기일 뿐 검증을 건너뛸 수 있는 권한이나 배포가 성공할 것이라는 증명이 아닙니다.

### 출력 제한 {#4-sanitize-output}

누락된 변수의 값이 아니라 이름을 보고하세요. 진단 마스킹(redaction)은 최후의 방어선일 뿐 애플리케이션별 모든 시크릿이 인식된다는 보장은 아닙니다. 원시 API stdout/stderr은 의도적으로 호출자에게 제공되므로 로그나 보고서에 게시하는 내용은 정제(sanitize)하세요.

### 자식 프로세스 입력 제한 {#5-use-minimal-exposure}

`env` 맵은 일반적으로 상속된 로컬 변수와 **병합(merge)**됩니다. 허용 목록(allowlist)이 아닙니다. 개발 버전 Core는 Pipeline 및 릴리스 작업에서도 전달되는 명시적 로컬 `envMode: 'replace'`를 지원합니다. 이 모드는 필요한 경우 명시적 `PATH`를 포함하여 제공된 맵만 전달하며, 맵을 생략하면 빈 환경을 의미합니다. 원격 어댑터는 실행 전에 교체 모드를 거부합니다. [Pipeline 환경](../../ops/pipeline.md) 및 [릴리스 입력](../../ops/release.md)을 참조하세요.

교체 모드는 프로세스 입력을 제한할 뿐 파일 시스템, 네트워크 또는 커널 액세스를 샌드박스화하지는 않습니다. YAML 작업 `env`는 이를 활성화하지 않습니다. 작업에 적합한 실행 API와 최소 권한 프로세스/컨테이너 ID를 선택하세요.

## 문제 해결 {#troubleshooting}

### 누락된 값 {#variable-not-found}

값을 노출하지 않고 존재 여부를 확인하세요:

```bash
pnpm exec xec -e 'console.log("APP_API_URL present:", process.env.APP_API_URL !== undefined)'
```

구성 로드에 실패하면 변수가 Xec 프로세스로 내보내졌는지(export)와 대소문자가 일치하는지 확인하세요. 상위 셸 파일이나 원격 서비스의 값은 로컬에서 자동으로 사용할 수 없습니다. 알려진 비밀이 아닌 구성 키만 검사하세요.

### 예기치 않은 우선순위 {#variable-not-overriding}

위의 활성 프로필 및 구성 소스 순서를 확인하세요. `XEC_VARS_APP_NAME`은 `vars.app_name`이 아니라 `vars.app.name`을 의미합니다. 환경 재정의는 문자열이므로 소유 경계에서 숫자 또는 불리언 애플리케이션 입력을 검증/강제 변환하세요. 진단 후 `XEC_DEBUG`를 설정 해제하고, 디버그 로그를 공유하기 전에 내용을 검토하세요.

### 특수 문자 {#special-characters}

Xec이 시작되기 전에 호스트 셸에 따라 값을 따옴표로 묶으세요. 예를 들어 POSIX 작은따옴표는 `$`, 백틱 및 공백을 리터럴로 유지합니다:

```bash
APP_LABEL='release $candidate with spaces' pnpm exec xec -e 'console.log(process.env.APP_LABEL)'
```

Xec 보간과 셸 파싱은 서로 다른 단계입니다. 런타임 데이터를 셸에서 두 번째로 파싱하지 않도록 하고 Core를 통해 템플릿 인수 또는 명시적 argv를 사용하세요.

## 플랫폼별 참고 사항 {#platform-specific-notes}

### Linux 및 macOS {#linuxmacos}

내보내기(export)는 현재 셸과 그 하위 프로세스에 영향을 미칩니다. 서비스 관리자는 대화형 셸과 다른 환경을 사용할 수 있습니다. 셸 시작 파일을 편집하면 이미 실행 중인 서비스가 업데이트된다고 가정하지 마세요.

### Windows {#windows}

PowerShell `$env:NAME`과 CMD `set NAME=value`는 현재 프로세스 트리에 영향을 미칩니다. 영구 사용자/머신 설정은 실행 중인 Xec 인스턴스가 아니라 향후 프로세스에 영향을 미칩니다. 개발 버전 CLI에서 명령 디렉터리 목록에는 `;`를 사용하세요.

### WSL {#wsl}

Windows와 WSL 프로세스는 환경 및 경로 규칙이 다릅니다. 필요한 명명된 값만 전달하고, 시크릿이 포함된 전체 환경을 공유하거나 Windows 명령 경로와 Linux 명령 경로를 혼합하지 마세요.

## 유지 관리 가능한 구성 {#best-practices}

### 필수 이름 문서화 {#1-document-required-variables}

각 입력에 대해 소유자, 예상 형식, 필수 여부 및 로그 출력 가능 여부를 문서화하세요. README의 목록은 문서일 뿐 실행 가능한 검증이 아니므로 작업이나 애플리케이션이 검사를 수행해야 합니다.

### 무해한 예제 제공 {#2-provide-example-configuration}

`.env.example`에는 비밀이 아닌 로컬 기본값과 필수 자격 증명을 위한 빈 자리 표시자를 나열할 수 있습니다. 선택한 런타임이 이를 어떻게 로드하는지 설명하세요. Xec은 파일 이름이 그렇다는 이유만으로 파일을 암묵적으로 로드하지 않습니다.

### 네임스페이스 명확히 유지 {#4-use-consistent-naming}

`XEC_`는 Xec 설정 및 재정의를 위해 예약하세요. 일반 값에는 안정적인 애플리케이션 접두사를 사용하고 자격 증명에는 구성된 시크릿 공급자 접두사를 사용하세요.

### 의도적인 구성 그룹화 {#5-group-related-variables}

관련 설정에는 중첩된 `vars` 객체를 사용하고 함께 검증하세요. `XEC_VARS_DATABASE_HOST`는 중첩 경로를 가리키며, 해당 재정의 구문에서 밑줄은 리터럴 문자가 아니라 구분 기호임을 기억하세요.

## 함께 보기 {#see-also}

- [변수](./overview.md): 참조 및 보간.
- [프로필](../profiles/overview.md): 검토된 환경별 구성.
- [구성 명령](../../commands/built-in/config.md): 검사 및 신뢰.
- [작업](../tasks/overview.md): 실행 가능한 작업 및 종속성.
