---
sidebar_position: 3
sidebar_label: "Pipeline"
title: "Motore di Pipeline CI/CD"
description: "Esecuzione sequenziale e parallela degli step con la classe Pipeline"
slug: "/it/docs/ops/pipeline"
locale: "it"
canonicalId: "ops/pipeline"
canonicalSha256: "5a4ca4271de47010"
---

# Motore di Pipeline {#pipeline-engine}

Definisci pipeline CI/CD multi-step con DAG delle dipendenze, build a matrice, esecuzione condizionale e tentativi di ripetizione (`retry`).

## Pipeline di base {#basic-pipeline}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('ci')
  .env({ NODE_ENV: 'test' })
  .step('install', { run: 'pnpm install' })
  .step('lint', { run: 'pnpm lint', dependsOn: ['install'] })
  .step('test', { run: 'pnpm test', dependsOn: ['install'] })
  .step('build', { run: 'pnpm build', dependsOn: ['lint', 'test'] })
  .run();

console.log(result.summary); // { total: 4, passed: 4, failed: 0, skipped: 0 }
```

## Funzionalità {#features}

### Dipendenze {#dependencies}
Gli step vengono eseguiti solo quando le rispettive dipendenze sono completate:

```typescript
import { Pipeline } from '@xec-sh/ops';

await Pipeline.create('build')
  .step('a', { run: 'echo a' })
  .step('b', { run: 'echo b', dependsOn: ['a'] })
  .step('c', { run: 'echo c', dependsOn: ['a'] })  // b and c can run in parallel
  .step('d', { run: 'echo d', dependsOn: ['b', 'c'] }) // waits for both
  .run({}, { concurrency: 2 });
```

### Build a matrice {#matrix-builds}
Esegui lo stesso step per ogni combinazione di parametri. I valori della matrice diventano variabili d'ambiente. Seleziona esplicitamente nel comando il runtime o il target remoto corrispondente quando una variante richiede una versione di Node o un sistema operativo diverso.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('test', {
    run: 'pnpm test',
    matrix: {
      node: ['22', '24'],
      os: ['linux', 'macos'],
    },
  })
  // Creates four parameter combinations on the current executor.
  .run();
```

### Ambiente dei comandi {#command-environment}

Per impostazione predefinita, i comandi ricevono le variabili dichiarate su pipeline, run, variante della matrice, step e comando, in quest'ordine. Usa l'`env` di uno step per passare un valore a un target SSH. I comandi locali ereditano anche l'ambiente del processo locale. Le condizioni e gli step di funzione vengono eseguiti localmente e possono leggere le variabili dell'host tramite `ctx.env`.

L'**API 0.13.0** aggiunge `envMode: 'replace'` a un oggetto `Command` locale. Solo l'`env` di quel comando viene passato al processo figlio; omettere `env` equivale a una mappa vuota. Vengono esclusi le variabili di pipeline/run/matrice/step, i valori predefiniti del motore, le variabili ambientali preesistenti e le aggiunte al `PATH` di `preferLocal`. Fornisci `PATH` esplicitamente quando risolvi gli eseguibili per nome. Una shell o uno strumento avviato può creare proprie variabili; questa impostazione controlla l'input del processo, non funge da sandbox del sistema operativo. Gli adapter remoti rifiutano la sostituzione anziché dichiarare di ripulire l'ambiente di una sessione SSH, di un container o di un pod. Questa è un'opzione di comando della libreria, non un campo dei task YAML. Il comportamento predefinito di unione resta invariato.

### Esecuzione condizionale {#conditional-execution}
Salta gli step in base a condizioni valutate a runtime:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('deploy', {
    run: 'pnpm deploy',
    condition: (ctx) => ctx.branch === 'main',
  })
  .run({ branch: 'feature' }); // skipped
```

### Ripetizione (`retry`) {#retry}
Nel codice sorgente attuale, Xec convalida tutti gli step prima di avviare l'esecuzione. Per il numero di tentativi usa un intero positivo compreso nell'intervallo degli interi sicuri di JavaScript. Per il timeout dello step indica un numero intero positivo di millisecondi e per il ritardo tra i tentativi un valore maggiore o uguale a zero. Il parametro `run.timeout` del comando ha la precedenza sul timeout dello step e accetta durate nel formato di Core, come `'1.5s'`. Se lo imposti a zero, disattivi il limite di tempo del comando. Il timeout e il ritardo possono raggiungere al massimo 2.147.483.647 ms ciascuno.

Ripeti solo gli step i cui effetti possono essere rieseguiti in sicurezza. Questa policy ripete uno step fallito; non riconcilia un effetto remoto precedente dall'esito incerto:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('e2e', {
    run: 'pnpm test:e2e',
    retry: { maxAttempts: 3, delay: 5000 },
  })
  .run();
```

### Continua in caso di errore {#continue-on-error}
Usa `continueOnError` solo quando il fallimento è accettabile. Uno step con questa opzione può essere eseguito dopo una dipendenza fallita. Se i suoi stessi tentativi falliscono, la pipeline registra `continued: true` insieme all'errore e considera lo step riuscito ai fini dei controlli delle dipendenze. La cancellazione interrompe comunque l'esecuzione.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('lint', {
    run: 'pnpm lint',
    continueOnError: true,
  })
  .run();
```

### Step di funzione {#function-steps}
Usa funzioni TypeScript al posto dei comandi shell:

```typescript
import * as fs from 'node:fs/promises';
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('validate', {
    run: async (ctx) => {
      const config = JSON.parse(await fs.readFile('config.json', { encoding: 'utf8', signal: ctx.signal }));
      if (!config.version) throw new Error('Missing version');
    },
  })
  .run();
```

## Contesto {#context}

Il contesto della pipeline è disponibile nelle condizioni e negli step di funzione:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('release')
  .env({ CI: 'true' })
  .step('deploy', {
    run: async (ctx) => {
      console.log(ctx.env['CI']);        // 'true'
      console.log(ctx.branch);        // from run() options
      console.log(ctx.outputs);       // step outputs
    },
    condition: (ctx) => ctx.branch === 'main',
  })
  .run({ branch: 'main', commit: 'abc123' });
```

## Esecuzione osservabile e cancellabile {#observable-cancellable-execution}

I comandi utilizzano il motore asincrono di Xec. Imposta esplicitamente `concurrency` per eseguire in parallelo gruppi di step indipendenti; il valore predefinito è uno. Le varianti della matrice condividono lo slot del proprio gruppo ed eseguono in sequenza. L'intero grafo viene validato prima dell'esecuzione: nomi duplicati, dipendenze sconosciute e cicli generano errori.

```typescript
import { Pipeline } from '@xec-sh/ops';

const controller = new AbortController();
const result = await Pipeline.create('verify')
  .step('types', { run: 'pnpm typecheck' })
  .step('tests', { run: 'pnpm test' })
  .run({}, {
    concurrency: 2,
    signal: controller.signal,
    outputLimit: 64 * 1024,
    onEvent: async (event) => {
      // step-start, step-output and step-complete, with timestamps and attempts.
      // Await your journal here: observer failures cancel and reject the run.
      console.log(event);
    },
  });
console.log(result.status); // success | failed | cancelled
```

Ogni step conserva una coda UTF-8 limitata dell'output per ciascuno stream; `outputTruncated` indica se parte del contenuto è stata omessa. Gli observer degli stream ricevono tutti i chunk con backpressure. Un comando prolisso non fallisce semplicemente perché il suo log conservato è pieno. Persisti o maschera l'output nell'host secondo la policy applicabile.

**Nel codice sorgente attuale**, uno step fallito propaga l'omissione (`skip`) attraverso i dipendenti dichiarati prima di esso. La coda conservata contiene solo caratteri completi e può risultare vuota quando il carattere finale supera il limite in byte. I due stream di output possono notificare gli observer in modo concorrente. Il completamento dello step attende entrambi gli stream e i relativi callback in sospeso, anche se uno stream si chiude prematuramente. Il primo errore di un observer fa fallire l'esecuzione.

L'observer di fine step riceve un'istantanea. Modificarla non influisce sull'output registrato né sui controlli delle dipendenze. Se richiedi la cancellazione tramite il contesto o le opzioni di esecuzione mentre Xec attende che l'observer di `step-start` termini l'elaborazione, il tentativo in questione non viene avviato.

I comandi in formato stringa utilizzano una shell. Un oggetto `Command` usa per impostazione predefinita l'esecuzione diretta, quindi utilizza `{ command: process.execPath, args: ['script.mjs', userInput] }` quando i valori devono restare dati. `execute` può fornire il motore Xec esistente dell'host.

Quando l'host restituisce un risultato completo di Core, il codice sorgente attuale controlla `ok`, `signal` e `aborted` oltre al codice di uscita. Lo step conserva il segnale di terminazione anche se uno stream di output si chiude in anticipo. Se un comando segnala la cancellazione, la pipeline non ripete lo step né prosegue come se fosse riuscito. Il campo `signal` dell'oggetto `Command` è attivo prima dell'avvio, durante l'esecuzione e per tutta l'attesa tra i tentativi. Una richiesta di interruzione tramite questo segnale annulla lo step e consente comunque l'esecuzione degli step indipendenti.

La cancellazione arresta l'ammissione di ulteriori step e attende gli esecutori attivi. Gli step di funzione devono cooperare con `ctx.signal`; una funzione JavaScript non può essere terminata forzatamente in sicurezza all'interno del proprio host. Per gli script scritti dall'utente utilizza l'API in processo separato riportata di seguito. La cancellazione remota invia un segnale al canale SSH; non può garantire che un job remoto che si è trasformato in demone o che ignora i segnali si sia arrestato. Verifica il suo stato prima di riprovare gli effetti. I tentativi di ripetizione richiedono step idempotenti. `cache` rimane un campo riservato e non effettua caching dell'esecuzione.

## Script TypeScript in un processo separato {#typescript-scripts-in-a-separate-process}

```typescript
import { Pipeline, prepareScript } from '@xec-sh/ops';

const script = await prepareScript(
  'const result = await $target`uname -s`; console.log(result.stdout);',
  { cwd: process.cwd(), params: { environment: 'staging' } },
);
try {
  const result = await Pipeline.create('inspect')
    .step('script', { run: script.command, timeout: 30_000 })
    .run();
  if (!result.success) throw new Error(result.steps[0]?.stderr);
} finally {
  await script.dispose();
}
```

`prepareScript` compila TypeScript tramite il loader esistente e fornisce un comando per Xec, senza valutare il sorgente nel chiamante. Gli script ricevono `$`, `$target`, `params`, `args`, `argv`, `__filename` e `__dirname`. `$` si riferisce all'host locale. Con `target: { type: 'ssh', host, username, hostKeyChecking: 'strict' }`, `$target` si riferisce a quell'host SSH, mentre l'orchestrazione dello script e le operazioni JavaScript sul filesystem restano locali.

Il sorgente viene conservato in una directory temporanea privata sotto `cwd`, consentendo la normale risoluzione dei moduli del progetto. Le dipendenze devono essere già installate. Chiama sempre `dispose()` al termine del comando, inclusa la cancellazione; un crash dell'host può lasciare la directory temporanea per la pulizia amministrativa. Parametri e credenziali SSH viaggiano su stdin, non negli argomenti del comando. Non viene creato alcun file di credenziali. Questa è isolazione di processo, **non una sandbox di sicurezza**: lo script ha i privilegi dell'utente del sistema operativo che lo invoca. Codice scritto da agenti o non attendibile richiede una sandbox esterna e un confine di esecuzione autorizzato separatamente.
