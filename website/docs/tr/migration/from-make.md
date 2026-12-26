---
title: "Make'ten Geçiş"
description: "Makefile'dan Xec'e geçiş için kapsamlı kılavuz"
slug: "/tr/docs/migration/from-make"
locale: "tr"
canonicalId: "migration/from-make"
canonicalSha256: "048a9540272153dc"
source_files:
  - packages/ops/src/config/task-manager.ts
  - apps/xec/src/commands/run.ts
  - packages/core/src/core/execution-engine.ts
---

# Make'ten Xec'e Geçiş {#migrating-from-make-to-xec}

## Genel Bakış {#overview}

Bu kılavuz GNU Make ve Makefile'lardan Xec'in modern görev otomasyon sistemine geçmenize yardımcı olur. Make onlarca yıldır standart olmuş olsa da Xec daha iyi çapraz platform desteği, TypeScript entegrasyonu, paralel yürütme kontrolü ve modern bir geliştirici deneyimi sunar.

## Neden Make'ten Geçilmeli? {#why-migrate-from-make}

### Make Kısıtlamaları {#make-limitations}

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

**Sorunlar:**
- Platforma özgüdür (Unix merkezlidir)
- Sekme (tab) ile boşluk farkına dayalı karmaşık sözdizimi
- Sınırlı hata ayıklama yetenekleri
- Yerleşik TypeScript/JavaScript desteği yoktur
- Karmaşık bağımlılık yönetimi
- Zayıf Windows desteği

### Xec Avantajları {#xec-advantages}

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

**Avantajlar:**
- Tasarım gereği çapraz platformdur
- Modern YAML/TypeScript sözdizimi
- Yerleşik paralel yürütme
- SSH/Docker/K8s entegrasyonu
- Daha iyi hata yönetimi ve günlükleme
- Karmaşık mantık için TypeScript

## Temel Kavram Eşleştirmesi {#core-concepts-mapping}

### Make → Xec Terminolojisi {#make--xec-terminology}

| Make Kavramı | Xec Karşılığı | Açıklama |
|--------------|----------------|-------------|
| Target | Task | Çalıştırılacak iş birimi |
| Prerequisites | needs/depends | Görev bağımlılıkları |
| Recipe | command/steps | Çalıştırılacak komutlar |
| Variables | params/env | Yapılandırma değerleri |
| Pattern Rules | patterns/glob | Dosya eşleştirme desenleri |
| .PHONY | (default) | Tüm görevler varsayılan olarak phony kabul edilir |
| VPATH | cwd | Çalışma dizini kontrolü |
| Functions | TypeScript | Tam programlama dili |

## Yaygın Desenlerin Geçişi {#common-patterns-migration}

### 1. Temel Hedefler {#1-basic-targets}

**Makefile:**
```makefile
.PHONY: hello clean

hello:
	echo "Hello, World!"

clean:
	rm -rf build/
	rm -f *.o *.tmp
```

**Xec Görevleri:**
```yaml
tasks:
  hello:
    command: echo "Hello, World!"

  clean:
    steps:
      - command: rm -rf build/
      - command: rm -f *.o *.tmp
```

**Xec Betiği (Daha İyi):**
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

### 2. Bağımlılıklar {#2-dependencies}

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

**Xec Yapılandırması:**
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

### 3. Değişkenler ve Yerine Koyma {#3-variables-and-substitution}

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

**TypeScript ile Xec:**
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

### 4. Desen Kuralları {#4-pattern-rules}

**Makefile:**
```makefile
%.pdf: %.md
	pandoc $< -o $@

%.min.js: %.js
	uglify $< -o $@

%.gz: %
	gzip -c $< > $@
```

**Xec Betiği:**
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

### 5. Koşullu Yürütme {#5-conditional-execution}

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

**Xec Yapılandırması:**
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

**Xec Betiği:**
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

### 6. Paralel Yürütme {#6-parallel-execution}

**Makefile (Sınırlı):**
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

**Xec (Yerel Paralel):**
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

**Xec Betiği:**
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

## Karmaşık Makefile Geçişi {#complex-makefile-migration}

### Gerçek Dünya C++ Projesi {#real-world-c-project}

**Özgün Makefile:**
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

**Xec'e Taşınmış Hali:**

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

## Gelişmiş Make Özellikleri {#advanced-make-features}

### 1. Dosya Dahil Etme {#1-include-files}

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

### 2. Fonksiyonlar ve Makrolar {#2-functions-and-macros}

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

### 3. Otomatik Bağımlılıklar {#3-auto-dependencies}

**Makefile:**
```makefile
DEPS = $(OBJECTS:.o=.d)

%.d: %.cpp
	$(CXX) -MM $(CXXFLAGS) $< > $@

-include $(DEPS)
```

**Artımlı Yeniden Derlemelerle Xec:**
```typescript
// Retain Make's dependency graph and header tracking. A hash of one .cpp file
// does not account for included headers, compiler options or toolchain changes.
await $`make --jobs=4 app`;
await $`npm run test:native`;
```

## Geçiş Stratejisi {#migration-strategy}

### Aşama 1: Analiz {#phase-1-analysis}
1. **Hedef Envanteri Çıkarın**: Tüm Make hedeflerini ve amaçlarını listeleyin
2. **Bağımlılıkları Haritalayın**: Hedef bağımlılıklarını belgeleyin
3. **Değişkenleri Belirleyin**: Tüm değişkenleri ve kullanımlarını listeleyin
4. **Desenleri Bulun**: Desen kurallarını ve fonksiyonları belirleyin

### Aşama 2: Kurulum {#phase-2-setup}
```bash
# Install Xec
npm install -g --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10

# Initialize configuration
xec new project

# Create scripts directory
mkdir -p scripts
```

### Aşama 3: Kademeli Geçiş {#phase-3-incremental-migration}

**Makefile'ı koruyun, Xec sarmalayıcısı ekleyin:**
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

### Aşama 4: Tam Geçiş {#phase-4-complete-migration}
1. Tüm hedefleri Xec görevlerine dönüştürün
2. Desen kurallarını TypeScript betikleriyle değiştirin
3. CI/CD ardışık düzenlerini (pipeline) güncelleyin
4. Yalnızca yerini aldığı orkestrasyonu kaldırın; artımlı derleme ve bağımlılık takibinin sahibi Make olduğunda onu koruyun.

## Geçiş Sırasında Uyumluluk {#compatibility-during-migration}

### Sarmalayıcı Betik {#wrapper-script}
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

### Çift Taraflı Destek {#dual-support}
```json
// package.json
{
  "scripts": {
    "make": "./make-compat.sh"
  }
}
```

## Geçiş Sonrası Avantajlar {#benefits-after-migration}

### 1. Çapraz Platform Desteği {#1-cross-platform-support}
```typescript
// Works on Windows, macOS, Linux
import { platform } from 'os';

const isWindows = platform() === 'win32';
const exe = isWindows ? '.exe' : '';

await $`gcc -o myapp${exe} src/*.c`;
```

### 2. Daha İyi Hata Yönetimi {#2-better-error-handling}
```typescript
const result = await $`gcc -o app src/*.c`.nothrow();

if (!result.ok) {
  console.error('Compilation failed:', result.stderr);
  // Send notification, create issue, etc.
  throw new Error(`Compilation failed with exit ${result.exitCode}`);
}
```

### 3. Modern Geliştirme Deneyimi {#3-modern-development-experience}
- Otomatik tamamlama destekli TypeScript
- Düzgün IDE desteği
- Tümleşik hata ayıklama
- NPM paket ekosistemi

### 4. Gelişmiş Paralellik {#4-enhanced-parallelism}
```typescript
import { glob } from '@xec-sh/core';
const sources = await glob('src/**/*.cpp');
await $.parallel.map(sources,
  source => $`g++ -std=c++20 -c ${source} -o ${source.replace(/\.cpp$/, '.o')}`,
  { maxConcurrency: 4 }
);
```

## Yaygın Geçiş Tuzakları {#common-migration-pitfalls}

### 1. Sekme ve Boşluk Farkı {#1-tab-vs-space}
- Make, tarifler (recipes) için sekme (tab) gerektirir
- Xec standart YAML/TypeScript kullanır

### 2. Kabuk Farklılıkları {#2-shell-differences}
- Make varsayılan olarak `sh` kullanır
- Xec tutarlı yürütme API'leri sağlar; kabuk sözdizimi ve yüklü derleyiciler yine de platforma göre değişir

### 3. Değişken Açılımı {#3-variable-expansion}
- Make: `$(VAR)` veya `${VAR}`
- Xec: `${params.var}` veya TypeScript değişkenleri

### 4. Örtük Kurallar {#4-implicit-rules}
- Make yaygın desenler için yerleşik kurallara sahiptir
- Xec açık tanımlamalar gerektirir (daha fazla netlik sağlar)

## Özet {#summary}

Make'ten Xec'e geçmek şunları sağlar:
- ✅ Gerçek çapraz platform desteği
- ✅ Modern TypeScript programlama
- ✅ Daha iyi hata yönetimi ve hata ayıklama
- ✅ Tümleşik uzak yürütme (SSH/Docker/K8s)
- ✅ Paralel yürütme kontrolü
- ✅ Zengin ekosistem entegrasyonu

Görev otomasyonuna yönelik Xec'in modern yaklaşımının tüm avantajlarını deneyimlemek için basit hedeflerle başlayın ve karmaşık derleme mantığını kademeli olarak taşıyın!
