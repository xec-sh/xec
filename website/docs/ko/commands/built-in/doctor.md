---
title: "doctor"
description: "xec가 실행되는 환경을 점검합니다"
slug: "/ko/docs/commands/built-in/doctor"
locale: "ko"
canonicalId: "commands/built-in/doctor"
canonicalSha256: "07f9e1d93c9c7ca7"
---

# doctor {#doctor}

xec가 실행되려는 머신과 프로젝트의 상태를 보고합니다.

## 개요 {#synopsis}

```bash
xec doctor [options]
```

## 설명 {#description}

이 명령어가 보고하는 모든 항목은 어딘가 다른 곳에서 혼란스러운 실패를 일으켰던 원인들입니다. 실행 중이지 않은 Docker 데몬, `.ts` 태스크가 의존하는 타입 스트리핑(type stripping)을 지원하지 않는 오래된 Node 버전, 프로젝트가 없는 디렉터리, 주변 저장소가 커밋하려는 시크릿 스토어 등이 그렇습니다. 이러한 각 문제는 실제로 사용하는 순간에 해당 작업을 처음 마주친 지점의 용어(타임아웃, 스폰 실패, 원인으로부터 한참 떨어진 파싱 오류 등)로 표현된 오류를 발생시킵니다.

스택 트레이스를 거꾸로 추적하는 것보다 직접 물어보는 편이 훨씬 저렴합니다. 특히 머신을 직접 살펴볼 수 없는 에이전트의 경우, 무언가를 어떻게 처리할지 결정하기 전에 무엇을 사용할 수 있는지 알아내는 유일한 방법입니다.

## 옵션 {#options}

- `--deep` - Docker 데몬에도 연결하고 현재 Kubernetes 컨텍스트를 읽습니다. 잘못된 구성에서 두 작업 모두 멈출(hang) 수 있는 반면 바이너리를 찾아 버전을 묻는 작업은 멈추지 않으므로 기본적으로 제외되어 있습니다.
- `-o, --output <format>` - `text`(기본값), `json`, `yaml`, `csv`

## 예제 {#examples}

```bash
# Report on this machine and project
xec doctor

# The same report as data
xec doctor -o json

# Use as a precondition
xec doctor && ./deploy.sh
```

## 출력 {#output}

```console
$ xec doctor
✓ Node: 22.18.0 on darwin/arm64
✓ Output: interactive
✓ docker: Docker version 27.4.0, build bde2b89
! kubectl: not found
  Install it if you need it — needed for kubernetes targets.
✓ ssh: OpenSSH_9.8p1, LibreSSL 3.3.6
✓ git: git version 2.49.0
✓ Project: /srv/app/.xec/config.yaml (48 lines)
✓ Secrets: /srv/app/.xec/secrets, excluded from git
```

각 점검 항목은 **안정적인 ID**(`runtime.node`, `tool.docker`, `project`, `secrets`)를 가지며, 스크립트는 이를 기준으로 매칭해야 합니다. 이름은 사람을 위한 것이므로 표현이 바뀔 수 있습니다.

```json
{
  "ok": true,
  "failed": 0,
  "warnings": 1,
  "checks": [
    { "id": "runtime.node", "name": "Node", "status": "ok", "detail": "22.18.0 on darwin/arm64" },
    { "id": "tool.kubectl", "name": "kubectl", "status": "warn", "detail": "not found",
      "fix": "Install it if you need it — needed for kubernetes targets." }
  ]
}
```

보고서 자체가 응답이므로 stdout으로 출력되며, 마지막 요약 집계는 나머지 안내 메시지와 함께 stderr로 출력됩니다.

여기서는 어떤 시크릿 이름이나 값도 출력하지 않습니다. 이슈에 붙여넣기 전에 가려야(redact) 하는 진단은 진정한 진단이 아닙니다.

## 종료 코드 {#exit-codes}

- `0` - 실패한 점검이 없습니다. 경고(warning)는 실패로 처리되지 않습니다. 경고는 항상 필요한 것은 아닌 항목이 부재함을 설명하므로, 클러스터가 없는 머신에서도 누락된 `kubectl`이 `xec doctor && ./deploy.sh`를 차단하지 않습니다.
- `1` - 하나 이상의 점검이 실패했습니다.

## 관련 명령어 {#related-commands}

- [new](new.md) - `doctor`가 누락되었다고 보고한 프로젝트 생성
- [secrets](secrets.md) - `doctor`가 git에서 제외되었는지 확인하는 스토어
