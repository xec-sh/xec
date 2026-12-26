---
title: "İlk Betik"
description: "İlk Xec betiğinizi yazma ve çalıştırma"
slug: "/tr/docs/scripting/basics/first-script"
locale: "tr"
canonicalId: "scripting/basics/first-script"
canonicalSha256: "38def13edfa44453"
---

# İlk Xec Betiğinizi Yazma {#writing-your-first-xec-script}

Bir Xec betiği, yerel ve uzak ortamlarda komutlar çalıştıran bir JavaScript veya TypeScript dosyasıdır. Bu kılavuz ilk betiğinizi oluşturmanızda size rehberlik eder.

## Temel Betik Yapısı {#basic-script-structure}

Minimal bir Xec betiği, komut çalıştırmak için `$` şablon değişmezini (template literal) kullanan bir JavaScript veya TypeScript dosyasıdır:

```javascript
// hello.js
import { $ } from '@xec-sh/core';

// Execute a simple command
await $`echo "Hello from Xec!"`;

// Get the current directory
const pwd = await $`pwd`.text();
console.log(`Current directory: ${pwd}`);
```

## Betiğinizi Çalıştırma {#running-your-script}

Betiğinizi `xec run` komutunu kullanarak çalıştırın:

```bash
xec run hello.js
```

## Betik Argümanları {#script-arguments}

Betikler komut satırı argümanlarını `args` globali olarak alır:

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

Argümanlarla çalıştırın:
```bash
xec greet.js Alice
# Output: Hello, Alice!
```

## TypeScript Desteği {#typescript-support}

Xec, TypeScript betiklerini ayrı bir derleme adımı olmadan yükler. Çalışma zamanı dönüştürmesi (transpilation), `tsc --noEmit` doğrulamasının yerini almaz:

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

## Async/Await Kalıpları {#asyncawait-patterns}

Tüm komut çalıştırmaları asenkrondur ve promise döndürür:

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

## Çıktı ile Çalışma {#working-with-output}

Komutlar stdout, stderr ve çıkış kodu içeren nesneler döndürür:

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

## Betik Bağlam Değişkenleri {#script-context-variables}

`$` ve yardımcı globallerin ötesinde, hedefe bağlı betikler `$target` ve `$targetInfo` alır (bkz. [Betik Çalıştırma Bağlamı](./execution-context.md)):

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

## Etkileşimli Betikler {#interactive-scripts}

Betikler kullanıcı etkileşimi için istemler (prompts) kullanabilir:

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

## İzleme Modu {#watch-mode}

Dosya değişikliklerinde otomatik olarak yeniden çalıştırmak için betikleri izleme modunda çalıştırın:

```bash
xec run script.js --watch
```

Değişiklikleri her kaydettiğinizde betiğiniz yeniden çalışarak geliştirme döngüsünü hızlandırır.

## Döndürücü Stilleri {#spinner-styles}

Xec, farklı terminal ortamları için otomatik yedeklemeli (fallback) çeşitli yerleşik döndürücü (spinner) stilleri sunar:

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

Her stil, Unicode olmayan terminallerde sorunsuzca uyum sağlar:

- **Unicode terminaller**: En uygun zamanlamayla tam animasyonlu kareler
- **ASCII terminaller**: Ayarlanmış gecikmelerle basitleştirilmiş yedek kareler
- **CI ortamları**: Günlük okunabilirliği için optimize edilmiştir

## Sonraki Adımlar {#next-steps}

- [Çalıştırma bağlamı](./execution-context.md) ve hedeflerle çalışma hakkında bilgi edinin
- Gelişmiş kullanım için [komut çalıştırma kalıplarını](./command-execution.md) keşfedin
- Daha iyi tip güvenliği için [TypeScript yapılandırmasını](./typescript-setup.md) kurun
- Sağlam betikler için [hata yönetimi kalıplarını](../patterns/error-handling.md) keşfedin

## Eksiksiz Örnek {#complete-example}

Birden fazla kavramı birleştiren eksiksiz bir örnek:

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

Bu örnek şunları gösterir:
- Kullanıcı girdisi için etkileşimli istemler
- Döndürücülerle ilerleme göstergeleri
- Kullanıcı seçimlerine dayalı koşullu mantık
- Uygun çıkış kodlarıyla hata yönetimi
- Daha iyi okunabilirlik için renkli çıktı
