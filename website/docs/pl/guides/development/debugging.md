---
sidebar_position: 4
title: "Techniki debugowania"
description: "Zaawansowane techniki debugowania skryptów i automatyzacji Xec"
slug: "/pl/docs/guides/development/debugging"
locale: "pl"
canonicalId: "guides/development/debugging"
canonicalSha256: "91942e624e2ebc0c"
---

# Techniki debugowania {#debugging-techniques}

## Problem {#problem}

Debugowanie rozproszonych skryptów w wielu środowiskach (lokalne, SSH, Docker, Kubernetes) jest wymagające. Tradycyjne debuggery nie radzą sobie dobrze ze zdalnym wykonaniem, a zrozumienie przyczyny awarii wymaga wglądu w wykonanie poleceń, stan środowiska oraz propagację błędów.

## Wymagania wstępne {#prerequisites}

- Zainstalowane Xec CLI wraz z zależnościami deweloperskimi
- Narzędzia do debugowania Node.js (`node --inspect`)
- Zrozumienie modelu wykonania Xec
- Chrome DevTools lub VS Code do debugowania

## Rozwiązanie {#solution}

### Krok 1: Włącz tryb debugowania {#step-1-enable-debug-mode}

Włącz szczegółową diagnostykę CLI dla badanego skryptu.

```bash
xec --verbose run scripts/check.ts
```

Aby uzyskać wyjście na poziomie pojedynczych poleceń wewnątrz skryptu, ustaw `$.verbose = true`. Aby debugować proces Node uruchamiający Xec, użyj inspektora Node na zainstalowanym punkcie wejścia CLI.

```bash
node --inspect-brk=127.0.0.1:9229 "$(command -v xec)" run scripts/check.ts
```

Podłącz debugger do lokalnego punktu końcowego inspektora (loopback) i ustaw pułapki (breakpoints) w skrypcie. Do uzyskania dostępu do zdalnego inspektora użyj tunelu SSH.

### Krok 2: Debugowanie na poziomie poleceń {#step-2-command-level-debugging}

Debuguj pojedyncze polecenia ze szczegółowym wyjściem:

```javascript
#!/usr/bin/env xec

import { $, quoteForShell, dialectFor } from '@xec-sh/core';

// Enable verbose mode for specific commands
$.verbose = true;

// The result already carries the command, timing and output — no separate
// trace call needed
const result = await $`ls -la`;
console.log('Command:', result.command);
console.log('Exit code:', result.exitCode);
console.log('Duration:', result.duration, 'ms');
console.log('Output:', result.stdout);

// stdout and stderr interleaved in the order they actually arrived
console.log('Interleaved:', result.stdall);

// The exact bytes written, for output that isn't text
const raw = result.buffer();

// Debug command construction
const cmd = 'git';
const args = ['status', '--short'];
const dialect = dialectFor(true);
console.log('Executing:', [cmd, ...args].map(part => quoteForShell(part, dialect)).join(' '));
await $.exec(cmd, { args, shell: false });

// Build a command pipeline
const pipeline = $`cat file.txt`
  .pipe('grep pattern')
  .pipe('wc -l');

const lineCount = await pipeline.text();
console.log('Line count:', lineCount);
```

### Krok 3: Zdalne debugowanie {#step-3-remote-debugging}

Debuguj skrypty uruchamiane na zdalnych celach:

```javascript
#!/usr/bin/env xec

import { $ } from '@xec-sh/core';

// Debug SSH execution
$.verbose = true; // echo each command as it runs, on this host or any other

const ssh = $.ssh({
  host: 'server.example.com',
  username: 'deploy'
});

// Add debugging commands
await ssh`echo "Current directory: $(pwd)"`;
await ssh`node --version`;
await ssh`echo "User: $(whoami)"`;

// Debug with breakpoints
debugger;  // Breakpoint for Node inspector
const result = await ssh`./deploy.sh`;

// Preserve the original error and report its standard message.
try {
  await ssh`./might-fail.sh`;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  throw error;
}

// Debug Docker execution
const docker = $.docker({
  container: 'myapp'
});

// Inspect container state
await docker`ps aux`;
await docker`df -h`;
await docker`cat /proc/meminfo`;
```

### Krok 4: Debugowanie interaktywne {#step-4-interactive-debugging}

W projekcie z `tsx` zainstalowanym jako zależność deweloperska VS Code może uruchomić samodzielny skrypt importujący publiczne pakiety Xec. Użyj powyższego polecenia inspektora CLI w przypadku skryptów wymagających dodatkowo wstrzykniętych zmiennych globalnych CLI.

```json
// .vscode/launch.json
{
  "version": "0.2.0",
  "configurations": [
    {
      "type": "node",
      "request": "launch",
      "name": "Debug Xec Script",
      "program": "${workspaceFolder}/.xec/scripts/debug-me.js",
      "runtimeExecutable": "node",
      "runtimeArgs": ["--import", "tsx"],
      "console": "integratedTerminal",
      "skipFiles": ["<node_internals>/**"]
    }
  ]
}
```

Debuguj skrypt z użyciem pułapek:

```javascript
#!/usr/bin/env xec
// .xec/scripts/debug-me.js

import { $ } from '@xec-sh/core';

/** @param {string} env */
async function deployStep(env) {
  debugger;  // VS Code will break here
  
  const config = await loadConfig(env);
  console.log('Configuration loaded for', env);
  
  debugger;  // Another breakpoint
  
  await $`npm run build`;
  await $`npm test`;
  
  return config;
}

/** @param {string} env */
async function loadConfig(env) {
  // Set conditional breakpoints
  if (env === 'production') {
    debugger;
  }
  
  return JSON.parse(
    await $.readFile(`.xec/config.${env}.json`)
  );
}

// Main execution
const env = process.argv[2] || 'development';
await deployStep(env);
```

### Krok 5: Logowanie i śledzenie {#step-5-logging-and-tracing}

Subskrybuj ustrukturyzowane zdarzenia silnika. Pozwala to zachować wywoływalne i łańcuchowe API oraz wykorzystuje istniejące maskowanie wrażliwych danych w diagnostyce.

```typescript
import { $, dispose } from '@xec-sh/core';

$.on('command:start', event => {
  console.log(JSON.stringify({ type: 'start', command: event.command, adapter: event.adapter }));
});
$.on('command:complete', event => {
  console.log(JSON.stringify({ type: 'complete', exitCode: event.exitCode, duration: event.duration }));
});
$.on('command:error', event => {
  console.error(JSON.stringify({ type: 'error', error: event.error, duration: event.duration }));
});

try {
  await $`node --version`;
} finally {
  await dispose();
}
```

### Krok 6: Analiza błędów {#step-6-error-analysis}

Zachowaj sklasyfikowany błąd oraz niewielki kontekst operacji. Wywołujący najwyższego poziomu może przekazać ten rekord do swojego loggera i ustawić status wyjścia.

```typescript
import { $, CommandError, ExecutionError, dispose } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  console.error(JSON.stringify({
    operation: 'build',
    target: 'local',
    kind: error instanceof ExecutionError ? error.kind : 'application-error',
    exitCode: error instanceof CommandError ? error.exitCode : undefined,
    message: error instanceof Error ? error.message : String(error),
  }));
  process.exitCode = 1;
} finally {
  await dispose();
}
```

## Dobre praktyki {#best-practices}

1. **Stosuj logowanie ustrukturyzowane**
   - Format JSON umożliwiający parsowanie maszynowe
   - Spójne poziomy logowania
   - Informacje kontekstowe

2. **Debuguj przyrostowo**
   - Zacznij od szczegółowego wyjścia (`verbose`)
   - Dodawaj ukierunkowane logi diagnostyczne
   - Interaktywnego debuggera używaj na końcu

3. **Zachowuj informacje diagnostyczne**
   - Zapisuj wyjścia poleceń
   - Przechwytuj stan środowiska
   - Rejestruj czasy wykonania

4. **Testuj skrypty debugujące**
   - Przygotuj przypadki testowe pod kątem debugowania
   - Weryfikuj obsługę błędów
   - Sprawdzaj format logów wyjściowych

5. **Dokumentuj flagi debugowania**
   - Wypisz wszystkie opcje debugowania
   - Podaj przykłady użycia
   - Wyjaśnij format danych wyjściowych

## Częste pułapki {#common-pitfalls}

1. **Debugowanie na produkcji**
   - ❌ Pozostawienie włączonego trybu debugowania
   - ✅ Stosowanie ustawień debugowania specyficznych dla środowiska

2. **Dane wrażliwe w logach**
   - ❌ Logowanie haseł lub tokenów
   - ✅ Oczyszczanie i maskowanie poufnych informacji

3. **Wpływ na wydajność**
   - ❌ Nadmierne logowanie w pętlach
   - ✅ Używanie logowania warunkowego

4. **Utracone wyjście debugowania**
   - ❌ Brak przechwytywania `stderr`
   - ✅ Odpowiednie przekierowanie wszystkich strumieni

## Rozwiązywanie problemów {#troubleshooting}

### Problem: Debugger nie podłącza się {#issue-debugger-not-attaching}
```bash
# Check if port is available
lsof -i :9229

# Use different port
node --inspect=127.0.0.1:9230 "$(command -v xec)" run script.js

# For remote debugging
ssh -L 9229:localhost:9229 user@server
```

### Problem: Brakujące ślady stosu {#issue-missing-stack-traces}
```javascript
// Enable long stack traces
Error.stackTraceLimit = Infinity;

// Or use
process.env.NODE_OPTIONS = '--stack-trace-limit=1000';
```

### Problem: Nieprzechwycone błędy asynchroniczne {#issue-async-errors-not-caught}
Oczekuj za pomocą `await` na punkt wejścia skryptu, aby jego błędy trafiały do jednej głównej procedury obsługi.

```typescript
import { $, dispose } from '@xec-sh/core';

async function check(): Promise<void> {
  await $`npm test`;
}
try {
  await check();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await dispose();
}
```

### Problem: Zawieszone lub wymykające się spod kontroli polecenia {#issue-hung-or-runaway-commands}

Ustaw limit czasu na poleceniu i sprawdź sklasyfikowaną awarię. Niezerowy kod wyjścia i przekroczenie limitu czasu to dwa odrębne wyniki.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`npm test`.timeout('2m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind, error.message);
  throw error;
}
```

### Problem: Niepowodzenie połączenia zdalnego debugowania {#issue-remote-debug-connection-failed}
```yaml
# Configure SSH for debugging
Host debug-server
  HostName server.example.com
  User deploy
  LocalForward 9229 localhost:9229
  ServerAliveInterval 60
```

## Powiązane poradniki {#related-guides}

- [Środowiska deweloperskie](./dev-environments.md) — konfiguracja środowiska pracy
- [Obsługa błędów](../advanced/error-handling.md) — niezawodna obsługa błędów
- [Testowanie](../automation/testing.md) — testowanie skryptów Xec
