---
title: "Riferimento API"
description: "Riferimento API completo per i pacchetti core e CLI di Xec"
slug: "/it/docs/api"
locale: "it"
canonicalId: "api/index"
canonicalSha256: "1abd7afa1e787d4b"
---

# Riferimento API {#api-reference}

## Panoramica {#overview}

Riferimento API completo per l'ecosistema Xec, inclusi il motore di esecuzione principale (`@xec-sh/core`) e i pacchetti della CLI (`@xec-sh/cli`).

## Struttura dei pacchetti {#package-structure}

### @xec-sh/core {#xec-shcore}
Il motore di esecuzione principale che fornisce l'esecuzione universale dei comandi tra ambienti diversi.

- [API dell'Execution Engine](./execution-engine.md) - Interfaccia di esecuzione principale
- [API di Process Promise](./process-promise.md) - Risultati dell'esecuzione dei comandi
- [Riferimento dei tipi](./types.md) - Definizioni di tipo TypeScript

### @xec-sh/ssh {#xec-shssh}
Protocollo SSH, trust delle chiavi host, connessioni, canali, SFTP e tunnel. Core utilizza
questo pacchetto per il proprio adapter SSH; importalo direttamente quando hai bisogno di una connessione
o di un canale piuttosto che dell'orchestrazione dei comandi.

- [Panoramica SSH](../ssh/overview.md) - proprietà della connessione ed esempi
- [Sicurezza](../ssh/security.md) - trust, crittografia e limiti
- [Confronto con ssh2](../ssh/comparison.md) - ambito e differenze tra API

### @xec-sh/ops {#xec-shops}
La libreria operativa su cui la CLI funge da sottile wrapper — deploy, pipeline,
workflow, health check, rilevamento dei target e secret.

- [Operazioni](../ops/index.md) - panoramica e punti di ingresso
- [Deploy](../ops/deploy.md), [Pipeline](../ops/pipeline.md), [Workflow](../ops/workflow.md)
- [Health](../ops/health.md), [Discovery](../ops/discovery.md), [Secrets](../ops/secrets.md)

### @xec-sh/cli {#xec-shcli}
L'interfaccia a riga di comando per Xec.

- [Sistema dei comandi](../commands/overview.md) - Panoramica del sistema dei comandi
- [Riferimento CLI](../commands/cli-reference.md) - Riferimento completo della CLI
- [Configurazione](../configuration/overview.md) - Gestione della configurazione

### @xec-sh/loader {#xec-shloader}
Caricamento degli script: trasformazione TypeScript, resolver dei moduli, REPL e
modalità watch. Usato tramite `xec run`; è anche importabile direttamente.

- [Primo script](../scripting/basics/first-script.md) - esecuzione degli script
- [Configurazione TypeScript](../scripting/basics/typescript-setup.md) - tipi per le variabili globali

### @xec-sh/kit {#xec-shkit}
UI da terminale: prompt, spinner, tabelle, barre di avanzamento e colori. Disponibile negli
script tramite la variabile globale `kit`.

- [Kit](../kit/index.md) - componenti e utilizzo

### @xec-sh/testing {#xec-shtesting}
Utilità di test — gestione di fixture Docker, cluster kind, helper SSH. Nessuna
dipendenza runtime; consumato solo dalle suite di test.

Consulta [Architettura](../introduction/architecture.md) per vedere come dipendono
l'uno dall'altro.

## Esportazioni principali {#core-exports}

### Funzione principale (`$`) {#main-function-}

```typescript
import { $ } from '@xec-sh/core';

// Template literal syntax
const result = await $`ls -la`;

// With target — string shorthands
const sshResult = await $.ssh('deploy@host:2222')`uptime`;
const k8sResult = await $.k8s('prod/api-pod:sidecar')`ls /app`;
const dockerResult = await $.docker('my-app')`ps aux`;

// With target — full options
const dockerResult2 = await $.docker({ container: 'my-app' })`ps aux`;
```

`$.ssh()` accetta una stringa `[user@]host[:port]` oppure un oggetto di opzioni
(`Omit<SSHAdapterOptions, 'type'>`). `$.k8s()` accetta una stringa
`[namespace/]pod[:container]` oppure un oggetto di opzioni
(`Omit<KubernetesAdapterOptions, 'type'>`). `$.docker()` accetta una stringa con il
nome del container, un oggetto di opzioni oppure nessun argomento, nel qual caso restituisce
l'API fluente Docker anziché un motore associato a un target.

### Esecuzione programmatica {#programmatic-execution}

`$.run` e `$.raw` sono tagged template. Chiamarli come normali funzioni
(`$.run('echo hello')`) viene rifiutato prima dell'esecuzione. Usa `$.exec()` per
testo di comando fidato e un oggetto `Command` per argomenti eseguibili espliciti.

```typescript
import { $ } from '@xec-sh/core';

// Full control via a Command object
const result = await $.execute({
  command: 'npm install',
  cwd: '/project',
  timeout: 60000,
});

// Command already assembled in a variable
const cmd = 'echo hello';
await $.exec(cmd);

// Interpolated values represent arguments
const message = 'hello; this remains one argument';
await $`printf '%s\n' ${message}`;
```

### Definizioni di tipo {#type-definitions}

```typescript
import type {
  ProcessPromise,
  ExecutionResult,
  Command,
  AdapterType,
  SSHAdapterOptions,
  DockerAdapterOptions,
  KubernetesAdapterOptions,
  CallableExecutionEngine,
  SSHExecutionContext,
  K8sExecutionContext,
  K8sPod,
  DockerOptions,
  RetryOptions,
  PipeTarget,
} from '@xec-sh/core';
```

## Riferimento rapido {#quick-reference}

### Metodi di esecuzione {#execution-methods}

| Metodo | Descrizione | Valore restituito |
|--------|-------------|-------------------|
| `` $`command` `` | Esecuzione tramite template literal | `ProcessPromise` |
| `$.execute(command)` | Esegue un oggetto `Command` | `Promise<ExecutionResult>` |
| `$.ssh(target)` | Contesto di esecuzione SSH (forma abbreviata a stringa o opzioni) | `SSHExecutionContext` |
| `$.docker(container)` | Contesto di esecuzione Docker (nome del container o oggetto di opzioni) | `ExecutionEngine` |
| `$.docker()` | API fluente Docker | `DockerFluentAPI` |
| `$.k8s(target?)` | Contesto di esecuzione Kubernetes (forma abbreviata a stringa, opzioni o vuoto) | `K8sExecutionContext` |
| `$.local()` | Contesto di esecuzione locale | `ExecutionEngine` |
| `$.with(config)` | Motore derivato con configurazione unita | `ExecutionEngine` |

### Metodi di ProcessPromise {#processpromise-methods}

| Metodo | Descrizione | Valore restituito |
|--------|-------------|-------------------|
| `.pipe(target)` | Reindirizza l'output verso un comando, uno stream o una funzione | `ProcessPromise` |
| `.nothrow()` | Non lancia eccezioni in caso di uscita diversa da zero | `ProcessPromise` |
| `.quiet()` | Sopprime l'output | `ProcessPromise` |
| `.timeout(ms, signal?)` | Imposta il timeout | `ProcessPromise` |
| `.signal(abortSignal)` | Collega un AbortSignal | `ProcessPromise` |
| `.cwd(path)` | Imposta la directory di lavoro | `ProcessPromise` |
| `.env(vars)` | Imposta l'ambiente | `ProcessPromise` |
| `.shell(shell)` | Seleziona la shell (stringa o booleano) | `ProcessPromise` |
| `.interactive()` | Eredita stdio per comandi interattivi | `ProcessPromise` |
| `.stdout(stream)` / `.stderr(stream)` | Reindirizza gli stream di output | `ProcessPromise` |
| `.cache(options?)` | Memorizza il risultato in cache | `ProcessPromise` |
| `.kill(signal?)` | Termina il processo | `void` |
| `.text()` | Restituisce l'output testuale senza spazi superflui | `Promise<string>` |
| `.json()` | Analizza l'output JSON | `Promise<T>` |
| `.lines()` | Restituisce le righe di output | `Promise<string[]>` |
| `.buffer()` | Restituisce l'output come `Buffer`, ricodificato dal testo | `Promise<Buffer>` |

`stdin` è una proprietà (`NodeJS.WritableStream`), non un metodo. Un
`ProcessPromise` è anche iterabile in modo asincrono e trasmette le righe man mano che arrivano
anziché attendere la fine del comando: `for await (const line of $`cmd`)`.
`ProcessPromise.buffer()` ricodifica la stringa `stdout` già decodificata, quindi
non è sicuro per l'output binario; chiama invece `.buffer()` sul
`ExecutionResult` atteso (`(await $`cmd`).buffer()`) per ottenere i byte esatti
scritti dal comando.

### Tipi di opzioni degli adapter {#adapter-option-types}

```typescript
// SSH (programmatic API uses `username`; YAML target config uses `user`)
interface SSHAdapterOptions {
  type: 'ssh';
  host: string;
  username: string;
  port?: number;
  privateKey?: string | Buffer;
  passphrase?: string;
  password?: string;
  sudo?: {
    enabled: boolean;
    password?: string;
    user?: string;
    passwordMethod?: 'stdin' | 'askpass' | 'echo' | 'secure';
  };
}

// Docker
interface DockerAdapterOptions {
  type: 'docker';
  container: string;
  user?: string;
  workdir?: string;
  tty?: boolean;
  runMode?: 'exec' | 'run';
  image?: string;
  volumes?: string[];
  autoRemove?: boolean;
}

// Kubernetes
interface KubernetesAdapterOptions {
  type: 'kubernetes';
  pod: string;
  container?: string;
  namespace?: string;
  execFlags?: string[];
  tty?: boolean;
  stdin?: boolean;
}
```

### Oggetto Command {#command-object}

`$.execute()` accetta un `Command`:

```typescript
import { $, type Command } from '@xec-sh/core';

const command = {
  command: process.execPath,
  args: ['--version'],
  shell: false,
  cwd: process.cwd(),
  timeout: '10s',
  maxBuffer: 1024 * 1024,
} satisfies Command;
console.log((await $.execute(command)).stdout);
```

## Gestione degli errori {#error-handling}

### Tipi di errore {#error-types}

Le classi di errore esportate da `@xec-sh/core`:

```typescript
import { $ } from '@xec-sh/core';

import {
  ExecutionError,
  CommandError,
  ConnectionError,
  TimeoutError,
  AdapterError,
  DockerError,
  KubernetesError,
  RetryError,
} from '@xec-sh/core';

try {
  await $`command`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Exit code:', error.exitCode);
    console.log('Stderr:', error.stderr);
  }
}
```

### Perché un'operazione è fallita {#why-a-failure-failed}

Ogni `ExecutionError` include `kind` — una classificazione stabile e leggibile
dalle macchine — e un flag `recoverable`. Dirama la logica su questi campi anziché sul
testo del messaggio, che può cambiare tra versioni e strumenti.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

import { classifyFailure, isRecoverable, type FailureKind } from '@xec-sh/core';

try {
  await $.docker({ container: 'api' })`./migrate.sh`;
} catch (error) {
  if (error instanceof ExecutionError && error.recoverable) {
    // The daemon went away mid-flight; a fresh connection may succeed.
    console.error('Transport recovery is available:', error.kind);
    // Reconcile the migration outcome before deciding whether to run it again.
  }
}
```

`kind` assume uno dei seguenti valori: `command-failed`, `outcome-unknown`, `timeout`, `connection-lost`,
`connection-refused`, `authentication`, `not-found`, `permission-denied`,
`invalid-usage`, `host-key-mismatch` o `unknown`. Solo `connection-lost` e
`connection-refused` sono segnalati come `recoverable` — riprovare credenziali
rifiutate o un container mancante moltiplica soltanto l'errore, e una chiave host
che non corrisponde più a quella registrata non deve mai essere ritentata automaticamente,
poiché il peer potrebbe essere un impostore.

`classifyFailure(error)` applica le stesse regole a qualsiasi valore lanciato, inclusa
una stringa stderr grezza proveniente da uno strumento invocato direttamente via shell.

### Pattern del risultato {#result-pattern}

```typescript
import { $ } from '@xec-sh/core';

// Using nothrow for Result pattern
const result = await $`command`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed:', result.stderr);
}
```

## Utilizzo avanzato {#advanced-usage}

### Riutilizzo delle connessioni SSH {#ssh-connection-reuse}

L'adapter SSH gestisce automaticamente un pool di connessioni — comandi ripetuti verso
lo stesso host riutilizzano una sola connessione. Non c'è un oggetto pool separato da
gestire:

```typescript
import { $ } from '@xec-sh/core';

const server = $.ssh('deploy@server.example.com');

// All of these share a pooled connection
await server`uptime`;
await server`df -h`;
await server`systemctl status app`;
```

### Elaborazione degli stream {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';

// Stream output line by line
for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Log:', line);
}
```

### Esecuzione parallela {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const targets = ['host1', 'host2', 'host3'];

const results = await Promise.all(
  targets.map(host =>
    $.ssh(host)`uptime`.nothrow()
  )
);

results.forEach((result, i) => {
  console.log(`${targets[i]}: ${result.stdout}`);
});
```

`Promise.all` avvia tutti i comandi contemporaneamente. `parallel()` aggiunge un limite
di concorrenza e suddivide i comandi in `succeeded` e `failed` in base al codice di uscita, così un
fallimento con `.nothrow()` finisce in `failed` come `ExecutionResult` invece di
rifiutare l'intero batch:

```typescript
import { $, parallel } from '@xec-sh/core';

const targets = ['host1', 'host2', 'host3'];
const { succeeded, failed } = await parallel(
  targets.map(host => $.ssh(host)`uptime`.nothrow()),
  { maxConcurrent: 5 }
);
```

## Documentazione correlata {#related-documentation}

- [Execution Engine](./execution-engine.md) - API dettagliata del motore
- [Process Promise](./process-promise.md) - API della catena di Promise
- [Tipi](./types.md) - Definizioni TypeScript
- [Configurazione](../configuration/overview.md) - Sistema di configurazione
- [Comandi](../commands/overview.md) - Riferimento ai comandi
- [Esempi](../scripting/basics/first-script.md) - Esempi d'uso
