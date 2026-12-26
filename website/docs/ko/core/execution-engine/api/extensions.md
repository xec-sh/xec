---
title: "Xec 확장하기"
description: "플러그인 시스템 없이 엔진을 합성하고 확장하는 방법"
slug: "/ko/docs/core/execution-engine/api/extensions"
locale: "ko"
canonicalId: "core/execution-engine/api/extensions"
canonicalSha256: "c6816b4bd65e1f94"
---

# Xec 확장하기 {#extending-xec}

Xec에는 플러그인 시스템이 없으며, 이는 의도된 설계입니다. `$`는 함수이고 `$.with()`는
또 다른 `$`를 반환하므로, TypeScript에서 함수와 객체를 합성하는 기존 방식이 곧 Xec를
확장하는 방식입니다. 아무것도 등록할 필요가 없으며, 플러그인 계약 변경으로 인해 구축한
내용이 깨질 일도 없습니다.

이 페이지에서는 존재하는 네 가지 확장 지점인 설정된 엔진, 래퍼, 이벤트 및 프로세스
전역 설정을 다룹니다.

## 설정된 엔진 {#configured-engines}

`$.with(config)`는 사용자의 설정을 담은 새 엔진을 반환합니다. 원본은 변경되지 않으므로
프리셋은 내보내고 공유할 수 있는 하나의 값에 불과합니다.

```typescript
import { $ } from '@xec-sh/core';

export const production = $.with({
  cwd: '/srv/app',
  env: { NODE_ENV: 'production' },
  timeout: 60_000,
});

await production`pnpm build`;
```

`.with()`의 결과에도 `.with()`가 있으므로 프리셋을 합성할 수 있습니다:

```typescript
import { $ } from '@xec-sh/core';

const production = $.cd('/srv/app').env({ NODE_ENV: 'production' });
const patient = production.with({ timeout: 300_000 });
await patient`pnpm build`;
```

동일한 호출로 대상을 선택할 수 있으며, 이를 통해 프리셋이 환경별로 특화됩니다:

```typescript
export const web1 = $.ssh('deploy@web-1').with({ defaultCwd: '/srv/app' });
```

## 래퍼 {#wrappers}

설정이 아니라 동작을 추가하려면 `$`를 감싸세요. `$`는 일반 함수이므로 래퍼 역시
일반 함수입니다.

```typescript
import { $ } from '@xec-sh/core';

/** Run a command, and log how long it took. */
export async function timed(strings: TemplateStringsArray, ...values: unknown[]) {
  const started = performance.now();
  const result = await $(strings, ...values);
  console.log(`${result.command} took ${Math.round(performance.now() - started)}ms`);
  return result;
}

await timed`npm run build`;
```

명령어 단위가 아닌 작업(배포 단계, 상태 점검, 릴리스 등)에는 엔진을 인자로 받는
일반 비동기 함수를 작성하세요. 그러면 전달받은 환경이 무엇인지 알지 못해도 모든
환경에서 동작합니다:

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type CommandTarget = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;

export async function restart(target: CommandTarget, service: string) {
  await target`systemctl restart ${service}`;
  return target`systemctl is-active ${service}`.text();
}

await restart($.ssh({ host: 'web-1', username: 'deploy' }), 'api');
```

엔진을 받아 결과를 반환하는 이 시그니처가 전체 확장 모델입니다. 이것이 한 환경용으로
작성한 단계가 다른 환경에서도 변경 없이 실행되는 이유입니다.

## 이벤트 {#events}

엔진은 명령어, 연결, 전송 및 캐싱에 대한 이벤트를 발생시킵니다. 로깅, 메트릭 및
감사 추적에 이를 활용하세요.

```typescript
import { $ } from '@xec-sh/core';

$.on('command:start', event => {
  console.log(`→ ${event.command}`);
});

$.on('command:complete', event => {
  console.log(`✓ ${event.command} (${event.duration}ms)`);
});

$.on('command:error', event => {
  console.error(`✗ ${event.command}: ${event.error}`);
});
```

민감한 값은 이벤트가 발생하기 전에 마스킹되므로, 로그에 기록하는 리스너가 명령어에
포함된 비밀번호를 유출할 수 없습니다.

### 이벤트 이름 {#event-names}

| 그룹 | 이벤트 |
|---|---|
| 명령어 | `command:start`, `command:complete`, `command:error`, `command:retry` |
| SSH | `ssh:connect`, `ssh:disconnect`, `ssh:execute`, `ssh:reconnect`, `ssh:key-validated`, `ssh:pool-metrics`, `ssh:pool-cleanup`, `ssh:tunnel-created`, `ssh:tunnel-closed` |
| Docker | `docker:run`, `docker:exec` |
| 파일 | `file:read`, `file:write`, `file:delete`, `transfer:start`, `transfer:complete`, `transfer:error` |
| 연결 | `connection:open`, `connection:close` |
| 캐시 | `cache:hit`, `cache:miss`, `cache:set`, `cache:evict` |
| 재시도 | `retry:attempt`, `retry:success`, `retry:failed` |
| 임시 파일 | `temp:create`, `temp:cleanup` |

### 패턴과 필터 {#patterns-and-filters}

`onFiltered`는 `*` 와일드카드와 리스너 실행 여부를 결정하는 선택적 조건자(predicate)를
허용합니다.

```typescript
import { $ } from '@xec-sh/core';

$.onFiltered('ssh:*', event => console.log(event.adapter, event.timestamp));
$.onFiltered('command:complete', event => console.log(event.command, event.duration), event => event.duration > 1000);
```

리스너는 이벤트별로 강력하게 타입이 지정되므로 `command:complete`의 `event.duration`과
`ssh:connect`의 `event.host` 모두 컴파일 타임에 검사됩니다.

## 프로세스 전역 설정 {#process-wide-configuration}

`configure()`는 기본 `$`의 기본값을 설정합니다. 시작 시 한 번만 호출하세요.

```typescript
import { configure } from '@xec-sh/core';

configure({
  defaultTimeout: 30_000,
  throwOnNonZeroExit: true,
});
```

가능하면 `$.with()`를 우선 사용하세요. `configure()`는 전역 상태를 변경하므로
프로그램 자체의 진입점에는 적합하지만 라이브러리에는 적합하지 않습니다.

프로그램 전체가 아닌 일부 영역의 설정만 변경하려면 `within()`을 사용하세요.
`within()`은 동시 실행 태스크 간에도 변경 사항을 자체 스코프로 제한합니다:

```typescript
import { within, $ } from '@xec-sh/core';

await within(async () => {
  $.defaults({ env: { DEBUG: '1' } });
  await $`npm test`;      // sees DEBUG
});

await $`npm test`;        // does not
```

## 커스텀 어댑터 {#custom-adapters}

`$.registerAdapter(name, adapter)`가 존재하지만 `BaseAdapter`는 공개 API의 일부가
아니므로, 현재 이 패키지 외부에서는 어댑터를 작성할 수 없습니다. Xec가 지원하지 않는
환경에 연결해야 하는 경우 이를 우회하지 말고 이슈를 열어 주세요. 새로운 환경은 핵심
계약의 변경 사항이므로 그에 맞게 검토되어야 합니다.

현재 Xec에 어댑터가 없는 도구를 실행하려면 [래퍼](#wrappers)에서 설명한 대로 엔진을
받는 함수로 해당 도구의 CLI를 감싸세요. 이렇게 하면 환경이 네이티브인 것처럼 가장하지
않고도 호출 지점을 일관되게 유지할 수 있습니다.
