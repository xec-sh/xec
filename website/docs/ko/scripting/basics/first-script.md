---
title: "첫 번째 스크립트"
description: "첫 번째 Xec 스크립트 작성 및 실행하기"
slug: "/ko/docs/scripting/basics/first-script"
locale: "ko"
canonicalId: "scripting/basics/first-script"
canonicalSha256: "38def13edfa44453"
---

# 첫 번째 Xec 스크립트 작성하기 {#writing-your-first-xec-script}

Xec 스크립트는 로컬 및 원격 환경 전반에서 명령어를 실행하는 JavaScript 또는 TypeScript 파일입니다. 이 가이드에서는 첫 번째 스크립트를 만드는 과정을 안내합니다.

## 기본 스크립트 구조 {#basic-script-structure}

가장 간단한 Xec 스크립트는 명령어 실행을 위해 `$` 템플릿 리터럴을 사용하는 JavaScript 또는 TypeScript 파일입니다.

```javascript
// hello.js
import { $ } from '@xec-sh/core';

// Execute a simple command
await $`echo "Hello from Xec!"`;

// Get the current directory
const pwd = await $`pwd`.text();
console.log(`Current directory: ${pwd}`);
```

## 스크립트 실행하기 {#running-your-script}

`xec run` 명령어를 사용하여 스크립트를 실행합니다.

```bash
xec run hello.js
```

## 스크립트 인자 {#script-arguments}

스크립트는 명령줄 인자를 `args` 전역 변수로 전달받습니다.

```javascript
// greet.js
import { $ } from '@xec-sh/core';

// `args` holds exactly what the script was invoked with.
const name = args[0] || 'World';
await $`echo "Hello, ${name}!"`;

// Access all arguments
console.log('All arguments:', args);
console.log('Script path:', import.meta.url);
```

인자와 함께 실행하기:
```bash
xec greet.js Alice
# Output: Hello, Alice!
```

## TypeScript 지원 {#typescript-support}

Xec은 별도의 컴파일 단계 없이 TypeScript 스크립트를 로드합니다. 다만 런타임 트랜스파일이 `tsc --noEmit` 검증을 대체하지는 않습니다.

```typescript
// deploy.ts
import { $ } from '@xec-sh/core';
import type { ProcessPromise } from '@xec-sh/core';

interface DeployOptions {
  environment: 'dev' | 'staging' | 'prod';
  version: string;
}

async function deploy(options: DeployOptions): Promise<void> {
  const { environment, version } = options;
  
  // Type-safe command execution
  const result: ProcessPromise = $`npm run ${`deploy:${environment}`} -- ${version}`;
  await result;
  
  console.log(`Deployed version ${version} to ${environment}`);
}

// The project must define deploy:dev, deploy:staging and deploy:prod scripts.
const environment = args[0] || 'dev';
if (environment !== 'dev' && environment !== 'staging' && environment !== 'prod') {
  throw new Error('Expected dev, staging or prod');
}
const options: DeployOptions = { environment, version: args[1] || '1.0.0' };

await deploy(options);
```

## Async/Await 패턴 {#asyncawait-patterns}

모든 명령어 실행은 비동기로 동작하며 프로미스(Promise)를 반환합니다.

```javascript
// async-example.js
import { $ } from '@xec-sh/core';

// Sequential execution
async function sequentialCommands() {
  await $`echo "Step 1"`;
  await $`echo "Step 2"`;
  await $`echo "Step 3"`;
}

// Parallel execution
async function parallelCommands() {
  const outputs = await Promise.all([
    $`echo "Task 1"`.text(),
    $`echo "Task 2"`.text(),
    $`echo "Task 3"`.text()
  ]);
  
  outputs.forEach((output, i) => {
    console.log(`Task ${i + 1}: ${output}`);
  });
}

// Error handling
async function safeExecution() {
  try {
    await $`ls /nonexistent`;
  } catch (error) {
    console.error('Command failed:', error instanceof Error ? error.message : String(error));
  }
}

await sequentialCommands();
await parallelCommands();
await safeExecution();
```

## 출력 다루기 {#working-with-output}

명령어는 `stdout`, `stderr` 및 종료 코드를 포함한 객체를 반환합니다.

```javascript
// output.js
import { $ } from '@xec-sh/core';

// Capture output
const result = await $`ls -la`;
console.log('Files:', result.stdout);
console.log('Exit code:', result.exitCode);

// Check if command succeeded
if (result.exitCode === 0) {
  console.log('Command succeeded');
}

// Stream output in real-time
await $`echo "Line 1"; sleep 1; echo "Line 2"`.pipe(process.stdout);

// Quiet execution (suppress output)
await $`echo "This won't be displayed"`.quiet();

// Verbose mode (show command being executed)
const previousVerbose = $.verbose;
try {
  $.verbose = true;
  await $`echo "Verbose output"`;
} finally {
  $.verbose = previousVerbose;
}
```

## 스크립트 컨텍스트 변수 {#script-context-variables}

`$`와 유틸리티 전역 객체 외에도, 타깃에 바인딩된 스크립트에서는 `$target`과 `$targetInfo`를 사용할 수 있습니다([스크립트 실행 컨텍스트](./execution-context.md) 참조).

```javascript
// context.js
import { $ } from '@xec-sh/core';

// Standard module facilities work as usual
console.log('Script arguments:', args);
console.log('Script URL:', import.meta.url);

// When running via xec run / xec on / xec in
if (typeof $target !== 'undefined') {
  console.log('Target info:', $targetInfo);
  
  // Execute on target
  await $target`ls -la`;
  
  // Execute locally (always available)
  await $`ls -la`;
}
```

## 대화형 스크립트 {#interactive-scripts}

스크립트는 사용자와의 상호작용을 위해 프롬프트를 사용할 수 있습니다.

```javascript
// interactive.js
import { $ } from '@xec-sh/core';
import * as kit from '@xec-sh/kit';

// Ask for user input
const name = await kit.text({
  message: 'What is your name?',
  placeholder: 'John Doe'
});

const shouldContinue = await kit.confirm({
  message: 'Do you want to continue?'
});

if (kit.isCancel(name) || kit.isCancel(shouldContinue)) throw new Error('Cancelled');

if (shouldContinue) {
  await $`echo "Hello, ${name}!"`;
}

// Select from options
const environment = await kit.select({
  message: 'Choose environment:',
  options: [
    { value: 'dev', label: 'Development' },
    { value: 'staging', label: 'Staging' },
    { value: 'prod', label: 'Production' }
  ]
});

if (kit.isCancel(environment)) throw new Error('Cancelled');
console.log(`Selected ${environment}`);
```

## 감시 모드(Watch Mode) {#watch-mode}

파일 변경 시 자동으로 스크립트를 재실행하려면 감시 모드로 실행하세요.

```bash
xec run script.js --watch
```

변경 사항을 저장할 때마다 스크립트가 자동으로 다시 실행되므로 개발 반복 속도가 빨라집니다.

## 스피너 스타일 {#spinner-styles}

Xec은 다양한 터미널 환경에 맞게 자동으로 폴백(fallback)되는 여러 내장 스피너 스타일을 제공합니다.

```javascript
import * as kit from '@xec-sh/kit';

// Available spinner styles
const styles = [
  'braille', // Default: smooth Braille pattern (⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏)
  'circle',  // Traditional circle (◐◓◑◒)
  'dots',    // Pulsing dots (⠄⠆⠇⠋⠙⠸⠰⠠⠰⠸⠙⠋⠇⠆)
  'line',    // Minimal line (-\\|/)
  'arrow',   // Arrow rotation (←↖↑↗→↘↓↙)
  'binary',  // Binary style (01)
  'moon'     // Moon phases (🌑🌒🌓🌔🌕🌖🌗🌘)
];

// Use different styles
const spinner1 = kit.spinner({ style: 'braille' });
const spinner2 = kit.spinner({ style: 'arrow' });
const spinner3 = kit.spinner({ style: 'moon' });

// Custom frames
const customSpinner = kit.spinner({
  frames: ['🌟', '⭐', '✨', '💫'],
  delay: 150
});
```

각 스타일은 비유니코드 터미널에서도 자연스럽게 저하(graceful degradation)되어 동작합니다.

- **유니코드 터미널**: 최적의 타이밍이 적용된 전체 애니메이션 프레임
- **ASCII 터미널**: 지연 시간이 조정된 단순화된 폴백 프레임
- **CI 환경**: 로그 가독성에 최적화된 출력

## 다음 단계 {#next-steps}

- [실행 컨텍스트](./execution-context.md)와 타깃 다루는 방법 알아보기
- 고급 사용법을 위한 [명령어 실행 패턴](./command-execution.md) 살펴보기
- 더 나은 타입 안전성을 위해 [TypeScript 구성](./typescript-setup.md) 설정하기
- 견고한 스크립트를 위한 [오류 처리 패턴](../patterns/error-handling.md) 익히기

## 전체 예제 {#complete-example}

다음은 여러 개념을 결합한 전체 예제입니다.

```javascript
// build-and-deploy.js
import { $ } from '@xec-sh/core';
import * as kit from '@xec-sh/kit';

async function main() {
  // Show intro
  kit.intro(kit.prism.cyan('Build and Deploy Script'));
  
  // Get deployment target
  const target = await kit.select({
    message: 'Select deployment target:',
    options: [
      { value: 'local', label: 'Local Development' },
      { value: 'staging', label: 'Staging Server' },
      { value: 'production', label: 'Production Server' }
    ]
  });
  
  if (kit.isCancel(target)) { kit.cancel('Cancelled'); return; }

  // Build the project with different spinner styles
  const buildSpinner = kit.spinner({ style: 'braille' });
  const testSpinner = kit.spinner({ style: 'arrow' });
  buildSpinner.start('Building project...');

  try {
    await $`npm run build`;
    buildSpinner.stop('Build complete');

    // Run tests with arrow style
    testSpinner.start('Running tests...');
    await $`npm test`;
    testSpinner.stop('Tests passed');
    
    // Deploy based on target
    if (target === 'production') {
      const confirm = await kit.confirm({
        message: 'Are you sure you want to deploy to production?'
      });
      
      if (kit.isCancel(confirm) || !confirm) {
        kit.cancel('Deployment cancelled');
        return;
      }
    }
    
    buildSpinner.start(`Deploying to ${target}...`);
    await $`npm run deploy:${target}`;
    buildSpinner.stop(`Deployed to ${target}`);
    
    // Show success
    kit.outro(kit.prism.green('✨ Deployment complete!'));
    
  } catch (error) {
    buildSpinner.stop('Failed');
    testSpinner.stop('Failed');
    kit.log.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

await main();
```

이 예제는 다음 기능을 보여줍니다.
- 사용자 입력을 위한 대화형 프롬프트
- 스피너를 사용한 진행률 표시
- 사용자 선택에 따른 조건부 로직
- 적절한 종료 코드를 사용한 오류 처리
- 가독성 향상을 위한 색상 출력
