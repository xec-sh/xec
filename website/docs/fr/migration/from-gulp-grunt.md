---
title: "Migrer depuis Gulp/Grunt"
description: "Guide pour migrer des exécuteurs de tâches Gulp ou Grunt vers Xec"
slug: "/fr/docs/migration/from-gulp-grunt"
locale: "fr"
canonicalId: "migration/from-gulp-grunt"
canonicalSha256: "b4a0f22940dd5150"
source_files:
  - apps/xec/src/commands/watch.ts
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# Migration de Gulp/Grunt vers Xec {#migrating-from-gulpgrunt-to-xec}

## Vue d'ensemble {#overview}

Ce guide vous aide à migrer depuis des exécuteurs de tâches JavaScript tels que Gulp et Grunt vers le système d'exécution moderne de Xec. Bien que Gulp et Grunt aient révolutionné l'outillage de build front-end, Xec offre une solution plus complète avec prise en charge de TypeScript, exécution multi-environnement et de meilleures performances.

## Pourquoi migrer depuis Gulp/Grunt ? {#why-migrate-from-gulpgrunt}

### Limitations de Gulp/Grunt {#gulpgrunt-limitations}

**Exemple Gulp :**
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

**Exemple Grunt :**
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

**Problèmes :**
- Fragmentation de l'écosystème de plugins
- Syntaxe de configuration complexe
- Flux gourmands en mémoire
- Limité à l'exécution locale
- Imbrication de callbacks dans les workflows complexes
- Charge de maintenance des plugins

### Avantages de Xec {#xec-advantages}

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

**Avantages :**
- TypeScript natif avec sûreté de typage
- Invocation directe d'outils (sans plugins d'encapsulation)
- Exécution multi-environnement
- Meilleures performances (sans surcharge de streaming)
- Modèles modernes async/await
- Surveillance de fichiers intégrée

## Correspondance des concepts de base {#core-concepts-mapping}

### Gulp/Grunt → Xec {#gulpgrunt--xec}

| Concept Gulp/Grunt | Équivalent Xec | Description |
|--------------------|----------------|-------------|
| Task | Task/Script | Unité de travail |
| gulp.src() | glob() | Sélection de fichiers |
| .pipe() | Tubes shell ou await | Chaînage de commandes |
| gulp.dest() | Opérations sur fichiers | Gestion des sorties |
| gulp.watch() | Commande watch | Surveillance de fichiers |
| gulp.series() | Étapes séquentielles | Ordonnancement des tâches |
| gulp.parallel() | Promise.all() | Exécution parallèle |
| Plugins | Outils directs | Aucune encapsulation nécessaire |

## Migrations de tâches courantes {#common-task-migrations}

### 1. Traitement des styles {#1-style-processing}

**Gulp :**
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

**Script Xec :**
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

### 2. Empaquetage JavaScript {#2-javascript-bundling}

**Grunt :**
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

**Script Xec :**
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

### 3. Optimisation des images {#3-image-optimization}

**Gulp :**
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

**Script Xec :**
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

### 4. Surveillance de fichiers {#4-file-watching}

**Gulp :**
<!-- doc-check: skip — Gulp or Grunt comparison uses its original task runner and plugins, not Xec -->
```javascript
gulp.task('watch', () => {
  gulp.watch('src/scss/**/*.scss', gulp.series('styles'));
  gulp.watch('src/js/**/*.js', gulp.series('scripts'));
  gulp.watch('src/images/**/*', gulp.series('images'));
});
```

**Configuration Xec :**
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

**Script Xec :**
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

### 5. Tâche de nettoyage {#5-clean-task}

**Grunt :**
<!-- doc-check: skip — Gulp or Grunt comparison uses its original task runner and plugins, not Xec -->
```javascript
grunt.initConfig({
  clean: {
    dist: ['dist/**/*', 'tmp/**/*'],
    cache: ['.sass-cache', 'node_modules/.cache']
  }
});
```

**Script Xec :**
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

## Migration de workflows complexes {#complex-workflow-migration}

### Exemple de workflow Gulp {#gulp-workflow-example}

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

### Migré vers Xec {#migrated-to-xec}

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

## Alternative par traitement de flux {#stream-processing-alternative}

Si vous préférez l'approche par flux de Gulp, vous pouvez créer des modèles similaires :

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

## Guide de remplacement des plugins {#plugin-replacement-guide}

### Plugins Gulp/Grunt courants → Outils directs {#common-gulpgrunt-plugins--direct-tools}

| Plugin Gulp/Grunt | Remplacement Xec | Exemple de commande |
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
| gulp-sourcemaps | Intégré aux outils | `esbuild --sourcemap` |

## Stratégie de migration {#migration-strategy}

### Phase 1 : Évaluation {#phase-1-assessment}
1. Lister toutes les tâches Gulp/Grunt
2. Identifier les dépendances de plugins
3. Associer les outils CLI équivalents
4. Planifier l'ordre de migration

### Phase 2 : Implémentation parallèle {#phase-2-parallel-implementation}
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

### Phase 3 : Migration incrémentale {#phase-3-incremental-migration}

**Semaines 1-2 : Tâches de base**
- Tâches de build
- Tâches de nettoyage
- Tâches de copie

**Semaines 3-4 : Workflows complexes**
- Tâches de surveillance (watch)
- Serveur de développement
- Builds de production

**Semaine 5 : Optimisation**
- Réglage des performances
- Exécution parallèle
- Gestion des erreurs

### Phase 4 : Nettoyage {#phase-4-cleanup}
- Supprimer les dépendances Gulp/Grunt
- Effacer les anciens fichiers de configuration
- Mettre à jour la documentation

## Comparaison des performances {#performance-comparison}

### Améliorations des temps de build {#build-time-improvements}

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

## Fonctionnalités avancées après migration {#advanced-features-after-migration}

### 1. Builds multi-environnements {#1-multi-environment-builds}

```typescript
// Build for different environments
const env = process.env.NODE_ENV || 'development';

await $`webpack --mode ${env}`;

if (env === 'production') {
  // Deploy to production servers
  await $.ssh('production-servers')`systemctl restart app`;
}
```

### 2. Traitement conditionnel {#2-conditional-processing}

```typescript
// Let the bundler own dependency invalidation; Xec owns the surrounding steps.
await $`npm run build`;
await $`npm run verify:assets`;
```

### 3. Exécution à distance {#3-remote-execution}

```typescript
// Build locally, deploy remotely
await $`npm run build`;
await $.ssh('staging-server')`docker build -t app .`;
await $.ssh('staging-server')`docker run -d app`;
```

## Problèmes courants lors de la migration {#common-migration-issues}

### 1. Dépendances aux plugins {#1-plugin-dependencies}
- Les plugins Gulp/Grunt peuvent offrir des fonctionnalités spécifiques
- Recherchez des alternatives CLI ou des paquets Node
- Certaines fonctionnalités peuvent nécessiter une implémentation sur mesure

### 2. Complexité de la configuration {#2-configuration-complexity}
- Les configurations Gulp/Grunt peuvent devenir très complexes
- Découpez-les en scripts plus petits et ciblés
- Utilisez TypeScript pour une meilleure organisation

### 3. Flux vs Promesses {#3-streaming-vs-promises}
- Gulp utilise massivement les flux (streams)
- Xec utilise les promesses / async-await
- Vous pouvez utiliser les streams Node si nécessaire

## Résumé {#summary}

Migrer de Gulp/Grunt vers Xec apporte :
- ✅ Utilisation directe des outils (sans surcouche de plugins)
- ✅ TypeScript avec sûreté de typage complète
- ✅ De meilleures performances grâce à la parallélisation
- ✅ Exécution multi-environnement
- ✅ Modèles modernes async/await
- ✅ Gestion simplifiée des dépendances

Commencez par migrer des tâches simples, puis déplacez progressivement les workflows complexes pour profiter des avantages de l'approche moderne de Xec !
