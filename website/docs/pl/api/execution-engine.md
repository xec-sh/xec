---
title: "API silnika wykonawczego"
description: "Dokumentacja referencyjna API głównego silnika wykonawczego"
slug: "/pl/docs/api/execution-engine"
locale: "pl"
canonicalId: "api/execution-engine"
canonicalSha256: "582ba6f24a78bca2"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/core/process-context.ts
  - packages/core/src/adapters/base-adapter.ts
---

# API silnika wykonawczego {#execution-engine-api}

## Dokumentacja implementacji {#implementation-reference}

**Pliki źródłowe:**
- `packages/core/src/core/execution-engine.ts` — główna implementacja silnika
- `packages/core/src/core/process-context.ts` — konstrukcja i stan obiektu `ProcessPromise`
- `packages/core/src/adapters/base-adapter.ts` — bazowy interfejs adaptera (wewnętrzny — nieeksportowany)

## Klasa: ExecutionEngine {#class-executionengine}

Silnik wykonawczy uruchamia polecenia za pośrednictwem adapterów lokalnego, SSH, Docker oraz Kubernetes. `$` to wywoływalny silnik. `new ExecutionEngine(config)` udostępnia `.run` jako tag szablonu oraz `.execute()` dla obiektów poleceń. `createCallableEngine()` wystawia tę samą instancję jako wywoływalny tag.

### Konstruktor {#constructor}

```typescript
import { createCallableEngine, ExecutionEngine, type ExecutionEngineConfig } from '@xec-sh/core';

const config = {
  defaultCwd: process.cwd(),
  defaultTimeout: '30s',
  defaultEnv: { NODE_ENV: 'development' },
  captureCallSite: true,
  maxBuffer: 4 * 1024 * 1024,
} satisfies ExecutionEngineConfig;

const engine = createCallableEngine(new ExecutionEngine(config));
try {
  console.log(await engine`node --version`.text());
} finally {
  await engine.dispose();
}
```

Drugi argument konstruktora pozwala pochodnemu silnikowi ponownie użyć istniejącej mapy adapterów (oraz ich aktywnych pul połączeń) zamiast tworzyć nowe — dzięki temu `.with()`, `.cd()`, `.env()` i pokrewne metody pozostają lekkie i utrzymują połączenia SSH w obrębie łańcucha wywołań.

### Aktualizacje konfiguracji {#configuration-updates}

Konstruktor i metoda `engine.config.set()` akceptują te same aliasy: `env` / `defaultEnv`, `cwd` / `defaultCwd`, `shell` / `defaultShell` oraz `timeout` / `defaultTimeout`. Czasy trwania są normalizowane do milisekund. Gdy podane są obie formy zapisu, pierwszeństwo ma wartość `default*`; mapy zmiennych środowiskowych są łączone, przy czym w przypadku zduplikowanych kluczy wygrywa `defaultEnv`.

`config.set()` waliduje całą aktualizację przed zmianą stanu, scala klucze środowiska i pozostawia obiekt wywołującego bez zmian. `config.get()` zwraca migawkę prostych danych konfiguracyjnych. Kolejne polecenia otrzymują własne rozwiązane wartości domyślne, w tym `encoding`, `maxBuffer` oraz politykę niezerowego kodu wyjścia. Uruchomione już polecenie zachowuje swoją pierwotną migawkę, a silniki pochodne utrzymują własne wartości domyślne, współdzieląc połączenia.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ timeout: '30s', env: { APP_ENV: 'development' } });
try {
  engine.config.set({ timeout: '10s', encoding: 'utf8', maxBuffer: 1024 * 1024 });
  const result = await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
  console.log(result.stdout);
} finally {
  await engine.dispose();
}
```

Konfiguracja adapterów jest ustalana w momencie konstruowania silnika. `config.set({ adapters: ... })` kończy się odrzuceniem przed zastosowaniem jakiejkolwiek części aktualizacji. Aby zmienić pule połączeń, tożsamość klastra lub politykę transportu, utwórz silnik z wymaganymi ustawieniami adapterów; `config.set()` nie rekonfiguruje po cichu współdzielonych połączeń. Ustawienia dla pojedynczego polecenia pozostają dostępne przez `.with()` i `execute()`.

### Dokładne ładunki API {#exact-api-payloads}

Przechwycone wyjście jest domyślnie redagowane (maskowane). Aby uzyskać ustrukturyzowane dane API, użyj migawki per polecenie z opcją `redactOutput: false`. Zachowuje to dokładne wartości `stdout`, `stderr`, `stdall` oraz zdekodowany JSON. Obiekty błędów, zdarzenia diagnostyczne i komunikaty postępu nadal zachowują maskowanie poświadczeń. Silnik nadrzędny zachowuje swoje dotychczasowe ustawienia domyślne. Natywne strumienie procesu oraz zapisywalne miejsca docelowe dostarczone przez wywołującego przenoszą oryginalne bajty.

```typescript
import { $ } from '@xec-sh/core';

const response = await $.with({ redactOutput: false })`docker inspect my-app`;
const containers = response.json<unknown[]>();
console.log(containers.length);
```

Redakcja jest transformacją diagnostyczną, a nie walidatorem schematu. Na przykład pole JSON o nazwie `token` może być poświadczeniem albo danymi aplikacji; Xec nie jest w stanie wywnioskować jego znaczenia. Używaj trybu dokładnego ładunku do decyzji maszynowych, waliduj zdekodowaną wartość na granicy swojego API i loguj tylko pola potrzebne do diagnostyki. Nie wypisuj pełnej niezredagowanej inspekcji Dockera: może ona zawierać poświadczenia ze zmiennych środowiskowych.

### Metody {#methods}

#### execute() {#execute}

Uruchamia w pełni określony obiekt `Command` bezpośrednio — jest to najniższopoziomowy punkt wejścia, który ostatecznie wywołuje każda inna metoda wykonania.

`execute(command: Command): Promise<ExecutionResult>`

**Parametry:**
- `command` — obiekt `Command` (zobacz [Typy](./types.md)). Wymaga co najmniej pola `command: string`.

**Zwraca:** `Promise<ExecutionResult>` — zwykłą obietnicę (Promise), a nie `ProcessPromise`. Nie ma tu łańcucha `.nothrow()`/`.pipe()`/`.timeout()`; należą one do form z tagowanym szablonem oraz `.exec()` opisanych poniżej.

**Przykład:**
```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
const result = await engine.execute({ command: 'ls -la' });
console.log(result.stdout);
```

Przekazanie zwykłego ciągu znaków zamiast obiektu `Command` nie zadziała — adapter odczytuje `command.command`, co dla ciągu znaków ma wartość `undefined`, i wywołanie kończy się niepowodzeniem. Jeśli masz już polecenie w postaci ciągu znaków, użyj zamiast tego `$.exec(command, options)`, które zwraca pełny obiekt `ProcessPromise`:

```typescript
import { $ } from '@xec-sh/core';

const result = await $.exec('ls -la').nothrow();
```

#### ssh() {#ssh}

Wskazuje docelowy host SSH. Zwraca `SSHExecutionContext`, a nie sam `ExecutionEngine` — oprócz pełnego interfejsu silnika opisanego poniżej zawiera on składowe dostępne wyłącznie dla SSH (`.tunnel()`, `.reverseTunnel()`, `.uploadFile()`, `.downloadFile()`, `.uploadDirectory()`).

`ssh(target: string | Omit<SSHAdapterOptions, 'type'>): SSHExecutionContext`

**Parametry:**
- `target` — skrócony zapis `[user@]host[:port]` lub obiekt opcji (zwróć uwagę, że pole nazywa się `username`, a nie `user`)

**Zwraca:** `SSHExecutionContext`

**Przykład:**
```typescript
import { $ as engine } from '@xec-sh/core';

const sshEngine = engine.ssh('deploy@server.example.com');
await sshEngine`uptime`;

// With detailed target
const sshEngine2 = engine.ssh({
  host: 'server.example.com',
  username: 'deploy',
  port: 2222,
  privateKey: '/path/to/key'
});
```

#### docker() {#docker}

Wskazuje docelowy kontener Docker lub buduje go za pomocą płynnego API (fluent API).

`docker(container: string): ExecutionEngine;`

`docker(options: Omit<DockerAdapterOptions, 'type'>): ExecutionEngine;`

`docker(): DockerFluentAPI;`

**Parametry:**
- `container` — nazwa/ID kontenera lub obiekt opcji. Pomiń całkowicie, aby uzyskać płynne API (`.compose()`, `.network()`, `.volume()`, `.swarm()`, `.pull()`, `.ps()`, …).

**Zwraca:** `ExecutionEngine`, gdy podano kontener; `DockerFluentAPI` po wywołaniu bez argumentów.

**Przykład:**
```typescript
import { $ as engine } from '@xec-sh/core';

const dockerEngine = engine.docker('my-app');
await dockerEngine`npm test`;

// With detailed target (field is `workdir`, not `workingDir`)
const dockerEngine2 = engine.docker({
  container: 'my-app',
  user: 'node',
  workdir: '/app'
});
```

#### k8s() {#k8s}

Wskazuje docelowego poda Kubernetes lub buduje go przez `.pod(name)`. Nie istnieje alias `kubernetes()` — `k8s()` to jedyna poprawna nazwa.

`k8s(target?: string | Omit<KubernetesAdapterOptions, 'type'>): K8sExecutionContext`

**Parametry:**
- `target` — skrócony zapis `[namespace/]pod[:container]`, obiekt opcji lub brak argumentu, aby płynnie zbudować cel przez `.pod(name)`

**Zwraca:** `K8sExecutionContext`

**Przykład:**
```typescript
import { $ as engine } from '@xec-sh/core';

const k8sEngine = engine.k8s('app-pod');
await k8sEngine`ls /app`;

// With detailed target
const k8sEngine2 = engine.k8s({
  pod: 'app-pod',
  container: 'main',
  namespace: 'production',
  context: 'prod-cluster'
});

// Or reach a pod's extras (portForward, logs, copyTo/copyFrom) explicitly:
const pod = engine.k8s({ pod: 'app-pod', namespace: 'production', context: 'prod-cluster' }).pod('app-pod');
```

#### local() {#local}

Tworzy lokalny kontekst wykonawczy.

`local(): ExecutionEngine`

**Zwraca:** `ExecutionEngine` — nowy silnik z kontekstem lokalnym

**Przykład:**
```typescript
import { $ as engine } from '@xec-sh/core';

const localEngine = engine.local();
await localEngine`npm install`;
```

#### cd() {#cd}

Tworzy pochodny silnik z nowym katalogiem roboczym. Rozwiązuje `~` oraz ścieżki względne względem bieżącego katalogu; nie mutuje obiektu `engine`.

`cd(path: string): ExecutionEngine`

**Parametry:**
- `path` — ścieżka katalogu: bezwzględna, względna lub zaczynająca się od `~`

**Zwraca:** `ExecutionEngine` — nowy silnik z rozwiązanym katalogiem roboczym

**Przykład:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine.cd('/project')`npm run build`;
```

#### env() {#env}

Ustawia zmienne środowiskowe.

`env(variables: Record<string, string>): ExecutionEngine`

**Parametry:**
- `variables` — obiekt ze zmiennymi środowiskowymi

**Zwraca:** `ExecutionEngine` — silnik ze zmiennymi środowiskowymi

**Przykład:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine
  .env({ NODE_ENV: 'production' })`npm start`;
```

#### timeout() {#timeout}

Ustawia limit czasu wykonania.

`timeout(duration: number | string): ExecutionEngine`

**Parametry:**
- `duration` — liczba milisekund lub ciąg określający czas trwania, np. `'30s'`, `'5m'`

**Zwraca:** `ExecutionEngine` — silnik z limitem czasu

**Przykład:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine
  .timeout('60s')`long-running-task`;
```

#### parallel {#parallel}

Uruchamia wiele poleceń z limitem współbieżności. Jest to **właściwość**, a nie wywoływalna metoda — `engine.parallel(...)` rzuca błąd; zamiast tego wywołaj jedną z jej metod.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
type ParallelOptions = Parameters<typeof engine.parallel.settled>[1];
const options = { maxConcurrent: 2 } satisfies ParallelOptions;
const results = await engine.parallel.settled(['npm test', 'npm run lint'], options);
console.log(results.succeeded.length, results.failed.length);
```

| Metoda | Wynik |
| --- | --- |
| `all(commands, options?)` | Pomyślne wyniki; odrzuca przy niepowodzeniu polecenia |
| `settled(commands, options?)` | Wyniki pogrupowane na `succeeded` i `failed` |
| `race(commands)` | Pierwsze zakończone polecenie |
| `map(items, fn, options?)` | Pogrupowane wyniki ze zmapowanych poleceń |
| `filter(items, fn, options?)` | Elementy, których polecenie zakończyło się sukcesem |
| `some(commands, options?)` | Informacja, czy co najmniej jedno polecenie zakończyło się sukcesem |
| `every(commands, options?)` | Informacja, czy każde polecenie zakończyło się sukcesem |

`ParallelOptions.maxConcurrent` ogranicza liczbę poleceń uruchamianych jednocześnie (brak wartości oznacza brak limitu). `ParallelResult` rozdziela polecenia na `succeeded` i `failed` według kodu wyjścia — polecenie z `.nothrow()`, które zakończyło się kodem niezerowym, trafia do `failed` z obiektem `ExecutionResult`, zamiast rzucać wyjątek.

**Przykład:**
```typescript
import { $ as engine } from '@xec-sh/core';

const { succeeded, failed } = await engine.parallel.settled(
  ['npm test', 'npm run lint', 'npm run type-check'],
  { maxConcurrent: 2 }
);
```

W typowym przypadku uruchamiania partii poleceń na domyślnym silniku `$` krótszym rozwiązaniem jest samodzielny eksport `parallel()`:

```typescript
import { $, parallel } from '@xec-sh/core';

const results = await parallel(['npm test', 'npm run lint'], { maxConcurrent: 2 });
```

### Wyszukiwanie plików wykonywalnych {#executable-lookup}

`await $.which(name)` zwraca pierwszą ścieżkę pliku wykonywalnego w wybranym celu lub `null`, gdy wyszukiwanie potwierdzi jego brak. `await $.isCommandAvailable(name)` korzysta z tej samej obserwacji i zwraca wartość logiczną. Obie metody propagują anulowanie, przekroczenia limitu czasu, błędy uwierzytelniania oraz niedostępne transporty; niedostępny cel nie jest dowodem na brak polecenia. Lokalny system Windows używa `where.exe`; cele POSIX potwierdzają wynik `which` poprzez swoją powłokę. Nazwa jest w obu przypadkach przekazywana jako argument dosłowny; awaria zdalnego transportu nie może zostać zamieniona w informację o braku pliku wykonywalnego.

## API ProcessPromise {#processpromise-api}

Łańcuchowa, leniwa obietnica zwracana przez `` $`cmd` `` oraz `.exec()`. Nic nie zostaje uruchomione, dopóki obiekt nie zostanie oczekiwany (`await`), iterowany albo dopóki nie zostanie odczytane jedno z pól `.start()`/`.spawned`/`.child`/`.pid`.

### Właściwości {#properties}

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessProperties = Pick<ProcessPromise, 'stdin' | 'pid' | 'spawned' | 'child' | 'exitCode'>;
type ProcessHandle = Awaited<ProcessPromise['spawned']>;
```

`stdout`/`stderr` **nie** są tutaj właściwościami — to metody konfigurujące (`.stdout(stream)`, patrz niżej), które określają, dokąd trafia wyjście. Aby odczytać strumienie działającego polecenia na żywo, użyj `.child.stdout` / `.child.stderr` albo najpierw poczekaj na `.spawned`.

### Dokładne ładunki API {#exact-api-payloads-1}

Stosuj tę samą [politykę ładunków dla pojedynczego polecenia](#exact-api-payloads) podczas oczekiwania na `ProcessPromise`. Rozwiązany wynik jest właścicielem przechwyconych bajtów; leniwa obietnica konfiguruje wykonanie i miejsca docelowe strumieni.

### Metody {#methods-1}

#### pipe() {#pipe}

Przekierowuje wyjście polecenia w inne miejsce — do kolejnego polecenia, strumienia lub funkcji.

`pipe(target: PipeTarget, ...args: unknown[]): ProcessPromise`

`PipeTarget` akceptuje literał szablonowy, ciąg polecenia, obiekt `Command`, inny `ProcessPromise`, strumień `Transform` lub `Writable`, funkcję przetwarzającą linie `(line: string) => void` albo funkcję warunkową `(result: ExecutionResult) => Command | string | null`.

**Przykład:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

await $`cat file.txt`.pipe($`grep pattern`);
await $`cat file.txt`.pipe(fs.createWriteStream('out.txt'));
```

#### nothrow() {#nothrow}

Nie rzuca wyjątku przy niezerowym kodzie wyjścia.

`nothrow(): ProcessPromise`

**Przykład:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`test -f file.txt`.nothrow();
if (!result.ok) {
  console.log('File does not exist');
}
```

#### quiet() {#quiet}

Tłumi wyjście.

`quiet(): ProcessPromise`

**Przykład:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm install`.quiet();
```

#### timeout() {#timeout-1}

Kończy polecenie błędem po upływie określonego czasu.

`timeout(duration: number | string, timeoutSignal?: string): ProcessPromise`

**Przykład:**
```typescript
import { $ } from '@xec-sh/core';

await $`slow-command`.timeout('5s');
```

#### signal() {#signal}

Dołącza `AbortSignal`. Przerwanie zabija proces; oczekiwane wywołanie zostaje odrzucone z błędem `CommandError` (wyjście przez sygnał), a nie ogólnym `AbortError`.

`signal(signal: AbortSignal): ProcessPromise`

**Przykład:**
```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof CommandError && error.signal) {
    console.log('Operation cancelled:', error.signal);
  }
}
```

#### cwd() {#cwd}

Ustawia katalog roboczy dla tego wykonania.

`cwd(path: string): ProcessPromise`

**Przykład:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm build`.cwd('/project');
```

#### env() {#env-1}

Ustawia zmienne środowiskowe dla tego wykonania.

`env(variables: Record<string, string>): ProcessPromise`

**Przykład:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm start`.env({ PORT: '3000' });
```

#### start() {#start}

Rozpoczyna wykonanie bez oczekiwania na zakończenie. Przydatne, gdy potrzebujesz `.child`/`.spawned`/`.pid` przed zakończeniem polecenia.

`start(): ProcessPromise`

**Przykład:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`long-server-process`.start();
const handle = await p.spawned;
console.log('pid:', handle.pid);
```

#### cache() {#cache}

Buforuje wynik tego pojedynczego polecenia. Kluczem jest kombinacja polecenie + cwd + env + cel, dzięki czemu to samo polecenie na różnych hostach lub kontenerach nigdy nie koliduje.

`cache(options?: { key?: string; ttl?: number; invalidateOn?: string[] }): ProcessPromise`

**Przykład:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`curl https://api.example.com/data`.cache({ ttl: 5000 });
```

#### kill() {#kill}

Kończy proces oraz wszystko, co ten proces uruchomił (całe drzewo procesów, a nie tylko bezpośredni proces potomny).

`kill(signal?: NodeJS.Signals): void`

#### stdin {#stdin}

Nie jest to metoda — to właściwość będąca strumieniem zapisywalnym. Zapisy są buforowane i przekazywane po uruchomieniu procesu, więc nie trzeba wcześniej wywoływać `.start()`.

`readonly stdin: NodeJS.WritableStream`

**Przykład:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`cat`;
p.stdin.write('Hello, World!\n');
p.stdin.end();
const result = await p;
```

#### lines() {#lines}

Zwraca wyjście jako tablicę wierszy.

`lines(): Promise<string[]>`

**Przykład:**
```typescript
import { $ } from '@xec-sh/core';

const lines = await $`ls -la`.lines();
lines.forEach(line => console.log(line));
```

#### json() {#json}

Parsuje przycięte wyjście jako JSON.

`json<T = any>(): Promise<T>`

**Przykład:**
```typescript
import { $ } from '@xec-sh/core';

const data = await $`cat package.json`.json();
console.log(data.name, data.version);
```

#### text() {#text}

Zwraca przycięte wyjście jako ciąg znaków.

`text(): Promise<string>`

**Przykład:**
```typescript
import { $ } from '@xec-sh/core';

const content = await $`cat README.md`.text();
```

#### buffer() {#buffer}

Zwraca wyjście jako `Buffer`. Wywołana w ten sposób — bezpośrednio na nieoczekiwanym obiekcie `ProcessPromise` — ponownie koduje już zdekodowany ciąg `stdout`, dlatego **nie** jest bezpieczna dla danych binarnych. Aby uzyskać dokładne bajty zapisane przez polecenie, wywołaj `.buffer()` na oczekiwanym obiekcie `ExecutionResult`:

`buffer(): Promise<Buffer>`

**Przykład:**
```typescript
import { $ } from '@xec-sh/core';

const lossyBuffer = await $`cat image.png`.buffer();       // not binary-safe
const exactBuffer = (await $`cat image.png`).buffer();     // binary-safe
```

### Iteracja asynchroniczna {#async-iteration}

Iteracja stosuje przeciwciśnienie (backpressure), gdy konsument przetwarza wiersz. Przechwycone wyjście polecenia nadal podlega ograniczeniu `maxBuffer`. Zwykłe niezerowe zakończenie jest zgłaszane po dostarczeniu wszystkich wierszy wyjścia, chyba że zażądano `.nothrow()`. Przerwanie pętli zatrzymuje to polecenie i oczekuje na jego zakończenie; brak potwierdzenia sprzątania nadal odrzuca obietnicę zamiast zgłaszać pomyślne zatrzymanie. Lokalne anulowanie jest rejestrowane jako `aborted: true` w wyniku oraz w `CommandError` po potwierdzeniu zakończenia procesu i oczyszczenia wyjścia. Pozostaje to odrębne od zwykłego błędu w systemie Windows, gdzie zatrzymanie drzewa procesów może zwrócić kod wyjścia 1 bez sygnału POSIX. Natywne kody wyjścia i sygnały pozostają niezmienione; `ok` ma wartość `false` dla anulowanego polecenia, nawet jeśli jego procedura zamykania zakończy się kodem zero.

`ProcessPromise` jest asynchronicznie iterowalny, strumieniując wiersze w miarę ich napływania zamiast czekać na zakończenie polecenia — to właściwe narzędzie dla poleceń działających w trybie śledzenia (follow):

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Line:', line);
}
```

## Wynik wykonania {#execution-result}

Obiekt wyniku, do którego rozwiązuje się oczekiwany `ProcessPromise` (lub `execute()`).

```typescript
import type { ExecutionResult } from '@xec-sh/core';

function summarize(result: ExecutionResult) {
  return {
    succeeded: result.ok,
    exitCode: result.exitCode,
    signal: result.signal,
    output: result.stdall,
    durationMs: result.duration,
    metadata: result.toMetadata(),
  };
}
```

## Obsługa błędów {#error-handling}

### ExecutionError i CommandError {#executionerror-and-commanderror}

`ExecutionError` to klasa bazowa dla błędów wykonania i adapterów. Zawiera stabilne pole `kind: FailureKind` oraz getter `recoverable`, umożliwiający rozgałęzianie logiki na podstawie *przyczyny* błędu zamiast treści komunikatu.

```typescript
import type { ExecutionError } from '@xec-sh/core';

type FailureDetails = Pick<ExecutionError, 'kind' | 'code' | 'details' | 'recoverable'>;
```

`CommandError` jest klasą faktycznie rzucaną, gdy polecenie kończy się niezerowym kodem — rozszerza `ExecutionError` i dodaje pola, po które najczęściej sięgają wywołujący:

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
    console.log('Stderr:', error.stderr);
  }
}
```

Zobacz [Typy](./types.md), aby poznać pełną listę `FailureKind` oraz pozostałe klasy błędów (`TimeoutError`, `MaxBufferExceededError`, `RetryError`, `AdapterError`, `ConnectionError`, `DockerError`, `KubernetesError`).

## Funkcje zaawansowane {#advanced-features}

### Pulowanie połączeń {#connection-pooling}

Połączenia SSH są pulowane osobno dla każdego adaptera i automatycznie wykorzystywane ponownie. Aby dostroić pulę, skonfiguruj bezpośrednio adapter SSH:

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 10,
        idleTimeout: 300000,     // 5 minutes
        keepAlive: true,
        autoReconnect: true
      }
    }
  }
});

// Connections are reused automatically
for (let i = 0; i < 100; i++) {
  await engine.ssh('server')`echo test`;
}
```

### Przetwarzanie strumieniowe {#stream-processing}

Przetwarzaj wyjście w miarę jego napływania za pomocą iteratora asynchronicznego — nie przez `.lines()`, które czeka na zakończenie polecenia i zwraca tablicę:

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Log:', line);
}
```

Aby uzyskać bardziej niskopoziomowy dostęp do aktywnych strumieni, użyj `.child` po uruchomieniu polecenia:

```typescript
import { $ } from '@xec-sh/core';

const p = $`tail -f /var/log/app.log`.start();
const handle = await p.spawned;
handle.stdout?.on('data', chunk => console.log('Log:', chunk.toString()));
```

### Sygnał przerwania {#abort-signal}

Anuluj długotrwałe operacje. Polecenie ginie od wynikowego sygnału, dlatego odrzucenie zwraca `CommandError`, a nie zwykły `AbortError`:

```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();

// Cancel after 5 seconds
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof CommandError && error.signal) {
    console.log('Operation cancelled:', error.signal);
  }
}
```

## Charakterystyka wydajności {#performance-characteristics}

Konstrukcja poleceń jest leniwa. Silniki pochodne współdzielą instancje adapterów oraz pule połączeń SSH. `maxBuffer` ogranicza przechwytywane wyjście, a `parallel` zapewnia limit współbieżności. Mierz narzut wykonania za pomocą zbudowanego pakietu, docelowej powłoki i transportu używanych w Twojej aplikacji. Opóźnienie połączenia i pamięć procesów potomnych zależą od tego środowiska.

## Powiązana dokumentacja {#related-documentation}

- [Process Promise](./process-promise.md) — szczegółowe API ProcessPromise
- [Typy](./types.md) — definicje typów TypeScript
- [Konfiguracja](../configuration/overview.md) — system konfiguracji
- [Polecenia](../commands/overview.md) — dokumentacja referencyjna poleceń
- [Przykłady](../scripting/basics/command-execution.md) — przykłady użycia
