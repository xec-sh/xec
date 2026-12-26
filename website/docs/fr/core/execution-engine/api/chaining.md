---
title: "Chaînage"
description: "Chaînage fluide des méthodes sur le moteur d'exécution"
slug: "/fr/docs/core/execution-engine/api/chaining"
locale: "fr"
canonicalId: "core/execution-engine/api/chaining"
canonicalSha256: "93d82661ce44b847"
---

# Chaînage {#chaining}

Le chaînage de méthodes permet une composition fluide et lisible des commandes en reliant plusieurs opérations dans une seule expression.

## Aperçu {#overview}

La prise en charge du chaînage (`packages/core/src/core/process-context.ts`) offre :

- **Interface fluide** pour un code lisible
- **Opérations immuables** évitant les effets de bord
- **Chaînage typé** avec IntelliSense
- **Chaînage conditionnel** basé sur les valeurs d'exécution
- **Composition de pipelines** pour les flux complexes
- **Propagation des erreurs** tout au long de la chaîne

## Chaînage de base {#basic-chaining}

### Chaînage de méthodes {#method-chaining}

```typescript
import { $ } from '@xec-sh/core';

// Chain multiple methods
await $`command`
  .cwd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(10000)
  .quiet();

// Each method returns a new instance
const base = $`npm install`;
const production = base.env({ NODE_ENV: 'production' });
const development = base.env({ NODE_ENV: 'development' });
```

Il n'existe pas de méthode `.retry()` sur `ProcessPromise` — la logique de réessai configure le moteur, et non une commande déjà créée, car elle doit envelopper `execute()` pour réessayer l'ensemble de l'exécution. Appliquez-la avant le littéral de gabarit : `` $.retry({ maxRetries: 3 })`command` ``.

### Chaînage de configuration {#configuration-chaining}

```typescript
// Build complex configurations. maxBuffer isn't a ProcessPromise method —
// set it on the engine with .with() before the template tag runs. There is
// no process-priority control (no .nice()).
const result = await $.with({ maxBuffer: 50 * 1024 * 1024 })`build.sh`
  .cwd('/project')
  .env({
    NODE_ENV: 'production',
    API_URL: 'https://api.example.com'
  })
  .timeout(60000)
  .shell('/bin/bash')
  .nothrow();
```

## Chaînage par tube {#pipe-chaining}

### Tubes de commandes {#command-pipes}

```typescript
// Pipe commands together
await $`cat data.json`
  .pipe($`jq '.items[]'`)
  .pipe($`grep "active"`)
  .pipe($`sort`)
  .pipe($`uniq -c`);

// Store intermediate results
const filtered = $`cat large-file.txt`
  .pipe($`grep ERROR`);

const sorted = filtered
  .pipe($`sort -k2`);

const result = await sorted
  .pipe($`head -100`);
```

### Tubes inter-environnements {#cross-environment-pipes}

```typescript
// Pipe across different adapters
await $.ssh('server')`cat remote-file.txt`
  .pipe($.docker({ container: 'processor' })`python process.py`)
  .pipe($`gzip > output.gz`);

// Complex pipeline
await $.k8s('pod')`kubectl logs -f`
  .pipe($`grep ERROR`)
  .pipe($.ssh('log-server')`cat >> /var/log/errors.log`);
```

## Chaînage de flux {#stream-chaining}

### Chaînes de flux de sortie {#output-stream-chains}

`.stdout(stream)` accepte un seul flux `Writable` — l'appeler plusieurs fois ne crée pas de pipeline, cela remplace simplement la cible précédente, et les flux précédents ne reçoivent rien. Pour acheminer la sortie à travers plusieurs transformations, reliez d'abord les flux Node entre eux, puis passez la tête de cette chaîne à un seul appel `.stdout()` :

```typescript
import { Transform } from 'stream';

const uppercase = new Transform({
  transform(chunk, encoding, callback) {
    callback(null, chunk.toString().toUpperCase());
  }
});

const addTimestamp = new Transform({
  transform(chunk, encoding, callback) {
    const timestamp = new Date().toISOString();
    callback(null, `[${timestamp}] ${chunk}`);
  }
});

uppercase.pipe(addTimestamp).pipe(process.stdout);
await $`tail -f app.log`.stdout(uppercase);
```

### Gestion des deux flux {#handling-both-streams}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm test`
  .stdout(chunk => { process.stdout.write(chunk); })
  .stderr(chunk => { process.stderr.write(chunk); });
```

Ces fonctions de rappel reçoivent des fragments de données (`chunks`). Utilisez `.pipe((line: string) => ...)` pour traiter les lignes de `stdout` ou le descripteur de processus lorsqu'un consommateur de flux Node est requis.

## Chaînage conditionnel {#conditional-chaining}

### Conditions à l'exécution {#runtime-conditions}

```typescript
// Conditional method application
const isProduction = process.env.NODE_ENV === 'production';
const command = $`deploy.sh`;

const configured = isProduction
  ? command.env({ NODE_ENV: 'production' }).timeout(300000)
  : command.env({ NODE_ENV: 'development' }).timeout(60000);

await configured;

// Chain with conditionals
function buildCommand(options: any) {
  let cmd = $`build`;
  
  if (options.verbose) cmd = cmd.env({ VERBOSE: '1' });
  if (options.debug) cmd = cmd.env({ DEBUG: '1' });
  if (options.timeout) cmd = cmd.timeout(options.timeout);
  
  return cmd;
}
```

### Chaînage dynamique {#dynamic-chaining}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

let command: ProcessPromise = $`pnpm build`.env({ NODE_ENV: 'production' });
if (process.env.USE_CACHE === '1') command = command.env({ USE_CACHE: '1' });
if (process.env.VERBOSE === '1') command = command.env({ VERBOSE: '1' });
await command.timeout(60_000);
```

## Gestion des erreurs dans les chaînes {#error-chain-handling}

### Chaînes de reprise sur erreur {#error-recovery-chains}

```typescript
// Chain error handlers
await $`primary-command`
  .catch(() => $`fallback-command`)
  .catch(() => $`emergency-command`)
  .catch(() => {
    console.error('All commands failed');
    process.exit(1);
  });

// With specific error handling — retry configures the engine, so it's
// applied before the template tag rather than chained after it
await $.retry({ maxRetries: 3 })`risky-operation`
  .timeout(5000)
  .nothrow()
  .then(result => {
    if (!result.ok) {
      return $`recovery-operation`;
    }
    return result;
  });
```

### Modèle Try-Chain {#try-chain-pattern}

```typescript
// Try multiple approaches
async function executeWithFallbacks(target: string) {
  const attempts = [
    () => $.ssh(target)`command`,
    () => $.docker({ container: target })`command`,
    () => $`command`
  ];
  
  for (const attempt of attempts) {
    const result = await attempt().nothrow();
    if (result.ok) return result;
  }
  
  throw new Error('All attempts failed');
}
```

## Chaînes de transformation {#transformation-chains}

### Transformations de sortie {#output-transformations}

```typescript
import { $ } from '@xec-sh/core';

type Item = { name: string; active: boolean };
const names = await $`cat data.json`
  .json<{ items: Item[] }>()
  .then(data => data.items.filter(item => item.active).map(item => item.name));
console.log(names);

const lines = await $`cat file.txt`.text()
  .then(text => text.split('\n').map(line => line.trim()).filter(Boolean));
console.log(lines);
```

### Chaînes de traitement de données {#data-processing-chains}

```typescript
import { $ } from '@xec-sh/core';

type RecordData = { name: string; active: boolean };
const records = await $`generate-csv`.pipe($`csvtojson`).json<RecordData[]>();
const names = records.filter(record => record.active).map(record => record.name.trim());
await $.writeFile('output.json', JSON.stringify(names, null, 2));
```

## Modèles de composition {#composition-patterns}

### Modèle Builder {#builder-pattern}

```typescript
import { $ } from '@xec-sh/core';

const build = $.cd('/app').env({ NODE_ENV: 'production' }).timeout('2m');
await build`pnpm build`;
```

### Constructeur de pipeline {#pipeline-builder}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

async function runPipeline(commands: ProcessPromise[]) {
  const [first, ...rest] = commands;
  if (!first) throw new Error('A pipeline needs an input command');
  return rest.reduce((pipeline, command) => pipeline.pipe(command), first);
}

await runPipeline([$`cat data.txt`, $`sort`, $`uniq`]);
```

## Opérations de chaînage asynchrones {#async-chain-operations}

### Chaînes de promesses {#promise-chains}

```typescript
import { $ } from '@xec-sh/core';

await $`git log -5 --oneline`
  .then(result => $.writeFile('recent-commits.txt', result.stdout))
  .finally(() => console.log('History export finished'));
```

### Exécution séquentielle {#sequential-execution}

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

const commands = ['pnpm install --frozen-lockfile', 'pnpm build', 'pnpm test'];
const results: ExecutionResult[] = [];
for (const command of commands) results.push(await $.exec(command));
console.log(results.map(result => result.exitCode));
```

## Chaînage avancé {#advanced-chaining}

### Modèle Middleware {#middleware-pattern}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function configure(engine: CallableExecutionEngine) {
  return engine.timeout('10s').env({ LOG_LEVEL: 'debug' });
}
await configure($)`node --version`;
```

### Modèle Décorateur {#decorator-pattern}

Il n'existe pas de méthode `.on()` sur `ProcessPromise` — une commande ne possède pas de points d'accroche événementiels par instance. Décorez plutôt l'action d'exécution en enveloppant une fonction différée (`thunk`) plutôt que `ProcessPromise` lui-même :

```typescript
// Decorate commands with additional behavior
async function withLogging<T>(run: () => Promise<T>): Promise<T> {
  console.log('Starting...');
  const result = await run();
  console.log('Complete');
  return result;
}

function withTiming<T>(run: () => Promise<T>): () => Promise<T> {
  return async () => {
    const start = Date.now();
    try {
      return await run();
    } finally {
      console.log(`Took ${Date.now() - start}ms`);
    }
  };
}

// Apply decorators
const decorated = withTiming(() => withLogging(() => $`long-operation`));
await decorated();
```

## Bonnes pratiques {#best-practices}

### À faire ✅ {#dos-}

```typescript
import { $ } from '@xec-sh/core';

let command = $`pnpm build`.env({ NODE_ENV: 'production' });
if (process.env.CI) command = command.timeout('2m');
await command;
```

### À éviter ❌ {#donts-}

Conservez chaque valeur de chaîne retournée lors de l'application conditionnelle d'une configuration. Attendez (`await`) la commande finale ou la méthode de sortie, et ne configurez des réessais que pour des opérations dont les effets peuvent être répétés en toute sécurité.

## Détails d'implémentation {#implementation-details}

Le chaînage est implémenté dans :
- `packages/core/src/core/process-context.ts` - Construction de `ProcessPromise` et ses méthodes chaînables
- `packages/core/src/core/execution-engine.ts` - Méthodes chaînables au niveau du moteur (`.with()`, `.retry()`, `.env()`, ...)
- `packages/core/src/core/pipe-implementation.ts` - `.pipe()`

## Voir aussi {#see-also}

- [API d'exécution](/fr/docs/core/execution-engine/api/execution-api)
- [Composition](/fr/docs/core/execution-engine/api/composition)
- [Streaming](/fr/docs/core/execution-engine/features/streaming)
- [Gestion des erreurs](/fr/docs/core/execution-engine/features/error-handling)
