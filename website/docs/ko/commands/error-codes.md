---
title: "오류 코드"
description: "실패를 식별할 수 있는 오류 코드 목록"
slug: "/ko/docs/commands/error-codes"
locale: "ko"
canonicalId: "commands/error-codes"
canonicalSha256: "f1389dd64216a4cb"
---

# 오류 코드 {#error-codes}

모든 실패에는 `code`가 포함됩니다. 스크립트나 에이전트는 이 코드와 일치시켜야 합니다. 메시지는 사람을 위해 작성되므로 표현이 바뀔 수 있지만, 코드는 변하지 않는 약속입니다.

```bash
xec on hosts.web-1 "systemctl restart nginx" -o json
```

```json
{
  "error": true,
  "code": "CONNECTION_FAILED",
  "message": "…",
  "type": "EnhancedConnectionError"
}
```

오류 문서는 **stderr**로 출력되며 실패 시 stdout은 비어 있으므로, stdout을 파일로 리디렉션하는 호출자도 파일에 불완전한 진단 메시지가 섞이는 일이 없습니다.

## 숫자가 아닌 단어를 사용하는 이유 {#why-words-and-not-numbers}

`XE0417` 같은 코드는 의미를 알기 위해 이 페이지를 다른 창에 열어 두어야 합니다. `CONNECTION_FAILED`는 그럴 필요가 없습니다. 코드는 찾아보는 횟수보다 읽히는 횟수가 훨씬 많으며, 읽기 쉬운 코드를 숫자로 바꾸면 아무런 이득도 없이 이미 작성된 모든 매처(matcher)가 깨지게 됩니다.

`ENOENT`, `EACCES`, `ECONNREFUSED`, `ETIMEDOUT`과 같은 시스템 오류 번호는 변환되지 않고 그대로 전달됩니다. 이는 이미 모든 운영자와 모든 언어가 알고 있는 공통 어휘입니다.

## 오류 코드 목록 {#the-codes}

| 코드 | 의미 |
|---|---|
| `USER_ERROR` | 명령이 수행할 수 없는 작업을 요청받았습니다. 메시지가 전체 내용을 설명합니다. |
| `VALIDATION_ERROR` | 옵션이나 인자가 명령이 허용하는 형태가 아닙니다. |
| `CONFIG_ERROR` | 프로젝트 구성이 없거나, 읽을 수 없거나, 불가능한 설정을 기술하고 있습니다. |
| `RESOURCE_NOT_FOUND` | 지정된 대상, 태스크 또는 파일이 존재하지 않습니다. |
| `COMMAND_FAILED` | 명령이 대상에서 실행되었으나 0이 아닌 종료 코드로 종료되었습니다. |
| `TIMEOUT_ERROR` | 제한 시간이 다 되었을 때 명령이 여전히 실행 중이었습니다. |
| `MAX_BUFFER_EXCEEDED` | 명령이 버퍼에서 허용하는 것보다 더 많은 출력을 생성했습니다. 대신 스트리밍을 사용하세요. |
| `OPERATION_FAILED` | 복사, 전송 등 이 도구가 직접 수행하는 작업이 완료되지 않았습니다. |
| `CONNECTION_FAILED` | 대상에 연결할 수 없거나 연결이 거부되었습니다. |
| `ADAPTER_ERROR` | 이 종류의 대상에 대한 어댑터가 요청을 수행할 수 없었습니다. |
| `DOCKER_ERROR` | Docker가 작업을 거부했거나 데몬에 연결할 수 없습니다. |
| `KUBERNETES_ERROR` | 클러스터가 작업을 거부했거나 kubectl이 클러스터에 연결할 수 없습니다. |
| `NETWORK_ERROR` | 어댑터가 분류할 수 없는 이유로 네트워크 작업이 실패했습니다. |
| `CONTEXT_ERROR` | 대상이 존재하지 않는 클러스터 컨텍스트 또는 kubeconfig를 지정하고 있습니다. |
| `TASK_ERROR` | 구성된 태스크가 실패했거나 실행할 수 없는 방식으로 정의되었습니다. |
| `RECIPE_ERROR` | 레시피가 실패했거나 실행할 수 없는 방식으로 정의되었습니다. |
| `MODULE_ERROR` | 스크립트 또는 모듈을 로드할 수 없습니다. |
| `FILESYSTEM_ERROR` | 더 구체적인 코드가 없는 이유로 파일 작업이 실패했습니다. |
| `SECRET_NOT_FOUND` | 해당 이름으로 저장된 시크릿이 없습니다. |
| `GET_ERROR` | 시크릿이 존재하지만 스토어에서 읽을 수 없었습니다. |
| `SET_ERROR` | 시크릿을 스토어에 쓸 수 없었습니다. |
| `DELETE_ERROR` | 시크릿을 스토어에서 제거할 수 없었습니다. |
| `LIST_ERROR` | 스토어 목록을 열거할 수 없었습니다. |
| `DECRYPTION_FAILED` | 레코드는 찾았으나 복호화할 수 없었습니다. 암호 문구 또는 머신이 다릅니다. |
| `STORAGE_ACCESS_ERROR` | 시크릿 스토어 디렉터리를 읽거나 쓸 수 없습니다. |
| `GIT_OPERATION_FAILED` | git 시크릿 프로바이더가 git 작업을 완료할 수 없었습니다. |
| `TEAM_MEMBER_NOT_FOUND` | 해당 이름으로 등록된 팀원이 없습니다. |
| `UNKNOWN_ERROR` | 실패 원인을 인식하지 못했습니다. 메시지와 --verbose 사용 시 표시되는 스택이 전부입니다. |
## 종료 코드 {#exit-codes}

오류 코드는 *무엇이* 실패했는지를 식별하고, 종료 상태는 실패 여부만 나타냅니다. 셸은 종료 상태에 따라 동작하고 프로그램은 오류 코드에 따라 동작할 수 있도록 의도적으로 분리되어 있습니다.

- `0`: 성공.
- 단일 대상 `on`/`in` 실행을 포함하여 작업이 해당 실패를 노출할 때, 자식 명령의 유효한 0이 아닌 종료 상태는 그대로 보존됩니다.
- 타입이 지정된 Ops 오류는 `2`–`9`에 매핑되고, 파일 시스템 오류는 `10`–`13`에 매핑됩니다.
- `130` / `143`: 정리 후 `SIGINT` / `SIGTERM`에 의한 취소.
- `1`: 그 외 분류되지 않은 실패.

[전체 매핑](cli-reference.md#exit-codes)을 참조하세요. 오류 식별자와 프로세스 종료 코드는 별개의 계약입니다. 예를 들어 `KUBERNETES_ERROR` 자체는 숫자 상태가 아닙니다.

## 코드 추가하기 {#adding-a-code}

코드는 하나의 약속이므로 목록은 고정되어 검증됩니다. 코드가 하나라도 제거되거나, 두 코드가 같은 개념을 설명하거나, 소스 코드가 카탈로그에 설명되지 않은 코드를 발생시키면 `error-codes.test.ts`가 실패합니다. 호출자에게 보이는 코드는 호출자가 일치 검사에 사용할 수 있는 코드입니다.
