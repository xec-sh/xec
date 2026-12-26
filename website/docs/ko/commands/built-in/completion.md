---
title: "completion (자동 완성)"
description: "셸 자동 완성 스크립트를 출력합니다"
slug: "/ko/docs/commands/built-in/completion"
locale: "ko"
canonicalId: "commands/built-in/completion"
canonicalSha256: "3bd9c5f158d005d8"
---

# completion {#completion}

프로젝트에서만 알고 있는 이름까지 포함하는 탭 자동 완성 기능입니다.

## 개요 {#synopsis}

```bash
xec completion <bash|zsh|fish>
```

## 설명 {#description}

정적인 하위 명령어 목록은 자동 완성의 쉬운 절반이자 덜 유용한 부분입니다. 12개 남짓한 이름은 누구나 일주일이면 외울 수 있습니다. 운영자가 실제로 기억하기 어려운 것은 설정 파일에 들어 있고 수정할 때마다 달라지며 어떤 생성 스크립트에도 미리 담아 둘 수 없는 `xec on hosts.<tab>`의 호스트 이름입니다.

따라서 출력되는 스크립트는 가볍게 유지되며, 탭을 누를 때마다 `xec completion --complete`에 후보를 요청합니다. 이로 인해 자동 완성당 프로세스 하나를 실행하는 비용이 발생하지만, 설치 시점에 목록을 고정하면 호스트를 하나 추가하자마자 구식이 되어 버리므로 모든 최신 CLI가 이 방식을 선택하고 있습니다.

## 설치 {#installation}

```bash
# bash
xec completion bash >> ~/.bashrc

# zsh — anywhere on $fpath
xec completion zsh > ~/.zfunc/_xec

# fish
xec completion fish > ~/.config/fish/completions/xec.fish
```

## 자동 완성 대상 {#what-it-completes}

| 입력 후 | 후보 |
|---|---|
| `xec ` | 명령어 이름 |
| `xec on `, `in`, `copy`, `logs`, `watch`, `forward` | 설정된 대상 및 `local` |
| `xec run ` | 설정된 작업 |

```console
$ xec on <tab>
containers.api   hosts.db-master   hosts.web-1   local

$ xec run <tab>
deploy   migrate
```

프로젝트 외부이거나 설정을 파싱할 수 없는 경우, 자동 완성은 오류를 보고하는 대신 아무것도 제안하지 않습니다. 탭을 눌렀을 때 명령줄에 스택 트레이스가 출력되는 것보다 아무 일도 일어나지 않는 편이 낫기 때문입니다.

## 관련 명령어 {#related-commands}

- [config](config.md) - 자동 완성되는 대상과 작업 이름이 정의되는 위치
