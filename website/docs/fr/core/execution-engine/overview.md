---
sidebar_label: "Aperçu"
title: "Moteur d'exécution universel"
description: "Architecture et principes du moteur d'exécution universel de commandes de Xec"
slug: "/fr/docs/core/execution-engine/overview"
locale: "fr"
canonicalId: "core/execution-engine/overview"
canonicalSha256: "838ffb2270b8891d"
---

# Moteur d'exécution universel {#universal-execution-engine}

Le moteur d'exécution (`ExecutionEngine`) est le cœur du système Xec, fournissant une exécution unifiée des commandes dans divers environnements. Il offre une API universelle pour travailler avec des processus locaux, des connexions SSH, des conteneurs Docker et des pods Kubernetes.

## Concepts fondamentaux {#core-concepts}

### Exécution universelle {#universal-execution}

Le moteur fait abstraction des détails propres à chaque environnement, permettant au même code de fonctionner sur différents systèmes cibles :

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

### Architecture du moteur {#engine-architecture}

Le moteur analyse le gabarit littéral (template literal), construit et échappe la commande, puis la dirige vers l'adaptateur de l'environnement cible :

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

## Cycle de vie des commandes {#command-lifecycle}

### 1. Construction de la commande {#1-command-building}

Les commandes sont construites via des gabarits littéraux avec échappement automatique :

```typescript
const file = "file with spaces.txt";
const dangerous = "'; rm -rf /";

// Safe escaping — each value becomes one POSIX-quoted argument
await $`cat ${file}`;        // cat 'file with spaces.txt'
await $`echo ${dangerous}`;  // echo ''\''; rm -rf /'
```

### 2. Configuration du contexte {#2-context-configuration}

Les commandes sont enrichies avec le contexte d'exécution :

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  defaultTimeout: 30_000,
  defaultCwd: '/app',
  defaultEnv: { NODE_ENV: 'production' },
}));
await run`pnpm build`.cwd('/projects/app').env({ DEBUG: 'true' }).timeout(60_000);
```

### 3. Sélection de l'adaptateur {#3-adapter-selection}

Le moteur sélectionne automatiquement l'adaptateur approprié :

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

### 4. Exécution et traitement du résultat {#4-execution-and-result-processing}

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

`ProcessPromise` est une Promise étendue dotée de méthodes supplémentaires pour le contrôle de l'exécution :

### Gestion des flux {#stream-management}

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

### Gestion des erreurs {#error-handling}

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

### Contrôle d'exécution {#execution-control}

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

### Transformation du résultat {#result-transformation}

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

## Chaînage par tubes (piping) {#piping}

Le moteur prend en charge les tubes de style Unix :

```typescript
import { $ } from '@xec-sh/core';

await $`cat file.txt`.pipe($`grep pattern`).pipe($`wc -l`);
await $`ls -la`.pipe((line: string) => {
  if (line.includes('.txt')) console.log(line);
});
```

## Exécution parallèle {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const commands = ['pnpm test:unit', 'pnpm test:integration', 'pnpm test:e2e'];
const outcomes = await $.batch(commands, {
  concurrency: 2,
  onProgress: (completed, total) => console.log(`${completed}/${total}`),
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Test batch failed');
```

## Événements et surveillance {#events-and-monitoring}

Le moteur fournit un système d'événements pour la surveillance :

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

## Mise en cache des résultats {#result-caching}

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

## Exécution contextuelle {#contextual-execution}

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

## Modèles de commandes {#command-templates}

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

## Utilitaires et assistants {#utilities-and-helpers}

### Fichiers temporaires {#temporary-files}

`$.withTempDir` crée un nouveau répertoire privé (mode `0700` sur POSIX)
et le nettoie lorsque la fonction de rappel se termine, y compris lorsqu'elle lève une exception.
Utilisez l'option `dir` pour choisir son répertoire parent et `prefix` pour nommer le répertoire.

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

### Fonctions utilitaires {#helper-functions}

Fonctions utilitaires autonomes exportées depuis le paquet :

```typescript
import { echo, glob, sleep, parseDuration } from '@xec-sh/core';

const files = await glob('src/**/*.ts');
echo`Found ${files.length} TypeScript sources`;
await sleep('100ms');
console.log(parseDuration('30s'));
```

### Transfert de fichiers {#file-transfer}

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

### Invites interactives {#interactive-prompts}

Les invites interactives ne font pas partie de `@xec-sh/core` — elles résident dans `@xec-sh/kit`,
le paquet distinct de composants TUI/CLI :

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

## Gestion des erreurs {#error-handling-1}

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

## Support des moteurs d'exécution {#runtime-support}

`@xec-sh/core` fonctionne sur Node.js 20+, Bun et Deno avec la même API. L'adaptateur local utilise l'API partagée `node:child_process` des moteurs d'exécution, avec une seule implémentation pour l'annulation, le streaming et le nettoyage. L'importation du paquet ne charge que les modules natifs de Node — les adaptateurs SSH, Docker et Kubernetes sont chargés de manière paresseuse lors de leur première utilisation.

```typescript
import { RuntimeDetector } from '@xec-sh/core';

RuntimeDetector.detect(); // 'node' | 'bun' | 'deno'
```

## Performances et optimisations {#performance-and-optimizations}

### Regroupement de connexions (Connection Pooling) {#connection-pooling}

L'adaptateur SSH et les autres adaptateurs gèrent automatiquement les pools de connexions :

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'server.example.com', username: 'deploy' });
for (const file of ['/srv/app/config.json', '/srv/app/package.json']) {
  await remote`test -r ${file}`;
}
```

### Initialisation paresseuse {#lazy-initialization}

Les adaptateurs ne sont créés qu'à la première utilisation :

```typescript
// Docker adapter created only here
await $.docker({ container: 'app' })`ls`;
```

### Traitement des flux {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';

await $`generate-report`.stdout(process.stdout);
```

## Sécurité {#security}

### Échappement automatique {#automatic-escaping}

Toutes les valeurs des gabarits littéraux sont automatiquement échappées — chaque valeur interpolée
devient exactement un argument shell :

```typescript
const userInput = "'; DROP TABLE users; --";
const sql = `SELECT * FROM data WHERE name = ${userInput}`; // plain JS string
await $`mysql -e ${sql}`;
// Safe: the whole -e argument is one escaped token
```

N'enveloppez pas une interpolation dans vos propres guillemets à l'intérieur du gabarit
(`` $`mysql -e "... ${userInput} ..."` ``). Xec échappe chaque valeur pour une
position sans guillemets environnants ; insérer cette valeur échappée à l'intérieur de
guillemets que vous avez écrits vous-même ne correspond plus à la position pour laquelle elle a été échappée, et
une valeur contenant un `"` peut fermer vos guillemets prématurément et atteindre le shell —
construisez plutôt l'argument entier comme une seule valeur interpolée, comme ci-dessus.

### Masquage des données sensibles {#sensitive-data-masking}

Le masquage est activé par défaut dans chaque adaptateur : les mots de passe, jetons et clés
correspondant aux motifs intégrés sont remplacés par `[REDACTED]` dans les événements et
les messages d'erreur. Il est configuré par adaptateur :

Chaque règle intégrée déclare ce qu'une censure doit laisser apparaître, afin que la
structure autour d'un identifiant subsiste — `PGPASSWORD=[REDACTED]` et
`postgres://user:[REDACTED]@host/db` plutôt qu'un simple `[REDACTED]` ou,
comme auparavant, `postgres://user[REDACTED]host` avec le `:` et le `@` absorbés.
Les motifs que vous fournissez ici n'ont pas de forme déclarée, donc ce qu'ils conservent est
déduit de la correspondance.

Qu'un nom soit considéré comme un secret est décidé par sa casse. Un identifiant en **majuscules**
contenant `PASSWORD`, `TOKEN`, `KEY`, `SECRET`, `PWD` ou
`APIKEY` n'importe où est masqué — `PGPASSWORD`, `APIKEY`, `DB_PASSWORD`,
`GOOGLE_API_KEY` — parce qu'un identifiant en majuscules est une variable d'environnement. Un nom en **minuscules** doit être composé : `db_password` et
`stripe_api_key` sont masqués, `monkey=banana` et `whiskey=irish` ne le sont
pas, car un mot en minuscules contenant « key » est généralement un mot ordinaire.

Le coût de la moitié en majuscules est `MONKEY=`, que personne n'écrit. Le
coût d'une erreur dans l'une ou l'autre direction est réel dans les deux sens : trop large,
cela réécrit la sortie ordinaire de chaque commande qui l'affiche ; trop étroit, cela
laisse passer le nom de secret le plus courant qui existe.

La configuration est relue à chaque utilisation, donc modifier `sensitiveDataMasking`
via `updateConfig` prend effet dès la chaîne masquée suivante.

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

#### Valeurs que vous connaissez déjà {#values-you-already-know}

Un motif reconnaît un identifiant par sa forme. C'est la meilleure
estimation disponible lorsqu'on ne sait rien du texte, et comme toute estimation
il peut échouer : un mot de passe seul sur sa ligne, sans clé à côté, ressemble
exactement à une sortie ordinaire.

Lorsque vous disposez de la valeur elle-même — lue depuis un coffre de secrets, saisie par l'utilisateur,
déchiffrée — `registerSecret` l'enregistre, et chaque masqueur du processus
la censure par identité à partir de cet instant :

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops/secrets/index';

const secrets = new SecretManager();
const password = await secrets.getRequired('pg');
if (!registerSecret(password)) throw new Error('Database credential cannot be safely redacted');
await $`psql -c '\dt'`.env({ PGPASSWORD: password });
```

Le registre est global au processus et en ajout seul. La garantie est que la
chaîne n'apparaît dans rien de ce qu'émet ce processus — y compris un
message levé au plus profond d'un adaptateur qui n'a jamais entendu parler des coffres de secrets —
et rien n'est retiré, car une fenêtre pendant laquelle une valeur cesse d'être
masquée est une fenêtre pendant laquelle elle fuit.

Les valeurs de moins de quatre caractères sont refusées, et `registerSecret` retourne
`false` afin que vous puissiez le signaler : le masquage est un remplacement littéral, et
enregistrer `"ok"` réécrirait chaque `ok` dans chaque flux. Lorsqu'aucun
secret n'est enregistré, la vérification coûte une lecture de propriété.

## Intégration avec async/await {#integration-with-asyncawait}

Le moteur est entièrement compatible avec async/await et les API Promise :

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

## Extensibilité {#extensibility}

### Enregistrement d'adaptateurs {#registering-adapters}

`$.registerAdapter(name, adapter)` existe réellement, mais écrire l'adaptateur lui-même
n'est pas possible actuellement : chaque adaptateur étend la classe abstraite `BaseAdapter`,
qui n'est pas exportée depuis `@xec-sh/core` et dépend de plusieurs autres
classes uniquement internes (`StreamHandler`, `ProgressReporter`, le filtre de flux
de masquage). Il n'existe aujourd'hui aucun moyen pris en charge d'implémenter un adaptateur personnalisé
en dehors du paquet — `registerAdapter` existe pour permettre aux quatre adaptateurs intégrés
de s'enregistrer eux-mêmes, pas comme point d'extension public.

### Écouteurs d'événements {#event-listeners}

```typescript
import { $ } from '@xec-sh/core';

$.on('command:start', event => console.log({ command: event.command }));
$.on('command:complete', event => console.log({ duration: event.duration, exitCode: event.exitCode }));
await $`node --version`;
```

## Exemples d'utilisation {#usage-examples}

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

### Traitement de données {#data-processing}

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

### Surveillance système {#system-monitoring}

`$.parallel.map()` construit une commande par élément et les exécute avec un
plafond de concurrence — sa fonction de rappel doit retourner une `string`, une `Command` ou
une `ProcessPromise`, et non une valeur calculée arbitraire, et la méthode elle-même
se résout en un `ParallelResult` plutôt qu'en un tableau des valeurs de retour de votre fonction
de rappel. Rassembler plusieurs métriques distinctes par serveur et les combiner
en un objet par serveur relève plutôt d'un simple problème de map concurrent :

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

## Conclusion {#conclusion}

Le moteur d'exécution (`ExecutionEngine`) fournit une API puissante et flexible pour l'exécution de commandes dans divers environnements. Ses principaux avantages :

- **Universalité** : API unique pour tous les environnements
- **Sécurité** : échappement automatique et masquage des données sensibles
- **Performances** : regroupement de connexions et mise en cache
- **Commodité** : API intuitive avec prise en charge moderne de JavaScript
- **Extensibilité** : systèmes d'adaptateurs et d'événements

Le moteur sert de fondation pour construire des systèmes d'automatisation complexes, des pipelines CI/CD et des outils de gestion d'infrastructure.
