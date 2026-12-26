---
sidebar_label: "Adapter lokalny"
title: "LocalAdapter"
description: "Wykonywanie poleceń w systemie lokalnym przez child_process"
slug: "/pl/docs/core/execution-engine/adapters/local-adapter"
locale: "pl"
canonicalId: "core/execution-engine/adapters/local-adapter"
canonicalSha256: "500839bc9c6f2698"
---

# LocalAdapter — wykonanie lokalne {#localadapter---local-execution}

`LocalAdapter` zapewnia wykonywanie poleceń w systemie lokalnym za pomocą interfejsu API `child_process` w Node.js. Jest to podstawowy i najbardziej wydajny adapter.

## Główne możliwości {#core-features}

- ✅ Bezpośrednie wykonywanie poprzez `spawn`/`spawnSync`
- ✅ Wsparcie dla środowiska uruchomieniowego Bun
- ✅ Wykonywanie synchroniczne i asynchroniczne
- ✅ Przetwarzanie strumieniowego wyjścia
- ✅ Pełna kontrola nad procesem
- ✅ Minimalny narzut

## Użycie {#usage}

### Podstawowe wykonanie {#basic-execution}

```typescript
import { $ } from '@xec-sh/core';

// LocalAdapter is used by default
await $`ls -la`;

// Explicit specification
const local = $.local();
await local`pwd`;
```

### Konfiguracja {#configuration}

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine({
  adapters: {
    local: {
      uid: 1000,                // Unix user ID
      gid: 1000,                // Unix group ID
      killSignal: 'SIGTERM',    // Signal for termination
      defaultShell: '/bin/bash' // Default shell
    }
  }
});
```

## Tryby wykonania {#execution-modes}

### Tryb powłoki {#shell-mode}

```typescript
// Automatic shell (true)
await $`echo $HOME && ls *.txt`;

// Specific shell
await $`echo $0`.shell('/bin/zsh');

// Without shell (false) - safer
await $`ls`.shell(false);
```

### Wykonanie synchroniczne {#synchronous-execution}

```typescript
import { LocalAdapter } from '@xec-sh/core';

const adapter = new LocalAdapter();
const result = adapter.executeSync({ command: 'node', args: ['--version'], shell: false });
console.log(result.stdout);
```

## Zarządzanie procesami {#process-management}

### Sygnały i kończenie procesów {#signals-and-termination}

```typescript
// Graceful shutdown with timeout
const server = $`node server.js`;

setTimeout(() => {
  server.kill('SIGTERM');  // Graceful termination
  
  setTimeout(() => {
    server.kill('SIGKILL'); // Force termination
  }, 5000);
}, 30000);

await server;
```

### AbortController {#abortcontroller}

```typescript
const controller = new AbortController();

const longTask = $`sleep 100`.signal(controller.signal);

// Cancel after 5 seconds
setTimeout(() => controller.abort(), 5000);

try {
  await longTask;
} catch (error) {
  console.log('Task aborted');
}
```

W lokalnym adapterze opartym na Node anulowanie jest ograniczone do czasu życia polecenia. Już przerwany sygnał zapobiega utworzeniu procesu; zakończenie, błąd oraz przekroczenie limitu czasu usuwają nasłuchiwacz przerwania. Ponowne użycie lub przerwanie kontrolera po rozstrzygnięciu polecenia nie wysyła sygnału do poprzedniego procesu. Przekroczenie limitu czasu lub anulowanie nadal wykorzystuje skonfigurowany lokalny sygnał zakończenia.

## Obsługa strumieni {#stream-handling}

### Stdin {#stdin}

```typescript
import { $ } from '@xec-sh/core';
import { createReadStream } from 'node:fs';

await $.with({ stdin: 'Hello, World!' })`cat`;
await $.with({ stdin: Buffer.from('binary data') })`cat`;
const input = createReadStream('input.txt');
try {
  await $.with({ stdin: input })`sort`;
} finally {
  input.destroy();
}
```

### Stdout/Stderr {#stdoutstderr}

```typescript
// Redirect to file
import { createWriteStream } from 'fs';
const output = createWriteStream('output.txt');
await $`ls -la`.stdout(output);

// Inherit - output to console
await $`npm install`.stdout('inherit').stderr('inherit');

// Ignore - ignore output
await $`noisy-command`.stdout('ignore');

// Pipe - default, collects output
const result = await $`echo test`.stdout('pipe');
console.log(result.stdout); // 'test\n'
```

## Środowisko i kontekst {#environment-and-context}

### Katalog roboczy {#working-directory}

```typescript
// Change directory
await $`pwd`.cwd('/tmp');  // Output: /tmp

// Chain with cd
const project = $.cd('/projects/my-app');
await project`npm install`;
await project`npm test`;
```

### Zmienne środowiskowe {#environment-variables}

```typescript
// Add variables
await $`node app.js`.env({
  NODE_ENV: 'production',
  PORT: '3000'
});

// Merge with existing
const withEnv = $.env({ API_KEY: 'secret' });
await withEnv`curl $API_URL`;

// Clear environment
await $`printenv`.env({});  // Empty environment
```

## Obsługa błędów {#error-handling}

### Kody wyjścia {#exit-codes}

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error({ exitCode: error.exitCode, stderr: error.stderr });
}
const result = await $`exit 1`.nothrow();
console.log(result.ok);
```

### Limity czasu {#timeouts}

```typescript
// Execution timeout
try {
  await $`sleep 100`.timeout(1000);  // 1 second
} catch (error) {
  console.log('Command timed out');
}

// With custom signal
await $`server`.timeout(5000, 'SIGINT');
```

## Tryb interaktywny {#interactive-mode}

```typescript
import { $ } from '@xec-sh/core';

await $`npm init`.interactive();
await $.with({ stdin: process.stdin })`cat`.stdout('inherit').stderr('inherit');
```

## Wybór środowiska uruchomieniowego {#runtime-selection}

Uruchom skrypt za pomocą Node, Bun lub Deno. Lokalny adapter korzysta z ich wspólnego API `node:child_process`, dzięki czemu anulowanie, dostarczanie danych wyjściowych oraz czyszczenie działają według jednej implementacji. Opcje `preferBun` oraz `forceImplementation` zostały usunięte w Xec 0.12; usuń je z konfiguracji adaptera.

## Wydajność {#performance}

### Porównanie trybów {#mode-comparison}

| Tryb | Szybkość | Bezpieczeństwo | Zastosowanie |
|------|----------|----------------|--------------|
| `shell: false` | Szybki | Wysokie | Proste polecenia |
| `shell: true` | Średnia | Średnie | Złożone potoki |
| `shell: '/bin/sh'` | Szybki | Średnie | Zgodność z POSIX |
| `sync` | Bardzo szybki | Wysokie | Skrypty, CLI |

### Optymalizacje {#optimizations}

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
await $`wc -c ${files}`;
```

## Polecenia specyficzne dla platformy {#platform-specific-commands}

```typescript
import { platform } from 'os';

// Cross-platform commands
const isWindows = platform() === 'win32';
const listCmd = isWindows ? 'dir' : 'ls -la';
await $`${listCmd}`;

// Or through shell
if (isWindows) {
  await $`dir`.shell('cmd.exe');
} else {
  await $`ls -la`.shell('/bin/bash');
}
```

## Debugowanie {#debugging}

### Logowanie poleceń {#command-logging}

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine();

$.on('command:start', ({ command, cwd }) => {
  console.log(`[LOCAL] Executing: ${command} in ${cwd}`);
});

$.on('command:complete', ({ exitCode, duration }) => {
  console.log(`[LOCAL] Completed: exit=${exitCode}, time=${duration}ms`);
});
```

### Szczegółowe wyjście {#detailed-output}

```typescript
// Verbose mode
const verbose = $.with({
  stdout: 'inherit',
  stderr: 'inherit'
});

await verbose`npm install`;  // Real-time output
```

## Bezpieczeństwo {#security}

### Zapobieganie wstrzykiwaniu poleceń {#injection-prevention}

```typescript
// Dangerous - shell injection
const userInput = "'; rm -rf /";
await $.raw`echo ${userInput}`;  // DON'T DO THIS!

// Safe - automatic escaping
await $`echo ${userInput}`;  // Output: '; rm -rf /

// Even safer - without shell
await $.local().execute({
  command: 'echo',
  args: [userInput],
  shell: false
});
```

### Ograniczanie zasobów {#resource-limitation}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.with({ maxBuffer: 1024 * 1024 })`generate-report`.timeout('5s');
console.log(result.stdout);
```

## Przykłady użycia {#usage-examples}

### Operacje Git {#git-operations}

```typescript
async function gitStatus() {
  const status = await $`git status --porcelain`.text();
  if (status) {
    const files = status.split('\n').filter(Boolean);
    console.log(`Changed files: ${files.length}`);
    
    for (const file of files) {
      const [status, path] = file.split(/\s+/);
      console.log(`  ${status}: ${path}`);
    }
  }
}
```

### Monitorowanie systemu {#system-monitoring}

```typescript
async function systemInfo() {
  const [cpu, memory, disk] = await Promise.all([
    $`top -bn1 | head -5`.text(),
    $`free -h`.text(),
    $`df -h`.text()
  ]);
  
  return { cpu, memory, disk };
}
```

### Potok budowania {#build-pipeline}

```typescript
async function build() {
  // Clean
  await $`rm -rf dist`;
  
  // Install dependencies
  await $`npm ci`.stdout('inherit');
  
  // Linting
  const lintResult = await $`npm run lint`.nothrow();
  if (lintResult.exitCode !== 0) {
    console.warn('Lint warnings:', lintResult.stderr);
  }
  
  // Build
  await $`npm run build`;
  
  // Tests
  await $`npm test`;
}
```

## Rozwiązywanie problemów {#troubleshooting}

### Problemy z PATH {#path-issues}

```typescript
// Explicit path specification
await $`/usr/local/bin/node script.js`;

// Or through env
await $`node script.js`.env({
  PATH: '/usr/local/bin:/usr/bin:/bin'
});
```

### Problemy z kodowaniem {#encoding-issues}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({ encoding: 'latin1' }));
try {
  const result = await run`cat file.txt`;
  console.log(result.stdout);
} finally {
  await run.dispose();
}
```

### Procesy zombie {#zombie-processes}

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  await engine.run`long-running-task`;
} finally {
  await engine.dispose();
}
```

## Podsumowanie {#conclusion}

`LocalAdapter` stanowi fundament szybkiego i bezpiecznego wykonywania poleceń w lokalnym systemie. Jego zalety to:

- **Wydajność**: minimalny narzut
- **Elastyczność**: pełna kontrola nad procesem
- **Bezpieczeństwo**: automatyczne zabezpieczanie argumentów
- **Zgodność**: działa wszędzie tam, gdzie dostępny jest Node.js
- **Prostota**: intuicyjne API
