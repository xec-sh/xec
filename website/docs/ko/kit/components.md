---
title: "컴포넌트"
description: "로그 출력, 노트, 박스, 스피너, 진행률 표시줄 및 태스크 러너"
slug: "/ko/docs/kit/components"
locale: "ko"
canonicalId: "kit/components"
canonicalSha256: "705830610748e213"
---

# 컴포넌트 {#components}

출력 컴포넌트는 프롬프트의 미적 요소를 공유합니다. 즉, 왼쪽의 가이드 바, 테마가 적용된 기호, 그리고 ASCII 폴백이 포함된 유니코드를 사용합니다.

## log {#log}

수준별 한 줄 출력입니다.

```typescript
import { log } from '@xec-sh/kit';

log.info('Processing...');
log.success('Complete');
log.warn('Caution');
log.error('Failed');
log.step('Step 1');
log.message('Plain line');
```

각 수준은 테마(`info`, `success`, `warning`, `error` 역할)에서 해당 기호를 가져와 그립니다.

## intro / outro / cancel {#intro--outro--cancel}

프롬프트 흐름을 열고 닫습니다.

```typescript
import { intro, outro, cancel } from '@xec-sh/kit';

intro('create-app');       // title at the top of the flow
// ... prompts ...
outro('Done');             // closing line
// or, on cancellation:
cancel('Operation cancelled.');
```

## note / box {#note--box}

테두리가 있는 메시지 블록입니다. 둘 다 `(message, title?, opts?)`를 인수로 받습니다.

```typescript
import { note, box } from '@xec-sh/kit';

note('Remember to commit', 'Reminder');   // rounded, fits content
box('Boxed content', 'Title');            // full-width box
```

## spinner {#spinner}

```typescript
import { spinner } from '@xec-sh/kit';

const s = spinner();
s.start('Loading...');
// ... work ...
s.stop('Done');
```

결과 객체는 `start(msg)`, `stop(msg)`, `error(msg)`, `cancel(msg)`, 실행 중 텍스트를 업데이트하는 `message(msg)`, `clear()`, 그리고 `isCancelled`를 제공합니다.

옵션은 다음과 같습니다.

```typescript
import { spinner } from '@xec-sh/kit';

const controller = new AbortController();
spinner({
  signal: controller.signal,
  enabled: !process.argv.includes('--json'),
  output: process.stderr,
  style: 'circle',        // braille (default) | circle | dots | line | arrow | binary | moon
  indicator: 'timer',     // 'dots' (default) animates dots; 'timer' shows elapsed time
  cancelMessage: 'Stopped',
  errorMessage: 'Failed',
  onCancel: () => controller.abort(),
});
```

`enabled: false`는 인디케이터 메서드를 유지하면서 렌더링, 타이머, 입력 및 프로세스 리스너를 비활성화합니다. 조용한 모드(`--quiet`) 및 머신 출력 명령에 사용하십시오.

사용자 정의 애니메이션은 `frames: string[]`와 `delay: number`를 직접 전달합니다. 파이프 및 CI 출력은 주기적인 하트비트(heartbeat)와 함께 추가 전용(append-only) 진행률을 사용합니다. `accessible: true` 역시 터미널에 대해 일반 추가 전용 텍스트를 선택합니다. 인디케이터를 소유 작업에 연결하려면 `input`, `output` 및 `signal`을 전달하십시오. `stop`은 성공을, `error`는 실패를, `cancel`은 취소를 보고합니다. 각 완료 동작은 터미널을 복원하고 리스너를 제거합니다.

## progress {#progress}

스피너의 수명 주기에 `advance`가 추가된 진행률 표시줄입니다.

```typescript
import { progress } from '@xec-sh/kit';

const bar = progress({ max: 100, size: 40, style: 'heavy' });  // light | heavy | block
bar.start('Downloading');
bar.advance(30);                  // +30 of max
bar.advance(20, 'Still going');   // step and new message
bar.stop('Downloaded');
```

## tasks {#tasks}

각각 자체 스피너 뒤에서 실행되는 함수 목록을 실행합니다.

```typescript
import { tasks } from '@xec-sh/kit';

await tasks([
  {
    title: 'Installing dependencies',
    task: async (message) => {
      // message('...') updates the spinner line
      await $`pnpm install --frozen-lockfile`.quiet();
      return 'Installed';          // becomes the completion message
    },
  },
  {
    title: 'Optional verification',
    enabled: false,
    task: async () => { await $`pnpm typecheck`.quiet(); },
  },
]);
```

## taskLog {#tasklog}

제목 아래에 표시되는 실시간 로그 블록으로, 태스크가 완료되면 축소됩니다. 실행 중에는 출력이 표시되고 완료되면 요약만 유지됩니다.

```typescript
import { taskLog } from '@xec-sh/kit';

const t = taskLog({ title: 'Running tests', limit: 10 });  // show last 10 lines
t.message('test one passed');
t.message('test two passed');
t.success('Tests passed');       // collapses the log; pass { showLog: true } to keep it
// t.error('Tests failed');      // failure keeps the log visible by default
```

CI, 파이프 또는 접근성 모드에서는 각 메시지가 즉시 출력되며 완료 시 결과가 한 번 추가됩니다. `limit`는 실시간 터미널 뷰포트의 크기를 제한합니다. `retainLog`는 최종 터미널 보고서를 위해 이전 뷰포트 줄을 유지합니다.

```typescript
import { taskLog } from '@xec-sh/kit';

const task = taskLog({ title: 'Build', output: process.stderr });
const compile = task.group('TypeScript');
compile.message('Compil', { raw: true });
compile.message('ed 12 modules\n', { raw: true });
compile.success('Types checked');
task.success('Build complete');
```

원시 조각(fragment)은 해당 그룹 내에서 결합됩니다. 제목과 데이터의 터미널 제어 명령어는 제거되는 반면 표시 스타일은 유지됩니다. 접근성 출력에서는 스타일링도 함께 제거됩니다.

## stream {#stream}

비동기 이터러블(async iterable)을 프롬프트 스타일 출력으로 터미널에 기록합니다. 프로세스 출력을 kit의 화면 스타일로 파이핑할 때 유용합니다.

```typescript
import { stream } from '@xec-sh/kit';

async function* lines() {
  yield 'Build started\n';
  yield 'Build finished\n';
}

await stream.info(lines(), { output: process.stderr, withGuide: false, spacing: 0 });
```

`stream.message`, `info`, `success`, `step`, `warn`/`warning` 및 `error`는 `log`와 동일한 출력, 가이드, 간격 및 접근성 옵션을 허용합니다. 각 청크는 텍스트이므로 새 줄이 필요한 곳에 줄바꿈 문자를 포함하십시오. 출력은 청크 간에 분할된 유니코드 자소(grapheme)와 스타일링을 보존하면서 대상 너비에 맞춰 줄바꿈됩니다.

반환된 프로미스는 대상 쓰기를 기다리며 소스 또는 대상 오류 시 거부(reject)됩니다. 조기 종료 시 소스 이터레이터를 닫습니다. 취소는 입력 청크 사이에 확인되므로, I/O에서 대기할 수 있는 프로듀서에는 동일한 `AbortSignal`을 전달하십시오. 제어 문자열 페이로드는 제한된 메모리를 사용하여 점진적으로 폐기됩니다.

## 참고 항목 {#see-also}

- [프롬프트](./prompts.md)
- [테이블](./table.md)
- [색상 및 테마](./theming.md)
