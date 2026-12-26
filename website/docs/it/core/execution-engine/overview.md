---
sidebar_label: "Panoramica"
title: "Motore di esecuzione universale"
description: "Architettura e principi del motore universale di esecuzione dei comandi di Xec"
slug: "/it/docs/core/execution-engine/overview"
locale: "it"
canonicalId: "core/execution-engine/overview"
canonicalSha256: "838ffb2270b8891d"
---

# Motore di esecuzione universale {#universal-execution-engine}

Il motore di esecuzione (`ExecutionEngine`) è il cuore del sistema Xec e fornisce l'esecuzione unificata dei comandi in ambienti eterogenei. Offre un'API universale per lavorare con processi locali, connessioni SSH, container Docker e pod Kubernetes.

## Concetti fondamentali {#core-concepts}

### Esecuzione universale {#universal-execution}

Il motore astrae i dettagli specifici dell'ambiente, consentendo allo stesso codice di funzionare su diversi sistemi target:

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

### Architettura del motore {#engine-architecture}

Il motore analizza il template literal, costruisce ed esegue l'escape del comando, quindi lo instrada all'adattatore dell'ambiente target:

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

## Ciclo di vita dei comandi {#command-lifecycle}

### 1. Costruzione del comando {#1-command-building}

I comandi vengono costruiti tramite template literal con escape automatico:

```typescript
const file = "file with spaces.txt";
const dangerous = "'; rm -rf /";

// Safe escaping — each value becomes one POSIX-quoted argument
await $`cat ${file}`;        // cat 'file with spaces.txt'
await $`echo ${dangerous}`;  // echo ''\''; rm -rf /'
```

### 2. Configurazione del contesto {#2-context-configuration}

I comandi vengono arricchiti con il contesto di esecuzione:

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  defaultTimeout: 30_000,
  defaultCwd: '/app',
  defaultEnv: { NODE_ENV: 'production' },
}));
await run`pnpm build`.cwd('/projects/app').env({ DEBUG: 'true' }).timeout(60_000);
```

### 3. Selezione dell'adattatore {#3-adapter-selection}

Il motore seleziona automaticamente l'adattatore appropriato:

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

### 4. Esecuzione ed elaborazione dei risultati {#4-execution-and-result-processing}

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

## API ProcessPromise {#processpromise-api}

`ProcessPromise` è una Promise estesa con metodi aggiuntivi per il controllo dell'esecuzione:

### Gestione degli stream {#stream-management}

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

### Gestione degli errori {#error-handling}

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

### Controllo dell'esecuzione {#execution-control}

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

### Trasformazione dei risultati {#result-transformation}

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

## Piping {#piping}

Il motore supporta pipe in stile Unix:

```typescript
import { $ } from '@xec-sh/core';

await $`cat file.txt`.pipe($`grep pattern`).pipe($`wc -l`);
await $`ls -la`.pipe((line: string) => {
  if (line.includes('.txt')) console.log(line);
});
```

## Esecuzione parallela {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const commands = ['pnpm test:unit', 'pnpm test:integration', 'pnpm test:e2e'];
const outcomes = await $.batch(commands, {
  concurrency: 2,
  onProgress: (completed, total) => console.log(`${completed}/${total}`),
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Test batch failed');
```

## Eventi e monitoraggio {#events-and-monitoring}

Il motore fornisce un sistema di eventi per il monitoraggio:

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

## Caching dei risultati {#result-caching}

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

## Esecuzione contestuale {#contextual-execution}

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

## Template dei comandi {#command-templates}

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

## Utilità e helper {#utilities-and-helpers}

### File temporanei {#temporary-files}

`$.withTempDir` crea una nuova directory privata (permessi `0700` su POSIX)
e la elimina al termine della callback, anche quando viene lanciata un'eccezione.
Usa l'opzione `dir` per sceglierne il padre e `prefix` per assegnare un nome alla directory.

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

### Funzioni helper {#helper-functions}

Helper autonomi esportati dal pacchetto:

```typescript
import { echo, glob, sleep, parseDuration } from '@xec-sh/core';

const files = await glob('src/**/*.ts');
echo`Found ${files.length} TypeScript sources`;
await sleep('100ms');
console.log(parseDuration('30s'));
```

### Trasferimento file {#file-transfer}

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

### Prompt interattivi {#interactive-prompts}

I prompt interattivi non fanno parte di `@xec-sh/core` — risiedono in `@xec-sh/kit`,
il pacchetto separato per i componenti TUI/CLI:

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

## Gestione degli errori {#error-handling-1}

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

## Supporto dei runtime {#runtime-support}

`@xec-sh/core` funziona su Node.js 20+, Bun e Deno con la stessa API. L'adattatore locale usa l'API condivisa `node:child_process` dei runtime, con un'unica implementazione di cancellazione, streaming e pulizia. L'importazione del pacchetto carica solo i moduli nativi di Node — gli adattatori SSH, Docker e Kubernetes vengono caricati in modo lazy al primo utilizzo.

```typescript
import { RuntimeDetector } from '@xec-sh/core';

RuntimeDetector.detect(); // 'node' | 'bun' | 'deno'
```

## Prestazioni e ottimizzazioni {#performance-and-optimizations}

### Pool di connessioni {#connection-pooling}

L'adattatore SSH e gli altri adattatori gestiscono automaticamente i pool di connessioni:

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'server.example.com', username: 'deploy' });
for (const file of ['/srv/app/config.json', '/srv/app/package.json']) {
  await remote`test -r ${file}`;
}
```

### Inizializzazione lazy {#lazy-initialization}

Gli adattatori vengono creati solo al primo utilizzo:

```typescript
// Docker adapter created only here
await $.docker({ container: 'app' })`ls`;
```

### Elaborazione degli stream {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';

await $`generate-report`.stdout(process.stdout);
```

## Sicurezza {#security}

### Escape automatico {#automatic-escaping}

Tutti i valori dei template literal vengono sottoposti automaticamente a escape — ogni valore
interpolato diventa esattamente un singolo argomento della shell:

```typescript
const userInput = "'; DROP TABLE users; --";
const sql = `SELECT * FROM data WHERE name = ${userInput}`; // plain JS string
await $`mysql -e ${sql}`;
// Safe: the whole -e argument is one escaped token
```

Non racchiudere un'interpolazione tra virgolette proprie all'interno del template
(`` $`mysql -e "... ${userInput} ..."` ``). Xec esegue l'escape di ogni valore per una
posizione priva di virgolette circostanti; inserire quel valore già sottoposto a escape dentro
virgolette scritte manualmente non corrisponde più alla posizione per cui era stato protetto, e
un valore contenente `"` può chiudere prematuramente le virgolette e raggiungere la shell —
costruisci invece l'intero argomento come un unico valore interpolato, come sopra.

### Mascheramento dei dati sensibili {#sensitive-data-masking}

Il mascheramento è abilitato per impostazione predefinita in ogni adattatore: password, token e chiavi
che corrispondono ai pattern integrati vengono sostituiti con `[REDACTED]` negli eventi e
nei messaggi di errore. È configurabile per singolo adattatore:

Ogni regola integrata dichiara cosa debba lasciare visibile una redazione, così la
struttura attorno a una credenziale sopravvive — `PGPASSWORD=[REDACTED]` e
`postgres://user:[REDACTED]@host/db` anziché un nudo `[REDACTED]` oppure,
com'era un tempo, `postgres://user[REDACTED]host` con `:` e `@` rimossi.
I pattern forniti dall'utente non hanno una struttura dichiarata, quindi ciò che conservano viene
dedotto dalla corrispondenza.

Se un nome vada interpretato come un segreto viene deciso dal suo casing. Un identificatore
**maiuscolo** che contenga `PASSWORD`, `TOKEN`, `KEY`, `SECRET`, `PWD` o
`APIKEY` in qualsiasi punto viene redatto — `PGPASSWORD`, `APIKEY`, `DB_PASSWORD`,
`GOOGLE_API_KEY` — perché un identificatore maiuscolo è una variabile d'ambiente.
Un nome **minuscolo** deve invece essere composto: `db_password` e
`stripe_api_key` vengono redatti, `monkey=banana` e `whiskey=irish` no,
perché una parola minuscola contenente "key" di solito è una parola comune.

Il costo della parte maiuscola è `MONKEY=`, che nessuno scrive. Il
costo di sbagliare una delle due parti è concreto in entrambi i sensi: troppo ampio
riscrive l'output ordinario di ogni comando che lo stampa, troppo restrittivo
lascia passare il nome più comune per un segreto.

La configurazione viene letta a ogni utilizzo, quindi modificare `sensitiveDataMasking`
tramite `updateConfig` ha effetto già dalla stringa mascherata successiva.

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

#### Valori già noti {#values-you-already-know}

Un pattern riconosce una credenziale dalla sua forma. È la migliore
approssimazione disponibile quando non si conosce nulla del testo e, come ogni ipotesi,
può mancare il bersaglio: una password su una riga a sé stante, senza alcuna chiave accanto, sembra
esattamente output ordinario.

Quando possiedi già il valore stesso — letto da un secret store, richiesto all'utente,
decifrato — `registerSecret` lo registra, e ogni masker nel processo
lo redige per identità da quel momento in poi:

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops/secrets/index';

const secrets = new SecretManager();
const password = await secrets.getRequired('pg');
if (!registerSecret(password)) throw new Error('Database credential cannot be safely redacted');
await $`psql -c '\dt'`.env({ PGPASSWORD: password });
```

Il registro ha ambito di processo ed è append-only. La garanzia è che la
stringa non compaia in nulla di ciò che questo processo emette — incluso un
messaggio lanciato in profondità in un adattatore che non ha mai sentito parlare di secret store —
e nulla viene rimosso, perché una finestra temporale in cui un valore smette di essere
redatto è una finestra in cui trapela.

I valori inferiori a quattro caratteri vengono rifiutati e `registerSecret` restituisce
`false` così da poterlo segnalare: la redazione è una sostituzione letterale e
registrare `"ok"` riscriverebbe ogni `ok` in ogni stream. Senza alcun
segreto registrato, il controllo costa la lettura di una singola proprietà.

## Integrazione con async/await {#integration-with-asyncawait}

Il motore è pienamente compatibile con async/await e le API Promise:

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

## Estensibilità {#extensibility}

### Registrazione degli adattatori {#registering-adapters}

`$.registerAdapter(name, adapter)` esiste realmente, ma scrivere l'adattatore stesso
attualmente non è possibile: ogni adattatore estende la classe astratta `BaseAdapter`,
che non è esportata da `@xec-sh/core` e dipende da diverse altre
classi solo interne (`StreamHandler`, `ProgressReporter`, il filtro stream di mascheramento).
Oggi non esiste un modo supportato per implementare un adattatore personalizzato
all'esterno del pacchetto — `registerAdapter` esiste per i quattro adattatori integrati
per registrarsi autonomamente, non come punto di estensione pubblico.

### Listener degli eventi {#event-listeners}

```typescript
import { $ } from '@xec-sh/core';

$.on('command:start', event => console.log({ command: event.command }));
$.on('command:complete', event => console.log({ duration: event.duration, exitCode: event.exitCode }));
await $`node --version`;
```

## Esempi d'uso {#usage-examples}

### Pipeline CI/CD {#cicd-pipeline}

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

### Elaborazione dei dati {#data-processing}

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

### Monitoraggio di sistema {#system-monitoring}

`$.parallel.map()` costruisce un comando per elemento e li esegue con un
limite di concorrenza — la sua callback deve restituire una `string`, un `Command` o una
`ProcessPromise`, non un valore calcolato arbitrario, e il metodo stesso
risolve un `ParallelResult` anziché un array dei valori restituiti dalla callback.
Raccogliere più metriche distinte per server e combinarle
in un unico oggetto per server è invece un normale problema di mappa concorrente:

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

## Conclusioni {#conclusion}

L'ExecutionEngine fornisce un'API potente e flessibile per l'esecuzione dei comandi in vari ambienti. I suoi vantaggi principali:

- **Universalità**: un'unica API per tutti gli ambienti
- **Sicurezza**: escape automatico e mascheramento dei dati
- **Prestazioni**: pool di connessioni e caching
- **Praticità**: API intuitiva con supporto JavaScript moderno
- **Estensibilità**: sistemi di adattatori ed eventi

Il motore funge da base per costruire sistemi di automazione complessi, pipeline CI/CD e strumenti di gestione dell'infrastruttura.
