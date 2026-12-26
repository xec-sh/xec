---
title: "Di chuyển từ Gulp/Grunt"
description: "Hướng dẫn di chuyển từ trình chạy tác vụ Gulp hoặc Grunt sang Xec"
slug: "/vi/docs/migration/from-gulp-grunt"
locale: "vi"
canonicalId: "migration/from-gulp-grunt"
canonicalSha256: "b4a0f22940dd5150"
source_files:
  - apps/xec/src/commands/watch.ts
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# Di chuyển từ Gulp/Grunt sang Xec {#migrating-from-gulpgrunt-to-xec}

## Tổng quan {#overview}

Hướng dẫn này giúp bạn di chuyển từ các trình chạy tác vụ JavaScript như Gulp và Grunt sang hệ thống thực thi hiện đại của Xec. Trong khi Gulp và Grunt đã cách mạng hóa công cụ build giao diện (front-end), Xec cung cấp một giải pháp toàn diện hơn với hỗ trợ TypeScript, thực thi đa môi trường và hiệu năng tốt hơn.

## Tại sao nên di chuyển từ Gulp/Grunt? {#why-migrate-from-gulpgrunt}

### Hạn chế của Gulp/Grunt {#gulpgrunt-limitations}

**Ví dụ Gulp:**
<!-- doc-check: skip — Gulp or Grunt comparison uses its original task runner and plugins, not Xec -->
```javascript
// gulpfile.js
const gulp = require('gulp');
const sass = require('gulp-sass');
const uglify = require('gulp-uglify');
const concat = require('gulp-concat');

gulp.task('styles', () => {
  return gulp.src('src/scss/**/*.scss')
    .pipe(sass().on('error', sass.logError))
    .pipe(concat('app.css'))
    .pipe(gulp.dest('dist/css'));
});

gulp.task('scripts', () => {
  return gulp.src('src/js/**/*.js')
    .pipe(uglify())
    .pipe(concat('app.js'))
    .pipe(gulp.dest('dist/js'));
});

gulp.task('default', gulp.series('styles', 'scripts'));
```

**Ví dụ Grunt:**
<!-- doc-check: skip — Gulp or Grunt comparison uses its original task runner and plugins, not Xec -->
```javascript
// Gruntfile.js
module.exports = function(grunt) {
  grunt.initConfig({
    sass: {
      dist: {
        files: {
          'dist/css/app.css': 'src/scss/main.scss'
        }
      }
    },
    uglify: {
      dist: {
        files: {
          'dist/js/app.js': ['src/js/**/*.js']
        }
      }
    },
    watch: {
      styles: {
        files: ['src/scss/**/*.scss'],
        tasks: ['sass']
      }
    }
  });

  grunt.loadNpmTasks('grunt-sass');
  grunt.loadNpmTasks('grunt-contrib-uglify');
  grunt.loadNpmTasks('grunt-contrib-watch');

  grunt.registerTask('default', ['sass', 'uglify']);
};
```

**Các vấn đề:**
- Hệ sinh thái plugin phân mảnh
- Cú pháp cấu hình phức tạp
- Truyền phát (streaming) tiêu tốn nhiều bộ nhớ
- Giới hạn ở việc thực thi cục bộ
- Tình trạng lồng callback phức tạp (callback hell) trong các quy trình phức tạp
- Gánh nặng bảo trì các plugin

### Ưu điểm của Xec {#xec-advantages}

```typescript
// scripts/build.ts
import { $, glob } from '@xec-sh/core';

// Compile styles
async function buildStyles() {
  await $`sass src/scss/main.scss dist/css/app.css --compressed`;
  console.log('✅ Styles compiled');
}

// Build scripts
async function buildScripts() {
  const files = await glob('src/js/**/*.js');
  await $`esbuild ${files.join(' ')} --bundle --minify --outfile=dist/js/app.js`;
  console.log('✅ Scripts bundled');
}

// Run both in parallel
await Promise.all([buildStyles(), buildScripts()]);
```

**Lợi ích:**
- TypeScript thuần túy với an toàn kiểu (type safety)
- Gọi trực tiếp công cụ (không cần plugin bọc ngoài)
- Thực thi đa môi trường
- Hiệu năng tốt hơn (không có chi phí phụ trội từ streaming)
- Mô hình async/await hiện đại
- Tích hợp sẵn theo dõi tệp (file watching)

## Ánh xạ các khái niệm cốt lõi {#core-concepts-mapping}

### Gulp/Grunt → Xec {#gulpgrunt--xec}

| Khái niệm Gulp/Grunt | Tương đương trong Xec | Mô tả |
|--------------------|----------------|-------------|
| Task | Task/Script | Đơn vị công việc |
| gulp.src() | glob() | Chọn tệp |
| .pipe() | Shell pipes hoặc await | Nối chuỗi lệnh |
| gulp.dest() | Các thao tác tệp | Xử lý đầu ra |
| gulp.watch() | lệnh watch | Giám sát tệp |
| gulp.series() | Các bước tuần tự | Sắp xếp thứ tự tác vụ |
| gulp.parallel() | Promise.all() | Thực thi song song |
| Plugins | Công cụ trực tiếp | Không cần trình bao bọc |

## Di chuyển các tác vụ phổ biến {#common-task-migrations}

### 1. Xử lý Style {#1-style-processing}

**Gulp:**
<!-- doc-check: skip — Gulp or Grunt comparison uses its original task runner and plugins, not Xec -->
```javascript
const sass = require('gulp-sass')(require('sass'));
const autoprefixer = require('gulp-autoprefixer');
const cleanCSS = require('gulp-clean-css');

gulp.task('styles', () => {
  return gulp.src('src/scss/**/*.scss')
    .pipe(sass().on('error', sass.logError))
    .pipe(autoprefixer())
    .pipe(cleanCSS())
    .pipe(gulp.dest('dist/css'));
});
```

**Kịch bản Xec:**
```typescript
// scripts/styles.ts
import { $, glob } from '@xec-sh/core';
import path from 'path';
import { pathToFileURL } from 'node:url';

export async function buildStyles() {
  const sassFiles = await glob('src/scss/**/*.scss');

  for (const file of sassFiles) {
    const output = file
      .replace('src/scss', 'dist/css')
      .replace('.scss', '.css');

    // Compile SASS, add prefixes, and minify
    await $`sass ${file} ${output} --compressed`;
    await $`postcss ${output} --use autoprefixer -o ${output}`;
  }

  console.log(`✅ Compiled ${sassFiles.length} style files`);
}

// Run when invoked as the entry script (`xec run scripts/styles.ts`),
// stay quiet when imported. The loader adds a cache-busting query to
// the entry URL, hence the split.
if (import.meta.url.split('?')[0] === pathToFileURL(__filename).href) {
  await buildStyles();
}
```

### 2. Đóng gói JavaScript {#2-javascript-bundling}

**Grunt:**
<!-- doc-check: skip — Gulp or Grunt comparison uses its original task runner and plugins, not Xec -->
```javascript
grunt.initConfig({
  concat: {
    dist: {
      src: ['src/js/lib/*.js', 'src/js/app.js'],
      dest: 'dist/js/bundle.js'
    }
  },
  uglify: {
    dist: {
      files: {
        'dist/js/bundle.min.js': ['dist/js/bundle.js']
      }
    }
  },
  babel: {
    options: {
      presets: ['@babel/preset-env']
    },
    dist: {
      files: {
        'dist/js/app.js': 'src/js/app.js'
      }
    }
  }
});
```

**Kịch bản Xec:**
```typescript
// scripts/bundle.ts
import { $, glob } from '@xec-sh/core';

export async function bundleScripts() {
  // Use modern bundler instead of concat/uglify
  await $`esbuild src/js/app.js \
    --bundle \
    --minify \
    --sourcemap \
    --target=es2020 \
    --outfile=dist/js/bundle.min.js`;

  // Or use webpack/rollup if preferred
  // await $`webpack --mode production`;

  console.log('✅ JavaScript bundled and minified');
}
```

### 3. Tối ưu hóa hình ảnh {#3-image-optimization}

**Gulp:**
<!-- doc-check: skip — Gulp or Grunt comparison uses its original task runner and plugins, not Xec -->
```javascript
const imagemin = require('gulp-imagemin');

gulp.task('images', () => {
  return gulp.src('src/images/**/*')
    .pipe(imagemin([
      imagemin.gifsicle({interlaced: true}),
      imagemin.mozjpeg({quality: 75}),
      imagemin.optipng({optimizationLevel: 5}),
      imagemin.svgo()
    ]))
    .pipe(gulp.dest('dist/images'));
});
```

**Kịch bản Xec:**
```typescript
// scripts/images.ts
import { $, glob } from '@xec-sh/core';
import path from 'path';
import { mkdir } from 'fs/promises';

export async function optimizeImages() {
  const images = await glob('src/images/**/*.{jpg,png,gif,svg}');

  // Ensure output directory exists
  await mkdir('dist/images', { recursive: true });

  // Process images in parallel with concurrency limit
  const batchSize = 5;
  for (let i = 0; i < images.length; i += batchSize) {
    const batch = images.slice(i, i + batchSize);

    await Promise.all(batch.map(async (image) => {
      const output = image.replace('src/', 'dist/');
      const dir = path.dirname(output);

      await mkdir(dir, { recursive: true });

      // Use sharp or imagemin CLI
      await $`imagemin ${image} --out-dir=${dir}`;
    }));
  }

  console.log(`✅ Optimized ${images.length} images`);
}
```

### 4. Theo dõi tệp {#4-file-watching}

**Gulp:**
<!-- doc-check: skip — Gulp or Grunt comparison uses its original task runner and plugins, not Xec -->
```javascript
gulp.task('watch', () => {
  gulp.watch('src/scss/**/*.scss', gulp.series('styles'));
  gulp.watch('src/js/**/*.js', gulp.series('scripts'));
  gulp.watch('src/images/**/*', gulp.series('images'));
});
```

**Cấu hình Xec:**
```yaml
# .xec/config.yaml
tasks:
  watch:styles:
    command: xec watch local "src/scss/**/*.scss" --command "xec build:styles"

  watch:scripts:
    command: xec watch local "src/js/**/*.js" --command "xec build:scripts"

  watch:all:
    parallel: true
    steps:
      - command: xec watch:styles
      - command: xec watch:scripts
```

**Kịch bản Xec:**
```typescript
// scripts/watch.ts
import { $ } from '@xec-sh/core';

// File watching is a CLI capability (`xec watch`), not a core JS API —
// run one watcher per pattern, each driving its own build task
await Promise.all([
  $`xec watch local "src/scss/**/*.scss" --command "xec build:styles"`,
  $`xec watch local "src/js/**/*.js" --command "xec build:scripts"`,
  $`xec watch local "src/images/**/*" --command "xec optimize:images"`
]);

console.log('👀 Watching for changes...');
```

### 5. Tác vụ dọn dẹp {#5-clean-task}

**Grunt:**
<!-- doc-check: skip — Gulp or Grunt comparison uses its original task runner and plugins, not Xec -->
```javascript
grunt.initConfig({
  clean: {
    dist: ['dist/**/*', 'tmp/**/*'],
    cache: ['.sass-cache', 'node_modules/.cache']
  }
});
```

**Kịch bản Xec:**
```typescript
// scripts/clean.ts
import { rm } from 'fs/promises';
import { $, glob } from '@xec-sh/core';

export async function clean() {
  const dirs = ['dist', 'tmp', '.sass-cache', 'node_modules/.cache'];

  await Promise.all(
    dirs.map(dir =>
      rm(dir, { recursive: true, force: true })
    )
  );

  // Clean specific file patterns
  const tempFiles = await glob('**/*.tmp');
  await Promise.all(
    tempFiles.map(file => rm(file))
  );

  console.log('🧹 Cleaned build artifacts');
}
```

## Di chuyển quy trình làm việc phức tạp {#complex-workflow-migration}

### Ví dụ quy trình Gulp {#gulp-workflow-example}

<!-- doc-check: skip — Gulp or Grunt comparison uses its original task runner and plugins, not Xec -->
```javascript
// gulpfile.js
const gulp = require('gulp');
const sass = require('gulp-sass');
const browserSync = require('browser-sync').create();
const useref = require('gulp-useref');
const gulpIf = require('gulp-if');
const uglify = require('gulp-uglify');
const cssnano = require('gulp-cssnano');
const del = require('del');
const runSequence = require('run-sequence');

// Development tasks
gulp.task('sass', () => {
  return gulp.src('app/scss/**/*.scss')
    .pipe(sass())
    .pipe(gulp.dest('app/css'))
    .pipe(browserSync.reload({
      stream: true
    }));
});

gulp.task('browserSync', () => {
  browserSync.init({
    server: {
      baseDir: 'app'
    }
  });
});

gulp.task('watch', ['browserSync', 'sass'], () => {
  gulp.watch('app/scss/**/*.scss', ['sass']);
  gulp.watch('app/*.html', browserSync.reload);
  gulp.watch('app/js/**/*.js', browserSync.reload);
});

// Production tasks
gulp.task('useref', () => {
  return gulp.src('app/*.html')
    .pipe(useref())
    .pipe(gulpIf('*.js', uglify()))
    .pipe(gulpIf('*.css', cssnano()))
    .pipe(gulp.dest('dist'));
});

gulp.task('images', () => {
  return gulp.src('app/images/**/*.+(png|jpg|gif|svg)')
    .pipe(imagemin())
    .pipe(gulp.dest('dist/images'));
});

gulp.task('fonts', () => {
  return gulp.src('app/fonts/**/*')
    .pipe(gulp.dest('dist/fonts'));
});

gulp.task('clean:dist', () => {
  return del.sync('dist');
});

gulp.task('build', (callback) => {
  runSequence('clean:dist',
    ['sass', 'useref', 'images', 'fonts'],
    callback
  );
});

gulp.task('default', ['watch']);
```

### Đã di chuyển sang Xec {#migrated-to-xec}

```yaml
# .xec/config.yaml
tasks:
  dev:
    description: Start development server with watch
    parallel: true
    steps:
      - name: Build styles
        command: xec build:styles --watch
      - name: Start server
        command: xec serve

  build:
    description: Production build
    steps:
      - name: Clean
        command: xec clean
      - name: Build assets
        parallel: true
        steps:
          - command: xec build:styles --production
          - command: xec build:scripts --production
          - command: xec optimize:images
          - command: xec copy:fonts
      - name: Generate HTML
        command: xec build:html

  serve:
    command: browser-sync start --server app --files "app/**/*"
```

```typescript
// scripts/build.ts
import { $, glob } from '@xec-sh/core';
import * as fs from 'node:fs/promises';
import path from 'path';

// --watch is also a flag of `xec run` itself — pass it to the script
// as `xec run scripts/build.ts -- --watch`
const isProduction = args.includes('--production');
const isWatch = args.includes('--watch');

export async function buildStyles() {
  const sassFiles = await glob('app/scss/**/*.scss');

  for (const file of sassFiles) {
    const output = file
      .replace('app/scss', isProduction ? 'dist/css' : 'app/css')
      .replace('.scss', '.css');

    const commands = [
      `sass ${file} ${output}`,
      isProduction && `postcss ${output} --use cssnano -o ${output}`
    ].filter(Boolean);

    for (const cmd of commands) {
      await $`${cmd}`;
    }
  }

  console.log('✅ Styles built');
}

export async function buildScripts() {
  const target = isProduction ? 'dist' : 'app';

  await $`esbuild app/js/main.js \
    --bundle \
    ${isProduction ? '--minify' : ''} \
    --sourcemap \
    --outfile=${target}/js/bundle.js`;

  console.log('✅ Scripts built');
}

export async function buildHtml() {
  const html = await fs.readFile('app/index.html', 'utf-8');

  // Simple asset processing
  const processed = html
    .replace(/<!-- build:css (.+?) -->/g, '<link rel="stylesheet" href="$1">')
    .replace(/<!-- build:js (.+?) -->/g, '<script src="$1"></script>');

  await fs.writeFile('dist/index.html', processed);
  console.log('✅ HTML processed');
}

export async function optimizeImages() {
  const images = await glob('app/images/**/*.{jpg,png,gif,svg}');

  await Promise.all(
    images.map(async (image) => {
      const output = image.replace('app/', 'dist/');
      await fs.mkdir(path.dirname(output), { recursive: true });
      await $`imagemin ${image} --out-dir=${path.dirname(output)}`;
    })
  );

  console.log(`✅ Optimized ${images.length} images`);
}

export async function copyFonts() {
  await $`xec copy app/fonts/ dist/fonts/`;
  console.log('✅ Fonts copied');
}

export async function clean() {
  await fs.rm('dist', { recursive: true, force: true });
  console.log('🧹 Cleaned dist directory');
}

// Main build orchestration
export async function build() {
  await clean();

  await Promise.all([
    buildStyles(),
    buildScripts(),
    optimizeImages(),
    copyFonts()
  ]);

  await buildHtml();

  console.log('🎉 Build complete!');
}

// Watch mode — delegates to the CLI's file watcher, one process per pattern
if (isWatch) {
  await Promise.all([
    $`xec watch local "app/scss/**/*.scss" --command "xec build:styles"`,
    $`xec watch local "app/js/**/*.js" --command "xec build:scripts"`,
    $`xec watch local "app/images/**/*" --command "xec optimize:images"`
  ]);

  console.log('👀 Watching for changes...');
}
```

## Giải pháp thay thế xử lý luồng (Stream Processing) {#stream-processing-alternative}

Nếu bạn ưa thích cách tiếp cận dạng luồng của Gulp, bạn có thể tạo các mẫu tương tự:

```typescript
import { pipeline } from 'node:stream/promises';
import { createReadStream, createWriteStream } from 'node:fs';
import { createGzip } from 'node:zlib';

// Compression is a stream transform. Minification needs a parser, not a
// transform that parses independent chunks of a JavaScript source file.
await pipeline(
  createReadStream('dist/app.js'),
  createGzip(),
  createWriteStream('dist/app.js.gz')
);
```

## Hướng dẫn thay thế Plugin {#plugin-replacement-guide}

### Các Plugin Gulp/Grunt phổ biến → Công cụ trực tiếp {#common-gulpgrunt-plugins--direct-tools}

| Plugin Gulp/Grunt | Thay thế trong Xec | Ví dụ lệnh |
|-------------------|-----------------|-----------------|
| gulp-sass | sass CLI | `sass input.scss output.css` |
| gulp-uglify | terser/esbuild | `terser input.js -o output.js` |
| gulp-concat | cat/esbuild | `cat file1.js file2.js > bundle.js` |
| gulp-autoprefixer | postcss | `postcss file.css --use autoprefixer` |
| gulp-imagemin | imagemin-cli | `imagemin images/* --out-dir=dist` |
| gulp-babel | babel CLI | `babel src -d dist` |
| gulp-eslint | eslint | `eslint src/**/*.js` |
| gulp-rename | mv/cp | `cp file.js file.min.js` |
| browser-sync | browser-sync | `browser-sync start` |
| gulp-sourcemaps | Tích hợp sẵn trong công cụ | `esbuild --sourcemap` |

## Chiến lược di chuyển {#migration-strategy}

### Giai đoạn 1: Đánh giá {#phase-1-assessment}
1. Liệt kê tất cả các tác vụ Gulp/Grunt
2. Xác định các phần phụ thuộc plugin
3. Ánh xạ sang các công cụ CLI tương đương
4. Lên kế hoạch thứ tự di chuyển

### Giai đoạn 2: Triển khai song song {#phase-2-parallel-implementation}
```json
// package.json - Keep both during transition
{
  "scripts": {
    "build:gulp": "gulp build",
    "build:xec": "xec build",
    "build": "npm run build:xec"
  }
}
```

### Giai đoạn 3: Di chuyển từng bước {#phase-3-incremental-migration}

**Tuần 1-2: Các tác vụ cốt lõi**
- Tác vụ build
- Tác vụ dọn dẹp (clean)
- Tác vụ sao chép (copy)

**Tuần 3-4: Các quy trình phức tạp**
- Tác vụ theo dõi (watch)
- Máy chủ phát triển (development server)
- Bản build production

**Tuần 5: Tối ưu hóa**
- Tinh chỉnh hiệu năng
- Thực thi song song
- Xử lý lỗi

### Giai đoạn 4: Dọn dẹp {#phase-4-cleanup}
- Gỡ bỏ các phần phụ thuộc Gulp/Grunt
- Xóa các tệp cấu hình cũ
- Cập nhật tài liệu

## So sánh hiệu năng {#performance-comparison}

### Cải thiện thời gian build {#build-time-improvements}

```typescript
import { performance } from 'node:perf_hooks';
const started = performance.now();
await $.parallel.all([
  $`npm run build:styles`,
  $`npm run build:scripts`,
  $`npm run build:images`
], { maxConcurrency: 3 });
console.log(`Build completed in ${(performance.now() - started) / 1000}s`);
// Compare on the same inputs, tool versions and cache state; no speedup is guaranteed.
```

## Các tính năng nâng cao sau khi di chuyển {#advanced-features-after-migration}

### 1. Build đa môi trường {#1-multi-environment-builds}

```typescript
// Build for different environments
const env = process.env.NODE_ENV || 'development';

await $`webpack --mode ${env}`;

if (env === 'production') {
  // Deploy to production servers
  await $.ssh('production-servers')`systemctl restart app`;
}
```

### 2. Xử lý có điều kiện {#2-conditional-processing}

```typescript
// Let the bundler own dependency invalidation; Xec owns the surrounding steps.
await $`npm run build`;
await $`npm run verify:assets`;
```

### 3. Thực thi từ xa {#3-remote-execution}

```typescript
// Build locally, deploy remotely
await $`npm run build`;
await $.ssh('staging-server')`docker build -t app .`;
await $.ssh('staging-server')`docker run -d app`;
```

## Các vấn đề thường gặp khi di chuyển {#common-migration-issues}

### 1. Phần phụ thuộc Plugin {#1-plugin-dependencies}
- Các plugin Gulp/Grunt có thể có những tính năng đặc thù
- Tìm kiếm các công cụ CLI thay thế hoặc gói Node
- Một số chức năng có thể cần tự triển khai tùy chỉnh

### 2. Độ phức tạp của cấu hình {#2-configuration-complexity}
- Cấu hình Gulp/Grunt có thể rất phức tạp
- Hãy chia nhỏ thành các kịch bản nhỏ hơn, tập trung hơn
- Sử dụng TypeScript để tổ chức mã nguồn tốt hơn

### 3. Streaming so với Promises {#3-streaming-vs-promises}
- Gulp sử dụng rộng rãi các stream
- Xec sử dụng promises/async-await
- Có thể dùng Node streams khi cần thiết

## Tóm tắt {#summary}

Việc di chuyển từ Gulp/Grunt sang Xec mang lại:
- ✅ Sử dụng trực tiếp công cụ (không tốn chi phí plugin)
- ✅ TypeScript với an toàn kiểu đầy đủ
- ✅ Hiệu năng tốt hơn nhờ song song hóa
- ✅ Thực thi đa môi trường
- ✅ Mô hình async/await hiện đại
- ✅ Quản lý phần phụ thuộc đơn giản hơn

Hãy bắt đầu bằng việc di chuyển các tác vụ đơn giản, sau đó chuyển dần các quy trình phức tạp để trải nghiệm lợi ích từ cách tiếp cận hiện đại của Xec!
