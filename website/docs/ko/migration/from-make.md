---
title: "Make에서 마이그레이션"
description: "Makefile에서 Xec로 마이그레이션하기 위한 종합 가이드"
slug: "/ko/docs/migration/from-make"
locale: "ko"
canonicalId: "migration/from-make"
canonicalSha256: "048a9540272153dc"
source_files:
  - packages/ops/src/config/task-manager.ts
  - apps/xec/src/commands/run.ts
  - packages/core/src/core/execution-engine.ts
---

# Make에서 Xec로 마이그레이션 {#migrating-from-make-to-xec}

## 개요 {#overview}

이 가이드는 GNU Make 및 Makefile에서 Xec의 현대적인 태스크 자동화 시스템으로 마이그레이션하는 방법을 안내합니다. Make는 수십 년 동안 표준으로 자리 잡아 왔지만, Xec는 더 나은 크로스 플랫폼 지원, TypeScript 통합, 병렬 실행 제어 및 현대적인 개발자 경험을 제공합니다.

## 왜 Make에서 마이그레이션할까요? {#why-migrate-from-make}

### Make의 한계 {#make-limitations}

```makefile
# Traditional Makefile
CC = gcc
CFLAGS = -Wall -O2

.PHONY: all clean test deploy

all: build

build: src/*.c
	$(CC) $(CFLAGS) -o app src/*.c

test: build
	./test/run-tests.sh

deploy: test
	rsync -avz app user@server:/opt/
	ssh user@server 'systemctl restart app'

clean:
	rm -f app *.o
```

**문제점:**
- 플랫폼 종속적(Unix 중심)
- 탭과 스페이스를 구분하는 난해한 문법
- 제한적인 디버깅 기능
- 기본 TypeScript/JavaScript 지원 부재
- 복잡한 의존성 관리
- 미흡한 Windows 지원

### Xec의 장점 {#xec-advantages}

```yaml
# .xec/config.yaml
tasks:
  build:
    description: Build application
    command: gcc -Wall -O2 -o app src/*.c
    outputs: [app]

  test:
    needs: [build]
    command: ./test/run-tests.sh

  deploy:
    needs: [test]
    targets: production
    steps:
      - name: Copy binary
        command: xec copy app /opt/app
      - name: Restart service
        command: systemctl restart app
```

**이점:**
- 설계 단계부터 크로스 플랫폼 지원
- 현대적인 YAML/TypeScript 문법
- 내장된 병렬 실행
- SSH/Docker/K8s 통합
- 향상된 오류 처리 및 로깅
- 복잡한 로직을 위한 TypeScript 활용

## 핵심 개념 매핑 {#core-concepts-mapping}

### Make → Xec 용어 대응표 {#make--xec-terminology}

| Make 개념 | Xec 대응 항목 | 설명 |
|--------------|----------------|-------------|
| Target | Task | 실행할 작업 단위 |
| Prerequisites | needs/depends | 태스크 의존성 |
| Recipe | command/steps | 실행할 명령 |
| Variables | params/env | 구성 값 |
| Pattern Rules | patterns/glob | 파일 매칭 패턴 |
| .PHONY | (기본값) | 모든 태스크는 기본적으로 phony입니다 |
| VPATH | cwd | 작업 디렉터리 제어 |
| Functions | TypeScript | 완전한 프로그래밍 언어 |

## 일반적인 패턴 마이그레이션 {#common-patterns-migration}

### 1. 기본 타겟 {#1-basic-targets}

**Makefile:**
```makefile
.PHONY: hello clean

hello:
	echo "Hello, World!"

clean:
	rm -rf build/
	rm -f *.o *.tmp
```

**Xec 태스크:**
```yaml
tasks:
  hello:
    command: echo "Hello, World!"

  clean:
    steps:
      - command: rm -rf build/
      - command: rm -f *.o *.tmp
```

**Xec 스크립트(권장):**
```typescript
// scripts/clean.ts
import { rm } from 'fs/promises';
import { glob } from '@xec-sh/core';

// Cross-platform clean
await rm('build', { recursive: true, force: true });

const tempFiles = await glob('**/*.{o,tmp}');
for (const file of tempFiles) {
  await rm(file);
}

console.log(`✅ Cleaned ${tempFiles.length} temporary files`);
```

### 2. 의존성 {#2-dependencies}

**Makefile:**
```makefile
all: build test package

build: compile link

compile:
	gcc -c src/*.c

link: compile
	gcc *.o -o app

test: build
	./run-tests

package: test
	tar -czf app.tar.gz app
```

**Xec 구성:**
```yaml
tasks:
  all:
    needs: [build, test, package]

  build:
    needs: [compile, link]

  compile:
    command: gcc -c src/*.c

  link:
    needs: [compile]
    command: gcc *.o -o app

  test:
    needs: [build]
    command: ./run-tests

  package:
    needs: [test]
    command: tar -czf app.tar.gz app
```

### 3. 변수 및 치환 {#3-variables-and-substitution}

**Makefile:**
```makefile
CC = gcc
CFLAGS = -Wall -O2
SRC_DIR = src
BUILD_DIR = build
SOURCES = $(wildcard $(SRC_DIR)/*.c)
OBJECTS = $(SOURCES:$(SRC_DIR)/%.c=$(BUILD_DIR)/%.o)

$(BUILD_DIR)/%.o: $(SRC_DIR)/%.c
	$(CC) $(CFLAGS) -c $< -o $@

app: $(OBJECTS)
	$(CC) $(OBJECTS) -o $@
```

**TypeScript를 활용한 Xec:**
```typescript
// scripts/build.ts
import { $, glob } from '@xec-sh/core';
import path from 'path';

const CC = process.env.CC || 'gcc';
const CFLAGS = process.env.CFLAGS || '-Wall -O2';
const SRC_DIR = 'src';
const BUILD_DIR = 'build';

// Get all C source files
const sources = await glob(`${SRC_DIR}/*.c`);

// Compile each source file
for (const source of sources) {
  const object = source
    .replace(SRC_DIR, BUILD_DIR)
    .replace('.c', '.o');

  console.log(`Compiling ${source}...`);
  await $`${CC} ${CFLAGS} -c ${source} -o ${object}`;
}

// Link all object files
const objects = await glob(`${BUILD_DIR}/*.o`);
await $`${CC} ${objects.join(' ')} -o app`;

console.log('✅ Build complete!');
```

### 4. 패턴 규칙 {#4-pattern-rules}

**Makefile:**
```makefile
%.pdf: %.md
	pandoc $< -o $@

%.min.js: %.js
	uglify $< -o $@

%.gz: %
	gzip -c $< > $@
```

**Xec 스크립트:**
```typescript
// scripts/process-files.ts
import { $, glob } from '@xec-sh/core';

// Process markdown to PDF
const markdownFiles = await glob('**/*.md');
await Promise.all(
  markdownFiles.map(file =>
    $`pandoc ${file} -o ${file.replace('.md', '.pdf')}`
  )
);

// Minify JavaScript
const jsFiles = await glob('src/**/*.js');
await Promise.all(
  jsFiles.map(file =>
    $`uglify ${file} -o ${file.replace('.js', '.min.js')}`
  )
);

// Compress files (glob only ever returns files, never directories)
const filesToCompress = await glob('dist/*');
await Promise.all(
  filesToCompress.map(file =>
    $`gzip -c ${file} > ${file}.gz`
  )
);
```

### 5. 조건부 실행 {#5-conditional-execution}

**Makefile:**
```makefile
ifdef DEBUG
CFLAGS += -g -O0
else
CFLAGS += -O2
endif

ifeq ($(OS),Windows_NT)
RM = del /Q
else
RM = rm -f
endif

debug:
	$(MAKE) DEBUG=1
```

**Xec 구성:**
```yaml
tasks:
  build:
    params:
      - name: debug
        type: boolean
        default: false
    env:
      CFLAGS: ${params.debug ? '-g -O0' : '-O2'}
    command: gcc ${env.CFLAGS} -o app src/*.c
```

**Xec 스크립트:**
```typescript
// scripts/build.ts
import { $ } from '@xec-sh/core';
import { platform } from 'os';

const isDebug = args.includes('--debug');
const isWindows = platform() === 'win32';

// Platform-specific commands
const RM = isWindows ? 'del /Q' : 'rm -f';
const CFLAGS = isDebug ? '-g -O0' : '-O2';

// Clean
await $`${RM} *.o`;

// Build
await $`gcc ${CFLAGS} -o app src/*.c`;

if (isDebug) {
  console.log('🐛 Built with debug symbols');
}
```

### 6. 병렬 실행 {#6-parallel-execution}

**Makefile(제한적):**
```makefile
.PHONY: test
test: test-unit test-integration test-e2e

test-unit:
	npm run test:unit

test-integration:
	npm run test:integration

test-e2e:
	npm run test:e2e

# Run with: make -j3 test
```

**Xec(네이티브 병렬 처리):**
```yaml
tasks:
  test:
    parallel: true
    steps:
      - name: Unit Tests
        command: npm run test:unit
      - name: Integration Tests
        command: npm run test:integration
      - name: E2E Tests
        command: npm run test:e2e
```

**Xec 스크립트:**
```typescript
// scripts/test.ts
import { $ } from '@xec-sh/core';

// Run all test suites in parallel
const results = await Promise.allSettled([
  $`npm run test:unit`,
  $`npm run test:integration`,
  $`npm run test:e2e`
]);

// Check results
const failed = results.filter(r => r.status === 'rejected');
if (failed.length > 0) {
  console.error(`❌ ${failed.length} test suites failed`);
  process.exit(1);
}

console.log('✅ All tests passed!');
```

## 복잡한 Makefile 마이그레이션 {#complex-makefile-migration}

### 실제 C++ 프로젝트 {#real-world-c-project}

**기존 Makefile:**
```makefile
CXX = g++
CXXFLAGS = -std=c++17 -Wall -Wextra
LDFLAGS = -lpthread -lssl -lcrypto
SRC_DIR = src
TEST_DIR = test
BUILD_DIR = build
TARGET = myapp

SOURCES = $(wildcard $(SRC_DIR)/*.cpp)
OBJECTS = $(SOURCES:$(SRC_DIR)/%.cpp=$(BUILD_DIR)/%.o)
TEST_SOURCES = $(wildcard $(TEST_DIR)/*.cpp)
TEST_OBJECTS = $(TEST_SOURCES:$(TEST_DIR)/%.cpp=$(BUILD_DIR)/test_%.o)

.PHONY: all clean test install docker

all: $(TARGET)

$(BUILD_DIR):
	mkdir -p $(BUILD_DIR)

$(BUILD_DIR)/%.o: $(SRC_DIR)/%.cpp | $(BUILD_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(BUILD_DIR)/test_%.o: $(TEST_DIR)/%.cpp | $(BUILD_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(TARGET): $(OBJECTS)
	$(CXX) $(OBJECTS) $(LDFLAGS) -o $@

test: $(TARGET) $(TEST_OBJECTS)
	$(CXX) $(TEST_OBJECTS) $(LDFLAGS) -o $(BUILD_DIR)/test_runner
	./$(BUILD_DIR)/test_runner

install: $(TARGET)
	install -m 755 $(TARGET) /usr/local/bin/

docker:
	docker build -t myapp:latest .
	docker push myregistry/myapp:latest

clean:
	rm -rf $(BUILD_DIR) $(TARGET)

watch:
	while true; do \
		make -q || make; \
		inotifywait -qre close_write $(SRC_DIR); \
	done
```

**Xec로 마이그레이션된 형태:**

```yaml
# .xec/config.yaml
defaults:
  env:
    CXX: g++
    CXXFLAGS: -std=c++17 -Wall -Wextra
    LDFLAGS: -lpthread -lssl -lcrypto

tasks:
  all:
    needs: [build]

  build:
    description: Build the C++ application
    script: scripts/build.ts

  test:
    description: Run test suite
    needs: [build]
    script: scripts/test.ts

  install:
    description: Install to system
    needs: [build]
    command: install -m 755 myapp /usr/local/bin/

  docker:
    description: Build and push Docker image
    steps:
      - name: Build image
        command: docker build -t myapp:latest .
      - name: Push image
        command: docker push myregistry/myapp:latest

  clean:
    description: Clean build artifacts
    script: scripts/clean.ts

  watch:
    description: Watch and rebuild on changes
    command: xec watch local "src/**/*.cpp" --command "xec build"
```

```typescript
// scripts/build.ts
import { $, glob } from '@xec-sh/core';
import * as fs from 'node:fs/promises';
import path from 'path';

const CXX = process.env.CXX || 'g++';
const CXXFLAGS = process.env.CXXFLAGS || '-std=c++17 -Wall -Wextra';
const LDFLAGS = process.env.LDFLAGS || '-lpthread -lssl -lcrypto';

const SRC_DIR = 'src';
const BUILD_DIR = 'build';
const TARGET = 'myapp';

// Create build directory
await fs.mkdir(BUILD_DIR, { recursive: true });

// Compile source files
console.log('🔨 Compiling source files...');
const sources = await glob(`${SRC_DIR}/*.cpp`);

const compilePromises = sources.map(async (source) => {
  const object = path.join(
    BUILD_DIR,
    path.basename(source, '.cpp') + '.o'
  );

  console.log(`  Compiling ${source}...`);
  await $`${CXX} ${CXXFLAGS} -c ${source} -o ${object}`;
  return object;
});

const objects = await Promise.all(compilePromises);

// Link executable
console.log('🔗 Linking executable...');
await $`${CXX} ${objects.join(' ')} ${LDFLAGS} -o ${TARGET}`;

console.log(`✅ Built ${TARGET} successfully!`);
```

```typescript
// scripts/test.ts
import { $, glob } from '@xec-sh/core';
import path from 'path';

const CXX = process.env.CXX || 'g++';
const CXXFLAGS = process.env.CXXFLAGS || '-std=c++17 -Wall -Wextra';
const LDFLAGS = process.env.LDFLAGS || '-lpthread -lssl -lcrypto';

const TEST_DIR = 'test';
const BUILD_DIR = 'build';

// Build main app first
await $`xec build`;

// Compile test files
console.log('🧪 Compiling tests...');
const testSources = await glob(`${TEST_DIR}/*.cpp`);

const testObjects = await Promise.all(
  testSources.map(async (source) => {
    const object = path.join(
      BUILD_DIR,
      'test_' + path.basename(source, '.cpp') + '.o'
    );

    await $`${CXX} ${CXXFLAGS} -c ${source} -o ${object}`;
    return object;
  })
);

// Link test runner
console.log('🔗 Linking test runner...');
await $`${CXX} ${testObjects.join(' ')} ${LDFLAGS} -o ${BUILD_DIR}/test_runner`;

// Run tests
console.log('🏃 Running tests...');
const result = await $`./${BUILD_DIR}/test_runner`.nothrow();

if (result.exitCode === 0) {
  console.log('✅ All tests passed!');
} else {
  console.error('❌ Tests failed!');
  process.exit(1);
}
```

## 고급 Make 기능 {#advanced-make-features}

### 1. 파일 포함(Include) {#1-include-files}

**Makefile:**
```makefile
include config.mk
-include local.mk

ifdef CUSTOM_CONFIG
include $(CUSTOM_CONFIG)
endif
```

**Xec:**
```yaml
# .xec/config.yaml
import:
  - ./config/base.yaml
  - ./config/local.yaml
  - ${env.CUSTOM_CONFIG}
```

### 2. 함수 및 매크로 {#2-functions-and-macros}

**Makefile:**
```makefile
define compile_rule
$(1): $(2)
	$(CXX) $(CXXFLAGS) -c $(2) -o $(1)
endef

$(foreach obj,$(OBJECTS),$(eval $(call compile_rule,$(obj),$(obj:.o=.cpp))))
```

**Xec TypeScript:**
```typescript
import { glob } from '@xec-sh/core';
const compiler = process.env.CXX || 'g++';
const flags = ['-std=c++20', '-O2'];
const sources = await glob('src/**/*.cpp');
await $.parallel.map(sources, source =>
  $`${compiler} ${flags} -c ${source} -o ${source.replace(/\.cpp$/, '.o')}`,
  { maxConcurrency: 4 }
);
```

### 3. 자동 의존성(Auto-Dependencies) {#3-auto-dependencies}

**Makefile:**
```makefile
DEPS = $(OBJECTS:.o=.d)

%.d: %.cpp
	$(CXX) -MM $(CXXFLAGS) $< > $@

-include $(DEPS)
```

**증분 리빌드를 적용한 Xec:**
```typescript
// Retain Make's dependency graph and header tracking. A hash of one .cpp file
// does not account for included headers, compiler options or toolchain changes.
await $`make --jobs=4 app`;
await $`npm run test:native`;
```

## 마이그레이션 전략 {#migration-strategy}

### 1단계: 분석 {#phase-1-analysis}
1. **타겟 목록화**: 모든 Make 타겟과 그 목적을 나열합니다
2. **의존성 매핑**: 타겟 간 의존성을 문서화합니다
3. **변수 식별**: 모든 변수와 사용처를 나열합니다
4. **패턴 파악**: 패턴 규칙과 함수를 식별합니다

### 2단계: 설정 {#phase-2-setup}
```bash
# Install Xec
npm install -g --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10

# Initialize configuration
xec new project

# Create scripts directory
mkdir -p scripts
```

### 3단계: 점진적 마이그레이션 {#phase-3-incremental-migration}

**Makefile을 유지하면서 Xec 래퍼 추가:**
```makefile
# Existing Makefile targets
legacy-build:
	$(CC) $(CFLAGS) -o app src/*.c

# New Xec integration
xec-build:
	xec build

# Transition period - both work
build: xec-build
```

### 4단계: 전체 마이그레이션 {#phase-4-complete-migration}
1. 모든 타겟을 Xec 태스크로 변환합니다
2. 패턴 규칙을 TypeScript 스크립트로 교체합니다
3. CI/CD 파이프라인을 업데이트합니다
4. 대체된 오케스트레이션만 제거합니다. 증분 컴파일과 의존성 추적을 Make가 담당하는 경우에는 Make를 유지합니다.

## 마이그레이션 중 호환성 유지 {#compatibility-during-migration}

### 래퍼 스크립트 {#wrapper-script}
```bash
#!/bin/bash
# make-compat.sh - Make compatibility wrapper

case "$1" in
  build)
    xec build
    ;;
  test)
    xec test
    ;;
  clean)
    xec clean
    ;;
  *)
    xec "$@"
    ;;
esac
```

### 이중 지원 {#dual-support}
```json
// package.json
{
  "scripts": {
    "make": "./make-compat.sh"
  }
}
```

## 마이그레이션 이후의 이점 {#benefits-after-migration}

### 1. 크로스 플랫폼 지원 {#1-cross-platform-support}
```typescript
// Works on Windows, macOS, Linux
import { platform } from 'os';

const isWindows = platform() === 'win32';
const exe = isWindows ? '.exe' : '';

await $`gcc -o myapp${exe} src/*.c`;
```

### 2. 향상된 오류 처리 {#2-better-error-handling}
```typescript
const result = await $`gcc -o app src/*.c`.nothrow();

if (!result.ok) {
  console.error('Compilation failed:', result.stderr);
  // Send notification, create issue, etc.
  throw new Error(`Compilation failed with exit ${result.exitCode}`);
}
```

### 3. 현대적인 개발 경험 {#3-modern-development-experience}
- 자동 완성이 지원되는 TypeScript
- 적절한 IDE 지원
- 통합된 디버깅
- NPM 패키지 생태계 활용

### 4. 향상된 병렬 처리 {#4-enhanced-parallelism}
```typescript
import { glob } from '@xec-sh/core';
const sources = await glob('src/**/*.cpp');
await $.parallel.map(sources,
  source => $`g++ -std=c++20 -c ${source} -o ${source.replace(/\.cpp$/, '.o')}`,
  { maxConcurrency: 4 }
);
```

## 마이그레이션 시 흔한 함정 {#common-migration-pitfalls}

### 1. 탭 vs 스페이스 {#1-tab-vs-space}
- Make는 레시피에 탭을 필수로 요구합니다
- Xec는 표준 YAML/TypeScript를 사용합니다

### 2. 셸 차이 {#2-shell-differences}
- Make는 기본적으로 `sh`를 사용합니다
- Xec는 일관된 실행 API를 제공하지만, 셸 문법과 설치된 컴파일러는 플랫폼마다 다릅니다

### 3. 변수 확장 {#3-variable-expansion}
- Make: `$(VAR)` 또는 `${VAR}`
- Xec: `${params.var}` 또는 TypeScript 변수

### 4. 암시적 규칙 {#4-implicit-rules}
- Make는 일반적인 패턴에 대한 내장 규칙을 가지고 있습니다
- Xec는 명시적 정의를 요구합니다(더 높은 명확성 제공)

## 요약 {#summary}

Make에서 Xec로 마이그레이션하면 다음을 얻을 수 있습니다.
- ✅ 진정한 크로스 플랫폼 지원
- ✅ 현대적인 TypeScript 프로그래밍
- ✅ 향상된 오류 처리 및 디버깅
- ✅ 통합된 원격 실행(SSH/Docker/K8s)
- ✅ 병렬 실행 제어
- ✅ 풍부한 생태계 통합

간단한 타겟부터 시작하여 복잡한 빌드 로직을 점진적으로 마이그레이션하면서 Xec의 현대적인 태스크 자동화 방식이 주는 모든 이점을 경험해 보세요!
