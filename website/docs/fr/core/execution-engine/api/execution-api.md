---
title: "API d'exécution"
description: "L'interface fondamentale pour l'exécution de commandes"
slug: "/fr/docs/core/execution-engine/api/execution-api"
locale: "fr"
canonicalId: "core/execution-engine/api/execution-api"
canonicalSha256: "b173ab6b3b32d512"
---

# API d'exécution {#execution-api}

L'API d'exécution fondamentale fournit l'interface de base pour exécuter des commandes dans tous les environnements avec une syntaxe cohérente et puissante.

## Vue d'ensemble {#overview}

L'API d'exécution (`packages/core/src/core/execution-engine.ts`) fournit :

- **Une syntaxe de littéraux de gabarit** pour une exécution naturelle des commandes
- **Le chaînage de méthodes** pour des opérations composables
- **Le changement d'environnement** entre les adaptateurs
- **La fusion de configuration** avec les valeurs par défaut
- **L'émission d'événements** pour la surveillance
- **La gestion des résultats** avec sûreté de typage

## API principale {#core-api}

### Exécution par littéral de gabarit {#template-literal-execution}

```typescript
import { $ } from '@xec-sh/core';

// Basic execution
const listing = await $`ls -la`.text();
console.log(listing);

// With variables
const file = 'document.txt';
await $`cat ${file}`;

// Multi-line commands
await $`
  cd /app
  npm install
  npm run build
`;
```

### Classe ExecutionEngine {#executionengine-class}

```typescript
import { ExecutionEngine } from '@xec-sh/core';

// Create custom instance
const engine = new ExecutionEngine({
  shell: '/bin/zsh',
  cwd: '/home/user',
  env: {
    NODE_ENV: 'production'
  }
});

// A raw ExecutionEngine instance isn't callable as a template tag itself —
// only $ and the contexts it returns (from .local(), .ssh(), ...) are.
// Use .run() directly:
await engine.run`command`;
```

`shell` décide ici de deux choses à la fois : quel shell exécute la commande, et
pour quel dialecte les valeurs interpolées sont échappées. Spécifier `cmd.exe` depuis
Linux, ou `bash` depuis Windows, applique un échappement adapté au shell qui
l'analysera — les deux ne peuvent jamais diverger.

:::caution Modifié dans la version 0.11.0
Auparavant, `shell` passé au constructeur ne configurait rien : seuls
`$.defaults({ shell })` et `.shell(...)` par commande prenaient effet. Si
vous le définissiez à la construction et aviez mis en place un contournement ailleurs, supprimez
ce contournement.
:::

### Sélection d'adaptateur {#adapter-selection}

```typescript
// Local execution (default)
await $`local-command`;
await $.local()`explicit-local`;

// SSH execution
await $.ssh({ host: 'server', username: 'user' })`remote-command`;

// Docker execution
await $.docker({ container: 'app' })`container-command`;

// Kubernetes execution
await $.k8s({ pod: 'worker', namespace: 'default' })`pod-command`;
```

## Construction de commandes {#command-building}

### Interpolation de chaînes {#string-interpolation}

```typescript
// Safe interpolation
const userInput = "'; rm -rf /";
await $`echo ${userInput}`;  // Automatically escaped

// Array expansion
const files = ['file1.txt', 'file2.txt', 'file3.txt'];
await $`cat ${files}`;  // Expands to: cat file1.txt file2.txt file3.txt
```

Il n'existe pas de conversion objet-vers-drapeaux — interpoler un objet le sérialise
en JSON, ce qui est rarement ce que vous souhaitez. Construisez vous-même la liste des drapeaux :

```typescript
const options = { verbose: true, recursive: true };
const flags = [
  options.verbose && '--verbose',
  options.recursive && '--recursive',
].filter(Boolean);
await $`rsync ${flags} source/ dest/`;
```

### Options de commande {#command-options}

Il n'y a pas d'appel unique `.options()` — chaque option possède sa propre méthode
chaînable sur `ProcessPromise`, ou, pour les options qui ne sont pas exposées sous forme de méthode
(comme `maxBuffer`), un champ passé à `.with()` sur le moteur avant que le
marqueur de gabarit ne s'exécute :

```typescript
// Chainable per-command options
const result = await $`command`
  .timeout(5000)
  .shell('/bin/bash')
  .env({ CUSTOM_VAR: 'value' });

// maxBuffer is set on the engine, not on the ProcessPromise
const result2 = await $.with({ maxBuffer: 10 * 1024 * 1024 })`command`;  // 10MB
```

## Configuration d'environnement {#environment-configuration}

### Répertoire de travail {#working-directory}

```typescript
// Change working directory
await $`pwd`.cwd('/tmp');  // Outputs: /tmp

// Chain with cd()
const project = $.cd('/project');
await project`npm install`;
await project`npm test`;

// Temporary directory change
import { within } from '@xec-sh/core';

await within('/tmp', async () => {
  await $`create-temp-files`;
});  // Returns to original directory
```

`within` est une fonction autonome, et non une méthode du moteur — il n'existe pas de
`$.within`. Elle accepte également un objet de configuration complet au lieu d'une simple
chaîne `cwd` (`within({ cwd: '/tmp', defaultEnv: {...} }, fn)`), et dispose d'un équivalent
synchrone, `withinSync`, pour les rappels non asynchrones.

### Variables d'environnement {#environment-variables}

```typescript
// Set environment variables
await $`node script.js`.env({
  NODE_ENV: 'production',
  API_KEY: 'secret'
});

// Merge with existing
const production = $.env({ NODE_ENV: 'production' });
await production`npm start`;
```

`.env()` ne fait que fusionner dans l'environnement hérité — elle prend un unique
argument `Record<string, string>`, sans second argument d'options et sans
moyen de le remplacer entièrement ou de le vider.

### Configuration du shell {#shell-configuration}

```typescript
// Use specific shell
await $`echo $0`.shell('/bin/zsh');

// Disable shell (direct execution)
await $`ls`.shell(false);
```

`.shell()` n'accepte qu'une chaîne (un chemin ou un nom de shell) ou un booléen — il
n'existe pas de forme objet pour passer des drapeaux de shell supplémentaires. Placez-les plutôt
dans la commande elle-même : `` await $`set -eo pipefail; complex-script` ``.

## Contrôle des processus {#process-control}

### Signaux et terminaison {#signals-and-termination}

```typescript
// Handle signals
const longRunning = $`sleep 100`;

// Send signal
setTimeout(() => longRunning.kill('SIGTERM'), 5000);

// Graceful shutdown
const server = $`node server.js`;
process.on('SIGINT', async () => {
  await server.kill('SIGTERM');
  await new Promise(resolve => setTimeout(resolve, 5000));
  await server.kill('SIGKILL');
});
```

### Contrôleur d'abandon {#abort-controller}

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), 10_000);
try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof Error && controller.signal.aborted) {
    console.log('Task cancelled');
  } else {
    throw error;
  }
} finally {
  clearTimeout(timer);
}
```

## Contrôle des entrées/sorties {#inputoutput-control}

### Entrée standard {#standard-input}

`stdin` est une propriété — un flux accessible en écriture en direct — et non une méthode. Il existe
deux façons d'alimenter une commande en entrée, selon que vous disposez déjà des
données ou que vous souhaitez les diffuser en flux.

Passez-la dans la configuration de la commande, avant l'exécution du marqueur de gabarit, lorsque
vous disposez déjà des données :

```typescript
// String input
await $.with({ stdin: 'Hello, World!' })`cat`;

// Buffer input
const data = Buffer.from([0x00, 0x01, 0x02]);
await $.with({ stdin: data })`process-binary`;

// Readable stream input
import { createReadStream } from 'fs';
await $.with({ stdin: createReadStream('input.txt') })`sort`;
```

Ou écrivez directement dans `.stdin` — les écritures sont mises en tampon et transmises dès que la
commande démarre, aucune étape de démarrage distincte n'est donc nécessaire :

```typescript
const proc = $`cat`;
proc.stdin.write('Hello, ');
proc.stdin.write('World!');
proc.stdin.end();
await proc;

// Pipe from another command
await $`generate-data`.pipe($`process-data`);
```

### Sortie standard {#standard-output}

```typescript
// Capture output
const result = await $`echo "test"`;
console.log(result.stdout);  // "test\n"

// Stream to file
import { createWriteStream } from 'fs';
const output = createWriteStream('output.txt');
await $`ls -la`.stdout(output);

// Inherit parent process streams — .interactive() sets stdout, stderr and
// stdin to 'inherit' together; stdin specifically isn't settable through
// .stdout()/.stderr()-style chaining since it's a property, not a method
await $`interactive-command`.interactive();

// The same as an engine: $.interactive() returns a configured engine, so a
// command that owns the terminal — npm login, vim, an ssh session — runs
// attached to it. Output goes to the user, not into result.stdout, and a
// human flow deserves no deadline:
await $.interactive()`npm login`.timeout(0);

// Ignore output
await $`noisy-command`
  .stdout('ignore')
  .stderr('ignore');
```

### Erreur standard {#standard-error}

```typescript
// Capture stderr
const result = await $`command 2>&1`;
console.log('Errors:', result.stderr);

// Redirect stderr to stdout
await $`command 2>&1`.stdout(process.stdout);
```

`.stdout()`/`.stderr()` acceptent `'pipe' | 'ignore' | 'inherit'` ou un
`Writable` — pas de fonction de rappel par ligne. Pour traiter stdout et stderr
séparément à mesure que les lignes arrivent, lisez les flux en direct depuis le descripteur du processus en cours :

```typescript
const proc = $`test-command`;
const handle = await proc.spawned;
handle.stdout?.on('data', (chunk) => console.log('OUT:', chunk.toString()));
handle.stderr?.on('data', (chunk) => console.error('ERR:', chunk.toString()));
await proc;
```

Pour stdout seul, l'option la plus simple est l'itérateur asynchrone :
`for await (const line of $\`test-command\`)` — il diffuse les lignes au fur et à mesure qu'elles
arrivent, bien qu'il ne couvre que stdout.

## Gestion des résultats {#result-handling}

### Objet de résultat {#result-object}

```typescript
// Result structure
interface ExecutionResult {
  stdout: string;
  stderr: string;
  stdall: string;       // stdout and stderr merged in arrival order
  exitCode: number;
  signal?: string;
  ok: boolean;          // exitCode === 0 && !signal
  cause?: string;        // set when !ok: 'signal: SIGTERM' or 'exitCode: 1'
  command: string;
  duration: number;
  startedAt: Date;
  finishedAt: Date;
  adapter: string;
  host?: string;         // set for SSH
  container?: string;    // set for Docker/Kubernetes
  text(): string;
  json<T = any>(): T;
  lines(): string[];
  buffer(): Buffer;      // exact bytes, binary-safe
  toMetadata(): object;
  throwIfFailed(): void;
}

const result = await $`echo "test"`;
console.log({
  output: result.stdout,
  errors: result.stderr,
  success: result.ok,
  time: result.duration
});
```

Il n'y a pas de champ `killed` — un processus terminé par signal se distingue via
`signal` et `ok` (`ok` vaut `false` dès qu'un signal est déclenché, même si
`exitCode` vaut `0`).

### Gestion des erreurs {#error-handling}

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error('Command failed:', error.exitCode);
}

const result = await $`test -f config.json`.nothrow();
if (!result.ok) console.error('Configuration file is unavailable');

const checked = await $`test -s config.json`.nothrow();
switch (checked.exitCode) {
  case 0: console.log('Configuration contains data'); break;
  case 1: console.log('Configuration is missing or empty'); break;
  default: throw new Error(`Unexpected check status ${checked.exitCode}`);
}
```

## Système d'événements {#event-system}

### Événements de commande {#command-events}

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine();

// Listen for execution events
$.on('command:start', ({ command, adapter }) => {
  console.log(`Starting: ${command} (${adapter})`);
});

$.on('command:complete', ({ command, exitCode, duration }) => {
  console.log(`Completed in ${duration}ms with code ${exitCode}`);
});

$.on('command:error', ({ command, error }) => {
  console.error(`Failed: ${command}`, error);
});
```

Il n'existe pas d'événement `command:output`, et `command:start` ne comporte pas d'`id` —
uniquement `command`, `args`, `cwd`, `shell`, `envKeys` (*noms* des variables d'environnement
uniquement, jamais les valeurs) ainsi que `timestamp`/`adapter` présents dans chaque événement.

### Événements personnalisés {#custom-events}

```typescript
import { EventEmitter } from 'node:events';
import { $ } from '@xec-sh/core';

const workflow = new EventEmitter<{ progress: [event: { phase: string }] }>();
const report = (event: { phase: string }) => console.log(event.phase);
workflow.on('progress', report);
try {
  workflow.emit('progress', { phase: 'build' });
  await $`pnpm build`;
  workflow.emit('progress', { phase: 'complete' });
} finally {
  workflow.off('progress', report);
}
```

## Méthodes utilitaires {#utility-methods}

### Traitement de texte {#text-processing}

```typescript
// Get output as text (trimmed)
const text = await $`echo "  text  "`.text();
console.log(text);  // "text" (no whitespace)

// Get output lines
const lines = await $`ls -1`.lines();
lines.forEach(line => console.log(`File: ${line}`));

// Get as JSON
const json = await $`echo '{"key": "value"}'`.json();
console.log(json.key);  // "value"
```

### Vérifications booléennes {#boolean-checks}

Il n'existe pas de `.succeeds()`/`.fails()` — utilisez `.nothrow()` et vérifiez `.ok` :

```typescript
// Check if command succeeds
if ((await $`test -f file.txt`.nothrow()).ok) {
  console.log('File exists');
}

// Check if command fails
if (!(await $`test -f missing.txt`.nothrow()).ok) {
  console.log('File does not exist');
}

// Silent check (no output)
const exists = (await $`which node`.quiet().nothrow()).ok;
```

## Options de performance {#performance-options}

### Gestion des délais d'expiration {#timeout-management}

```typescript
// Simple timeout
await $`slow-command`.timeout(5000);  // 5 seconds

// Duration strings work too
await $`slow-command`.timeout('5s');

// Timeout with custom signal
await $`server`.timeout(10000, 'SIGTERM');
```

`.timeout()` prend une durée (en millisecondes ou sous forme de chaîne comme `'30s'`) et un
signal optionnel — il n'y a pas de forme objet. Les mêmes chaînes de durée fonctionnent comme
option `timeout` simple partout où une configuration `Command` est acceptée, et pas uniquement
via `.timeout()` : `` $.with({ timeout: '30s' })`server` ``.

### Limites de tampon {#buffer-limits}

`maxBuffer` est un champ de configuration `Command`, pas une méthode de `ProcessPromise` — définissez-le
via `.with()` avant l'exécution du marqueur de gabarit. Le dépasser lève
`MaxBufferExceededError` plutôt que de tronquer silencieusement la sortie.

```typescript
// Set max buffer size
await $.with({ maxBuffer: 100 * 1024 * 1024 })`generate-output`;  // 100MB

// Streaming avoids buffering altogether
await $`infinite-output`.stdout(process.stdout);
```

### Exécution parallèle {#parallel-execution}

```typescript
// Execute commands in parallel
const results = await Promise.all([
  $`command1`,
  $`command2`,
  $`command3`
]);

// With a concurrency limit — parallel() is exported by @xec-sh/core, no
// extra dependency needed
import { parallel } from '@xec-sh/core';

const commands = ['cmd1', 'cmd2', 'cmd3', 'cmd4'];
const { succeeded, failed } = await parallel(commands, { maxConcurrent: 2 });
```

## Bonnes pratiques {#best-practices}

### À faire ✅ {#dos-}

```typescript
// ✅ Use template literals for safety
const userInput = "dangerous';rm -rf /";
await $`echo ${userInput}`;  // Safe

// ✅ Handle errors appropriately
const result = await $`risky-command`.nothrow();
if (!result.ok) {
  // Handle failure
}

// ✅ Set timeouts for network operations
await $`curl https://api.example.com`.timeout(10000);

// ✅ Use events for monitoring
$.on('command:error', (e) => console.error(e));
```

### À éviter ❌ {#donts-}

Interpolez les valeurs via le marqueur de gabarit, conservez les promesses de commande jusqu'à leur achèvement et bornez la sortie mise en tampon avec `maxBuffer`. Fermez les ressources dans `finally` et préservez la cause lors du signalement d'une opération échouée.

## Détails d'implémentation {#implementation-details}

L'API d'exécution est implémentée dans :
- `packages/core/src/core/execution-engine.ts` - Moteur principal, sélection d'adaptateur, méthodes de chaînage
- `packages/core/src/core/process-context.ts` - Construction de `ProcessPromise` et ses méthodes chaînables
- `packages/core/src/core/result.ts` - `ExecutionResult`
- `packages/core/src/utils/shell-escape.ts` - Interpolation de littéraux de gabarit et échappement

## Voir aussi {#see-also}

- [Littéraux de gabarit](/fr/docs/core/execution-engine/template-literals)
- [Chaînage](/fr/docs/core/execution-engine/api/chaining)
- [Composition](/fr/docs/core/execution-engine/api/composition)
- [Gestion des erreurs](/fr/docs/core/execution-engine/features/error-handling)
