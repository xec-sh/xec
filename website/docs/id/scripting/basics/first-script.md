---
title: "Skrip Pertama"
description: "Menulis dan menjalankan skrip Xec pertama Anda"
slug: "/id/docs/scripting/basics/first-script"
locale: "id"
canonicalId: "scripting/basics/first-script"
canonicalSha256: "38def13edfa44453"
---

# Menulis Skrip Xec Pertama Anda {#writing-your-first-xec-script}

Skrip Xec adalah berkas JavaScript atau TypeScript yang mengeksekusi perintah di lingkungan lokal maupun jarak jauh. Panduan ini memandu Anda membuat skrip pertama Anda.

## Struktur Skrip Dasar {#basic-script-structure}

Skrip Xec minimal hanyalah berkas JavaScript atau TypeScript yang menggunakan template literal `$` untuk eksekusi perintah:

```javascript
// hello.js
import { $ } from '@xec-sh/core';

// Execute a simple command
await $`echo "Hello from Xec!"`;

// Get the current directory
const pwd = await $`pwd`.text();
console.log(`Current directory: ${pwd}`);
```

## Menjalankan Skrip Anda {#running-your-script}

Eksekusi skrip Anda menggunakan perintah `xec run`:

```bash
xec run hello.js
```

## Argumen Skrip {#script-arguments}

Skrip menerima argumen baris perintahnya sebagai variabel global `args`:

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

Jalankan dengan argumen:
```bash
xec greet.js Alice
# Output: Hello, Alice!
```

## Dukungan TypeScript {#typescript-support}

Xec memuat skrip TypeScript tanpa langkah kompilasi terpisah. Transpilasi saat runtime tidak menggantikan validasi `tsc --noEmit`:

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

## Pola Async/Await {#asyncawait-patterns}

Semua eksekusi perintah bersifat asinkron dan mengembalikan promise:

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

## Bekerja dengan Output {#working-with-output}

Perintah mengembalikan objek dengan stdout, stderr, dan kode keluar:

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

## Variabel Konteks Skrip {#script-context-variables}

Selain `$` dan variabel global utilitas, skrip yang terikat target mendapatkan `$target` dan
`$targetInfo` (lihat
[Konteks Eksekusi Skrip](./execution-context.md)):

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

## Skrip Interaktif {#interactive-scripts}

Skrip dapat menggunakan prompt untuk interaksi pengguna:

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

## Mode Pantau {#watch-mode}

Jalankan skrip dalam mode pantau (watch mode) untuk mengeksekusi ulang secara otomatis saat berkas berubah:

```bash
xec run script.js --watch
```

Skrip Anda akan berjalan ulang setiap kali Anda menyimpan perubahan, sehingga iterasi pengembangan menjadi lebih cepat.

## Gaya Spinner {#spinner-styles}

Xec menyediakan beberapa gaya spinner bawaan dengan fallback otomatis untuk berbagai lingkungan terminal:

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

Setiap gaya secara otomatis menyesuaikan diri dengan baik di terminal non-Unicode:

- **Terminal Unicode**: Frame animasi penuh dengan pengaturan waktu optimal
- **Terminal ASCII**: Frame fallback yang disederhanakan dengan jeda yang disesuaikan
- **Lingkungan CI**: Dioptimalkan untuk keterbacaan log

## Langkah Selanjutnya {#next-steps}

- Pelajari tentang [konteks eksekusi](./execution-context.md) dan bekerja dengan target
- Jelajahi [pola eksekusi perintah](./command-execution.md) untuk penggunaan tingkat lanjut
- Siapkan [konfigurasi TypeScript](./typescript-setup.md) untuk keamanan tipe yang lebih baik
- Temukan [pola penanganan kesalahan](../patterns/error-handling.md) untuk skrip yang tangguh

## Contoh Lengkap {#complete-example}

Berikut adalah contoh lengkap yang menggabungkan beberapa konsep:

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

Contoh ini mendemonstrasikan:
- Prompt interaktif untuk input pengguna
- Indikator progres dengan spinner
- Logika kondisional berdasarkan pilihan pengguna
- Penanganan kesalahan dengan kode keluar yang tepat
- Output berwarna untuk keterbacaan yang lebih baik
