---
sidebar_label: "개요"
title: "범용 실행 엔진"
description: "Xec 범용 명령 실행 엔진의 아키텍처와 원리"
slug: "/ko/docs/core/execution-engine/overview"
locale: "ko"
canonicalId: "core/execution-engine/overview"
canonicalSha256: "838ffb2270b8891d"
---

# 범용 실행 엔진 {#universal-execution-engine}

실행 엔진(`ExecutionEngine`)은 다양한 환경 전반에서 통합된 명령 실행을 제공하는 Xec 시스템의 핵심입니다. 로컬 프로세스, SSH 연결, Docker 컨테이너 및 Kubernetes 파드를 다루기 위한 범용 API를 제공합니다.

## 핵심 개념 {#core-concepts}

### 범용 실행 {#universal-execution}

엔진은 환경별 세부 사항을 추상화하여 동일한 코드가 다양한 대상 시스템에서 작동할 수 있도록 합니다:

```typescript
import { $ } from '@xec-sh/core';

// Local execution
await $`ls -la`;

// SSH execution — string shorthand or options object
const remote = $.ssh('user@server.com');           // [user@]host[:port]
// const remote = $.ssh({ host: 'server.com', username: 'user' });
await remote`ls -la`;

// Docker execution
const container = $.docker({ container: 'my-app' });
await container`ls -la`;

// Kubernetes execution — string shorthand or options object
const pod = $.k8s('my-pod');                       // [namespace/]pod[:container]
// const pod = $.k8s({ pod: 'my-pod', namespace: 'default' });
await pod`ls -la`;

// The pod object API: $.k8s().pod(name) returns a K8sPod whose
// commands run via .exec (the pod object itself is not callable)
await $.k8s().pod('my-pod').exec`ls -la`;
```

### 엔진 아키텍처 {#engine-architecture}

엔진은 템플릿 리터럴을 파싱하고 명령을 빌드 및 이스케이프한 다음, 대상 환경의 어댑터로 라우팅합니다:

```mermaid
flowchart TD
    Engine["ExecutionEngine<br/>template literal API · escaping ·<br/>configuration · events"]

    subgraph Adapters["Adapters"]
        Local["Local"]
        SSH["SSH"]
        Docker["Docker"]
        K8s["Kubernetes"]
    end

    Engine --> Local
    Engine --> SSH
    Engine --> Docker
    Engine --> K8s
```

## 명령 생명주기 {#command-lifecycle}

### 1. 명령 빌드 {#1-command-building}

명령은 자동 이스케이프가 적용된 템플릿 리터럴을 통해 빌드됩니다:

```typescript
const file = "file with spaces.txt";
const dangerous = "'; rm -rf /";

// Safe escaping — each value becomes one POSIX-quoted argument
await $`cat ${file}`;        // cat 'file with spaces.txt'
await $`echo ${dangerous}`;  // echo ''\''; rm -rf /'
```

### 2. 컨텍스트 구성 {#2-context-configuration}

명령에 실행 컨텍스트가 추가됩니다:

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  defaultTimeout: 30_000,
  defaultCwd: '/app',
  defaultEnv: { NODE_ENV: 'production' },
}));
await run`pnpm build`.cwd('/projects/app').env({ DEBUG: 'true' }).timeout(60_000);
```

### 3. 어댑터 선택 {#3-adapter-selection}

엔진은 적절한 어댑터를 자동으로 선택합니다:

```typescript
// Explicit selection via method
const ssh = $.ssh({ host: 'server', username: 'deploy' });

// Automatic selection via options — adapterOptions.type must match adapter
await $.execute({
  command: 'ls',
  adapter: 'docker',
  adapterOptions: { type: 'docker', container: 'app' }
});
```

### 4. 실행 및 결과 처리 {#4-execution-and-result-processing}

```typescript
const result = await $`ls -la`;

// Result contains:
result.stdout;      // Standard output
result.stderr;      // Error output
result.exitCode;    // Exit code
result.ok;          // true when exitCode === 0
result.duration;    // Execution time (ms)
result.startedAt;   // Start time
result.finishedAt;  // Finish time
```

## ProcessPromise API {#processpromise-api}

`ProcessPromise`는 실행 제어를 위한 추가 메서드를 갖춘 확장된 Promise입니다:

### 스트림 관리 {#stream-management}

```typescript
// Output redirection
await $`ls -la`
  .stdout(process.stdout)
  .stderr(process.stderr);

// Interactive mode
await $`npm init`.interactive();

// Quiet mode (no output)
await $`npm install`.quiet();
```

### 오류 처리 {#error-handling}

```typescript
// Don't throw on error
const result = await $`may-fail`.nothrow();
if (result.exitCode !== 0) {
  console.log('Command failed:', result.stderr);
}

// Retry on failure (engine-level: $.retry() returns a derived engine)
await $.retry({
  maxRetries: 3,
  initialDelay: 1000
})`flaky-command`;
```

### 실행 제어 {#execution-control}

```typescript
// Timeout
await $`long-running`.timeout(5000);

// Cancellation via AbortSignal
const controller = new AbortController();
const promise = $`sleep 100`.signal(controller.signal);
setTimeout(() => controller.abort(), 1000);

// Force termination
const proc = $`server`;
setTimeout(() => proc.kill(), 5000);
```

### 결과 변환 {#result-transformation}

```typescript
// Get trimmed text
const text = await $`cat file.txt`.text();

// Parse JSON
const data = await $`cat config.json`.json();

// Array of lines
const lines = await $`ls`.lines();

// Buffer
const buffer = await $`cat binary.dat`.buffer();
```

## 파이핑 {#piping}

엔진은 Unix 스타일 파이프를 지원합니다:

```typescript
import { $ } from '@xec-sh/core';

await $`cat file.txt`.pipe($`grep pattern`).pipe($`wc -l`);
await $`ls -la`.pipe((line: string) => {
  if (line.includes('.txt')) console.log(line);
});
```

## 병렬 실행 {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const commands = ['pnpm test:unit', 'pnpm test:integration', 'pnpm test:e2e'];
const outcomes = await $.batch(commands, {
  concurrency: 2,
  onProgress: (completed, total) => console.log(`${completed}/${total}`),
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Test batch failed');
```

## 이벤트 및 모니터링 {#events-and-monitoring}

엔진은 모니터링을 위한 이벤트 시스템을 제공합니다:

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine();

$.on('command:start', ({ command, cwd }) => {
  console.log(`Starting: ${command} in ${cwd}`);
});

$.on('command:complete', ({ command, exitCode, duration }) => {
  console.log(`Completed: ${command} (${exitCode}) in ${duration}ms`);
});

$.on('command:error', ({ command, error }) => {
  console.error(`Failed: ${command}`, error);
});
```

## 결과 캐싱 {#result-caching}

```typescript
// Cache command results
const data = await $`expensive-operation`.cache({
  ttl: 60000,  // 1 minute
  key: 'operation-result'
});

// Subsequent calls return cached result
const cached = await $`expensive-operation`.cache({
  key: 'operation-result'
});
```

## 컨텍스트 실행 {#contextual-execution}

```typescript
// Create context with settings
const context = $.with({
  cwd: '/app',
  env: { NODE_ENV: 'production' },
  timeout: 30000
});

// All commands in context inherit settings
await context`npm install`;
await context`npm build`;
await context`npm test`;

// Nested contexts — within() is a standalone import, not a $ method
import { within } from '@xec-sh/core';

await within(async () => {
  // $.defaults() inside a within() scope writes to the scope instead of
  // the process-wide engine, so this cwd change doesn't leak outside the
  // callback. $.cd('/project') would not do this — it returns a new
  // engine rather than mutating $, so a bare $.cd(...) statement with a
  // discarded return value has no effect.
  $.defaults({ cwd: '/project' });
  await $`npm install`;
  await $`npm test`;
});
```

## 명령 템플릿 {#command-templates}

```typescript
// Create a template
const gitClone = $.template('git clone {{repo}} {{dir}}', {
  defaults: { dir: '.' },
  validate: (params) => {
    if (!params.repo?.startsWith('http')) {
      throw new Error('Invalid repo URL');
    }
  }
});

// Use the template
await gitClone.execute($, {
  repo: 'https://github.com/user/repo.git',
  dir: '/projects/repo'
});
```

## 유틸리티 및 헬퍼 {#utilities-and-helpers}

### 임시 파일 {#temporary-files}

`$.withTempDir`는 새로운 비공개 디렉터리(POSIX에서 모드 `0700`)를 생성하고 콜백이 완료될 때(예외를 던지는 경우 포함) 이를 정리합니다. 상위 디렉터리를 선택하려면 `dir` 옵션을, 디렉터리 이름을 지정하려면 `prefix` 옵션을 사용하세요.

```typescript
import { $ } from '@xec-sh/core';

await $.withTempFile(async path => {
  await $.writeFile(path, 'temporary data');
  console.log(await $`wc -c ${path}`.text());
});

const repository = 'https://github.com/xec-sh/xec.git';
await $.withTempDir(async directory => {
  await $`git clone --depth 1 ${repository} ${directory}`;
});
```

### 헬퍼 함수 {#helper-functions}

패키지에서 내보내는 독립 실행형 헬퍼 함수들입니다:

```typescript
import { echo, glob, sleep, parseDuration } from '@xec-sh/core';

const files = await glob('src/**/*.ts');
echo`Found ${files.length} TypeScript sources`;
await sleep('100ms');
console.log(parseDuration('30s'));
```

### 파일 전송 {#file-transfer}

```typescript
// Between environments: ssh://user@host/path, docker://container:/path
await $.transfer.copy(
  '/local/file.txt',
  'ssh://deploy@server/app/file.txt'
);

// With progress
await $.transfer.sync('/source', 'docker://app:/dest', {
  onProgress: (progress) => {
    console.log(`${progress.transferredBytes}/${progress.totalBytes} bytes`);
  }
});
```

### 대화형 프롬프트 {#interactive-prompts}

대화형 프롬프트는 `@xec-sh/core`의 일부가 아닙니다 — 별도의 TUI/CLI 컴포넌트 패키지인 `@xec-sh/kit`에 있습니다:

```typescript
import { text, confirm, select, password } from '@xec-sh/kit';

const name = await text({ message: 'Enter name:' });
const proceed = await confirm({ message: 'Continue?' });
const option = await select({
  message: 'Choose:',
  options: [{ value: 'dev' }, { value: 'staging' }, { value: 'prod' }],
});
const secret = await password({ message: 'Password:' });
```

## 오류 처리 {#error-handling-1}

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error({ exitCode: error.exitCode, stderr: error.stderr });
}

const result = await $`test -f config.json`.nothrow();
if (!result.ok) console.log('Configuration check failed', result.exitCode);
```

## 런타임 지원 {#runtime-support}

`@xec-sh/core`는 Node.js 20+, Bun 및 Deno에서 동일한 API로 실행됩니다. 로컬 어댑터는 런타임들이 공유하는 `node:child_process` API를 사용하며, 취소, 스트리밍 및 정리 구현을 하나로 유지합니다. 패키지를 가져올(import) 때는 Node 내장 모듈만 불러오며, SSH, Docker 및 Kubernetes 어댑터는 처음 사용할 때 지연 로드됩니다.

```typescript
import { RuntimeDetector } from '@xec-sh/core';

RuntimeDetector.detect(); // 'node' | 'bun' | 'deno'
```

## 성능 및 최적화 {#performance-and-optimizations}

### 연결 풀링 {#connection-pooling}

SSH 및 기타 어댑터는 연결 풀을 자동으로 관리합니다:

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'server.example.com', username: 'deploy' });
for (const file of ['/srv/app/config.json', '/srv/app/package.json']) {
  await remote`test -r ${file}`;
}
```

### 지연 초기화 {#lazy-initialization}

어댑터는 처음 사용할 때만 생성됩니다:

```typescript
// Docker adapter created only here
await $.docker({ container: 'app' })`ls`;
```

### 스트림 처리 {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';

await $`generate-report`.stdout(process.stdout);
```

## 보안 {#security}

### 자동 이스케이프 {#automatic-escaping}

모든 템플릿 리터럴 값은 자동으로 이스케이프되며, 보간된 각 값은 정확히 하나의 셸 인자가 됩니다:

```typescript
const userInput = "'; DROP TABLE users; --";
const sql = `SELECT * FROM data WHERE name = ${userInput}`; // plain JS string
await $`mysql -e ${sql}`;
// Safe: the whole -e argument is one escaped token
```

템플릿 내부에서 보간 값을 직접 따옴표로 감싸지 마세요(`` $`mysql -e "... ${userInput} ..."` ``). Xec은 주변에 따옴표가 없는 위치를 기준으로 각 값을 이스케이프하므로, 그렇게 이스케이프된 값을 직접 쓴 따옴표 안에 끼워 넣으면 이스케이프된 위치와 달라지고, `"`가 포함된 값이 따옴표를 일찍 닫아 셸에 도달할 수 있습니다 — 위와 같이 전체 인자를 하나의 보간 값으로 구성하세요.

### 민감한 데이터 마스킹 {#sensitive-data-masking}

마스킹은 모든 어댑터에서 기본적으로 활성화되어 있습니다. 내장 패턴과 일치하는 비밀번호, 토큰 및 키는 이벤트와 오류 메시지에서 `[REDACTED]`로 대체됩니다. 이는 어댑터별로 구성됩니다:

각 내장 규칙은 마스킹 후 무엇을 남길지 선언하므로, 자격 증명 주변의 구조가 유지됩니다 — 단순한 `[REDACTED]`나 과거처럼 `:`와 `@`까지 삼켜버린 `postgres://user[REDACTED]host` 대신 `PGPASSWORD=[REDACTED]` 및 `postgres://user:[REDACTED]@host/db` 형태가 됩니다. 여기에 직접 전달하는 패턴에는 선언된 형태가 없으므로, 남길 내용은 일치 결과에서 추론됩니다.

이름이 시크릿으로 간주되는지 여부는 대소문자로 결정됩니다. 어디에든 `PASSWORD`, `TOKEN`, `KEY`, `SECRET`, `PWD` 또는 `APIKEY`가 포함된 **대문자** 식별자(`PGPASSWORD`, `APIKEY`, `DB_PASSWORD`, `GOOGLE_API_KEY`)는 마스킹되는데, 대문자 식별자는 환경 변수이기 때문입니다. **소문자** 이름은 복합어여야 합니다. `db_password`와 `stripe_api_key`는 마스킹되지만 `monkey=banana`와 `whiskey=irish`는 마스킹되지 않는데, "key"가 포함된 소문자 단어는 보통 일반 단어이기 때문입니다.

대문자 규칙의 비용은 아무도 쓰지 않는 `MONKEY=` 정도입니다. 하지만 두 규칙 중 어느 쪽이라도 잘못 설정하면 양방향으로 실제 비용이 발생합니다. 너무 넓으면 이를 출력하는 모든 명령의 일반 출력을 덮어써 버리고, 너무 좁으면 가장 흔한 시크릿 이름을 놓치게 됩니다.

구성은 사용할 때마다 읽히므로 `updateConfig`를 통해 `sensitiveDataMasking`을 변경하면 다음 마스킹 대상 문자열부터 적용됩니다.

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine({
  adapters: {
    local: {
      sensitiveDataMasking: {
        enabled: true,
        patterns: [/password=\w+/gi],
        replacement: '[REDACTED]'
      }
    }
  }
});
```

#### 이미 알고 있는 값 {#values-you-already-know}

패턴은 형태로 자격 증명을 인식합니다. 이는 텍스트에 대해 알려진 바가 없을 때 사용할 수 있는 최선의 추측이며, 모든 추측이 그렇듯 놓치는 경우가 있습니다. 옆에 키 없이 단독 줄로 출력된 비밀번호는 일반 출력과 완전히 똑같이 보입니다.

시크릿 저장소에서 읽었거나, 프롬프트로 입력받았거나, 복호화하여 값 자체를 가지고 있는 경우, `registerSecret`으로 등록하면 그 순간부터 프로세스 내의 모든 마스커가 값의 일치 여부로 해당 값을 마스킹합니다:

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops/secrets/index';

const secrets = new SecretManager();
const password = await secrets.getRequired('pg');
if (!registerSecret(password)) throw new Error('Database credential cannot be safely redacted');
await $`psql -c '\dt'`.env({ PGPASSWORD: password });
```

레지스트리는 프로세스 전역이며 추가 전용(append-only)입니다. 시크릿 저장소에 대해 전혀 알지 못하는 어댑터 깊숙한 곳에서 던져진 메시지를 포함해, 이 프로세스가 방출하는 어떤 출력에도 해당 문자열이 나타나지 않음을 보장하며, 값이 마스킹 대상에서 빠지는 순간이 곧 유출되는 순간이므로 아무것도 제거되지 않습니다.

4자 미만의 값은 거부되며, 이를 알 수 있도록 `registerSecret`은 `false`를 반환합니다. 마스킹은 리터럴 치환이므로 `"ok"`를 등록하면 모든 스트림의 모든 `ok`가 다시 쓰이게 됩니다. 등록된 시크릿이 없으면 확인 비용은 프로퍼티 읽기 한 번뿐입니다.

## async/await 통합 {#integration-with-asyncawait}

엔진은 async/await 및 Promise API와 완전히 호환됩니다:

```typescript
// Promise chaining
$`npm test`
  .then(result => console.log('Tests passed'))
  .catch(error => console.error('Tests failed'));

// Promise.all
const [test, lint, build] = await Promise.all([
  $`npm test`,
  $`npm run lint`,
  $`npm run build`
]);

// Promise.race
const fastest = await Promise.race([
  $`fetch-from-cache`,
  $`fetch-from-api`
]);
```

## 확장성 {#extensibility}

### 어댑터 등록 {#registering-adapters}

`$.registerAdapter(name, adapter)`는 실제로 존재하지만, 어댑터를 직접 작성하는 것은 현재 불가능합니다. 모든 어댑터는 추상 클래스 `BaseAdapter`를 상속하는데, 이 클래스는 `@xec-sh/core`에서 내보내지 않으며 여러 내부 전용 클래스(`StreamHandler`, `ProgressReporter`, 마스킹 스트림 필터)에 의존합니다. 현재 패키지 외부에서 커스텀 어댑터를 구현하는 공식 지원 방법은 없으며, `registerAdapter`는 공개 확장 지점이 아니라 네 개의 내장 어댑터가 스스로를 등록하기 위해 존재합니다.

### 이벤트 리스너 {#event-listeners}

```typescript
import { $ } from '@xec-sh/core';

$.on('command:start', event => console.log({ command: event.command }));
$.on('command:complete', event => console.log({ duration: event.duration, exitCode: event.exitCode }));
await $`node --version`;
```

## 사용 예제 {#usage-examples}

### CI/CD 파이프라인 {#cicd-pipeline}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

async function build(projectDirectory: string) {
  const run = createCallableEngine(new ExecutionEngine({ defaultCwd: projectDirectory }));
  try {
    await run`pnpm install --frozen-lockfile`;
    await run`pnpm build`;
    await run`pnpm test`;
  } finally {
    await run.dispose();
  }
}
```

### 데이터 처리 {#data-processing}

```typescript
async function processLogs() {
  // Get logs from different sources
  const [app1, app2, db] = await $.parallel.all([
    $.docker({ container: 'app1' })`tail -n 1000 /logs/app.log`,
    $.docker({ container: 'app2' })`tail -n 1000 /logs/app.log`,
    $.ssh({ host: 'db-server', username: 'deploy' })`tail -n 1000 /var/log/mysql/error.log`
  ]);
  
  // Process and aggregate
  const errors = [app1.stdout, app2.stdout, db.stdout]
    .flatMap(output => output.split('\n'))
    .filter(line => line.includes('ERROR'));
  
  // Save results
  await $`echo ${errors.join('\n')} > errors-report.txt`;
}
```

### 시스템 모니터링 {#system-monitoring}

`$.parallel.map()`은 항목당 하나의 명령을 빌드하여 동시성 제한과 함께 실행합니다 — 콜백은 임의의 계산된 값이 아니라 반드시 `string`, `Command` 또는 `ProcessPromise`를 반환해야 하며, 메서드 자체도 콜백 반환값의 배열이 아닌 `ParallelResult`로 해결됩니다. 서버별로 서로 다른 여러 메트릭을 수집해 서버당 하나의 객체로 결합하는 작업은 대신 일반적인 동시 맵(concurrent-map) 문제로 처리합니다:

```typescript
async function monitorSystem() {
  const servers = ['web1', 'web2', 'db1'];

  while (true) {
    const metrics = await Promise.all(
      servers.map(async (server) => {
        const ssh = $.ssh({ host: `${server}.local`, username: 'monitor' });

        const cpu = await ssh`top -bn1 | grep "Cpu(s)"`.text();
        const memory = await ssh`free -m | grep "Mem:"`.text();
        const disk = await ssh`df -h | grep "/dev/sda1"`.text();

        return { server, cpu, memory, disk };
      })
    );

    console.table(metrics);
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
}
```

## 결론 {#conclusion}

ExecutionEngine은 다양한 환경에서 명령을 실행하기 위한 강력하고 유연한 API를 제공합니다. 주요 장점은 다음과 같습니다:

- **범용성**: 모든 환경에 대한 단일 API
- **보안**: 자동 이스케이프 및 데이터 마스킹
- **성능**: 연결 풀링 및 캐싱
- **편의성**: 최신 JavaScript를 지원하는 직관적인 API
- **확장성**: 어댑터 및 이벤트 시스템

이 엔진은 복잡한 자동화 시스템, CI/CD 파이프라인 및 인프라 관리 도구를 구축하기 위한 기반 역할을 합니다.
