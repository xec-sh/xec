---
title: "Chuyển đổi từ Make"
description: "Hướng dẫn toàn diện để chuyển đổi từ Makefile sang Xec"
slug: "/vi/docs/migration/from-make"
locale: "vi"
canonicalId: "migration/from-make"
canonicalSha256: "048a9540272153dc"
source_files:
  - packages/ops/src/config/task-manager.ts
  - apps/xec/src/commands/run.ts
  - packages/core/src/core/execution-engine.ts
---

# Chuyển đổi từ Make sang Xec {#migrating-from-make-to-xec}

## Tổng quan {#overview}

Hướng dẫn này giúp bạn chuyển đổi từ GNU Make và Makefile sang hệ thống tự động hóa tác vụ hiện đại của Xec. Dù Make đã là tiêu chuẩn trong nhiều thập kỷ, Xec cung cấp khả năng hỗ trợ đa nền tảng tốt hơn, tích hợp TypeScript, kiểm soát thực thi song song và trải nghiệm nhà phát triển hiện đại.

## Tại sao nên chuyển đổi từ Make? {#why-migrate-from-make}

### Hạn chế của Make {#make-limitations}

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

**Vấn đề:**
- Phụ thuộc nền tảng (thiên về Unix)
- Cú pháp cổ điển khắt khe giữa tab và dấu cách
- Khả năng gỡ lỗi hạn chế
- Không hỗ trợ sẵn TypeScript/JavaScript
- Quản lý phụ thuộc phức tạp
- Hỗ trợ kém trên Windows

### Ưu điểm của Xec {#xec-advantages}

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

**Lợi ích:**
- Thiết kế đa nền tảng ngay từ đầu
- Cú pháp YAML/TypeScript hiện đại
- Tích hợp sẵn thực thi song song
- Tích hợp SSH/Docker/K8s
- Xử lý lỗi và ghi nhật ký tốt hơn
- Dùng TypeScript cho các logic phức tạp

## Ánh xạ các khái niệm cốt lõi {#core-concepts-mapping}

### Thuật ngữ Make → Xec {#make--xec-terminology}

| Khái niệm Make | Tương đương trong Xec | Mô tả |
|----------------|-----------------------|-------|
| Target | Task | Đơn vị công việc cần thực thi |
| Prerequisites | needs/depends | Các phần phụ thuộc của tác vụ |
| Recipe | command/steps | Các lệnh cần thực thi |
| Variables | params/env | Các giá trị cấu hình |
| Pattern Rules | patterns/glob | Mẫu khớp tệp |
| .PHONY | (mặc định) | Tất cả tác vụ đều là phony theo mặc định |
| VPATH | cwd | Kiểm soát thư mục làm việc |
| Functions | TypeScript | Ngôn ngữ lập trình đầy đủ |

## Chuyển đổi các mẫu phổ biến {#common-patterns-migration}

### 1. Các target cơ bản {#1-basic-targets}

**Makefile:**
```makefile
.PHONY: hello clean

hello:
	echo "Hello, World!"

clean:
	rm -rf build/
	rm -f *.o *.tmp
```

**Tác vụ Xec:**
```yaml
tasks:
  hello:
    command: echo "Hello, World!"

  clean:
    steps:
      - command: rm -rf build/
      - command: rm -f *.o *.tmp
```

**Script Xec (Tốt hơn):**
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

### 2. Các phần phụ thuộc {#2-dependencies}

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

**Cấu hình Xec:**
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

### 3. Biến và phép thế {#3-variables-and-substitution}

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

**Xec với TypeScript:**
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

### 4. Quy tắc mẫu (Pattern Rules) {#4-pattern-rules}

**Makefile:**
```makefile
%.pdf: %.md
	pandoc $< -o $@

%.min.js: %.js
	uglify $< -o $@

%.gz: %
	gzip -c $< > $@
```

**Script Xec:**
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

### 5. Thực thi có điều kiện {#5-conditional-execution}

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

**Cấu hình Xec:**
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

**Script Xec:**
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

### 6. Thực thi song song {#6-parallel-execution}

**Makefile (Hạn chế):**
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

**Xec (Song song gốc):**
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

**Script Xec:**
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

## Chuyển đổi Makefile phức tạp {#complex-makefile-migration}

### Dự án C++ thực tế {#real-world-c-project}

**Makefile gốc:**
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

**Sau khi chuyển đổi sang Xec:**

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

## Các tính năng Make nâng cao {#advanced-make-features}

### 1. Tệp nhúng (Include Files) {#1-include-files}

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

### 2. Hàm và Macro {#2-functions-and-macros}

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

### 3. Tự động theo dõi phụ thuộc {#3-auto-dependencies}

**Makefile:**
```makefile
DEPS = $(OBJECTS:.o=.d)

%.d: %.cpp
	$(CXX) -MM $(CXXFLAGS) $< > $@

-include $(DEPS)
```

**Xec với build gia tăng (Incremental Rebuilds):**
```typescript
// Retain Make's dependency graph and header tracking. A hash of one .cpp file
// does not account for included headers, compiler options or toolchain changes.
await $`make --jobs=4 app`;
await $`npm run test:native`;
```

## Chiến lược chuyển đổi {#migration-strategy}

### Giai đoạn 1: Phân tích {#phase-1-analysis}
1. **Kiểm kê các target**: Liệt kê toàn bộ target trong Make và mục đích của chúng
2. **Lập bản đồ phụ thuộc**: Ghi lại quan hệ phụ thuộc giữa các target
3. **Xác định biến**: Liệt kê tất cả các biến và nơi sử dụng
4. **Tìm các mẫu quy tắc**: Xác định các pattern rules và hàm đang dùng

### Giai đoạn 2: Thiết lập {#phase-2-setup}
```bash
# Install Xec
npm install -g --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10

# Initialize configuration
xec new project

# Create scripts directory
mkdir -p scripts
```

### Giai đoạn 3: Chuyển đổi từng phần {#phase-3-incremental-migration}

**Giữ lại Makefile, thêm lớp bọc Xec:**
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

### Giai đoạn 4: Hoàn tất chuyển đổi {#phase-4-complete-migration}
1. Chuyển toàn bộ các target sang tác vụ Xec
2. Thay thế các quy tắc mẫu bằng script TypeScript
3. Cập nhật các pipeline CI/CD
4. Chỉ gỡ bỏ phần điều phối đã bị thay thế; giữ lại Make khi nó đảm nhiệm việc biên dịch gia tăng và theo dõi phụ thuộc.

## Tương thích trong quá trình chuyển đổi {#compatibility-during-migration}

### Script bọc (Wrapper Script) {#wrapper-script}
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

### Hỗ trợ song song {#dual-support}
```json
// package.json
{
  "scripts": {
    "make": "./make-compat.sh"
  }
}
```

## Lợi ích sau khi chuyển đổi {#benefits-after-migration}

### 1. Hỗ trợ đa nền tảng {#1-cross-platform-support}
```typescript
// Works on Windows, macOS, Linux
import { platform } from 'os';

const isWindows = platform() === 'win32';
const exe = isWindows ? '.exe' : '';

await $`gcc -o myapp${exe} src/*.c`;
```

### 2. Xử lý lỗi tốt hơn {#2-better-error-handling}
```typescript
const result = await $`gcc -o app src/*.c`.nothrow();

if (!result.ok) {
  console.error('Compilation failed:', result.stderr);
  // Send notification, create issue, etc.
  throw new Error(`Compilation failed with exit ${result.exitCode}`);
}
```

### 3. Trải nghiệm phát triển hiện đại {#3-modern-development-experience}
- TypeScript với tự động hoàn thành mã nguồn
- Hỗ trợ IDE đầy đủ
- Tích hợp gỡ lỗi trực tiếp
- Hệ sinh thái gói NPM phong phú

### 4. Thực thi song song nâng cao {#4-enhanced-parallelism}
```typescript
import { glob } from '@xec-sh/core';
const sources = await glob('src/**/*.cpp');
await $.parallel.map(sources,
  source => $`g++ -std=c++20 -c ${source} -o ${source.replace(/\.cpp$/, '.o')}`,
  { maxConcurrency: 4 }
);
```

## Các cạm bẫy thường gặp khi chuyển đổi {#common-migration-pitfalls}

### 1. Tab so với Dấu cách {#1-tab-vs-space}
- Make bắt buộc dùng ký tự tab cho các recipe
- Xec sử dụng chuẩn YAML/TypeScript thông thường

### 2. Sự khác biệt về Shell {#2-shell-differences}
- Make mặc định sử dụng `sh`
- Xec cung cấp các API thực thi nhất quán; tuy nhiên cú pháp shell và trình biên dịch được cài đặt vẫn khác nhau tùy nền tảng

### 3. Mở rộng biến {#3-variable-expansion}
- Make: `$(VAR)` hoặc `${VAR}`
- Xec: `${params.var}` hoặc các biến TypeScript

### 4. Quy tắc ngầm định {#4-implicit-rules}
- Make có sẵn các quy tắc ngầm định cho những mẫu phổ biến
- Xec yêu cầu khai báo tường minh (rõ ràng và dễ kiểm soát hơn)

## Tóm tắt {#summary}

Việc chuyển đổi từ Make sang Xec mang lại:
- ✅ Hỗ trợ đa nền tảng thực thụ
- ✅ Lập trình TypeScript hiện đại
- ✅ Xử lý lỗi và gỡ lỗi tốt hơn
- ✅ Tích hợp sẵn thực thi từ xa (SSH/Docker/K8s)
- ✅ Kiểm soát thực thi song song
- ✅ Tích hợp hệ sinh thái phong phú

Hãy bắt đầu từ các target đơn giản và dần dần chuyển đổi các logic build phức tạp để tận dụng trọn vẹn cách tiếp cận tự động hóa tác vụ hiện đại của Xec!
