---
title: "Make からの移行"
description: "Makefile から Xec への移行に関する包括的なガイド"
slug: "/ja/docs/migration/from-make"
locale: "ja"
canonicalId: "migration/from-make"
canonicalSha256: "048a9540272153dc"
source_files:
  - packages/ops/src/config/task-manager.ts
  - apps/xec/src/commands/run.ts
  - packages/core/src/core/execution-engine.ts
---

# Make からの移行 {#migrating-from-make-to-xec}

## 概要 {#overview}

このガイドでは、GNU Make と Makefile から Xec のモダンなタスク自動化システムへ移行する方法を解説します。Make は長年にわたり標準として使われてきましたが、Xec はより優れたクロスプラットフォームサポート、TypeScript 統合、並列実行制御、そしてモダンな開発者体験を提供します。

## なぜ Make から移行するのか？ {#why-migrate-from-make}

### Make の制約 {#make-limitations}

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

**問題点:**
- プラットフォーム依存（Unix 中心）
- タブとスペースの区別など難解な構文
- 限られたデバッグ機能
- 組み込みの TypeScript/JavaScript サポートがない
- 複雑な依存関係管理
- Windows サポートが弱い

### Xec の利点 {#xec-advantages}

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

**メリット:**
- 設計段階からのクロスプラットフォーム対応
- モダンな YAML/TypeScript 構文
- 組み込みの並列実行
- SSH/Docker/K8s との統合
- より優れたエラーハンドリングとロギング
- 複雑なロジックに TypeScript を利用可能

## コアコンセプトの対応 {#core-concepts-mapping}

### Make → Xec の用語対応 {#make--xec-terminology}

| Make の概念 | Xec での相当機能 | 説明 |
|--------------|----------------|-------------|
| Target | Task | 実行する作業単位 |
| Prerequisites | needs/depends | タスクの依存関係 |
| Recipe | command/steps | 実行するコマンド |
| Variables | params/env | 設定値 |
| Pattern Rules | patterns/glob | ファイルマッチングパターン |
| .PHONY | (default) | すべてのタスクがデフォルトで phony 扱い |
| VPATH | cwd | 作業ディレクトリの制御 |
| Functions | TypeScript | 完全なプログラミング言語 |

## 一般的なパターンの移行 {#common-patterns-migration}

### 1. 基本的なターゲット {#1-basic-targets}

**Makefile:**
```makefile
.PHONY: hello clean

hello:
	echo "Hello, World!"

clean:
	rm -rf build/
	rm -f *.o *.tmp
```

**Xec タスク:**
```yaml
tasks:
  hello:
    command: echo "Hello, World!"

  clean:
    steps:
      - command: rm -rf build/
      - command: rm -f *.o *.tmp
```

**Xec スクリプト（推奨）:**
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

### 2. 依存関係 {#2-dependencies}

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

**Xec 設定:**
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

### 3. 変数と置換 {#3-variables-and-substitution}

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

**TypeScript を使った Xec:**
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

### 4. パターンルール {#4-pattern-rules}

**Makefile:**
```makefile
%.pdf: %.md
	pandoc $< -o $@

%.min.js: %.js
	uglify $< -o $@

%.gz: %
	gzip -c $< > $@
```

**Xec スクリプト:**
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

### 5. 条件付き実行 {#5-conditional-execution}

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

**Xec 設定:**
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

**Xec スクリプト:**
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

### 6. 並列実行 {#6-parallel-execution}

**Makefile（制限あり）:**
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

**Xec（ネイティブ並列実行）:**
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

**Xec スクリプト:**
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

## 複雑な Makefile の移行 {#complex-makefile-migration}

### 実践的な C++ プロジェクト {#real-world-c-project}

**元の Makefile:**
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

**Xec への移行後:**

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

## 高度な Make 機能 {#advanced-make-features}

### 1. Include ファイル {#1-include-files}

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

### 2. 関数とマクロ {#2-functions-and-macros}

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

### 3. 自動依存関係 {#3-auto-dependencies}

**Makefile:**
```makefile
DEPS = $(OBJECTS:.o=.d)

%.d: %.cpp
	$(CXX) -MM $(CXXFLAGS) $< > $@

-include $(DEPS)
```

**インクリメンタルリビルド対応の Xec:**
```typescript
// Retain Make's dependency graph and header tracking. A hash of one .cpp file
// does not account for included headers, compiler options or toolchain changes.
await $`make --jobs=4 app`;
await $`npm run test:native`;
```

## 移行戦略 {#migration-strategy}

### フェーズ 1: 分析 {#phase-1-analysis}
1. **ターゲットの棚卸し**: すべての Make ターゲットとその目的をリストアップする
2. **依存関係のマッピング**: ターゲット間の依存関係を文書化する
3. **変数の特定**: すべての変数とその用途をリストアップする
4. **パターンの洗い出し**: パターンルールと関数を特定する

### フェーズ 2: セットアップ {#phase-2-setup}
```bash
# Install Xec
npm install -g --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10

# Initialize configuration
xec new project

# Create scripts directory
mkdir -p scripts
```

### フェーズ 3: 段階的な移行 {#phase-3-incremental-migration}

**Makefile を維持しつつ、Xec ラッパーを追加する:**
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

### フェーズ 4: 完全移行 {#phase-4-complete-migration}
1. すべてのターゲットを Xec タスクに変換する
2. パターンルールを TypeScript スクリプトに置き換える
3. CI/CD パイプラインを更新する
4. 置き換えられたオーケストレーション部分のみを削除する。インクリメンタルコンパイルや依存関係追跡を Make が担っている場合は、Make を保持してください。

## 移行中の互換性維持 {#compatibility-during-migration}

### ラッパースクリプト {#wrapper-script}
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

### デュアルサポート {#dual-support}
```json
// package.json
{
  "scripts": {
    "make": "./make-compat.sh"
  }
}
```

## 移行後のメリット {#benefits-after-migration}

### 1. クロスプラットフォームサポート {#1-cross-platform-support}
```typescript
// Works on Windows, macOS, Linux
import { platform } from 'os';

const isWindows = platform() === 'win32';
const exe = isWindows ? '.exe' : '';

await $`gcc -o myapp${exe} src/*.c`;
```

### 2. より優れたエラーハンドリング {#2-better-error-handling}
```typescript
const result = await $`gcc -o app src/*.c`.nothrow();

if (!result.ok) {
  console.error('Compilation failed:', result.stderr);
  // Send notification, create issue, etc.
  throw new Error(`Compilation failed with exit ${result.exitCode}`);
}
```

### 3. モダンな開発体験 {#3-modern-development-experience}
- オートコンプリート付きの TypeScript
- 適切な IDE サポート
- 統合されたデバッグ機能
- NPM パッケージエコシステム

### 4. 強化された並列処理 {#4-enhanced-parallelism}
```typescript
import { glob } from '@xec-sh/core';
const sources = await glob('src/**/*.cpp');
await $.parallel.map(sources,
  source => $`g++ -std=c++20 -c ${source} -o ${source.replace(/\.cpp$/, '.o')}`,
  { maxConcurrency: 4 }
);
```

## 移行時のよくある落とし穴 {#common-migration-pitfalls}

### 1. タブとスペース {#1-tab-vs-space}
- Make はレシピにタブを要求します
- Xec は標準の YAML/TypeScript を使用します

### 2. シェルの違い {#2-shell-differences}
- Make はデフォルトで sh を使用します
- Xec は一貫した実行 API を提供しますが、シェル構文やインストールされているコンパイラはプラットフォームによって異なります

### 3. 変数展開 {#3-variable-expansion}
- Make: `$(VAR)` または `${VAR}`
- Xec: `${params.var}` または TypeScript 変数

### 4. 暗黙のルール {#4-implicit-rules}
- Make には一般的なパターン用の組み込みルールがあります
- Xec では明示的な定義が必要です（より明確になります）

## まとめ {#summary}

Make から Xec へ移行することで以下のメリットが得られます。
- ✅ 真のクロスプラットフォームサポート
- ✅ モダンな TypeScript プログラミング
- ✅ より優れたエラーハンドリングとデバッグ
- ✅ 統合されたリモート実行（SSH/Docker/K8s）
- ✅ 並列実行の制御
- ✅ 豊富なエコシステム統合

まずはシンプルなターゲットから始めて、複雑なビルドロジックを段階的に移行し、タスク自動化に対する Xec のモダンなアプローチのメリットを実感してください。
