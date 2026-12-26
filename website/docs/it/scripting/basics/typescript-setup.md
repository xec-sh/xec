---
title: "Configurazione di TypeScript"
description: "Configurazione di TypeScript, tipi pubblici e validazione per gli script Xec"
slug: "/it/docs/scripting/basics/typescript-setup"
locale: "it"
canonicalId: "scripting/basics/typescript-setup"
canonicalSha256: "a52807b6e2a2a272"
---

# Configurazione di TypeScript per gli script Xec {#typescript-configuration-for-xec-scripts}

Xec carica direttamente gli script TypeScript. La transpilazione rende lo script eseguibile; `tsc --noEmit` convalida separatamente i tipi prima dell'esecuzione.

## TypeScript senza configurazione {#zero-configuration-typescript}

```bash
xec run script.js
xec run script.ts
```

Il loader degli script supporta le estensioni `.ts`, `.mts` e JavaScript. Gli script non sono un ambiente di rendering JSX.

## Definizioni di tipo integrate {#built-in-type-definitions}

Usa i tipi pubblici del pacchetto invece di riprodurre interfacce localmente:

```typescript
import { $, type ProcessPromise, type ExecutionResult } from '@xec-sh/core';

const pending: ProcessPromise = $`node --version`;
const result: ExecutionResult = await pending;
console.log(result.stdout);
```

## Creazione di un progetto TypeScript {#creating-a-typescript-project}

### Configurazione di base {#basic-setup}

Dichiara i pacchetti importati direttamente all'interno del progetto dello script. Una CLI installata globalmente non rende disponibili le proprie dichiarazioni TypeScript a un progetto non correlato.

```bash
npm init -y
npm pkg set type=module
npm config set registry=https://registry.omnitron.dev/ --location=project
npm install --save-exact @xec-sh/core@0.13.10 @xec-sh/ops@0.13.10
npm install --save-exact --save-dev @xec-sh/cli@0.13.10 typescript @types/node
```

Usa la risoluzione compatibile con ESM in `tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "types": ["node"]
  },
  "include": ["scripts/**/*.ts", "xec-env.d.ts"],
  "exclude": ["node_modules", "dist"]
}
```

Crea `xec-env.d.ts` con l'import mostrato nella sezione successiva, poi convalida ed esegui:

```bash
npx tsc --noEmit
npx xec run scripts/inspect.ts
```

## Definizioni di tipo per il contesto globale {#type-definitions-for-global-context}

```typescript
import '@xec-sh/cli/globals';
```

Questo carica le stesse dichiarazioni verificate contro la CLI reale nei test di Xec:

- `$`: il motore Core locale richiamabile.
- `$target`: il motore selezionato per `xec run`, `xec on` o `xec in`.
- `$targetInfo`: i metadati `TargetInfo` del Loader; `name` e `type` sono obbligatori.
- `args` e `argv`: gli argomenti dello script e il contesto di invocazione.
- `use` e `x`: gli helper per il caricamento dinamico dei moduli.
- Utilità di Ops tra cui `fs`, `path`, `glob`, `which`, `sleep`, `retry`, `within`, `parseArgs`, `log`, `prism` e `kit`.
- Il namespace di tipi `Xec` e i relativi tipi pubblici Core/di configurazione.

`__filename` e `__dirname` vengono iniettati a runtime e dichiarati dai tipi di Node. `fetch` è fornito dal runtime. `$config`, `chalk`, `_` e `dayjs` non sono variabili globali di Xec. Importa esplicitamente le dipendenze dell'applicazione. Non mantenere un secondo elenco `declare global` accanto alle dichiarazioni del pacchetto.

```typescript
import '@xec-sh/cli/globals';
import type { TargetInfo } from '@xec-sh/loader';

const target: TargetInfo = $targetInfo;
console.log(target.type, target.name);
await $target`node --version`;
```

Queste dichiarazioni descrivono script eseguiti da Xec. Importare un file di dichiarazione non inietta variabili globali in una normale esecuzione con `node`.

## Pattern avanzati con i tipi {#advanced-type-patterns}

### Costruttori di comandi personalizzati {#custom-command-builders}

Usa il motore già configurato invece di introdurre un'altra classe command-builder. Ogni chiamata di configurazione restituisce un contesto di esecuzione:

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

const build: CallableExecutionEngine = $.cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30_000);
await build`npm run build`;
```

### Type guard per i risultati {#result-type-guards}

Il risultato effettivo contiene già il proprio stato. `ok` richiede sia un'uscita con successo sia l'assenza di un segnale di terminazione:

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

function report(result: ExecutionResult): void {
  if (result.ok) console.log(result.stdout);
  else console.error(result.exitCode, result.signal, result.cause, result.stderr);
}
report(await $`npm test`.nothrow());
```

### Wrapper generici per i comandi {#generic-command-wrappers}

L'helper condiviso `retry` accetta una factory e mantiene il tipo di risultato inferito. Un ulteriore `await` su una `ProcessPromise` esistente non ripete l'esecuzione.

```typescript
import { $ } from '@xec-sh/core';
import { retry } from '@xec-sh/ops';

const result = await retry(
  () => $`curl --fail https://api.example.com/health`,
  { maxAttempts: 3, initialDelay: 1000 },
);
console.log(result.stdout);
```

Ripeti solo operazioni i cui effetti reiterati sono accettabili. Un completamento sconosciuto di una mutazione remota richiede riconciliazione, non una ripetizione automatica.

## Importazione di moduli e pacchetti NPM {#module-imports-and-npm-packages}

### Import dinamici tipizzati {#dynamic-imports-with-types}

Un normale import dinamico preserva i tipi esportati dal pacchetto:

```typescript
const { join } = await import('node:path');
const output = join(process.cwd(), 'dist');
console.log(output);
```

`use()` può risolvere moduli locali o remoti a runtime. Non può però generare dichiarazioni a tempo di compilazione per un pacchetto remoto non dichiarato. Installa e blocca la versione del pacchetto quando lo script necessita di controllo statico dei tipi; evita di inventare interfacce ambientali che si limitano a presumere l'API remota.

Nel sorgente pubblicato nella 0.13.0, un import bare mancante fallisce localmente. Il loader non divulga un nome di pacchetto interno a una CDN né scarica un pacchetto pubblico con quel nome. La risoluzione remota richiede un URL esplicito o un prefisso remoto come `npm:`. Tali moduli sono scelti dall'applicazione e non sono dipendenze di runtime proprie di Xec.

### Integrità dei moduli remoti {#remote-module-integrity}

I moduli scaricati vengono eseguiti con i privilegi del processo. Il loader verifica i byte remoti prima dell'esecuzione e registra i relativi digest nel proprio file di lock dei moduli. Questa verifica di integrità non isola in una sandbox il comportamento del modulo.

| Modalità | Comportamento |
| --- | --- |
| `lockfile` | Registra un digest al primo recupero e richiede che i byte successivi corrispondano. |
| `strict` | Richiede un URL/digest precedentemente registrato. |
| `off` | Disabilita soltanto i controlli sui digest; continuano ad applicarsi le policy su protocolli e host. Non adatto a input di build o deploy attendibili. |

```typescript
import { ModuleLoader } from '@xec-sh/loader';

const options: ConstructorParameters<typeof ModuleLoader>[0] = {
  cacheDir: '.xec/module-cache',
  integrity: {
    mode: 'strict',
    allowedHosts: ['esm.sh'],
    lockfilePath: './module-lock.json',
  },
};
const loader = new ModuleLoader(options);
```

Conserva sia `module-lock.json` sia la directory gemella `module-lock.json.pins/` insieme agli input di rilascio revisionati. Nella 0.13.0 pubblicata, il file JSON è un descrittore di archivio v2; ogni file nella directory associa un URL canonico a byte UTF-8 esatti, incluso un eventuale BOM iniziale. Scrittori concorrenti possono aggiungere pin diversi, ma non possono sostituire un digest esistente. L'identità dell'URL include la query; gli URL diagnostici memorizzati omettono credenziali e valori della query.

Dopo una mancata corrispondenza, esamina la sorgente upstream prevista prima di modificare gli input di attendibilità. Rimuovere un pin per mettere a tacere l'errore accetterebbe nuovo codice al successivo utilizzo. I lock più vecchi basati su sorgenti trasformate e gli snapshot v2 mutabili vengono rifiutati invariati; esamina le relative sorgenti prima di creare esplicitamente un archivio immutabile.

Il recupero HTTP dispone di un'unica scadenza complessiva attraverso tentativi, reindirizzamenti e corpi delle risposte. Ogni hop deve soddisfare la policy degli host; gli header personalizzati restano sull'origine iniziale ed escludono la cache condivisa delle risposte. Ogni sorgente è limitata a 8 MiB, incluse le risposte prive di Content-Length. La preparazione nativa del grafo ha come limiti predefiniti 30 secondi, 128 URL, 32 MiB di sorgenti totali e quattro recuperi simultanei. Configura le opzioni `graph` del loader per impostare limiti diversi.

### Grafi di moduli nativi {#native-module-graphs}

Il loader della 0.13.0 pubblicata prepara ogni dipendenza remota letterale prima di valutare il punto di ingresso. ESM nativo preserva cicli, live binding, export predefiniti e top-level await. Una dipendenza non valida fallisce prima che si verifichino effetti collaterali del modulo. Il JavaScript semplice non viene impacchettato né riscritto; TypeScript/JSX utilizza il trasformatore condiviso.

I grafi remoti richiedono dipendenze ESM HTTP(S) o builtin `node:` espliciti. Pacchetti bare, CommonJS, import attributes e asset vengono rifiutati. I prefissi dei provider scelgono gli URL; non convertono pacchetti arbitrari in ESM supportato. Usa un endpoint ESM verificato. La risoluzione dei metadati e delle export map dei pacchetti JSR non è implementata.

Usa `ModuleLoader.prepare(specifier, { signal })` per verificare un target remoto senza valutarlo. Per un import dinamico calcolato, prepara i possibili target prima di invocare la funzione esportata. Un target non preparato fallisce con `MODULE_NOT_PREPARED` senza effettuare richieste di rete. Il wrapping degli errori a runtime può conservare il messaggio senza il codice personalizzato.

`ModuleGraph` gestisce anche i grafi di comandi locali. Richiede `module.registerHooks` sincrono nativo (Node 22.15 o successivo con tale capacità). I test nativi coprono Node 22/24 e Deno 2.9.8. Node 20 e Bun rifiutano la creazione del grafo prima del recupero; le API di scripting esistenti mantengono il supporto runtime dichiarato.

Mantieni attivi il loader o il grafo fino al completamento delle callback esportate, poi chiama `dispose()`. Il rilascio rifiuta operazioni di preparazione/valutazione attive. Un `AbortSignal` annulla la preparazione e svuota le richieste; non può interrompere JavaScript o top-level await già in esecuzione. Usa l'isolamento dei processi quando l'esecuzione stessa necessita di una scadenza rigida.

Importazioni ripetute sullo stesso proprietario condividono lo stesso namespace e gli stessi effetti collaterali. `clearCache()` svuota le risposte HTTP preservando pin, file chiamanti e identità dei moduli attivi; rifiuta operazioni attive sui moduli. `cache: false` disabilita la conservazione delle risposte ma preserva tale identità nativa. Il rilascio non scarica il registro ESM del runtime; usa un nuovo processo per ricaricamenti illimitati.

Il `ModuleExecutor` separato usa ESM per impostazione predefinita e richiede la selezione esplicita di CommonJS/UMD. Gli errori di esecuzione non vengono mai ritentati in un altro formato. La valutazione inline richiede una directory di lavoro scrivibile affinché gli import mantengano il proprio significato relativo al progetto.

### Tipi per pacchetti NPM {#npm-package-types}

Usa la `fetch` della piattaforma e convalida i dati esterni a runtime. Una sola type assertion non convalida il JSON:

```typescript
interface ApiResponse { id: number; name: string }

function isApiResponse(value: unknown): value is ApiResponse {
  if (typeof value !== 'object' || value === null) return false;
  return 'id' in value && typeof value.id === 'number'
    && 'name' in value && typeof value.name === 'string';
}

async function fetchData(): Promise<ApiResponse> {
  const response = await fetch('https://api.example.com/data');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const value: unknown = await response.json();
  if (!isApiResponse(value)) throw new Error('Invalid API response');
  return value;
}
```

## Tipi di configurazione {#configuration-types}

### Accesso tipizzato alla configurazione {#typed-configuration-access}

Carica esplicitamente l'API pubblica di configurazione e usa il relativo tipo di configurazione effettivo:

```typescript
import { config, type Configuration } from '@xec-sh/ops';

await config.load();
const targets = config.get<Configuration['targets']>('targets');
const production = targets?.hosts?.production;
if (production) console.log(production.host);
```

I target con nome sono raggruppati sotto `hosts`, `containers` e `pods`. Non costituiscono una mappa piatta e `$targetInfo.config` contiene soltanto la configurazione del target selezionato.

## Gestione degli errori con i tipi {#error-handling-with-types}

### Tipi di errore personalizzati {#custom-error-types}

Preserva la causa originale quando aggiungi contesto applicativo:

```typescript
import { $, CommandError } from '@xec-sh/core';

class DeploymentError extends Error {
  constructor(readonly stage: string, cause: unknown) {
    super(`Deployment failed during ${stage}`, { cause });
    this.name = 'DeploymentError';
  }
}

async function build(): Promise<void> {
  try { await $`npm run build`; }
  catch (error) { throw new DeploymentError('build', error); }
}

try { await build(); }
catch (error) {
  if (error instanceof DeploymentError && error.cause instanceof CommandError) {
    console.error(error.stage, error.cause.exitCode);
  }
  throw error;
}
```

## Integrazione IDE {#ide-integration}

### Configurazione di VS Code {#vs-code-setup}

Usa il TypeScript installato nel progetto e lo stesso `tsconfig.json` della CI. Per il pacchetto TypeScript standard, l'SDK del workspace è `node_modules/typescript/lib`. Se usi un alias del compilatore o il compilatore nativo, configura l'SDK supportato dal tuo editor anziché dare per scontato che quel percorso esista.

Un'installazione locale della CLI può essere sottoposta a debug senza passaggi intermedi di shell wrapper:

```json
{
  "version": "0.2.0",
  "configurations": [{
    "type": "node",
    "request": "launch",
    "name": "Debug Xec Script",
    "program": "${workspaceFolder}/node_modules/@xec-sh/cli/bin/xec",
    "args": ["run", "${file}"],
    "skipFiles": ["<node_internals>/**"],
    "console": "integratedTerminal"
  }]
}
```

## Test degli script TypeScript {#testing-typescript-scripts}

### Test unitari {#unit-testing-with-jest}

Le stesse funzioni applicative possono essere testate in un runner a scelta. Gli helper per fixture pubblicati da Xec richiedono **Vitest**, quindi gli esempi qui usano quel runner:

```typescript
import { expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

it('rejects unsafe fixture names', () => {
  expect(() => validateShellName('fixture; exit 0', 'container')).toThrow();
});
```

### Test di integrazione {#integration-testing}

Testa la reale API di esecuzione senza fabbricare una `ProcessPromise`:

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('reports a real child exit code', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
  expect(result.ok).toBe(false);
});
```

Vedi [Test dei comandi](../../commands/custom/command-testing.md) per i test al confine della CLI e i test SSH isolati. Mantieni visibili i motivi per cui eventuali test di integrazione vengono saltati.

## Best practice {#best-practices}

1. Convalida i tipi prima di eseguire script con effetti collaterali.
2. Importa i tipi pubblici invece di mantenere copie o dichiarazioni generiche `any`.
3. Convalida gli input utente e il JSON esterno prima di restringerne i tipi.
4. Attendi con `await` il completamento delle operazioni e la pulizia delle risorse; preserva annullamenti e cause degli errori.
5. Mantieni la logica di deploy, rilascio e retry nelle API condivise esistenti.

## Esempio completo in TypeScript {#complete-typescript-example}

Usa `pnpm exec xec release VERSION --prepare --dry-run` con il [comando di rilascio del workspace](../../ops/release.md#use-the-library-in-another-workspace) per ispezionare un rilascio. Un'estensione TypeScript utile è una verifica specifica del progetto sull'archivio effettivo. Supponi che il pacchetto catalog debba includere uno schema anche se è assente da `exports`.

Salva questo file come `.xec/lib/verify-catalog.ts`. Questo esempio usa l'elenco convalidato dei file relativi al pacchetto disponibile in Xec 0.13.10. Blocca la versione esatta di `@xec-sh/ops` insieme alla CLI come dipendenza di sviluppo del workspace.

```typescript
import type { PrepareReleaseOptions } from '@xec-sh/ops/release';

export const verifyCatalog: NonNullable<PrepareReleaseOptions['verifyArtifact']> =
  async ({ artifact, files }) => {
    if (artifact.name === '@example/catalog' && !files.has('schema.json')) {
      throw new Error('Missing schema.json in ' + artifact.name);
    }
  };
```

Importa `verifyCatalog` da `../lib/verify-catalog.ts` nel comando e imposta `verifyArtifact: verifyCatalog` in `workspaceRelease`. Xec ha già verificato il manifest ed elencato il contenuto dell'archivio. I percorsi omettono il prefisso `package/`.

Verifica escludendo `schema.json` dall'elenco `files` del pacchetto in un workspace temporaneo. La preparazione dovrebbe rifiutare l'archivio anche se il file sorgente esiste.
