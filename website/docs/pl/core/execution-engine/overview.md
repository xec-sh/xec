---
sidebar_label: "Przegląd"
title: "Uniwersalny silnik wykonawczy"
description: "Architektura i zasady działania uniwersalnego silnika wykonywania poleceń Xec"
slug: "/pl/docs/core/execution-engine/overview"
locale: "pl"
canonicalId: "core/execution-engine/overview"
canonicalSha256: "838ffb2270b8891d"
---

# Uniwersalny silnik wykonawczy {#universal-execution-engine}

Silnik wykonawczy (`ExecutionEngine`) stanowi rdzeń systemu Xec, zapewniając ujednolicone wykonywanie poleceń w zróżnicowanych środowiskach. Oferuje uniwersalne API do pracy z procesami lokalnymi, połączeniami SSH, kontenerami Docker oraz podami Kubernetes.

## Kluczowe koncepcje {#core-concepts}

### Uniwersalne wykonywanie {#universal-execution}

Silnik abstrahuje szczegóły specyficzne dla środowiska, pozwalając temu samemu kodowi działać w różnych systemach docelowych:

```typescript
import { $ } from '@xec-sh/core';

// Local execution
await $`ls -la`;

// SSH execution — string shorthand or options object
const remote = $.ssh('user@server.com');           // [user@]host[:port]
// const remote = $.ssh({ host: 'server.com', username: 'user' });
await remote`ls -la`;

// Docker execution
const container = $.docker({ container: 'my-app' });
await container`ls -la`;

// Kubernetes execution — string shorthand or options object
const pod = $.k8s('my-pod');                       // [namespace/]pod[:container]
// const pod = $.k8s({ pod: 'my-pod', namespace: 'default' });
await pod`ls -la`;

// The pod object API: $.k8s().pod(name) returns a K8sPod whose
// commands run via .exec (the pod object itself is not callable)
await $.k8s().pod('my-pod').exec`ls -la`;
```

### Architektura silnika {#engine-architecture}

Silnik parsuje literał szablonowy, buduje i bezpiecznie cytuje (escapuje) polecenie, a następnie kieruje je do adaptera właściwego dla środowiska docelowego:

```mermaid
flowchart TD
    Engine["ExecutionEngine<br/>template literal API · escaping ·<br/>configuration · events"]

    subgraph Adapters["Adapters"]
        Local["Local"]
        SSH["SSH"]
        Docker["Docker"]
        K8s["Kubernetes"]
    end

    Engine --> Local
    Engine --> SSH
    Engine --> Docker
    Engine --> K8s
```

## Cykl życia polecenia {#command-lifecycle}

### 1. Budowanie polecenia {#1-command-building}

Polecenia są budowane za pomocą literałów szablonowych z automatycznym cytowaniem (escapingiem):

```typescript
const file = "file with spaces.txt";
const dangerous = "'; rm -rf /";

// Safe escaping — each value becomes one POSIX-quoted argument
await $`cat ${file}`;        // cat 'file with spaces.txt'
await $`echo ${dangerous}`;  // echo ''\''; rm -rf /'
```

### 2. Konfiguracja kontekstu {#2-context-configuration}

Polecenia są wzbogacane o kontekst wykonania:

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  defaultTimeout: 30_000,
  defaultCwd: '/app',
  defaultEnv: { NODE_ENV: 'production' },
}));
await run`pnpm build`.cwd('/projects/app').env({ DEBUG: 'true' }).timeout(60_000);
```

### 3. Wybór adaptera {#3-adapter-selection}

Silnik automatycznie wybiera odpowiedni adapter:

```typescript
// Explicit selection via method
const ssh = $.ssh({ host: 'server', username: 'deploy' });

// Automatic selection via options — adapterOptions.type must match adapter
await $.execute({
  command: 'ls',
  adapter: 'docker',
  adapterOptions: { type: 'docker', container: 'app' }
});
```

### 4. Wykonywanie i przetwarzanie wyników {#4-execution-and-result-processing}

```typescript
const result = await $`ls -la`;

// Result contains:
result.stdout;      // Standard output
result.stderr;      // Error output
result.exitCode;    // Exit code
result.ok;          // true when exitCode === 0
result.duration;    // Execution time (ms)
result.startedAt;   // Start time
result.finishedAt;  // Finish time
```

## Interfejs API ProcessPromise {#processpromise-api}

`ProcessPromise` to rozszerzony obiekt Promise z dodatkowymi metodami do kontroli wykonania:

### Zarządzanie strumieniami {#stream-management}

```typescript
// Output redirection
await $`ls -la`
  .stdout(process.stdout)
  .stderr(process.stderr);

// Interactive mode
await $`npm init`.interactive();

// Quiet mode (no output)
await $`npm install`.quiet();
```

### Obsługa błędów {#error-handling}

```typescript
// Don't throw on error
const result = await $`may-fail`.nothrow();
if (result.exitCode !== 0) {
  console.log('Command failed:', result.stderr);
}

// Retry on failure (engine-level: $.retry() returns a derived engine)
await $.retry({
  maxRetries: 3,
  initialDelay: 1000
})`flaky-command`;
```

### Kontrola wykonania {#execution-control}

```typescript
// Timeout
await $`long-running`.timeout(5000);

// Cancellation via AbortSignal
const controller = new AbortController();
const promise = $`sleep 100`.signal(controller.signal);
setTimeout(() => controller.abort(), 1000);

// Force termination
const proc = $`server`;
setTimeout(() => proc.kill(), 5000);
```

### Transformacja wyników {#result-transformation}

```typescript
// Get trimmed text
const text = await $`cat file.txt`.text();

// Parse JSON
const data = await $`cat config.json`.json();

// Array of lines
const lines = await $`ls`.lines();

// Buffer
const buffer = await $`cat binary.dat`.buffer();
```

## Przekierowanie potokowe {#piping}

Silnik obsługuje potoki w stylu uniksowym:

```typescript
import { $ } from '@xec-sh/core';

await $`cat file.txt`.pipe($`grep pattern`).pipe($`wc -l`);
await $`ls -la`.pipe((line: string) => {
  if (line.includes('.txt')) console.log(line);
});
```

## Wykonywanie równoległe {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const commands = ['pnpm test:unit', 'pnpm test:integration', 'pnpm test:e2e'];
const outcomes = await $.batch(commands, {
  concurrency: 2,
  onProgress: (completed, total) => console.log(`${completed}/${total}`),
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Test batch failed');
```

## Zdarzenia i monitorowanie {#events-and-monitoring}

Silnik udostępnia system zdarzeń na potrzeby monitorowania:

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine();

$.on('command:start', ({ command, cwd }) => {
  console.log(`Starting: ${command} in ${cwd}`);
});

$.on('command:complete', ({ command, exitCode, duration }) => {
  console.log(`Completed: ${command} (${exitCode}) in ${duration}ms`);
});

$.on('command:error', ({ command, error }) => {
  console.error(`Failed: ${command}`, error);
});
```

## Buforowanie wyników {#result-caching}

```typescript
// Cache command results
const data = await $`expensive-operation`.cache({
  ttl: 60000,  // 1 minute
  key: 'operation-result'
});

// Subsequent calls return cached result
const cached = await $`expensive-operation`.cache({
  key: 'operation-result'
});
```

## Wykonywanie kontekstowe {#contextual-execution}

```typescript
// Create context with settings
const context = $.with({
  cwd: '/app',
  env: { NODE_ENV: 'production' },
  timeout: 30000
});

// All commands in context inherit settings
await context`npm install`;
await context`npm build`;
await context`npm test`;

// Nested contexts — within() is a standalone import, not a $ method
import { within } from '@xec-sh/core';

await within(async () => {
  // $.defaults() inside a within() scope writes to the scope instead of
  // the process-wide engine, so this cwd change doesn't leak outside the
  // callback. $.cd('/project') would not do this — it returns a new
  // engine rather than mutating $, so a bare $.cd(...) statement with a
  // discarded return value has no effect.
  $.defaults({ cwd: '/project' });
  await $`npm install`;
  await $`npm test`;
});
```

## Szablony poleceń {#command-templates}

```typescript
// Create a template
const gitClone = $.template('git clone {{repo}} {{dir}}', {
  defaults: { dir: '.' },
  validate: (params) => {
    if (!params.repo?.startsWith('http')) {
      throw new Error('Invalid repo URL');
    }
  }
});

// Use the template
await gitClone.execute($, {
  repo: 'https://github.com/user/repo.git',
  dir: '/projects/repo'
});
```

## Narzędzia i funkcje pomocnicze {#utilities-and-helpers}

### Pliki tymczasowe {#temporary-files}

`$.withTempDir` tworzy nowy prywatny katalog (z uprawnieniami `0700` w systemach POSIX)
i usuwa go po zakończeniu wywołania zwrotnego, również wtedy, gdy rzuci ono wyjątek.
Użyj opcji `dir`, aby wybrać katalog nadrzędny, oraz `prefix`, aby nadać nazwę katalogowi.

```typescript
import { $ } from '@xec-sh/core';

await $.withTempFile(async path => {
  await $.writeFile(path, 'temporary data');
  console.log(await $`wc -c ${path}`.text());
});

const repository = 'https://github.com/xec-sh/xec.git';
await $.withTempDir(async directory => {
  await $`git clone --depth 1 ${repository} ${directory}`;
});
```

### Funkcje pomocnicze {#helper-functions}

Samodzielne funkcje pomocnicze eksportowane przez pakiet:

```typescript
import { echo, glob, sleep, parseDuration } from '@xec-sh/core';

const files = await glob('src/**/*.ts');
echo`Found ${files.length} TypeScript sources`;
await sleep('100ms');
console.log(parseDuration('30s'));
```

### Transfer plików {#file-transfer}

```typescript
// Between environments: ssh://user@host/path, docker://container:/path
await $.transfer.copy(
  '/local/file.txt',
  'ssh://deploy@server/app/file.txt'
);

// With progress
await $.transfer.sync('/source', 'docker://app:/dest', {
  onProgress: (progress) => {
    console.log(`${progress.transferredBytes}/${progress.totalBytes} bytes`);
  }
});
```

### Interaktywne monity {#interactive-prompts}

Interaktywne monity nie są częścią `@xec-sh/core` — znajdują się w `@xec-sh/kit`,
oddzielnym pakiecie komponentów TUI/CLI:

```typescript
import { text, confirm, select, password } from '@xec-sh/kit';

const name = await text({ message: 'Enter name:' });
const proceed = await confirm({ message: 'Continue?' });
const option = await select({
  message: 'Choose:',
  options: [{ value: 'dev' }, { value: 'staging' }, { value: 'prod' }],
});
const secret = await password({ message: 'Password:' });
```

## Obsługa błędów {#error-handling-1}

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error({ exitCode: error.exitCode, stderr: error.stderr });
}

const result = await $`test -f config.json`.nothrow();
if (!result.ok) console.log('Configuration check failed', result.exitCode);
```

## Wsparcie środowisk uruchomieniowych {#runtime-support}

`@xec-sh/core` działa w Node.js 20+, Bun i Deno z tym samym API. Adapter lokalny wykorzystuje wspólne dla tych środowisk API `node:child_process`, z jedną implementacją anulowania, strumieniowania i czyszczenia zasobów. Importowanie pakietu wczytuje wyłącznie wbudowane moduły Node — adaptery SSH, Docker i Kubernetes są ładowane leniwie przy pierwszym użyciu.

```typescript
import { RuntimeDetector } from '@xec-sh/core';

RuntimeDetector.detect(); // 'node' | 'bun' | 'deno'
```

## Wydajność i optymalizacje {#performance-and-optimizations}

### Pula połączeń {#connection-pooling}

SSH oraz inne adaptery automatycznie zarządzają pulami połączeń:

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'server.example.com', username: 'deploy' });
for (const file of ['/srv/app/config.json', '/srv/app/package.json']) {
  await remote`test -r ${file}`;
}
```

### Leniwa inicjalizacja {#lazy-initialization}

Adaptery są tworzone dopiero przy pierwszym użyciu:

```typescript
// Docker adapter created only here
await $.docker({ container: 'app' })`ls`;
```

### Przetwarzanie strumieniowe {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';

await $`generate-report`.stdout(process.stdout);
```

## Bezpieczeństwo {#security}

### Automatyczne cytowanie {#automatic-escaping}

Wszystkie wartości w literałach szablonowych są automatycznie cytowane — każda interpolowana
wartość staje się dokładnie jednym argumentem powłoki:

```typescript
const userInput = "'; DROP TABLE users; --";
const sql = `SELECT * FROM data WHERE name = ${userInput}`; // plain JS string
await $`mysql -e ${sql}`;
// Safe: the whole -e argument is one escaped token
```

Nie otaczaj interpolacji własnymi cudzysłowami wewnątrz szablonu
(`` $`mysql -e "... ${userInput} ..."` ``). Xec cytuje każdą wartość z myślą o
pozycji bez otaczających cudzysłowów; wstawienie tak wycytowanej wartości wewnątrz
cudzysłowów napisanych ręcznie nie odpowiada już pozycji, dla której została przygotowana, a
wartość zawierająca znak `"` może przedwcześnie zamknąć Twój cudzysłów i trafić bezpośrednio do powłoki —
zamiast tego zbuduj cały argument jako jedną interpolowaną wartość, tak jak powyżej.

### Maskowanie wrażliwych danych {#sensitive-data-masking}

Maskowanie jest domyślnie włączone w każdym adapterze: hasła, tokeny i klucze
pasujące do wbudowanych wzorców są zastępowane przez `[REDACTED]` w zdarzeniach oraz
komunikatach błędów. Konfiguruje się je osobno dla każdego adaptera:

Każda wbudowana reguła określa, co redakcja powinna pozostawić, dzięki czemu
struktura wokół poświadczenia pozostaje czytelna — `PGPASSWORD=[REDACTED]` oraz
`postgres://user:[REDACTED]@host/db`, zamiast samego `[REDACTED]` lub,
jak bywało dawniej, `postgres://user[REDACTED]host` z usuniętym `:` i `@`.
Wzorce dostarczone przez użytkownika nie mają zadeklarowanej struktury, więc zachowywane fragmenty
są wnioskowane na podstawie samego dopasowania.

O tym, czy nazwa jest traktowana jako sekret, decyduje wielkość liter. Identyfikator **wielkimi literami**
zawierający gdziekolwiek `PASSWORD`, `TOKEN`, `KEY`, `SECRET`, `PWD` lub
`APIKEY` jest redagowany — `PGPASSWORD`, `APIKEY`, `DB_PASSWORD`,
`GOOGLE_API_KEY` — ponieważ identyfikator pisany wielkimi literami to zmienna środowiskowa. Nazwa pisana **małymi literami** musi być złożona: `db_password` i
`stripe_api_key` są redagowane, natomiast `monkey=banana` i `whiskey=irish` nie,
ponieważ wyraz pisany małymi literami zawierający „key” to zazwyczaj zwykłe słowo.

Kosztem połówki dla wielkich liter jest `MONKEY=`, którego nikt nie pisze. Koszt
błędu w którąkolwiek stronę jest jednak realny w obu przypadkach: zbyt szeroka reguła
nadpisuje zwykłe wyjście w każdym poleceniu, które je wypisuje, a zbyt wąska
przepuszcza najpopularniejsze nazwy sekretów, jakie istnieją.

Konfiguracja jest odczytywana przy każdym użyciu, więc zmiana `sensitiveDataMasking`
poprzez `updateConfig` zaczyna działać od następnego maskowanego ciągu znaków.

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine({
  adapters: {
    local: {
      sensitiveDataMasking: {
        enabled: true,
        patterns: [/password=\w+/gi],
        replacement: '[REDACTED]'
      }
    }
  }
});
```

#### Wartości, które już znasz {#values-you-already-know}

Wzorzec rozpoznaje poświadczenie po jego kształcie. To najlepsze
dostępne przybliżenie, gdy nic nie wiadomo o tekście, i jak każde przybliżenie
czasem zawodzi: samo hasło w osobnej linii, bez nazwy klucza obok, wygląda
dokładnie jak zwykłe wyjście.

Gdy dysponujesz samą wartością — odczytaną z magazynu sekretów, podaną w monicie,
odszyfrowaną — funkcja `registerSecret` ją zapisuje, a każdy mechanizm maskujący w procesie
od tego momentu redaguje ją bezpośrednio po wartości:

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops/secrets/index';

const secrets = new SecretManager();
const password = await secrets.getRequired('pg');
if (!registerSecret(password)) throw new Error('Database credential cannot be safely redacted');
await $`psql -c '\dt'`.env({ PGPASSWORD: password });
```

Rejestr ma zasięg całego procesu i działa wyłącznie w trybie dopisywania (append-only). Gwarancją jest to, że
dany ciąg znaków nie pojawi się w niczym, co emituje ten proces — włącznie z komunikatem
rzuconym głęboko w adapterze, który nigdy nie słyszał o magazynach sekretów —
i nic nie jest z niego usuwane, ponieważ okno czasowe, w którym wartość przestaje być
redagowana, to okno, w którym może wyciec.

Wartości krótsze niż cztery znaki są odrzucane, a `registerSecret` zwraca
`false`, abyś mógł to obsłużyć: redakcja polega na dosłownym zastępowaniu, a
zarejestrowanie `"ok"` zamieniłoby każde `ok` w każdym strumieniu. Gdy żaden sekret
nie jest zarejestrowany, sprawdzenie kosztuje odczyt jednej właściwości.

## Integracja z async/await {#integration-with-asyncawait}

Silnik jest w pełni kompatybilny z async/await oraz interfejsami Promise:

```typescript
// Promise chaining
$`npm test`
  .then(result => console.log('Tests passed'))
  .catch(error => console.error('Tests failed'));

// Promise.all
const [test, lint, build] = await Promise.all([
  $`npm test`,
  $`npm run lint`,
  $`npm run build`
]);

// Promise.race
const fastest = await Promise.race([
  $`fetch-from-cache`,
  $`fetch-from-api`
]);
```

## Rozszerzalność {#extensibility}

### Rejestrowanie adapterów {#registering-adapters}

`$.registerAdapter(name, adapter)` istnieje naprawdę, ale pisanie własnego adaptera
obecnie nie jest możliwe: każdy adapter dziedziczy po abstrakcyjnej klasie `BaseAdapter`,
która nie jest eksportowana z `@xec-sh/core` i zależy od kilku innych
klas wyłącznie wewnętrznych (`StreamHandler`, `ProgressReporter`, maskujący
filtr strumienia). Obecnie nie ma wspieranego sposobu implementacji własnego adaptera
poza pakietem — `registerAdapter` istnieje po to, by cztery wbudowane
adaptery mogły się zarejestrować, a nie jako publiczny punkt rozszerzeń.

### Nasłuchiwacze zdarzeń {#event-listeners}

```typescript
import { $ } from '@xec-sh/core';

$.on('command:start', event => console.log({ command: event.command }));
$.on('command:complete', event => console.log({ duration: event.duration, exitCode: event.exitCode }));
await $`node --version`;
```

## Przykłady użycia {#usage-examples}

### Potok CI/CD {#cicd-pipeline}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

async function build(projectDirectory: string) {
  const run = createCallableEngine(new ExecutionEngine({ defaultCwd: projectDirectory }));
  try {
    await run`pnpm install --frozen-lockfile`;
    await run`pnpm build`;
    await run`pnpm test`;
  } finally {
    await run.dispose();
  }
}
```

### Przetwarzanie danych {#data-processing}

```typescript
async function processLogs() {
  // Get logs from different sources
  const [app1, app2, db] = await $.parallel.all([
    $.docker({ container: 'app1' })`tail -n 1000 /logs/app.log`,
    $.docker({ container: 'app2' })`tail -n 1000 /logs/app.log`,
    $.ssh({ host: 'db-server', username: 'deploy' })`tail -n 1000 /var/log/mysql/error.log`
  ]);
  
  // Process and aggregate
  const errors = [app1.stdout, app2.stdout, db.stdout]
    .flatMap(output => output.split('\n'))
    .filter(line => line.includes('ERROR'));
  
  // Save results
  await $`echo ${errors.join('\n')} > errors-report.txt`;
}
```

### Monitorowanie systemu {#system-monitoring}

`$.parallel.map()` buduje jedno polecenie na element i uruchamia je z
limitem współbieżności — jego wywołanie zwrotne musi zwracać `string`, `Command` lub
`ProcessPromise`, a nie dowolną obliczoną wartość, zaś sama metoda
rozwiązuje się do `ParallelResult`, a nie do tablicy wartości zwróconych przez
wywołanie zwrotne. Zebranie kilku odrębnych metryk dla każdego serwera i połączenie ich
w jeden obiekt na serwer to zamiast tego klasyczny problem współbieżnego mapowania:

```typescript
async function monitorSystem() {
  const servers = ['web1', 'web2', 'db1'];

  while (true) {
    const metrics = await Promise.all(
      servers.map(async (server) => {
        const ssh = $.ssh({ host: `${server}.local`, username: 'monitor' });

        const cpu = await ssh`top -bn1 | grep "Cpu(s)"`.text();
        const memory = await ssh`free -m | grep "Mem:"`.text();
        const disk = await ssh`df -h | grep "/dev/sda1"`.text();

        return { server, cpu, memory, disk };
      })
    );

    console.table(metrics);
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
}
```

## Podsumowanie {#conclusion}

`ExecutionEngine` dostarcza potężne i elastyczne API do wykonywania poleceń w różnych środowiskach. Jego główne zalety:

- **Uniwersalność**: jedno API dla wszystkich środowisk
- **Bezpieczeństwo**: automatyczne cytowanie i maskowanie danych
- **Wydajność**: pula połączeń i buforowanie
- **Wygoda**: intuicyjne API ze wsparciem nowoczesnego JavaScriptu
- **Rozszerzalność**: system adapterów i zdarzeń

Silnik stanowi fundament do budowy złożonych systemów automatyzacji, potoków CI/CD oraz narzędzi do zarządzania infrastrukturą.
