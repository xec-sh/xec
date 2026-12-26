---
title: "API wykonywania"
description: "Główny interfejs do wykonywania poleceń"
slug: "/pl/docs/core/execution-engine/api/execution-api"
locale: "pl"
canonicalId: "core/execution-engine/api/execution-api"
canonicalSha256: "b173ab6b3b32d512"
---

# API wykonywania {#execution-api}

Główne API wykonywania udostępnia podstawowy interfejs do uruchamiania poleceń we wszystkich środowiskach za pomocą spójnej, zaawansowanej składni.

## Przegląd {#overview}

API wykonywania (`packages/core/src/core/execution-engine.ts`) zapewnia:

- **Składnię literałów szablonowych** do naturalnego wykonywania poleceń
- **Łączenie metod w łańcuchy** dla komponowalnych operacji
- **Przełączanie środowisk** między adapterami
- **Scalanie konfiguracji** z ustawieniami domyślnymi
- **Emitowanie zdarzeń** do monitorowania
- **Obsługę wyników** z bezpieczeństwem typów

## Główne API {#core-api}

### Wykonywanie przez literały szablonowe {#template-literal-execution}

```typescript
import { $ } from '@xec-sh/core';

// Basic execution
const listing = await $`ls -la`.text();
console.log(listing);

// With variables
const file = 'document.txt';
await $`cat ${file}`;

// Multi-line commands
await $`
  cd /app
  npm install
  npm run build
`;
```

### Klasa ExecutionEngine {#executionengine-class}

```typescript
import { ExecutionEngine } from '@xec-sh/core';

// Create custom instance
const engine = new ExecutionEngine({
  shell: '/bin/zsh',
  cwd: '/home/user',
  env: {
    NODE_ENV: 'production'
  }
});

// A raw ExecutionEngine instance isn't callable as a template tag itself —
// only $ and the contexts it returns (from .local(), .ssh(), ...) are.
// Use .run() directly:
await engine.run`command`;
```

Parametr `shell` decyduje tu o dwóch rzeczach jednocześnie: która powłoka uruchomi polecenie oraz według którego dialektu interpolowane wartości zostaną zacytowane. Wskazanie `cmd.exe` z poziomu Linuksa lub `bash` z poziomu Windows daje escapowanie dopasowane do powłoki, która je przetworzy — te dwie rzeczy nigdy nie mogą się ze sobą rozjeżdżać.

:::caution Zmieniono w 0.11.0
Parametr `shell` przekazywany do konstruktora wcześniej niczego nie konfigurował: działały jedynie `$.defaults({ shell })` oraz wywołanie `.shell(...)` na pojedynczym poleceniu. Jeśli ustawiałeś go przy konstrukcji i obchodziłeś to w innym miejscu, usuń obejście.
:::

### Wybór adaptera {#adapter-selection}

```typescript
// Local execution (default)
await $`local-command`;
await $.local()`explicit-local`;

// SSH execution
await $.ssh({ host: 'server', username: 'user' })`remote-command`;

// Docker execution
await $.docker({ container: 'app' })`container-command`;

// Kubernetes execution
await $.k8s({ pod: 'worker', namespace: 'default' })`pod-command`;
```

## Budowanie poleceń {#command-building}

### Interpolacja ciągów znaków {#string-interpolation}

```typescript
// Safe interpolation
const userInput = "'; rm -rf /";
await $`echo ${userInput}`;  // Automatically escaped

// Array expansion
const files = ['file1.txt', 'file2.txt', 'file3.txt'];
await $`cat ${files}`;  // Expands to: cat file1.txt file2.txt file3.txt
```

Nie ma automatycznej konwersji obiektów na flagi — interpolacja obiektu serializuje go jako JSON, co rzadko jest pożądane. Zbuduj listę flag samodzielnie:

```typescript
const options = { verbose: true, recursive: true };
const flags = [
  options.verbose && '--verbose',
  options.recursive && '--recursive',
].filter(Boolean);
await $`rsync ${flags} source/ dest/`;
```

### Opcje poleceń {#command-options}

Nie ma pojedynczego wywołania `.options()` — każda opcja jest osobną metodą łączoną w łańcuchu na `ProcessPromise` albo, w przypadku opcji nieudostępnionych jako metoda (takich jak `maxBuffer`), polem przekazanym do `.with()` na silniku przed uruchomieniem tagu szablonowego:

```typescript
// Chainable per-command options
const result = await $`command`
  .timeout(5000)
  .shell('/bin/bash')
  .env({ CUSTOM_VAR: 'value' });

// maxBuffer is set on the engine, not on the ProcessPromise
const result2 = await $.with({ maxBuffer: 10 * 1024 * 1024 })`command`;  // 10MB
```

## Konfiguracja środowiska {#environment-configuration}

### Katalog roboczy {#working-directory}

```typescript
// Change working directory
await $`pwd`.cwd('/tmp');  // Outputs: /tmp

// Chain with cd()
const project = $.cd('/project');
await project`npm install`;
await project`npm test`;

// Temporary directory change
import { within } from '@xec-sh/core';

await within('/tmp', async () => {
  await $`create-temp-files`;
});  // Returns to original directory
```

`within` jest samodzielną funkcją, a nie metodą silnika — nie ma `$.within`. Akceptuje też pełny obiekt konfiguracyjny zamiast samego ciągu `cwd` (`within({ cwd: '/tmp', defaultEnv: {...} }, fn)`) oraz ma synchroniczny odpowiednik `withinSync` dla funkcji zwrotnych niebędących async.

### Zmienne środowiskowe {#environment-variables}

```typescript
// Set environment variables
await $`node script.js`.env({
  NODE_ENV: 'production',
  API_KEY: 'secret'
});

// Merge with existing
const production = $.env({ NODE_ENV: 'production' });
await production`npm start`;
```

`.env()` jedynie scala zmienne z odziedziczonym środowiskiem — przyjmuje pojedynczy argument `Record<string, string>`, bez drugiego argumentu opcji i bez możliwości całkowitego zastąpienia lub wyczyszczenia środowiska.

### Konfiguracja powłoki {#shell-configuration}

```typescript
// Use specific shell
await $`echo $0`.shell('/bin/zsh');

// Disable shell (direct execution)
await $`ls`.shell(false);
```

`.shell()` przyjmuje wyłącznie ciąg znaków (ścieżkę lub nazwę powłoki) albo wartość logiczną — nie ma formy obiektowej pozwalającej przekazać dodatkowe flagi powłoki. Zamiast tego umieść je w samym poleceniu: `` await $`set -eo pipefail; complex-script` ``.

## Kontrola procesów {#process-control}

### Sygnały i kończenie procesów {#signals-and-termination}

```typescript
// Handle signals
const longRunning = $`sleep 100`;

// Send signal
setTimeout(() => longRunning.kill('SIGTERM'), 5000);

// Graceful shutdown
const server = $`node server.js`;
process.on('SIGINT', async () => {
  await server.kill('SIGTERM');
  await new Promise(resolve => setTimeout(resolve, 5000));
  await server.kill('SIGKILL');
});
```

### Kontrollery przerwania (AbortController) {#abort-controller}

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), 10_000);
try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof Error && controller.signal.aborted) {
    console.log('Task cancelled');
  } else {
    throw error;
  }
} finally {
  clearTimeout(timer);
}
```

## Kontrola wejścia/wyjścia {#inputoutput-control}

### Standardowe wejście {#standard-input}

`stdin` jest właściwością — aktywnym strumieniem zapisywalnym — a nie metodą. Istnieją dwa sposoby przekazania danych wejściowych do polecenia, w zależności od tego, czy dane są już dostępne, czy chcesz je przesyłać strumieniowo.

Przekaż je jako część konfiguracji polecenia przed uruchomieniem tagu szablonowego, gdy masz już dane:

```typescript
// String input
await $.with({ stdin: 'Hello, World!' })`cat`;

// Buffer input
const data = Buffer.from([0x00, 0x01, 0x02]);
await $.with({ stdin: data })`process-binary`;

// Readable stream input
import { createReadStream } from 'fs';
await $.with({ stdin: createReadStream('input.txt') })`sort`;
```

Lub zapisuj bezpośrednio do `.stdin` — zapisy są buforowane i przekazywane po uruchomieniu polecenia, więc nie jest potrzebny osobny krok uruchamiania:

```typescript
const proc = $`cat`;
proc.stdin.write('Hello, ');
proc.stdin.write('World!');
proc.stdin.end();
await proc;

// Pipe from another command
await $`generate-data`.pipe($`process-data`);
```

### Standardowe wyjście {#standard-output}

```typescript
// Capture output
const result = await $`echo "test"`;
console.log(result.stdout);  // "test\n"

// Stream to file
import { createWriteStream } from 'fs';
const output = createWriteStream('output.txt');
await $`ls -la`.stdout(output);

// Inherit parent process streams — .interactive() sets stdout, stderr and
// stdin to 'inherit' together; stdin specifically isn't settable through
// .stdout()/.stderr()-style chaining since it's a property, not a method
await $`interactive-command`.interactive();

// The same as an engine: $.interactive() returns a configured engine, so a
// command that owns the terminal — npm login, vim, an ssh session — runs
// attached to it. Output goes to the user, not into result.stdout, and a
// human flow deserves no deadline:
await $.interactive()`npm login`.timeout(0);

// Ignore output
await $`noisy-command`
  .stdout('ignore')
  .stderr('ignore');
```

### Standardowe wyjście błędów {#standard-error}

```typescript
// Capture stderr
const result = await $`command 2>&1`;
console.log('Errors:', result.stderr);

// Redirect stderr to stdout
await $`command 2>&1`.stdout(process.stdout);
```

`.stdout()`/`.stderr()` akceptują `'pipe' | 'ignore' | 'inherit'` albo `Writable` — nie funkcję zwrotną wywoływaną dla każdej linii. Aby obsługiwać stdout i stderr osobno w miarę napływania linii, odczytuj aktywne strumienie bezpośrednio z uchwytu uruchomionego procesu:

```typescript
const proc = $`test-command`;
const handle = await proc.spawned;
handle.stdout?.on('data', (chunk) => console.log('OUT:', chunk.toString()));
handle.stderr?.on('data', (chunk) => console.error('ERR:', chunk.toString()));
await proc;
```

Dla samego stdout prostszym rozwiązaniem jest iterator asynchroniczny:
`for await (const line of $\`test-command\`)` — przesyła strumieniowo linie w miarę ich pojawiania się, choć obejmuje wyłącznie stdout.

## Obsługa wyników {#result-handling}

### Obiekt wyniku {#result-object}

```typescript
// Result structure
interface ExecutionResult {
  stdout: string;
  stderr: string;
  stdall: string;       // stdout and stderr merged in arrival order
  exitCode: number;
  signal?: string;
  ok: boolean;          // exitCode === 0 && !signal
  cause?: string;        // set when !ok: 'signal: SIGTERM' or 'exitCode: 1'
  command: string;
  duration: number;
  startedAt: Date;
  finishedAt: Date;
  adapter: string;
  host?: string;         // set for SSH
  container?: string;    // set for Docker/Kubernetes
  text(): string;
  json<T = any>(): T;
  lines(): string[];
  buffer(): Buffer;      // exact bytes, binary-safe
  toMetadata(): object;
  throwIfFailed(): void;
}

const result = await $`echo "test"`;
console.log({
  output: result.stdout,
  errors: result.stderr,
  success: result.ok,
  time: result.duration
});
```

Nie ma pola `killed` — proces zakończony sygnałem można rozpoznać po polach `signal` i `ok` (`ok` ma wartość `false` zawsze, gdy zadziałał sygnał, nawet jeśli `exitCode` wynosi `0`).

### Obsługa błędów {#error-handling}

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error('Command failed:', error.exitCode);
}

const result = await $`test -f config.json`.nothrow();
if (!result.ok) console.error('Configuration file is unavailable');

const checked = await $`test -s config.json`.nothrow();
switch (checked.exitCode) {
  case 0: console.log('Configuration contains data'); break;
  case 1: console.log('Configuration is missing or empty'); break;
  default: throw new Error(`Unexpected check status ${checked.exitCode}`);
}
```

## System zdarzeń {#event-system}

### Zdarzenia poleceń {#command-events}

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine();

// Listen for execution events
$.on('command:start', ({ command, adapter }) => {
  console.log(`Starting: ${command} (${adapter})`);
});

$.on('command:complete', ({ command, exitCode, duration }) => {
  console.log(`Completed in ${duration}ms with code ${exitCode}`);
});

$.on('command:error', ({ command, error }) => {
  console.error(`Failed: ${command}`, error);
});
```

Nie ma zdarzenia `command:output`, a `command:start` nie zawiera pola `id` — przekazuje jedynie `command`, `args`, `cwd`, `shell`, `envKeys` (wyłącznie *nazwy* zmiennych środowiskowych, nigdy ich wartości) obok pól `timestamp`/`adapter` obecnych w każdym zdarzeniu.

### Zdarzenia niestandardowe {#custom-events}

```typescript
import { EventEmitter } from 'node:events';
import { $ } from '@xec-sh/core';

const workflow = new EventEmitter<{ progress: [event: { phase: string }] }>();
const report = (event: { phase: string }) => console.log(event.phase);
workflow.on('progress', report);
try {
  workflow.emit('progress', { phase: 'build' });
  await $`pnpm build`;
  workflow.emit('progress', { phase: 'complete' });
} finally {
  workflow.off('progress', report);
}
```

## Metody narzędziowe {#utility-methods}

### Przetwarzanie tekstu {#text-processing}

```typescript
// Get output as text (trimmed)
const text = await $`echo "  text  "`.text();
console.log(text);  // "text" (no whitespace)

// Get output lines
const lines = await $`ls -1`.lines();
lines.forEach(line => console.log(`File: ${line}`));

// Get as JSON
const json = await $`echo '{"key": "value"}'`.json();
console.log(json.key);  // "value"
```

### Sprawdzenia logiczne {#boolean-checks}

Nie ma `.succeeds()` ani `.fails()` — użyj `.nothrow()` i sprawdź `.ok`:

```typescript
// Check if command succeeds
if ((await $`test -f file.txt`.nothrow()).ok) {
  console.log('File exists');
}

// Check if command fails
if (!(await $`test -f missing.txt`.nothrow()).ok) {
  console.log('File does not exist');
}

// Silent check (no output)
const exists = (await $`which node`.quiet().nothrow()).ok;
```

## Opcje wydajnościowe {#performance-options}

### Zarządzanie limitami czasu {#timeout-management}

```typescript
// Simple timeout
await $`slow-command`.timeout(5000);  // 5 seconds

// Duration strings work too
await $`slow-command`.timeout('5s');

// Timeout with custom signal
await $`server`.timeout(10000, 'SIGTERM');
```

`.timeout()` przyjmuje czas trwania (w milisekundach lub jako ciąg, np. `'30s'`) oraz opcjonalny sygnał — nie ma formy obiektowej. Te same ciągi określające czas działają jako zwykła opcja `timeout` wszędzie tam, gdzie akceptowana jest konfiguracja `Command`, nie tylko przez `.timeout()`: `` $.with({ timeout: '30s' })`server` ``.

### Limity bufora {#buffer-limits}

`maxBuffer` jest polem konfiguracji `Command`, a nie metodą `ProcessPromise` — ustaw je przez `.with()` przed uruchomieniem tagu szablonowego. Przekroczenie limitu rzuca `MaxBufferExceededError`, zamiast po cichu ucinać wyjście.

```typescript
// Set max buffer size
await $.with({ maxBuffer: 100 * 1024 * 1024 })`generate-output`;  // 100MB

// Streaming avoids buffering altogether
await $`infinite-output`.stdout(process.stdout);
```

### Wykonywanie równoległe {#parallel-execution}

```typescript
// Execute commands in parallel
const results = await Promise.all([
  $`command1`,
  $`command2`,
  $`command3`
]);

// With a concurrency limit — parallel() is exported by @xec-sh/core, no
// extra dependency needed
import { parallel } from '@xec-sh/core';

const commands = ['cmd1', 'cmd2', 'cmd3', 'cmd4'];
const { succeeded, failed } = await parallel(commands, { maxConcurrent: 2 });
```

## Dobre praktyki {#best-practices}

### Zalecenia ✅ {#dos-}

```typescript
// ✅ Use template literals for safety
const userInput = "dangerous';rm -rf /";
await $`echo ${userInput}`;  // Safe

// ✅ Handle errors appropriately
const result = await $`risky-command`.nothrow();
if (!result.ok) {
  // Handle failure
}

// ✅ Set timeouts for network operations
await $`curl https://api.example.com`.timeout(10000);

// ✅ Use events for monitoring
$.on('command:error', (e) => console.error(e));
```

### Czego unikać ❌ {#donts-}

Interpoluj wartości przez tag szablonowy, zachowuj obietnice poleceń aż do zakończenia i ograniczaj buforowane wyjście za pomocą `maxBuffer`. Zamykaj zasoby w `finally` i zachowuj przyczynę błędu podczas raportowania nieudanej operacji.

## Szczegóły implementacji {#implementation-details}

API wykonywania jest zaimplementowane w:
- `packages/core/src/core/execution-engine.ts` - Główny silnik, wybór adaptera, metody łączone w łańcuchy
- `packages/core/src/core/process-context.ts` - Konstrukcja `ProcessPromise` i jego metody łączone w łańcuchy
- `packages/core/src/core/result.ts` - `ExecutionResult`
- `packages/core/src/utils/shell-escape.ts` - Interpolacja i escapowanie literałów szablonowych

## Zobacz też {#see-also}

- [Literały szablonowe](/pl/docs/core/execution-engine/template-literals)
- [Łączenie metod w łańcuchy](/pl/docs/core/execution-engine/api/chaining)
- [Kompozycja](/pl/docs/core/execution-engine/api/composition)
- [Obsługa błędów](/pl/docs/core/execution-engine/features/error-handling)
