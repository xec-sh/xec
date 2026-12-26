---
title: "API ProcessPromise"
description: "Łańcuchowy interfejs obietnicy do wykonywania poleceń"
slug: "/pl/docs/api/process-promise"
locale: "pl"
canonicalId: "api/process-promise"
canonicalSha256: "01d047582c9d279c"
source_files:
  - packages/core/src/core/process-context.ts
  - packages/core/src/core/result.ts
  - packages/core/src/types/process.ts
---

# API ProcessPromise {#processpromise-api}

## Dokumentacja implementacji {#implementation-reference}

**Pliki źródłowe:**
- `packages/core/src/core/process-context.ts` — buduje i dołącza każdą metodę `ProcessPromise`
- `packages/core/src/core/result.ts` — obiekt `ExecutionResult`, do którego rozwiązuje się `ProcessPromise`
- `packages/core/src/types/process.ts` — typy `ProcessPromise` i `ProcessHandle`

## Klasa: ProcessPromise {#class-processpromise}

Łańcuchowa, leniwa obietnica reprezentująca polecenie. Nic nie jest uruchamiane, dopóki nie zostanie użyte `await`, iteracja za pomocą `for await` lub odczyt jednej z właściwości `.start()` / `.spawned` / `.child` / `.pid`. Implementuje interfejs `Promise<ExecutionResult>`. Polecenia tworzy się za pomocą `` $`cmd` `` lub `$.exec()`, a następnie oczekuje na wynik przez `await`.

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

const command: ProcessPromise = $`node --version`;
const result = await command;
console.log(result.text());
```

### Właściwości {#properties}

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessProperties = Pick<ProcessPromise, 'stdin' | 'pid' | 'spawned' | 'child' | 'exitCode'>;
```

`stdout` i `stderr` **nie** są właściwościami strumieniowymi w `ProcessPromise` — nazwy te są zajęte przez poniższe metody konfigurujące. Aby odczytywać dane wyjściowe na bieżąco, użyj `.child.stdout` / `.child.stderr` (dostępnych po rozwiązaniu `.spawned`) albo iteruj po samej obietnicy za pomocą `for await`.

## Metody łańcuchowe {#chaining-methods}

### pipe() {#pipe}

Przekierowuje wyjście polecenia w inne miejsce.

`pipe(target: PipeTarget, ...values: unknown[]): ProcessPromise`

**Parametry:**
- `target` — ciąg znaków z poleceniem, inny `ProcessPromise`, obiekt `Command`, strumień `Transform`/`Writable`, funkcja przetwarzająca linie `(line: string) => void`, funkcja warunkowa `(result: ExecutionResult) => Command | string | null` lub literał szablonowy (wywołanie samej metody `.pipe` jako tagu)

**Zwraca:** Nowy obiekt `ProcessPromise` dla polecenia docelowego

**Przykład:**
```typescript
import { $ } from '@xec-sh/core';

// Simple pipe
await $`cat file.txt`.pipe('grep pattern');

// Multiple pipes
await $`printf 'b\na\nb\n'`
  .pipe('sort')
  .pipe('uniq');

// With template literals — .pipe itself is a tag
const pattern = 'error';
await $`journalctl -u app`.pipe`grep ${pattern}`;
```

Interpolowane wartości są odpowiednio zabezpieczane (escapowane) dla docelowej powłoki, dokładnie tak samo jak w głównym tagu: zmienna `pattern` powyżej trafia do `grep` jako pojedynczy argument niezależnie od swojej zawartości. Użyj zwykłego ciągu znaków, jeśli chcesz przekazać składnię, którą powłoka powinna zinterpretować.

:::caution Zmieniono w wersji 0.11.0
Przed wersją 0.11.0 forma tagowana **nie** zabezpieczała interpolowanych wartości — jedynie je konkatenowała — więc wartość zawierająca `;` lub `|` była interpretowana jako składnia powłoki. Jeśli polegałeś na tym zachowaniu podczas budowania potoku, przekaż polecenie jako ciąg znaków.
:::

### nothrow() {#nothrow}

Zapobiega rzucaniu wyjątku przy niezerowym kodzie wyjścia.

`nothrow(): ProcessPromise`

**Zwraca:** `ProcessPromise`, który nie rzuci wyjątku w przypadku błędu

**Przykład:**
```typescript
import { $ } from '@xec-sh/core';

// Check if file exists without throwing
const result = await $`test -f file.txt`.nothrow();
if (result.ok) {
  console.log('File exists');
} else {
  console.log('File does not exist');
}
```

### quiet() {#quiet}

Tłumi wypisywanie `stdout`/`stderr` w terminalu (wyjście nadal jest przechwytywane w wyniku).

`quiet(): ProcessPromise`

**Zwraca:** `ProcessPromise` z wyciszonym wyjściem

**Przykład:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm install`.quiet();
```

Nie ma metody łańcuchowej `.verbose()`. Jej odpowiednikiem jest `$.verbose = true` — setter na najwyższym poziomie `$` (wypisujący każde polecenie z zamaskowanymi sekretami na `stderr` przed uruchomieniem) — lub `.config.set({ verbose: true })` na dowolnej instancji silnika.

### timeout() {#timeout}

Przerywa polecenie z błędem po upływie określonego czasu.

`timeout(duration: number | string, timeoutSignal?: string): ProcessPromise`

**Parametry:**
- `duration` — milisekundy lub ciąg znaków określający czas trwania, np. `'30s'`, `'5m'`
- `timeoutSignal` — sygnał wysyłany po przekroczeniu czasu (domyślnie: `'SIGTERM'`)

**Zwraca:** `ProcessPromise` ze skonfigurowanym limitem czasu

Przekroczenie limitu czasu odrzuca polecenie. Rozgałęziaj logikę na podstawie `ExecutionError.kind`, aby obsłużyć sklasyfikowaną przyczynę w różnych adapterach. Lokalny adapter Node zachowuje błąd `TimeoutError`. Niepowodzenie potwierdzenia zakończenia procesu ma własny typ błędu.


```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`slow-command`.timeout('5s');
} catch (error) {
  if (error instanceof ExecutionError && error.kind === 'timeout') {
    console.log('Command timed out');
  }
}
```

**Przykład:**
```typescript
import { $ } from '@xec-sh/core';

// Timeout after 5 seconds
await $`slow-command`.timeout('5s');

// Custom signal on timeout
await $`server`.timeout('10s', 'SIGKILL');
```

## Metody środowiskowe {#environment-methods}

### cwd() {#cwd}

Ustawia katalog roboczy.

`cwd(path: string): ProcessPromise`

**Parametry:**
- `path` — ścieżka do katalogu roboczego

**Zwraca:** `ProcessPromise` z ustawionym katalogiem roboczym

**Przykład:**
```typescript
import { $ } from '@xec-sh/core';

// Run in specific directory
await $`npm run build`.cwd('/project');

// Chain with other methods
await $`git pull`
  .cwd('/repo')
  .quiet()
  .timeout('30s');
```

### env() {#env}

Ustawia zmienne środowiskowe.

`env(variables: Record<string, string>): ProcessPromise`

**Parametry:**
- `variables` — obiekt ze zmiennymi środowiskowymi

**Zwraca:** `ProcessPromise` ze skonfigurowanym środowiskiem

**Przykład:**
```typescript
import { $ } from '@xec-sh/core';

// Set environment variables
await $`npm start`.env({
  NODE_ENV: 'production',
  PORT: '3000'
});

// Add a required value to the inherited process environment
const apiKey = process.env.API_KEY;
if (!apiKey) throw new Error('API_KEY is required');
await $`deploy`.env({ API_KEY: apiKey });
```

### shell() {#shell}

Ustawia powłokę używaną do wykonania polecenia.

`shell(shell: string | boolean): ProcessPromise`

**Parametry:**
- `shell` — ścieżka do powłoki lub `false`, aby wykonać polecenie bez powłoki

**Zwraca:** `ProcessPromise` z konfiguracją powłoki

**Przykład:**
```typescript
import { $ } from '@xec-sh/core';

// Use specific shell
await $`echo $SHELL`.shell('/bin/zsh');

// Disable shell (direct execution)
await $`node script.js`.shell(false);
```

## Metody wejścia/wyjścia {#inputoutput-methods}

### stdin {#stdin}

Nie jest to metoda, lecz właściwość strumienia zapisywalnego dostępna od razu. Zapisy są buforowane i przekazywane dopiero po faktycznym uruchomieniu procesu, więc nie trzeba wcześniej wywoływać `.start()`.

`readonly stdin: NodeJS.WritableStream`

**Przykład:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

// String input
const p = $`cat`;
p.stdin.write('Hello, World!\n');
p.stdin.end();
await p;

// Stream input
const sorted = $`sort`;
fs.createReadStream('input.txt').pipe(sorted.stdin);
console.log((await sorted).stdout);
```

Aby zamiast tego przekazać całe wejście od razu, podaj je jako element obiektu `Command` poprzez `.exec()` / `execute()` albo zapisz dane i zamknij strumień jak powyżej; nie ma metody łańcuchowej `.stdin(input)` przyjmującej wartość jako argument.

### kill() {#kill}

Kończy proces — oraz wszystko, co ten proces uruchomił. W środowiskach lokalnym, Docker oraz Kubernetes sygnał trafia do całego drzewa procesów, a nie tylko do bezpośredniego procesu potomnego, dzięki czemu np. `sh -c 'node server.js'` nie osieroci serwera.

`kill(signal?: NodeJS.Signals): void`

**Parametry:**
- `signal` — sygnał do wysłania (domyślnie: `'SIGTERM'`)

**Przykład:**
```typescript
import { $ } from '@xec-sh/core';

const proc = $`node -e 'setInterval(() => {}, 1000)'`.nothrow().start();
await proc.spawned;
proc.kill('SIGTERM');
const result = await proc;
console.log(result.signal, result.exitCode);
```

### start() / spawned / child / pid {#start--spawned--child--pid}

Polecenia są leniwe — nic nie jest uruchamiane, dopóki obietnica nie zostanie użyta z `await`, iterowana lub dopóki nie odczyta się jednej z tych właściwości.

`start(): ProcessPromise`

`readonly spawned: Promise<ProcessHandle>`

`readonly child?: ProcessHandle`

`readonly pid?: number`

`start()` rozpoczyna wykonywanie bez oczekiwania na wynik. `.spawned` rozwiązuje się w chwili, gdy polecenie faktycznie zaczyna działać (uruchomienie jest asynchroniczne — „proces” SSH wymaga najpierw nawiązania połączenia). `.child` i `.pid` to synchroniczne odczyty, które niejawnie wywołują `.start()` — samo odwołanie się do nich uruchamia wykonanie jako efekt uboczny.

`ProcessHandle` (typ wartości `.child` oraz tego, do czego rozwiązuje się `.spawned`) jest ujednolicony we wszystkich środowiskach:

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessHandle = Awaited<ProcessPromise['spawned']>;

function reportHandle(handle: ProcessHandle) {
  console.log(handle.pid);
  handle.stdout?.on('data', chunk => console.log(chunk.toString()));
}
```

**Przykład:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`long-server-process`.start();
const handle = await p.spawned;
console.log('pid:', handle.pid);
handle.stdout?.on('data', chunk => console.log(chunk.toString()));
```

## Metody wyjścia {#output-methods}

### lines() {#lines}

Zwraca dane wyjściowe jako tablicę wierszy po zakończeniu polecenia. Jest to zwykła obietnica, a nie asynchroniczny iterator — `for await` nie zadziała bezpośrednio na zwracanej przez nią wartości.

`lines(): Promise<string[]>`

**Przykład:**
```typescript
import { $ } from '@xec-sh/core';

const lines = await $`ls -la`.lines();
lines.forEach(line => console.log(line));
```

Wiersz kończy się sekwencją `\n` lub `\r\n`, a znak końca wiersza nigdy nie jest częścią wiersza: polecenie uruchomione w systemie Windows lub narzędzie Windows wywołane z dowolnego miejsca zwróci dokładnie taką samą tablicę jak jego odpowiednik POSIX. Samotny znak `\r` pozostaje nietknięty — jest to znak używany przez paski postępu do powrotu na początek wiersza, a nie separator wiersza.

Aby przetwarzać wiersze na bieżąco w trakcie ich pojawiania się, a nie po zakończeniu polecenia, iteruj po samym obiekcie `ProcessPromise` — zobacz sekcję [Iteracja asynchroniczna](#async-iteration) poniżej.

### json() {#json}

Parsuje przycięte wyjście jako JSON.

`json<T = any>(): Promise<T>`

**Parametry typu:**
- `T` — oczekiwany typ JSON

**Zwraca:** Obietnicę rozwiązującą się do sparsowanego obiektu JSON

**Przykład:**
```typescript
import { $ } from '@xec-sh/core';

// Parse JSON output
const data = await $`cat package.json`.json();
console.log(data.name, data.version);

// With type
interface Config {
  host: string;
  port: number;
}
const config = await $`cat config.json`.json<Config>();
```

### text() {#text}

Zwraca przycięte wyjście jako ciąg znaków.

`text(): Promise<string>`

**Zwraca:** Obietnicę rozwiązującą się do tekstu wyjściowego

**Przykład:**
```typescript
import { $ } from '@xec-sh/core';

const content = await $`cat README.md`.text();
console.log(content);
```

### buffer() {#buffer}

Zwraca wyjście jako `Buffer`. Wywołana w ten sposób — bezpośrednio na `ProcessPromise` przed użyciem `await` — koduje ponownie już zdekodowany ciąg znaków `stdout`, więc **nie** jest bezpieczna dla danych binarnych.

`buffer(): Promise<Buffer>`

**Przykład:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

const lossy = await $`cat image.png`.buffer();          // corrupts binary output
const exact = (await $`cat image.png`).buffer();        // the awaited result's buffer() — binary-safe
fs.writeFileSync('copy.png', exact);
```

### cache() {#cache}

Buforuje wynik tego pojedynczego polecenia. Klucz składa się z polecenia + katalogu roboczego + środowiska + celu (host/kontener/pod), dzięki czemu identyczne polecenia uruchamiane na różnych maszynach nigdy ze sobą nie kolidują.

`cache(options?: { key?: string; ttl?: number; invalidateOn?: string[] }): ProcessPromise`

**Parametry:**
- `options.key` — nadpisuje wyliczony klucz pamięci podręcznej
- `options.ttl` — czas życia w milisekundach (domyślnie: 60000)
- `options.invalidateOn` — wzorce w stylu glob dopasowywane do innych kluczy pamięci podręcznej, unieważniane po pomyślnym uruchomieniu

**Przykład:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`curl https://api.example.com/data`.cache({ ttl: 5000 });
```

## Zaawansowane metody {#advanced-methods}

### retry {#retry}

W `ProcessPromise` nie ma metody `.retry()`. Zamiast niej istnieją dwa rzeczywiste rozwiązania, oba przyjmujące ten sam typ `RetryOptions`:

```typescript
import type { RetryOptions } from '@xec-sh/core';

const options = {
  maxRetries: 3,
  initialDelay: 100,
  maxDelay: 30_000,
  backoffMultiplier: 2,
  jitter: true,
  isRetryable: result => result.exitCode === 75,
  onRetry: (attempt, result, nextDelay) => console.log(attempt, result.exitCode, nextDelay),
} satisfies RetryOptions;
```

Samodzielny eksport `retry()` opakowuje pojedyncze wywołanie i ponawia je, dopóki rzuca błąd `CommandError` (rzucenie błędu innego niż `CommandError` traktowane jest jako błąd programu i propaguje natychmiast). Wyczerpanie prób rzuca `RetryError` zawierający wynik każdej próby:

```typescript
import { $ } from '@xec-sh/core';

import { retry } from '@xec-sh/core';

const result = await retry(() => $`flaky-command`, { maxRetries: 5, initialDelay: 1000 });
```

`$.retry(options)` jest metodą łańcuchową **silnika** — zwraca nowy silnik, który stosuje ponawianie prób do każdego polecenia uruchamianego za jego pośrednictwem, a nie metodą `ProcessPromise`:

```typescript
import { $ } from '@xec-sh/core';

await $.retry({ maxRetries: 5 })`network-request`;
```

### signal() {#signal}

Przekazuje sygnał przerwania (`AbortSignal`).

`signal(signal: AbortSignal): ProcessPromise`

**Parametry:**
- `signal` — obiekt `AbortSignal` służący do anulowania

**Przykład:**
```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();

// Cancel after timeout
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  // Aborting kills the process, so this is a CommandError carrying the
  // signal it died from — not a generic AbortError.
  if (error instanceof CommandError && error.signal) {
    console.log('Cancelled:', error.signal);
  }
}
```

## Iteracja asynchroniczna {#async-iteration}

Sam obiekt `ProcessPromise` jest asynchronicznym iteratorem, strumieniującym wiersze na bieżąco zamiast czekać na zakończenie polecenia — właśnie to sprawia, że sprawdza się przy poleceniach śledzących wyjście w czasie rzeczywistym:

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f log.txt`) {
  console.log('Log:', line);
}
```

`.stdout(customWritable)` kieruje wyjście do wskazanego strumienia zapisywalnego. Użyj funkcji zwrotnej, gdy konsumujesz fragmenty tekstu, lub `.pipe(writable)`, gdy łączysz proces z docelowym strumieniem zapisywalnym. Skonfiguruj obsługę strumieni przed uruchomieniem polecenia. Wynik polecenia odzwierciedla politykę przechwytywania tego miejsca docelowego.

## Właściwości wyniku {#result-properties}

### ExecutionResult {#executionresult}

Obiekt, do którego rozwiązuje się oczekiwany (`await`) `ProcessPromise`:

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

const result: ExecutionResult = await $`node --version`;
console.log(result.text(), result.duration, result.startedAt, result.finishedAt);
const bytes: Buffer = result.buffer();
```

**Przykład:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`echo hello`.nothrow();

console.log(result.stdout);    // "hello\n"
console.log(result.stderr);    // ""
console.log(result.exitCode);  // 0
console.log(result.ok);        // true
console.log(result.duration);  // e.g. 15
```

`ExecutionResult` to publiczny kontrakt ukończonego wyjścia. Jego metoda `.buffer()` udostępnia oryginalne przechwycone bajty, natomiast `.text()`, `.json()` i `.lines()` dostarczają zdekodowane widoki.

## Obsługa błędów {#error-handling}

### CommandError {#commanderror}

Rzucany, gdy polecenie kończy się niezerowym kodem wyjścia (chyba że użyto `nothrow()`). Nie istnieje klasa `ProcessError` — właściwa nazwa to `CommandError` i dziedziczy ona po klasie bazowej `ExecutionError`:

```typescript
import type { CommandError } from '@xec-sh/core';

type CommandFailure = Pick<CommandError,
  'command' | 'exitCode' | 'signal' | 'stdout' | 'stderr' | 'duration' | 'callSite'>;
```

**Przykład:**
```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Exit code:', error.exitCode);
    console.log('Error output:', error.stderr);
    console.log('Duration:', error.duration, 'ms');
  }
}
```

## Charakterystyka wydajności {#performance-characteristics}

Leniwa konstrukcja pozwala skonfigurować polecenie przed jego wykonaniem. Zmierz przepustowość oraz zużycie pamięci przy użyciu adapterów i polityki przechwytywania stosowanych w Twoim obciążeniu. Domyślny limit `maxBuffer` nie jest ustawiony na poziomie `Command` (brak obcinania), o ile nie zostanie skonfigurowany; po jego ustawieniu przekroczenie limitu rzuca `MaxBufferExceededError` zamiast po cichu obcinać dane.

## Wzorce użycia {#usage-patterns}

### Wykonywanie sekwencyjne {#sequential-execution}

```typescript
import { $ } from '@xec-sh/core';

// Chain commands sequentially
await $`npm install`;
await $`npm test`;
await $`npm run build`;
```

### Wykonywanie równoległe {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

// Install before starting independent checks
await $`npm install`.quiet();
const [build, lint, test] = await Promise.all([
  $`npm run build`.quiet(),
  $`npm run lint`.nothrow(),
  $`npm test`.timeout('60s')
]);
```

### Odzyskiwanie po błędach {#error-recovery}

```typescript
import { $ } from '@xec-sh/core';

// Try primary, fallback to secondary
const result = await $`primary-command`.nothrow();
if (!result.ok) {
  await $`fallback-command`;
}
```

### Przetwarzanie strumieniowe {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

// Process a live stream of filenames as they're found
for await (const file of $`find . -name "*.log"`) {
  const { size } = await fs.promises.stat(file);
  console.log(`${file}: ${size} bytes`);
}
```

## Powiązana dokumentacja {#related-documentation}

- [Silnik wykonania](./execution-engine.md) — silnik tworzący `ProcessPromise`
- [Typy](./types.md) — definicje typów TypeScript
- [Obsługa błędów](../guides/advanced/error-handling.md) — wzorce obsługi błędów
- [Przetwarzanie strumieniowe](../scripting/patterns/streaming.md) — wzorce strumieniowe
