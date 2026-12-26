---
title: "API ProcessPromise"
description: "Interface de promesse chaînable pour l'exécution de commandes"
slug: "/fr/docs/api/process-promise"
locale: "fr"
canonicalId: "api/process-promise"
canonicalSha256: "01d047582c9d279c"
source_files:
  - packages/core/src/core/process-context.ts
  - packages/core/src/core/result.ts
  - packages/core/src/types/process.ts
---

# API ProcessPromise {#processpromise-api}

## Référence d'implémentation {#implementation-reference}

**Fichiers source :**
- `packages/core/src/core/process-context.ts` - Construit et attache chaque méthode de ProcessPromise
- `packages/core/src/core/result.ts` - Le type `ExecutionResult` vers lequel une ProcessPromise se résout
- `packages/core/src/types/process.ts` - Types `ProcessPromise` et `ProcessHandle`

## Classe : ProcessPromise {#class-processpromise}

Une promesse chaînable et paresseuse qui représente une commande. Rien ne s'exécute tant qu'elle n'est pas attendue avec `await`, itérée avec `for await`, ou que l'un de `.start()`, `.spawned`, `.child` ou `.pid` n'est pas lu. Elle implémente l'interface `Promise<ExecutionResult>`. Créez des commandes avec `` $`cmd` `` ou `$.exec()` et attendez le résultat.

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

const command: ProcessPromise = $`node --version`;
const result = await command;
console.log(result.text());
```

### Propriétés {#properties}

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessProperties = Pick<ProcessPromise, 'stdin' | 'pid' | 'spawned' | 'child' | 'exitCode'>;
```

`stdout` et `stderr` ne sont **pas** des propriétés de flux sur `ProcessPromise` — ces noms sont utilisés par les méthodes de configuration ci-dessous. Pour lire la sortie au fur et à mesure qu'elle arrive, utilisez `.child.stdout` / `.child.stderr` (disponibles une fois que `.spawned` est résolu), ou itérez directement sur la promesse avec `for await`.

## Méthodes de chaînage {#chaining-methods}

### pipe() {#pipe}

Redirige la sortie de la commande vers une autre destination.

`pipe(target: PipeTarget, ...values: unknown[]): ProcessPromise`

**Paramètres :**
- `target` - Une chaîne de commande, une autre `ProcessPromise`, un objet `Command`, un flux `Transform`/`Writable`, une fonction de traitement ligne par ligne `(line: string) => void`, une fonction conditionnelle `(result: ExecutionResult) => Command | string | null`, ou un gabarit littéral (en appelant `.pipe` comme étiquette de gabarit)

**Retourne :** Une nouvelle `ProcessPromise` pour la commande redirigée

**Exemple :**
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

Les valeurs interpolées sont échappées pour le shell cible, exactement comme dans l'étiquette principale : `pattern` ci-dessus parvient à `grep` en tant qu'argument unique, quel que soit son contenu. Utilisez une chaîne simple lorsque vous souhaitez transmettre une syntaxe que le shell doit interpréter.

:::caution Modifié dans la version 0.11.0
Avant la version 0.11.0, la forme étiquetée n'échappait **pas** ses interpolations — elle les concaténait — de sorte qu'une valeur contenant `;` ou `|` était interprétée comme une syntaxe shell. Si vous vous appuyiez sur ce comportement pour construire un pipeline, passez plutôt la commande sous forme de chaîne.
:::

### nothrow() {#nothrow}

Empêche la levée d'exception en cas de code de sortie non nul.

`nothrow(): ProcessPromise`

**Retourne :** Une ProcessPromise qui ne lèvera pas d'exception en cas d'erreur

**Exemple :**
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

Supprime l'affichage de stdout/stderr dans le terminal (la sortie reste capturée dans le résultat).

`quiet(): ProcessPromise`

**Retourne :** Une ProcessPromise avec sortie supprimée

**Exemple :**
```typescript
import { $ } from '@xec-sh/core';

await $`npm install`.quiet();
```

Il n'existe pas de méthode chaînable `.verbose()`. L'équivalent est `$.verbose = true` — un accesseur en écriture sur le `$` de premier niveau (qui affiche chaque commande sur stderr, avec les secrets masqués, avant son exécution) — ou `.config.set({ verbose: true })` sur n'importe quelle instance du moteur.

### timeout() {#timeout}

Fait échouer la commande après une durée donnée.

`timeout(duration: number | string, timeoutSignal?: string): ProcessPromise`

**Paramètres :**
- `duration` - Millisecondes, ou une chaîne de durée telle que `'30s'`, `'5m'`
- `timeoutSignal` - Signal à envoyer à l'expiration du délai (par défaut : `'SIGTERM'`)

**Retourne :** Une ProcessPromise avec délai d'expiration

Une expiration du délai rejette la commande. Branchez sur `ExecutionError.kind` pour gérer la cause classifiée de manière uniforme entre les adaptateurs. L'adaptateur local Node conserve `TimeoutError`. L'échec de confirmation de l'arrêt du processus dispose de sa propre erreur.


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

**Exemple :**
```typescript
import { $ } from '@xec-sh/core';

// Timeout after 5 seconds
await $`slow-command`.timeout('5s');

// Custom signal on timeout
await $`server`.timeout('10s', 'SIGKILL');
```

## Méthodes d'environnement {#environment-methods}

### cwd() {#cwd}

Définit le répertoire de travail.

`cwd(path: string): ProcessPromise`

**Paramètres :**
- `path` - Chemin du répertoire de travail

**Retourne :** Une ProcessPromise avec le répertoire de travail configuré

**Exemple :**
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

Définit les variables d'environnement.

`env(variables: Record<string, string>): ProcessPromise`

**Paramètres :**
- `variables` - Objet des variables d'environnement

**Retourne :** Une ProcessPromise avec l'environnement configuré

**Exemple :**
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

Définit le shell pour l'exécution.

`shell(shell: string | boolean): ProcessPromise`

**Paramètres :**
- `shell` - Chemin du shell, ou `false` pour exécuter sans shell

**Retourne :** Une ProcessPromise avec la configuration du shell

**Exemple :**
```typescript
import { $ } from '@xec-sh/core';

// Use specific shell
await $`echo $SHELL`.shell('/bin/zsh');

// Disable shell (direct execution)
await $`node script.js`.shell(false);
```

## Méthodes d'entrée/sortie {#inputoutput-methods}

### stdin {#stdin}

Ce n'est pas une méthode — c'est une propriété de flux accessible en écriture, disponible immédiatement. Les écritures sont mises en mémoire tampon et transmises dès que le processus démarre effectivement ; il n'est donc pas nécessaire d'appeler `.start()` au préalable.

`readonly stdin: NodeJS.WritableStream`

**Exemple :**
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

Pour fournir toute l'entrée à l'avance, passez-la plutôt dans l'objet `Command` via `.exec()` / `execute()`, ou écrivez puis fermez le flux comme ci-dessus ; il n'existe pas de méthode chaînable `.stdin(input)` acceptant une valeur en argument.

### kill() {#kill}

Tue le processus — ainsi que tout ce qu'il a lancé. Pour les cibles locales, Docker et Kubernetes, cela envoie le signal à toute l'arborescence de processus, et non au seul processus enfant immédiat, afin que `sh -c 'node server.js'` ne laisse pas le serveur orphelin.

`kill(signal?: NodeJS.Signals): void`

**Paramètres :**
- `signal` - Signal à envoyer (par défaut : `'SIGTERM'`)

**Exemple :**
```typescript
import { $ } from '@xec-sh/core';

const proc = $`node -e 'setInterval(() => {}, 1000)'`.nothrow().start();
await proc.spawned;
proc.kill('SIGTERM');
const result = await proc;
console.log(result.signal, result.exitCode);
```

### start() / spawned / child / pid {#start--spawned--child--pid}

Les commandes sont paresseuses — rien ne s'exécute tant que la promesse n'est pas attendue, itérée, ou que l'un de ces éléments n'est pas accédé.

`start(): ProcessPromise`

`readonly spawned: Promise<ProcessHandle>`

`readonly child?: ProcessHandle`

`readonly pid?: number`

`start()` démarre l'exécution sans attendre le résultat. `.spawned` est résolue une fois que la commande est effectivement en cours d'exécution (le démarrage est asynchrone — un « processus » SSH nécessite d'abord une connexion). `.child` et `.pid` sont des lectures synchrones qui appellent implicitement `.start()` — ainsi, accéder à l'une ou l'autre déclenche l'exécution par effet de bord.

`ProcessHandle` (le type de `.child` et la valeur de résolution de `.spawned`) est uniforme entre tous les environnements :

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessHandle = Awaited<ProcessPromise['spawned']>;

function reportHandle(handle: ProcessHandle) {
  console.log(handle.pid);
  handle.stdout?.on('data', chunk => console.log(chunk.toString()));
}
```

**Exemple :**
```typescript
import { $ } from '@xec-sh/core';

const p = $`long-server-process`.start();
const handle = await p.spawned;
console.log('pid:', handle.pid);
handle.stdout?.on('data', chunk => console.log(chunk.toString()));
```

## Méthodes de sortie {#output-methods}

### lines() {#lines}

Récupère la sortie sous forme de tableau de lignes une fois la commande terminée. Il s'agit d'une promesse simple, et non d'un itérable asynchrone — `for await` ne fonctionne pas directement sur sa valeur de retour.

`lines(): Promise<string[]>`

**Exemple :**
```typescript
import { $ } from '@xec-sh/core';

const lines = await $`ls -la`.lines();
lines.forEach(line => console.log(line));
```

Une ligne se termine par `\n` ou `\r\n`, et le terminateur ne fait jamais partie de la ligne : une commande exécutée sous Windows, ou un outil Windows invoqué depuis n'importe quel système, renvoie le même tableau que son équivalent POSIX. Un `\r` isolé est conservé intact — c'est ce qu'écrit une barre de progression pour revenir en début de ligne, et non un saut de ligne.

Pour traiter les lignes au fur et à mesure de leur arrivée plutôt qu'après la fin de la commande, itérez directement sur la `ProcessPromise` — voir [Itération asynchrone](#async-iteration) ci-dessous.

### json() {#json}

Analyse la sortie tronquée de ses espaces périphériques en JSON.

`json<T = any>(): Promise<T>`

**Paramètres de type :**
- `T` - Type JSON attendu

**Retourne :** Une promesse se résolvant vers le JSON analysé

**Exemple :**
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

Récupère la sortie sous forme de chaîne de caractères (espaces périphériques supprimés).

`text(): Promise<string>`

**Retourne :** Une promesse se résolvant vers le texte de sortie

**Exemple :**
```typescript
import { $ } from '@xec-sh/core';

const content = await $`cat README.md`.text();
console.log(content);
```

### buffer() {#buffer}

Récupère la sortie sous forme de `Buffer`. Appelée de cette façon — directement sur la `ProcessPromise`, avant d'attendre la résolution — elle ré-encode la chaîne `stdout` déjà décodée, ce qui n'est **pas** sûr pour les données binaires.

`buffer(): Promise<Buffer>`

**Exemple :**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

const lossy = await $`cat image.png`.buffer();          // corrupts binary output
const exact = (await $`cat image.png`).buffer();        // the awaited result's buffer() — binary-safe
fs.writeFileSync('copy.png', exact);
```

### cache() {#cache}

Met en cache le résultat de cette commande spécifique. La clé est calculée à partir de la commande + répertoire de travail + environnement + cible (hôte/conteneur/pod), afin que des commandes identiques sur des machines différentes ne se chevauchent jamais.

`cache(options?: { key?: string; ttl?: number; invalidateOn?: string[] }): ProcessPromise`

**Paramètres :**
- `options.key` - Remplace la clé de cache calculée
- `options.ttl` - Durée de vie en millisecondes (par défaut : 60000)
- `options.invalidateOn` - Motifs de type glob mis en correspondance avec d'autres clés de cache, évincés en cas d'exécution réussie

**Exemple :**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`curl https://api.example.com/data`.cache({ ttl: 5000 });
```

## Méthodes avancées {#advanced-methods}

### retry {#retry}

Il n'existe pas de méthode `.retry()` sur `ProcessPromise`. Deux véritables alternatives existent à la place, toutes deux acceptant les mêmes `RetryOptions` :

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

L'export autonome `retry()` encapsule un appel unique et le réessaie tant qu'il lève une `CommandError` (une exception qui n'est pas une `CommandError` est considérée comme un bogue et se propage immédiatement). L'épuisement des tentatives lève une `RetryError`, contenant le résultat de chaque tentative :

```typescript
import { $ } from '@xec-sh/core';

import { retry } from '@xec-sh/core';

const result = await retry(() => $`flaky-command`, { maxRetries: 5, initialDelay: 1000 });
```

`$.retry(options)` est une méthode de chaînage sur le **moteur** — elle retourne un nouveau moteur qui applique la logique de nouvelle tentative à chaque commande exécutée via ce moteur, et non une méthode de `ProcessPromise` :

```typescript
import { $ } from '@xec-sh/core';

await $.retry({ maxRetries: 5 })`network-request`;
```

### signal() {#signal}

Fournit un signal d'abandon.

`signal(signal: AbortSignal): ProcessPromise`

**Paramètres :**
- `signal` - `AbortSignal` pour l'annulation

**Exemple :**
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

## Itération asynchrone {#async-iteration}

Une `ProcessPromise` est elle-même itérable de manière asynchrone, diffusant les lignes au fur et à mesure de leur arrivée plutôt que d'attendre la fin de la commande — c'est ce qui la rend adaptée aux commandes de suivi continu :

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f log.txt`) {
  console.log('Log:', line);
}
```

`.stdout(customWritable)` redirige la sortie vers ce flux accessible en écriture. Utilisez un rappel pour consommer des fragments de texte, ou `.pipe(writable)` pour connecter le processus à une destination accessible en écriture. Définissez le comportement du flux avant de démarrer la commande. Le résultat de la commande reflète la politique de capture de cette destination.

## Propriétés du résultat {#result-properties}

### ExecutionResult {#executionresult}

L'objet vers lequel une `ProcessPromise` attendue se résout :

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

const result: ExecutionResult = await $`node --version`;
console.log(result.text(), result.duration, result.startedAt, result.finishedAt);
const bytes: Buffer = result.buffer();
```

**Exemple :**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`echo hello`.nothrow();

console.log(result.stdout);    // "hello\n"
console.log(result.stderr);    // ""
console.log(result.exitCode);  // 0
console.log(result.ok);        // true
console.log(result.duration);  // e.g. 15
```

`ExecutionResult` est le contrat public pour les sorties terminées. Sa méthode `.buffer()` expose les octets d'origine capturés, tandis que `.text()`, `.json()` et `.lines()` fournissent des vues décodées.

## Gestion des erreurs {#error-handling}

### CommandError {#commanderror}

Levée lorsqu'une commande se termine avec un code de sortie non nul (sauf en cas d'utilisation de `nothrow()`). Il n'existe pas de classe `ProcessError` — le véritable nom est `CommandError`, et elle étend la classe de base `ExecutionError` :

```typescript
import type { CommandError } from '@xec-sh/core';

type CommandFailure = Pick<CommandError,
  'command' | 'exitCode' | 'signal' | 'stdout' | 'stderr' | 'duration' | 'callSite'>;
```

**Exemple :**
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

## Caractéristiques de performance {#performance-characteristics}

La construction paresseuse permet de configurer une commande avant son exécution. Mesurez le débit et l'utilisation mémoire avec les adaptateurs et la politique de capture utilisés par votre charge de travail. La limite `maxBuffer` par défaut n'est pas définie au niveau de `Command` (aucune troncature) sauf configuration explicite ; lorsqu'elle est définie, son dépassement lève `MaxBufferExceededError` plutôt que de tronquer silencieusement.

## Modèles d'utilisation {#usage-patterns}

### Exécution séquentielle {#sequential-execution}

```typescript
import { $ } from '@xec-sh/core';

// Chain commands sequentially
await $`npm install`;
await $`npm test`;
await $`npm run build`;
```

### Exécution parallèle {#parallel-execution}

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

### Récupération d'erreur {#error-recovery}

```typescript
import { $ } from '@xec-sh/core';

// Try primary, fallback to secondary
const result = await $`primary-command`.nothrow();
if (!result.ok) {
  await $`fallback-command`;
}
```

### Traitement de flux {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

// Process a live stream of filenames as they're found
for await (const file of $`find . -name "*.log"`) {
  const { size } = await fs.promises.stat(file);
  console.log(`${file}: ${size} bytes`);
}
```

## Documentation associée {#related-documentation}

- [Moteur d'exécution](./execution-engine.md) - Le moteur qui crée ProcessPromise
- [Types](./types.md) - Définitions de types TypeScript
- [Gestion des erreurs](../guides/advanced/error-handling.md) - Modèles de gestion des erreurs
- [Traitement de flux](../scripting/patterns/streaming.md) - Modèles de flux
