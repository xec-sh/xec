---
title: "從 Make 遷移"
description: "從 Makefile 遷移至 Xec 的完整指南"
slug: "/zh-tw/docs/migration/from-make"
locale: "zh-tw"
canonicalId: "migration/from-make"
canonicalSha256: "048a9540272153dc"
source_files:
  - packages/ops/src/config/task-manager.ts
  - apps/xec/src/commands/run.ts
  - packages/core/src/core/execution-engine.ts
---

# 從 Make 遷移至 Xec {#migrating-from-make-to-xec}

## 概觀 {#overview}

本指南協助您從 GNU Make 與 Makefile 遷移至 Xec 的現代化任務自動化系統。雖然 Make 數十年來一直是業界標準，但 Xec 提供了更佳的跨平台支援、TypeScript 整合、平行執行控制以及現代化的開發者體驗。

## 為何從 Make 遷移？ {#why-migrate-from-make}

### Make 的限制 {#make-limitations}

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

**問題：**
- 高度相依於特定平台（以 Unix 為中心）
- 晦澀難懂的語法，嚴格區分 Tab 與空格
- 除錯能力有限
- 沒有內建 TypeScript／JavaScript 支援
- 相依性管理複雜
- Windows 支援不佳

### Xec 的優勢 {#xec-advantages}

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

**優勢：**
- 原生跨平台設計
- 現代化的 YAML／TypeScript 語法
- 內建平行執行能力
- 整合 SSH／Docker／Kubernetes 支援
- 更完善的錯誤處理與日誌記錄
- 可使用 TypeScript 撰寫複雜邏輯

## 核心概念對應 {#core-concepts-mapping}

### Make → Xec 術語對照 {#make--xec-terminology}

| Make 概念 | Xec 對應項目 | 說明 |
|--------------|----------------|-------------|
| Target（目標） | Task（任務） | 要執行的工作單位 |
| Prerequisites（先決條件） | needs/depends | 任務相依性 |
| Recipe（配方） | command/steps | 要執行的指令 |
| Variables（變數） | params/env | 組態設定值 |
| Pattern Rules（模式規則） | patterns/glob | 檔案比對模式 |
| .PHONY | （預設） | 所有任務預設皆為 phony（每次都執行） |
| VPATH | cwd | 工作目錄控制 |
| Functions（函式） | TypeScript | 完整的程式設計語言 |

## 常見模式遷移 {#common-patterns-migration}

### 1. 基本目標 {#1-basic-targets}

**Makefile：**
```makefile
.PHONY: hello clean

hello:
	echo "Hello, World!"

clean:
	rm -rf build/
	rm -f *.o *.tmp
```

**Xec 任務：**
```yaml
tasks:
  hello:
    command: echo "Hello, World!"

  clean:
    steps:
      - command: rm -rf build/
      - command: rm -f *.o *.tmp
```

**Xec 腳本（更佳作法）：**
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

### 2. 相依性 {#2-dependencies}

**Makefile：**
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

**Xec 組態：**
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

### 3. 變數與替換 {#3-variables-and-substitution}

**Makefile：**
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

**搭配 TypeScript 的 Xec：**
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

### 4. 模式規則 {#4-pattern-rules}

**Makefile：**
```makefile
%.pdf: %.md
	pandoc $< -o $@

%.min.js: %.js
	uglify $< -o $@

%.gz: %
	gzip -c $< > $@
```

**Xec 腳本：**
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

### 5. 條件執行 {#5-conditional-execution}

**Makefile：**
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

**Xec 組態：**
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

**Xec 腳本：**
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

### 6. 平行執行 {#6-parallel-execution}

**Makefile（功能有限）：**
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

**Xec（原生平行執行）：**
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

**Xec 腳本：**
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

## 複雜 Makefile 遷移 {#complex-makefile-migration}

### 實務 C++ 專案 {#real-world-c-project}

**原始 Makefile：**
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

**遷移至 Xec 後：**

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

## 進階 Make 功能 {#advanced-make-features}

### 1. 引入檔案 {#1-include-files}

**Makefile：**
```makefile
include config.mk
-include local.mk

ifdef CUSTOM_CONFIG
include $(CUSTOM_CONFIG)
endif
```

**Xec：**
```yaml
# .xec/config.yaml
import:
  - ./config/base.yaml
  - ./config/local.yaml
  - ${env.CUSTOM_CONFIG}
```

### 2. 函式與巨集 {#2-functions-and-macros}

**Makefile：**
```makefile
define compile_rule
$(1): $(2)
	$(CXX) $(CXXFLAGS) -c $(2) -o $(1)
endef

$(foreach obj,$(OBJECTS),$(eval $(call compile_rule,$(obj),$(obj:.o=.cpp))))
```

**Xec TypeScript：**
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

### 3. 自動相依性 {#3-auto-dependencies}

**Makefile：**
```makefile
DEPS = $(OBJECTS:.o=.d)

%.d: %.cpp
	$(CXX) -MM $(CXXFLAGS) $< > $@

-include $(DEPS)
```

**搭配增量重建的 Xec：**
```typescript
// Retain Make's dependency graph and header tracking. A hash of one .cpp file
// does not account for included headers, compiler options or toolchain changes.
await $`make --jobs=4 app`;
await $`npm run test:native`;
```

## 遷移策略 {#migration-strategy}

### 第一階段：分析 {#phase-1-analysis}
1. **盤點目標**：列出所有 Make 目標及其用途
2. **繪製相依關係**：記錄目標之間的相依性
3. **識別變數**：列出所有變數及其使用處
4. **找出規則模式**：識別模式規則與函式

### 第二階段：設定 {#phase-2-setup}
```bash
# Install Xec
npm install -g --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10

# Initialize configuration
xec new project

# Create scripts directory
mkdir -p scripts
```

### 第三階段：漸進式遷移 {#phase-3-incremental-migration}

**保留 Makefile，加入 Xec 包裝層：**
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

### 第四階段：完成遷移 {#phase-4-complete-migration}
1. 將所有目標轉換為 Xec 任務
2. 以 TypeScript 腳本取代模式規則
3. 更新 CI/CD 管線
4. 僅移除已被取代的編排邏輯；若 Make 仍負責增量編譯與相依性追蹤，則予以保留。

## 遷移期間的相容性 {#compatibility-during-migration}

### 包裝腳本 {#wrapper-script}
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

### 雙軌支援 {#dual-support}
```json
// package.json
{
  "scripts": {
    "make": "./make-compat.sh"
  }
}
```

## 遷移後的效益 {#benefits-after-migration}

### 1. 跨平台支援 {#1-cross-platform-support}
```typescript
// Works on Windows, macOS, Linux
import { platform } from 'os';

const isWindows = platform() === 'win32';
const exe = isWindows ? '.exe' : '';

await $`gcc -o myapp${exe} src/*.c`;
```

### 2. 更佳的錯誤處理 {#2-better-error-handling}
```typescript
const result = await $`gcc -o app src/*.c`.nothrow();

if (!result.ok) {
  console.error('Compilation failed:', result.stderr);
  // Send notification, create issue, etc.
  throw new Error(`Compilation failed with exit ${result.exitCode}`);
}
```

### 3. 現代化開發體驗 {#3-modern-development-experience}
- 支援自動補全的 TypeScript
- 完善的 IDE 支援
- 整合式除錯體驗
- 豐富的 NPM 套件生態系

### 4. 強化的平行處理能力 {#4-enhanced-parallelism}
```typescript
import { glob } from '@xec-sh/core';
const sources = await glob('src/**/*.cpp');
await $.parallel.map(sources,
  source => $`g++ -std=c++20 -c ${source} -o ${source.replace(/\.cpp$/, '.o')}`,
  { maxConcurrency: 4 }
);
```

## 常見遷移陷阱 {#common-migration-pitfalls}

### 1. Tab 與空格 {#1-tab-vs-space}
- Make 的配方必須使用 Tab 縮排
- Xec 使用標準的 YAML／TypeScript 語法

### 2. Shell 差異 {#2-shell-differences}
- Make 預設使用 `sh`
- Xec 提供一致的執行 API；但不同平台的 Shell 語法與已安裝的編譯器仍有差異

### 3. 變數展開 {#3-variable-expansion}
- Make：`$(VAR)` 或 `${VAR}`
- Xec：`${params.var}` 或 TypeScript 變數

### 4. 隱含規則 {#4-implicit-rules}
- Make 針對常見模式具備內建規則
- Xec 要求明確定義（邏輯更清晰）

## 總結 {#summary}

從 Make 遷移至 Xec 可帶來：
- ✅ 真正的跨平台支援
- ✅ 現代化的 TypeScript 程式設計
- ✅ 更佳的錯誤處理與除錯體驗
- ✅ 整合式遠端執行（SSH／Docker／Kubernetes）
- ✅ 精細的平行執行控制
- ✅ 豐富的生態系整合

先從簡單的目標開始，再逐步遷移複雜的建置邏輯，即可充分體驗 Xec 現代化任務自動化方式的完整優勢！
