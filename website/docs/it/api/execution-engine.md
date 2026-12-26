---
title: "API Execution Engine"
description: "Riferimento API del motore di esecuzione principale"
slug: "/it/docs/api/execution-engine"
locale: "it"
canonicalId: "api/execution-engine"
canonicalSha256: "582ba6f24a78bca2"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/core/process-context.ts
  - packages/core/src/adapters/base-adapter.ts
---

# API Execution Engine {#execution-engine-api}

## Riferimento all'implementazione {#implementation-reference}

**File sorgente:**
- `packages/core/src/core/execution-engine.ts` - Implementazione principale del motore
- `packages/core/src/core/process-context.ts` - Costruzione e stato di ProcessPromise
- `packages/core/src/adapters/base-adapter.ts` - Interfaccia dell'adapter base (interna — non esportata)

## Classe: ExecutionEngine {#class-executionengine}

Il motore di esecuzione esegue comandi tramite adapter locali, SSH, Docker e Kubernetes. `$` è un motore richiamabile direttamente. `new ExecutionEngine(config)` fornisce `.run` come template tag e `.execute()` per gli oggetti comando. `createCallableEngine()` espone la stessa istanza come tag richiamabile.

### Costruttore {#constructor}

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

Il secondo argomento del costruttore consente a un motore derivato di riutilizzare una mappa esistente di adapter (e i relativi pool di connessioni attive) invece di crearne di nuovi — ed è così che `.with()`, `.cd()`, `.env()` e i metodi simili restano leggeri e mantengono attive le connessioni SSH lungo tutta la catena.

### Aggiornamenti di configurazione {#configuration-updates}

Il costruttore e `engine.config.set()` accettano gli stessi alias: `env` / `defaultEnv`, `cwd` / `defaultCwd`, `shell` / `defaultShell` e `timeout` / `defaultTimeout`. Le durate vengono normalizzate in millisecondi. Quando vengono fornite entrambe le forme, il valore `default*` ha la precedenza; le mappe di ambiente si combinano con `defaultEnv` che prevale sulle chiavi duplicate.

`config.set()` valida l'intero aggiornamento prima di modificare lo stato, unisce le chiavi di ambiente e lascia invariato l'oggetto del chiamante. `config.get()` restituisce un'istantanea di dati di configurazione semplici. I comandi successivi ricevono i propri valori predefiniti risolti, inclusi `encoding`, `maxBuffer` e la politica per i codici di uscita diversi da zero. Un comando in esecuzione mantiene la propria istantanea originale e i motori derivati conservano i propri valori predefiniti pur condividendo le connessioni.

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

La configurazione dell'adapter è fissa al momento della costruzione del motore. `config.set({ adapters: ... })` rifiuta l'operazione prima di applicare qualsiasi parte dell'aggiornamento. Crea un motore con le impostazioni dell'adapter richieste per modificare i pool di connessioni, l'identità del cluster o la politica di trasporto; `config.set()` non riconfigura silenziosamente le connessioni condivise. Le impostazioni per singolo comando restano disponibili tramite `.with()` ed `execute()`.

### Payload API esatti {#exact-api-payloads}

L'output catturato viene oscurato per impostazione predefinita. Per dati API strutturati, utilizza un'istantanea per singolo comando con `redactOutput: false`. Questo preserva esattamente `stdout`, `stderr`, `stdall` e il JSON decodificato. Gli oggetti errore, gli eventi diagnostici e i messaggi di avanzamento mantengono il mascheramento delle credenziali. Il motore padre conserva i suoi valori predefiniti esistenti. Gli stream nativi del processo e le destinazioni scrivibili fornite dal chiamante trasportano i rispettivi byte originali.

```typescript
import { $ } from '@xec-sh/core';

const response = await $.with({ redactOutput: false })`docker inspect my-app`;
const containers = response.json<unknown[]>();
console.log(containers.length);
```

L'oscuramento è una trasformazione diagnostica, non un validatore di schema. Ad esempio, un campo JSON chiamato `token` può essere una credenziale o un dato dell'applicazione; Xec non può dedurne il significato. Usa la modalità payload esatto per le decisioni automatiche, valida il valore decodificato al confine della tua API e registra nei log solo i campi necessari alla diagnosi. Non stampare un'ispezione Docker completa senza oscuramento: può includere credenziali presenti nelle variabili d'ambiente.

### Metodi {#methods}

#### execute() {#execute}

Esegue direttamente un oggetto `Command` completamente specificato — il punto di ingresso di livello più basso, nonché quello che ogni altro metodo di esecuzione finisce per richiamare.

`execute(command: Command): Promise<ExecutionResult>`

**Parametri:**
- `command` - Un oggetto `Command` (vedi [Tipi](./types.md)). Come minimo richiede `command: string`.

**Restituisce:** `Promise<ExecutionResult>` — una promise semplice, non una `ProcessPromise`. Qui non è presente la catena `.nothrow()`/`.pipe()`/`.timeout()`; tali metodi appartengono alle forme con template tag e `.exec()` descritte di seguito.

**Esempio:**
```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
const result = await engine.execute({ command: 'ls -la' });
console.log(result.stdout);
```

Passare una semplice stringa invece di un oggetto `Command` non funziona — l'adapter legge `command.command`, che risulta `undefined` per una stringa, e la chiamata fallisce. Per un comando che hai già come stringa, usa invece `$.exec(command, options)`, che restituisce una `ProcessPromise` completa:

```typescript
import { $ } from '@xec-sh/core';

const result = await $.exec('ls -la').nothrow();
```

#### ssh() {#ssh}

Indirizza un host SSH. Restituisce un `SSHExecutionContext`, non un semplice `ExecutionEngine` — oltre all'intera interfaccia del motore riportata sotto, include membri specifici per SSH (`.tunnel()`, `.reverseTunnel()`, `.uploadFile()`, `.downloadFile()`, `.uploadDirectory()`).

`ssh(target: string | Omit<SSHAdapterOptions, 'type'>): SSHExecutionContext`

**Parametri:**
- `target` - Sintassi abbreviata `[user@]host[:port]`, oppure un oggetto di opzioni (nota che il campo è `username`, non `user`)

**Restituisce:** `SSHExecutionContext`

**Esempio:**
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

Indirizza un container Docker, oppure ne costruisce uno con l'API fluent.

`docker(container: string): ExecutionEngine;`

`docker(options: Omit<DockerAdapterOptions, 'type'>): ExecutionEngine;`

`docker(): DockerFluentAPI;`

**Parametri:**
- `container` - Nome/ID del container, oppure un oggetto di opzioni. Omettilo completamente per l'API fluent (`.compose()`, `.network()`, `.volume()`, `.swarm()`, `.pull()`, `.ps()`, …).

**Restituisce:** `ExecutionEngine` quando viene specificato un container; `DockerFluentAPI` quando viene chiamato senza argomenti.

**Esempio:**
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

Indirizza un pod Kubernetes, oppure ne costruisce uno con `.pod(name)`. Non esiste alcun alias `kubernetes()` — `k8s()` è l'unica forma valida.

`k8s(target?: string | Omit<KubernetesAdapterOptions, 'type'>): K8sExecutionContext`

**Parametri:**
- `target` - Sintassi abbreviata `[namespace/]pod[:container]`, un oggetto di opzioni oppure omesso per costruire il target in modalità fluent tramite `.pod(name)`

**Restituisce:** `K8sExecutionContext`

**Esempio:**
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

Crea un contesto di esecuzione locale.

`local(): ExecutionEngine`

**Restituisce:** `ExecutionEngine` - Nuovo motore con contesto locale

**Esempio:**
```typescript
import { $ as engine } from '@xec-sh/core';

const localEngine = engine.local();
await localEngine`npm install`;
```

#### cd() {#cd}

Deriva un motore con una nuova directory di lavoro. Risolve `~` e i percorsi relativi rispetto a quella corrente; non muta `engine`.

`cd(path: string): ExecutionEngine`

**Parametri:**
- `path` - Percorso della directory, assoluto, relativo o preceduto da `~`

**Restituisce:** `ExecutionEngine` - Nuovo motore con la directory di lavoro risolta

**Esempio:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine.cd('/project')`npm run build`;
```

#### env() {#env}

Imposta le variabili d'ambiente.

`env(variables: Record<string, string>): ExecutionEngine`

**Parametri:**
- `variables` - Oggetto con le variabili d'ambiente

**Restituisce:** `ExecutionEngine` - Motore con le variabili d'ambiente

**Esempio:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine
  .env({ NODE_ENV: 'production' })`npm start`;
```

#### timeout() {#timeout}

Imposta il timeout di esecuzione.

`timeout(duration: number | string): ExecutionEngine`

**Parametri:**
- `duration` - Millisecondi, oppure una stringa di durata come `'30s'`, `'5m'`

**Restituisce:** `ExecutionEngine` - Motore con timeout

**Esempio:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine
  .timeout('60s')`long-running-task`;
```

#### parallel {#parallel}

Esegue più comandi con un limite di concorrenza. Questa è una **proprietà**, non un metodo richiamabile — `engine.parallel(...)` lancia un errore; chiama invece uno dei suoi metodi.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
type ParallelOptions = Parameters<typeof engine.parallel.settled>[1];
const options = { maxConcurrent: 2 } satisfies ParallelOptions;
const results = await engine.parallel.settled(['npm test', 'npm run lint'], options);
console.log(results.succeeded.length, results.failed.length);
```

| Metodo | Risultato |
| --- | --- |
| `all(commands, options?)` | Risultati riusciti, rigettando in caso di comando fallito |
| `settled(commands, options?)` | Risultati raggruppati in `succeeded` e `failed` |
| `race(commands)` | Primo comando completato (successo o errore) |
| `map(items, fn, options?)` | Risultati raggruppati dai comandi mappati |
| `filter(items, fn, options?)` | Elementi il cui comando ha successo |
| `some(commands, options?)` | Indica se almeno un comando ha successo |
| `every(commands, options?)` | Indica se ogni comando ha successo |

`ParallelOptions.maxConcurrent` limita quanti comandi vengono eseguiti contemporaneamente (se non impostato significa illimitato). `ParallelResult` suddivide i comandi in `succeeded` e `failed` in base al codice di uscita — un comando con `.nothrow()` che è terminato con codice diverso da zero finisce in `failed` contenendo un `ExecutionResult`, senza lanciare eccezioni.

**Esempio:**
```typescript
import { $ as engine } from '@xec-sh/core';

const { succeeded, failed } = await engine.parallel.settled(
  ['npm test', 'npm run lint', 'npm run type-check'],
  { maxConcurrent: 2 }
);
```

Per il caso comune di esecuzione di un batch di comandi sul motore `$` predefinito, l'export standalone `parallel()` è più conciso:

```typescript
import { $, parallel } from '@xec-sh/core';

const results = await parallel(['npm test', 'npm run lint'], { maxConcurrent: 2 });
```

### Ricerca di eseguibili {#executable-lookup}

`await $.which(name)` restituisce il primo percorso dell'eseguibile sul target selezionato, oppure `null` quando la ricerca ne conferma l'assenza. `await $.isCommandAvailable(name)` utilizza la stessa verifica e restituisce un booleano. Entrambi propagano cancellazioni, timeout, errori di autenticazione e trasporti non disponibili; un target non disponibile non costituisce prova che il comando sia assente. Su Windows locale utilizza `where.exe`; i target POSIX valutano il risultato di `which` tramite la propria shell. In entrambi i casi il nome viene passato come argomento letterale; un trasporto remoto fallito non può trasformarsi in un eseguibile assente.

## API ProcessPromise {#processpromise-api}

La promise concatenabile e lazy restituita da `` $`cmd` `` e `.exec()`. Nulla viene eseguito finché non viene attesa (`await`), iterata oppure finché non viene letta una tra `.start()`/`.spawned`/`.child`/`.pid`.

### Proprietà {#properties}

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessProperties = Pick<ProcessPromise, 'stdin' | 'pid' | 'spawned' | 'child' | 'exitCode'>;
type ProcessHandle = Awaited<ProcessPromise['spawned']>;
```

`stdout`/`stderr` **non** sono proprietà in questo contesto — sono metodi configuratori (`.stdout(stream)`, vedi sotto) che definiscono dove viene inviato l'output. Per leggere gli stream live di un comando in esecuzione, usa `.child.stdout` / `.child.stderr`, oppure attendi prima `.spawned`.

### Payload API esatti {#exact-api-payloads-1}

Applica la stessa [politica dei payload per singolo comando](#exact-api-payloads) quando attendi una `ProcessPromise`. Il risultato risolto possiede i byte catturati; la promise lazy configura l'esecuzione e le destinazioni degli stream.

### Metodi {#methods-1}

#### pipe() {#pipe}

Inoltra l'output del comando altrove — a un altro comando, a uno stream o a una funzione.

`pipe(target: PipeTarget, ...args: unknown[]): ProcessPromise`

`PipeTarget` accetta un template literal, una stringa di comando, un oggetto `Command`, un'altra `ProcessPromise`, uno stream `Transform` o `Writable`, una funzione di elaborazione riga per riga `(line: string) => void`, oppure una funzione condizionale `(result: ExecutionResult) => Command | string | null`.

**Esempio:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

await $`cat file.txt`.pipe($`grep pattern`);
await $`cat file.txt`.pipe(fs.createWriteStream('out.txt'));
```

#### nothrow() {#nothrow}

Non lancia un'eccezione in caso di codice di uscita diverso da zero.

`nothrow(): ProcessPromise`

**Esempio:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`test -f file.txt`.nothrow();
if (!result.ok) {
  console.log('File does not exist');
}
```

#### quiet() {#quiet}

Sopprime l'output.

`quiet(): ProcessPromise`

**Esempio:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm install`.quiet();
```

#### timeout() {#timeout-1}

Fa fallire il comando dopo una determinata durata.

`timeout(duration: number | string, timeoutSignal?: string): ProcessPromise`

**Esempio:**
```typescript
import { $ } from '@xec-sh/core';

await $`slow-command`.timeout('5s');
```

#### signal() {#signal}

Collega un `AbortSignal`. L'interruzione termina il processo; la chiamata attesa rigetta con un `CommandError` (uscita tramite segnale), non con un generico `AbortError`.

`signal(signal: AbortSignal): ProcessPromise`

**Esempio:**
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

Imposta la directory di lavoro per questa esecuzione.

`cwd(path: string): ProcessPromise`

**Esempio:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm build`.cwd('/project');
```

#### env() {#env-1}

Imposta le variabili d'ambiente per questa esecuzione.

`env(variables: Record<string, string>): ProcessPromise`

**Esempio:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm start`.env({ PORT: '3000' });
```

#### start() {#start}

Avvia l'esecuzione senza attendere. Utile quando hai bisogno di `.child`/`.spawned`/`.pid` prima che il comando termini.

`start(): ProcessPromise`

**Esempio:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`long-server-process`.start();
const handle = await p.spawned;
console.log('pid:', handle.pid);
```

#### cache() {#cache}

Mette in cache il risultato di questo singolo comando. La chiave è composta da comando + cwd + env + target, quindi lo stesso comando su host o container diversi non entra mai in collisione.

`cache(options?: { key?: string; ttl?: number; invalidateOn?: string[] }): ProcessPromise`

**Esempio:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`curl https://api.example.com/data`.cache({ ttl: 5000 });
```

#### kill() {#kill}

Termina il processo e tutto ciò che ha avviato (l'intero albero dei processi, non solo il processo figlio immediato).

`kill(signal?: NodeJS.Signals): void`

#### stdin {#stdin}

Non è un metodo — è una proprietà stream scrivibile. Le scritture vengono bufferizzate e inoltrate una volta avviato il processo, quindi non è necessario chiamare prima `.start()`.

`readonly stdin: NodeJS.WritableStream`

**Esempio:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`cat`;
p.stdin.write('Hello, World!\n');
p.stdin.end();
const result = await p;
```

#### lines() {#lines}

Ottiene l'output come array di righe.

`lines(): Promise<string[]>`

**Esempio:**
```typescript
import { $ } from '@xec-sh/core';

const lines = await $`ls -la`.lines();
lines.forEach(line => console.log(line));
```

#### json() {#json}

Analizza l'output privato degli spazi esterni come JSON.

`json<T = any>(): Promise<T>`

**Esempio:**
```typescript
import { $ } from '@xec-sh/core';

const data = await $`cat package.json`.json();
console.log(data.name, data.version);
```

#### text() {#text}

Ottiene l'output privato degli spazi esterni come stringa.

`text(): Promise<string>`

**Esempio:**
```typescript
import { $ } from '@xec-sh/core';

const content = await $`cat README.md`.text();
```

#### buffer() {#buffer}

Ottiene l'output come `Buffer`. Chiamato in questo modo — direttamente sulla `ProcessPromise` non ancora attesa — ricodifica la stringa `stdout` già decodificata, quindi **non** è sicuro per l'output binario. Per ottenere i byte esatti scritti da un comando, chiama invece `.buffer()` sull'`ExecutionResult` atteso:

`buffer(): Promise<Buffer>`

**Esempio:**
```typescript
import { $ } from '@xec-sh/core';

const lossyBuffer = await $`cat image.png`.buffer();       // not binary-safe
const exactBuffer = (await $`cat image.png`).buffer();     // binary-safe
```

### Iterazione asincrona {#async-iteration}

L'iterazione applica la contropressione (backpressure) mentre il consumatore elabora una riga. L'output catturato dal comando rimane comunque soggetto a `maxBuffer`. Una normale uscita diversa da zero viene segnalata dopo che tutte le righe di output sono state consegnate, a meno che non sia stato richiesto `.nothrow()`. Interrompere il ciclo arresta quel comando e ne attende il completamento; la mancata conferma della pulizia continua a rigettare invece di segnalare un arresto riuscito. La cancellazione locale viene registrata come `aborted: true` sul risultato e su `CommandError` dopo la conferma dell'uscita del processo e della pulizia dell'output. Ciò rimane distinto da un normale fallimento su Windows, dove l'arresto di un albero di processi può produrre il codice di uscita 1 senza un segnale POSIX. I codici di uscita e i segnali nativi rimangono invariati; `ok` è false per un comando interrotto, anche se il suo gestore di arresto esce con zero.

Una `ProcessPromise` è iterabile in modo asincrono, trasmettendo le righe man mano che arrivano invece di attendere la fine del comando — lo strumento giusto per un comando in stile follow:

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Line:', line);
}
```

## Risultato dell'esecuzione {#execution-result}

L'oggetto risultato a cui si risolve una `ProcessPromise` attesa (o `execute()`).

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

## Gestione degli errori {#error-handling}

### ExecutionError e CommandError {#executionerror-and-commanderror}

`ExecutionError` è la classe base per i fallimenti di esecuzione e degli adapter. Espone un campo stabile `kind: FailureKind` e un getter `recoverable`, per diramare sul *motivo* del fallimento invece che sul testo del messaggio.

```typescript
import type { ExecutionError } from '@xec-sh/core';

type FailureDetails = Pick<ExecutionError, 'kind' | 'code' | 'details' | 'recoverable'>;
```

`CommandError` è l'errore effettivamente lanciato quando un comando esce con codice diverso da zero — estende `ExecutionError` e aggiunge i campi a cui la maggior parte dei chiamanti accede:

```typescript
import type { CommandError } from '@xec-sh/core';

type CommandFailure = Pick<CommandError,
  'command' | 'exitCode' | 'signal' | 'stdout' | 'stderr' | 'duration' | 'callSite'>;
```

**Esempio:**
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

Vedi [Tipi](./types.md) per l'elenco completo di `FailureKind` e per le altre classi di errore (`TimeoutError`, `MaxBufferExceededError`, `RetryError`, `AdapterError`, `ConnectionError`, `DockerError`, `KubernetesError`).

## Funzionalità avanzate {#advanced-features}

### Pooling delle connessioni {#connection-pooling}

Le connessioni SSH vengono raggruppate in pool per adapter e riutilizzate automaticamente. Per regolare il pool, configura direttamente l'adapter SSH:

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

### Elaborazione degli stream {#stream-processing}

Elabora l'output man mano che arriva, tramite l'iteratore asincrono — non `.lines()`, che attende il completamento del comando e restituisce un array:

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Log:', line);
}
```

Per un accesso a livello più basso agli stream live, usa `.child` una volta avviato il comando:

```typescript
import { $ } from '@xec-sh/core';

const p = $`tail -f /var/log/app.log`.start();
const handle = await p.spawned;
handle.stdout?.on('data', chunk => console.log('Log:', chunk.toString()));
```

### Abort Signal {#abort-signal}

Annulla le operazioni di lunga durata. Il comando termina a causa del segnale risultante, quindi il rigetto è un `CommandError`, non un semplice `AbortError`:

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

## Caratteristiche prestazionali {#performance-characteristics}

La costruzione dei comandi è lazy. I motori derivati condividono le istanze degli adapter e i pool di connessioni SSH. `maxBuffer` limita l'output catturato e `parallel` fornisce un limite di concorrenza. Misura l'overhead di esecuzione con il pacchetto compilato, la shell di destinazione e il trasporto usati dalla tua applicazione. La latenza di connessione e la memoria dei processi figli dipendono da quell'ambiente.

## Documentazione correlata {#related-documentation}

- [Process Promise](./process-promise.md) - API dettagliata di ProcessPromise
- [Tipi](./types.md) - Definizioni dei tipi TypeScript
- [Configurazione](../configuration/overview.md) - Sistema di configurazione
- [Comandi](../commands/overview.md) - Riferimento ai comandi
- [Esempi](../scripting/basics/command-execution.md) - Esempi d'uso
