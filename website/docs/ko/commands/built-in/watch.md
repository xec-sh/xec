---
title: "watch"
description: "지정한 디렉터리를 감시하고 명령어, 태스크 또는 스크립트를 실행합니다"
slug: "/ko/docs/commands/built-in/watch"
locale: "ko"
canonicalId: "commands/built-in/watch"
canonicalSha256: "6b3ef19a55d62c93"
---

# watch {#watch}

로컬, SSH, Docker 또는 Kubernetes 대상의 파일을 감시하고 변경이 감지되면 작업을 실행합니다. 생성된 파일과 의존성이 감시 대상과 무관한 경우 전체 체크아웃 대신 작은 소스 디렉터리를 사용하십시오.

## 개요 {#synopsis}

```bash
xec watch <target> [paths...] [options]
```

## 인수 {#arguments}

- `<target>`: `local`, `hosts.name`, `containers.name` 또는 `pods.name`.
- `[paths...]`: 감시할 디렉터리; 기본값은 현재 디렉터리입니다.

## 옵션 {#options}

| 옵션 | 설명 |
| --- | --- |
| `--command <command>` | 선택한 대상에서 셸 명령어를 실행합니다. |
| `--task <task>` | 설정된 Xec 태스크를 실행합니다. |
| `--script <script>` | Xec를 통해 JavaScript 또는 TypeScript 스크립트를 실행합니다. |
| `--pattern <pattern>` | 기본 이름(basename) 패턴을 포함합니다. 여러 번 지정할 수 있습니다. |
| `--exclude <pattern>` | 경로를 제외합니다. 동작 방식은 아래의 대상별 설명을 따릅니다. |
| `-d, --debounce <ms>` | 연속된 변경 후 작업 실행을 지연합니다. 기본값은 `300`입니다. |
| `--initial` | 감시기가 준비된 후 한 번 실행합니다. |
| `--poll` | **로컬(local)** 대상에 대해 파일 시스템 폴링을 사용합니다. |
| `--interval <ms>` | 로컬 폴링 간격 또는 원격 폴백 간격; 기본값은 `1000`입니다. |
| `-p, --profile <profile>` | 설정 프로필을 선택합니다. |
| `-i, --interactive` | 대상, 경로 및 작업을 대화형으로 입력받습니다. |
| `-c, --config <path>` | 설정 파일을 선택합니다. |
| `--dry-run` | 선택한 대상, 경로 및 작업을 시작하지 않고 출력합니다. |
| `--quiet`, `--verbose` | 진단 출력을 제어합니다. |

`--command`, `--task` 또는 `--script` 중 하나의 작업을 지정하십시오.

## 예제 {#examples}

```bash
xec watch local src --pattern '*.ts' --command 'pnpm test'
xec watch local src --script ./scripts/build.ts --initial
xec watch local src styles --pattern '*.ts' --pattern '*.css' --task build
xec watch local src --poll --interval 1000 --command 'pnpm build'
xec watch hosts.dev /app/src --command 'systemctl reload myapp'
xec watch containers.app /src --pattern '*.js' --command 'npm run build'
xec watch pods.frontend /app --exclude node_modules --task reload
xec watch local --interactive
```

## 패턴 문법 {#pattern-syntax}

`--pattern`은 전체 상대 경로가 아니라 **기본 이름(basename)**과 일치합니다. 예를 들어 `*.ts` 또는 `config?.json`과 같은 단순 `*` 및 `?` 패턴을 사용하십시오. 여러 파일 형식을 지정하려면 옵션을 반복하십시오. 중괄호 확장(brace expansion) 및 재귀 경로 글로브는 지원되는 매처 계약이 아닙니다.

현재 소스에서는 파일 패턴에 포함된 문장 부호 중 `*`와 `?`를 제외한 모든 기호를 문자 그대로 비교합니다. 예를 들어 `*.ts`는 `report.ts`와 일치하지만 `reports`와는 일치하지 않습니다.

`src/**/*.ts`와 같은 로컬 위치 인수는 `src` 감시 루트를 선택하고 마지막 기본 이름 세그먼트를 재귀적으로 일치시킵니다. 명시적인 루트와 `--pattern '*.ts'`를 사용하는 것이 좋으며, 이렇게 하면 스캔 범위도 명확해집니다.

## 제외 패턴 {#exclude-patterns}

로컬 감시에서 제외 항목은 리터럴 경로 조각(fragment)입니다. `node_modules`, `.git`, `dist` 또는 `.test.`를 사용하십시오. `**/*.test.*`는 로컬 제외 글로브가 아닙니다.

```bash
xec watch local src --exclude .test. --exclude generated --task build
```

원격 대상에서는 제외 항목이 `inotifywait --exclude`로 전달되며, 해당 매처는 정규 표현식입니다. `stat` 기반 원격 폴백은 파일별 제외 이벤트를 제공하지 않습니다.

## 작업 유형 {#action-types}

명령어는 선택한 대상에서 실행됩니다. 스크립트는 컨텍스트에 선택한 대상과 실행 엔진이 포함된 Xec의 스크립트 로더를 사용합니다. 태스크는 프로젝트에 설정된 태스크 정의를 사용합니다. 작업이 실패하면 보고된 후 감시가 계속됩니다.

## 디바운싱 {#debouncing}

유휴 간격(quiet interval) 내의 변경 사항은 하나의 예약된 작업으로 결합됩니다. 간격을 더 길게 설정하면 여러 파일을 저장하는 동안 수행되는 작업 횟수를 줄일 수 있습니다.

```bash
xec watch local src --task build --debounce 1000
```

디바운싱은 빌드 스케줄러가 아닙니다. 이전 작업이 아직 실행 중인 동안에도 이후의 변경으로 인해 새 작업이 시작될 수 있습니다. 빌드를 직렬화하거나 조율해야 하는 워크플로는 [Ops workflow API](../../ops/workflow.md)를 통해 해당 정책을 직접 관리해야 합니다.

## 폴링 vs 네이티브 감시기 {#polling-vs-native-watchers}

네이티브 로컬 감시는 Node의 `fs.watch`를 사용하며 운영 체제 알림에 의존합니다. 이러한 알림을 신뢰할 수 없는 파일 시스템에서는 `--poll`을 선택하십시오. 폴링은 지정된 간격마다 선택한 루트를 스캔하여 파일 ID, 크기 및 수정 메타데이터를 관찰하며, 작성자가 수정 시간을 보존하는 경우에도 원자적 교체(atomic replacement)를 감지할 수 있습니다.

폴링은 선택한 파일 수에 비례하는 파일 시스템 작업을 수행합니다. 두 스캔 사이에 생성되었다가 완전히 제거된 변경 사항은 감지하지 못합니다. 두 모드 모두 영속적인 이벤트 저널이 아닙니다.

## 원격 감시 구현 {#remote-watching-implementation}

SSH, Docker 및 Kubernetes 대상은 대상의 명령어 실행을 통해 `inotifywait`를 실행합니다. 해당 도구를 사용할 수 없는 경우 원격 셸은 최대 파일 수정 시간을 비교하는 방식으로 폴백합니다. `--interval`은 정수 초 단위로 반올림되며 최소값은 1초입니다. GNU 및 BSD `stat`이 지원됩니다.

이 폴백은 파일 추가 및 삭제의 무손실 시퀀스가 아니라 디렉터리 수준의 변경을 보고합니다. 최대 수정 시간을 변경하지 않는 변경 사항은 감지되지 않을 수 있습니다. `--poll`은 로컬 FileWatcher 백엔드를 선택하며 다른 원격 전송 방식을 강제하지 않습니다. 원격 감시 프로세스나 연결이 실패할 때 자동 재연결은 보장되지 않습니다.

## 오류 처리 {#error-handling}

로컬 감시기는 모든 루트가 허용된 후에만 준비 상태가 됩니다. 누락되었거나 읽을 수 없는 루트가 있으면 준비 메시지나 초기 작업 실행 전에 실패합니다. 이후의 감시기 오류나 예기치 않은 종료는 포그라운드 명령을 실패 처리하고 감시 리소스를 해제합니다. 작업 실패는 이와 별개로 처리되며, 오류가 로깅되는 동안 감시기는 계속 관찰을 수행합니다.

## 시그널 처리 {#signal-handling}

첫 번째 `SIGINT` 또는 `SIGTERM`은 명령을 취소하고 소유한 작업과 감시기 정리가 완료될 때까지 대기합니다. Xec는 경과된 정리 시간을 보고합니다. 두 번째 종료 시그널은 명시적으로 강제 종료를 수행하며, 이 경우 정리가 불완전한 상태로 남을 수 있습니다. `SIGUSR1` 설정 다시 로드 핸들러는 존재하지 않습니다.

## 종료 코드 {#exit-codes}

종료 상태는 `SIGINT` 이후 `130`, `SIGTERM` 이후 `143`입니다. 성공적인 드라이 런은 `0`을 반환합니다. 감시기 설정 또는 런타임 오류는 경로 누락에 대한 `10` 및 권한 거부에 대한 `11`을 포함하여 공유 [CLI 종료 코드](../cli-reference.md#exit-codes)를 사용합니다.

## 설정 {#configuration}

명령어 기본값은 `.xec/config.yaml`의 `commands.watch` 아래에 지정합니다.

```yaml
commands:
  watch:
    debounce: 300
    poll: false
    interval: 1000
    initial: false
```

## 프로그래밍 방식 감시 {#programmatic-watching}

공유 감시기는 `@xec-sh/loader/watch`에서 사용할 수 있습니다. 기본값은 CLI와 다르며, `200`ms 디바운스, 스크립트 확장자 전용, 그리고 `node_modules`, `.git`, `dist`, `coverage`, `.turbo` 제외가 적용됩니다. 모든 파일 형식을 관찰하려면 `extensions: []`로 설정하십시오. `ignore`에는 리터럴 경로 조각이 포함됩니다.

현재 소스에서는 네이티브 감시기와 폴링 감시기 모두 선택한 각 루트를 기준으로 한 상대 경로에서 이 조각들을 찾습니다. 예를 들어 감시 루트로 `dist/src`를 명시하면 기본 필터를 사용해도 `dist/src/index.ts`는 감시 대상에 포함되고 `dist/src/dist/generated.ts`는 여전히 제외됩니다.

```typescript
import { FileWatcher } from '@xec-sh/loader/watch';

const watcher = new FileWatcher(['src', 'styles'], {
  poll: true, pollInterval: 1000, extensions: [],
});
watcher.on('change', event => console.log(event.type, event.relativePath));
watcher.on('error', error => { console.error(error); process.exitCode = 1; });
watcher.once('ready', () => console.log('All roots are watched'));
watcher.start();
// The owner later calls watcher.close().
```

`start()` 전에 리스너를 연결하십시오. `ready`는 선택한 모든 루트가 감시 중임을 의미하며, `error`는 감시기를 닫고 `close`는 해당 수명 주기 경계를 보고합니다. 이벤트에는 절대 `path`와 감시 루트를 기준으로 한 `relativePath`가 포함됩니다. `persistent`의 기본값은 `true`이며, 프로세스를 계속 실행 상태로 유지하지 않아야 하는 백그라운드 감시기에만 `false`를 사용하십시오. `close()`는 멱등적(idempotent)입니다. 이미 시작된 감시기를 다시 시작해도 중복 구독이 생성되지 않으며, 닫힌 감시기는 다시 시작할 수 없습니다.

초기 빌드는 호출자가 직접 수행해야 합니다. 감시기는 초기 파일 변경을 인위적으로 생성하거나 비동기 이벤트 핸들러를 직렬화하지 않습니다.

## 관련 명령어 {#related-commands}

- [run](run.md): 스크립트 및 태스크를 실행합니다.
- [on](on.md): SSH 호스트에서 명령어를 실행합니다.
- [in](in.md): 컨테이너 또는 파드에서 명령어를 실행합니다.
- [logs](logs.md): 대상 로그를 검사합니다.
