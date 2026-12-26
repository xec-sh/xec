---
title: "API du moteur d'exécution"
description: "Référence de l'API principale du moteur d'exécution"
slug: "/fr/docs/api/execution-engine"
locale: "fr"
canonicalId: "api/execution-engine"
canonicalSha256: "582ba6f24a78bca2"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/core/process-context.ts
  - packages/core/src/adapters/base-adapter.ts
---

# API du moteur d'exécution {#execution-engine-api}

## Référence d'implémentation {#implementation-reference}

**Fichiers source :**
- `packages/core/src/core/execution-engine.ts` - Implémentation principale du moteur
- `packages/core/src/core/process-context.ts` - Construction et état de `ProcessPromise`
- `packages/core/src/adapters/base-adapter.ts` - Interface de l'adaptateur de base (interne — non exportée)

## Classe : ExecutionEngine {#class-executionengine}

Le moteur d'exécution exécute des commandes via les adaptateurs local, SSH, Docker et Kubernetes. `$` est un moteur appelable. `new ExecutionEngine(config)` fournit `.run` en tant que gabarit étiqueté (template tag) et `.execute()` pour les objets de commande. `createCallableEngine()` expose la même instance en tant que fonction étiquetée appelable.

### Constructeur {#constructor}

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

Le deuxième argument du constructeur permet à un moteur dérivé de réutiliser une
table d'adaptateurs existante (ainsi que leurs pools de connexions actifs) au lieu
d'en créer de nouveaux — c'est ainsi que `.with()`, `.cd()`, `.env()` et les
méthodes associées restent peu coûteux et maintiennent les connexions SSH actives
tout au long d'une chaîne d'appels.

### Mises à jour de la configuration {#configuration-updates}

Le constructeur et `engine.config.set()` acceptent les mêmes alias : `env` / `defaultEnv`, `cwd` / `defaultCwd`, `shell` / `defaultShell` et `timeout` / `defaultTimeout`. Les durées sont normalisées en millisecondes. Lorsque les deux orthographes sont fournies, la valeur `default*` prévaut ; les tables d'environnement sont fusionnées, `defaultEnv` l'emportant sur les clés en double.

`config.set()` valide l'ensemble de la mise à jour avant de modifier l'état, fusionne les clés d'environnement et laisse l'objet de l'appelant inchangé. `config.get()` renvoie un instantané des données de configuration brutes. Les commandes suivantes reçoivent leurs propres valeurs par défaut résolues, notamment `encoding`, `maxBuffer` et la politique de code de sortie non nul. Une commande en cours d'exécution conserve son instantané initial, et les moteurs dérivés conservent leurs propres valeurs par défaut tout en partageant les connexions.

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

La configuration des adaptateurs est figée lors de la construction d'un moteur. `config.set({ adapters: ... })` rejette la mise à jour avant d'en appliquer la moindre partie. Créez un moteur avec les paramètres d'adaptateur requis pour modifier les pools de connexions, l'identité du cluster ou la politique de transport ; `config.set()` ne reconfigure pas silencieusement les connexions partagées. Les paramètres par commande restent accessibles via `.with()` et `execute()`.

### Charges utiles d'API exactes {#exact-api-payloads}

La sortie capturée est masquée par défaut. Pour obtenir des données d'API structurées, utilisez un instantané par commande avec `redactOutput: false`. Cela préserve les valeurs exactes de `stdout`, `stderr`, `stdall` et du JSON décodé. Les objets d'erreur, les événements de diagnostic et les messages de progression conservent le masquage des identifiants. Le moteur parent conserve ses valeurs par défaut existantes. Les flux de processus natifs et les destinations accessibles en écriture fournies par l'appelant transportent leurs octets d'origine.

```typescript
import { $ } from '@xec-sh/core';

const response = await $.with({ redactOutput: false })`docker inspect my-app`;
const containers = response.json<unknown[]>();
console.log(containers.length);
```

Le masquage est une transformation de diagnostic, pas un validateur de schéma.
Par exemple, un champ JSON nommé `token` peut être un identifiant secret ou une
donnée applicative ; Xec ne peut pas en déduire le sens. Utilisez le mode de
charge utile exacte pour les décisions automatisées, validez la valeur décodée à
la frontière de votre API et ne journalisez que les champs nécessaires au
diagnostic. N'affichez pas une inspection Docker complète non masquée : elle peut
contenir des identifiants d'environnement.

### Méthodes {#methods}

#### execute() {#execute}

Exécute directement un objet `Command` entièrement spécifié — il s'agit du point
d'entrée le plus bas niveau, et celui que toute autre méthode d'exécution finit
par appeler.

`execute(command: Command): Promise<ExecutionResult>`

**Paramètres :**
- `command` - Un objet `Command` (voir [Types](./types.md)). Nécessite au minimum `command: string`.

**Retourne :** `Promise<ExecutionResult>` — une promesse simple, et non une `ProcessPromise`. Il n'y a pas de chaînage `.nothrow()`/`.pipe()`/`.timeout()` ici ; ces méthodes appartiennent aux formes par gabarit étiqueté et `.exec()` ci-dessous.

**Exemple :**
```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
const result = await engine.execute({ command: 'ls -la' });
console.log(result.stdout);
```

Passer une simple chaîne de caractères au lieu d'un objet `Command` ne fonctionne
pas — l'adaptateur lit `command.command`, qui vaut `undefined` pour une chaîne,
et l'appel échoue. Pour une commande dont vous disposez déjà sous forme de
chaîne, utilisez plutôt `$.exec(command, options)`, qui retourne une
`ProcessPromise` complète :

```typescript
import { $ } from '@xec-sh/core';

const result = await $.exec('ls -la').nothrow();
```

#### ssh() {#ssh}

Cible un hôte SSH. Retourne un `SSHExecutionContext`, et non un simple
`ExecutionEngine` — en plus de toute l'interface du moteur ci-dessous, il
comporte des membres propres à SSH (`.tunnel()`, `.reverseTunnel()`,
`.uploadFile()`, `.downloadFile()`, `.uploadDirectory()`).

`ssh(target: string | Omit<SSHAdapterOptions, 'type'>): SSHExecutionContext`

**Paramètres :**
- `target` - Raccourci `[user@]host[:port]`, ou un objet d'options (notez que le champ s'appelle `username`, et non `user`)

**Retourne :** `SSHExecutionContext`

**Exemple :**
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

Cible un conteneur Docker, ou en construit un avec l'API fluide.

`docker(container: string): ExecutionEngine;`

`docker(options: Omit<DockerAdapterOptions, 'type'>): ExecutionEngine;`

`docker(): DockerFluentAPI;`

**Paramètres :**
- `container` - Nom ou identifiant du conteneur, ou un objet d'options. Omettez-le entièrement pour accéder à l'API fluide (`.compose()`, `.network()`, `.volume()`, `.swarm()`, `.pull()`, `.ps()`, …).

**Retourne :** `ExecutionEngine` lorsqu'un conteneur est spécifié ; `DockerFluentAPI` en cas d'appel sans argument.

**Exemple :**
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

Cible un pod Kubernetes, ou en construit un avec `.pod(name)`. Il n'existe pas
d'alias `kubernetes()` — `k8s()` est la seule orthographe.

`k8s(target?: string | Omit<KubernetesAdapterOptions, 'type'>): K8sExecutionContext`

**Paramètres :**
- `target` - Raccourci `[namespace/]pod[:container]`, un objet d'options, ou omis pour construire la cible de manière fluide via `.pod(name)`

**Retourne :** `K8sExecutionContext`

**Exemple :**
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

Crée un contexte d'exécution local.

`local(): ExecutionEngine`

**Retourne :** `ExecutionEngine` - Nouveau moteur avec un contexte local

**Exemple :**
```typescript
import { $ as engine } from '@xec-sh/core';

const localEngine = engine.local();
await localEngine`npm install`;
```

#### cd() {#cd}

Dérive un moteur avec un nouveau répertoire de travail. Résout `~` et les chemins
relatifs par rapport au répertoire actuel ; ne modifie pas `engine`.

`cd(path: string): ExecutionEngine`

**Paramètres :**
- `path` - Chemin du répertoire, absolu, relatif ou préfixé par `~`

**Retourne :** `ExecutionEngine` - Nouveau moteur avec le répertoire de travail résolu

**Exemple :**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine.cd('/project')`npm run build`;
```

#### env() {#env}

Définit des variables d'environnement.

`env(variables: Record<string, string>): ExecutionEngine`

**Paramètres :**
- `variables` - Objet contenant les variables d'environnement

**Retourne :** `ExecutionEngine` - Moteur avec les variables d'environnement

**Exemple :**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine
  .env({ NODE_ENV: 'production' })`npm start`;
```

#### timeout() {#timeout}

Définit le délai d'expiration de l'exécution.

`timeout(duration: number | string): ExecutionEngine`

**Paramètres :**
- `duration` - Millisecondes, ou une chaîne de durée telle que `'30s'`, `'5m'`

**Retourne :** `ExecutionEngine` - Moteur avec le délai d'expiration

**Exemple :**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine
  .timeout('60s')`long-running-task`;
```

#### parallel {#parallel}

Exécute plusieurs commandes avec un plafond de concurrence. Il s'agit d'une
**propriété**, et non d'une méthode appelable — `engine.parallel(...)` lève une
exception ; appelez plutôt l'une de ses méthodes.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
type ParallelOptions = Parameters<typeof engine.parallel.settled>[1];
const options = { maxConcurrent: 2 } satisfies ParallelOptions;
const results = await engine.parallel.settled(['npm test', 'npm run lint'], options);
console.log(results.succeeded.length, results.failed.length);
```

| Méthode | Résultat |
| --- | --- |
| `all(commands, options?)` | Résultats réussis, rejetant en cas de commande échouée |
| `settled(commands, options?)` | Résultats regroupés dans `succeeded` et `failed` |
| `race(commands)` | Première commande terminée |
| `map(items, fn, options?)` | Résultats regroupés issus des commandes transformées |
| `filter(items, fn, options?)` | Éléments dont la commande réussit |
| `some(commands, options?)` | Indique si au moins une commande réussit |
| `every(commands, options?)` | Indique si chaque commande réussit |

`ParallelOptions.maxConcurrent` plafonne le nombre d'exécutions simultanées
(non défini signifie illimité). `ParallelResult` classe les commandes dans
`succeeded` et `failed` selon le code de sortie — une commande marquée
`.nothrow()` qui se termine avec un code non nul atterrit dans `failed` avec un
`ExecutionResult`, sans être levée comme exception.

**Exemple :**
```typescript
import { $ as engine } from '@xec-sh/core';

const { succeeded, failed } = await engine.parallel.settled(
  ['npm test', 'npm run lint', 'npm run type-check'],
  { maxConcurrent: 2 }
);
```

Pour le cas courant consistant à exécuter un lot de commandes sur le moteur `$`
par défaut, l'export autonome `parallel()` est plus concis :

```typescript
import { $, parallel } from '@xec-sh/core';

const results = await parallel(['npm test', 'npm run lint'], { maxConcurrent: 2 });
```

### Recherche d'exécutables {#executable-lookup}

`await $.which(name)` retourne le premier chemin d'exécutable sur la cible
sélectionnée, ou `null` lorsque la recherche confirme son absence.
`await $.isCommandAvailable(name)` utilise la même observation et retourne un
booléen. Les deux propagent l'annulation, les délais d'expiration, les échecs
d'authentification et les transports indisponibles ; une cible indisponible ne
prouve pas que la commande est absente. Sous Windows en local, `where.exe` est
utilisé ; les cibles POSIX vérifient le résultat de `which` via leur shell. Le
nom est passé comme argument littéral dans les deux cas ; un transport distant
défaillant ne peut jamais être interprété comme un exécutable absent.

## API ProcessPromise {#processpromise-api}

La promesse chaînable et paresseuse retournée par `` $`cmd` `` et `.exec()`.
Rien ne s'exécute tant qu'elle n'est pas attendue (`await`), itérée, ou que l'un
des accesseurs `.start()`/`.spawned`/`.child`/`.pid` n'est pas lu.

### Propriétés {#properties}

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessProperties = Pick<ProcessPromise, 'stdin' | 'pid' | 'spawned' | 'child' | 'exitCode'>;
type ProcessHandle = Awaited<ProcessPromise['spawned']>;
```

`stdout`/`stderr` ne sont **pas** des propriétés ici — ce sont des méthodes de
configuration (`.stdout(stream)`, voir ci-dessous) qui définissent la destination
de la sortie. Pour lire les flux en direct d'une commande en cours d'exécution,
utilisez `.child.stdout` / `.child.stderr`, ou attendez d'abord `.spawned`.

### Charges utiles d'API exactes {#exact-api-payloads-1}

Utilisez la même [politique de charge utile par commande](#exact-api-payloads)
lorsque vous attendez une `ProcessPromise`. Son résultat résolu possède les
octets capturés ; la promesse paresseuse configure l'exécution et les destinations
des flux.

### Méthodes {#methods-1}

#### pipe() {#pipe}

Redirige la sortie de la commande ailleurs — vers une autre commande, un flux ou
une fonction.

`pipe(target: PipeTarget, ...args: unknown[]): ProcessPromise`

`PipeTarget` accepte un gabarit littéral, une chaîne de commande, un objet
`Command`, une autre `ProcessPromise`, un flux `Transform` ou `Writable`, une
fonction de traitement ligne par ligne `(line: string) => void`, ou une fonction
conditionnelle `(result: ExecutionResult) => Command | string | null`.

**Exemple :**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

await $`cat file.txt`.pipe($`grep pattern`);
await $`cat file.txt`.pipe(fs.createWriteStream('out.txt'));
```

#### nothrow() {#nothrow}

Ne lève pas d'exception sur un code de sortie non nul.

`nothrow(): ProcessPromise`

**Exemple :**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`test -f file.txt`.nothrow();
if (!result.ok) {
  console.log('File does not exist');
}
```

#### quiet() {#quiet}

Supprime la sortie.

`quiet(): ProcessPromise`

**Exemple :**
```typescript
import { $ } from '@xec-sh/core';

await $`npm install`.quiet();
```

#### timeout() {#timeout-1}

Fait échouer la commande après une certaine durée.

`timeout(duration: number | string, timeoutSignal?: string): ProcessPromise`

**Exemple :**
```typescript
import { $ } from '@xec-sh/core';

await $`slow-command`.timeout('5s');
```

#### signal() {#signal}

Attache un `AbortSignal`. Le déclenchement de l'annulation tue le processus ;
l'appel attendu rejette avec une `CommandError` (sortie par signal), et non une
`AbortError` générique.

`signal(signal: AbortSignal): ProcessPromise`

**Exemple :**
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

Définit le répertoire de travail pour cette exécution.

`cwd(path: string): ProcessPromise`

**Exemple :**
```typescript
import { $ } from '@xec-sh/core';

await $`npm build`.cwd('/project');
```

#### env() {#env-1}

Définit les variables d'environnement pour cette exécution.

`env(variables: Record<string, string>): ProcessPromise`

**Exemple :**
```typescript
import { $ } from '@xec-sh/core';

await $`npm start`.env({ PORT: '3000' });
```

#### start() {#start}

Démarre l'exécution sans attendre la fin. Utile lorsque vous avez besoin de
`.child`/`.spawned`/`.pid` avant que la commande ne se termine.

`start(): ProcessPromise`

**Exemple :**
```typescript
import { $ } from '@xec-sh/core';

const p = $`long-server-process`.start();
const handle = await p.spawned;
console.log('pid:', handle.pid);
```

#### cache() {#cache}

Met en cache le résultat de cette commande unique. Indexé par commande + cwd +
env + cible, afin que la même commande sur différents hôtes ou conteneurs
n'entre jamais en collision.

`cache(options?: { key?: string; ttl?: number; invalidateOn?: string[] }): ProcessPromise`

**Exemple :**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`curl https://api.example.com/data`.cache({ ttl: 5000 });
```

#### kill() {#kill}

Termine le processus ainsi que tout ce qu'il a lancé (l'ensemble de l'arbre de
processus, pas seulement l'enfant direct).

`kill(signal?: NodeJS.Signals): void`

#### stdin {#stdin}

Ce n'est pas une méthode — c'est une propriété de flux accessible en écriture.
Les écritures sont mises en tampon et transmises une fois le processus démarré,
il n'est donc pas nécessaire d'appeler `.start()` au préalable.

`readonly stdin: NodeJS.WritableStream`

**Exemple :**
```typescript
import { $ } from '@xec-sh/core';

const p = $`cat`;
p.stdin.write('Hello, World!\n');
p.stdin.end();
const result = await p;
```

#### lines() {#lines}

Obtient la sortie sous forme de tableau de lignes.

`lines(): Promise<string[]>`

**Exemple :**
```typescript
import { $ } from '@xec-sh/core';

const lines = await $`ls -la`.lines();
lines.forEach(line => console.log(line));
```

#### json() {#json}

Analyse la sortie nettoyée (trimmed) en tant que JSON.

`json<T = any>(): Promise<T>`

**Exemple :**
```typescript
import { $ } from '@xec-sh/core';

const data = await $`cat package.json`.json();
console.log(data.name, data.version);
```

#### text() {#text}

Obtient la sortie nettoyée (trimmed) sous forme de chaîne de caractères.

`text(): Promise<string>`

**Exemple :**
```typescript
import { $ } from '@xec-sh/core';

const content = await $`cat README.md`.text();
```

#### buffer() {#buffer}

Obtient la sortie sous forme de `Buffer`. Appelée ainsi — directement sur la
`ProcessPromise` non attendue — elle réencode la chaîne `stdout` déjà décodée,
ce qui n'est **pas** sûr pour les données binaires. Pour obtenir les octets
exacts écrits par une commande, appelez plutôt `.buffer()` sur l'`ExecutionResult`
attendu :

`buffer(): Promise<Buffer>`

**Exemple :**
```typescript
import { $ } from '@xec-sh/core';

const lossyBuffer = await $`cat image.png`.buffer();       // not binary-safe
const exactBuffer = (await $`cat image.png`).buffer();     // binary-safe
```

### Itération asynchrone {#async-iteration}

L'itération applique une contre-pression (backpressure) pendant que le
consommateur traite une ligne. La sortie capturée de la commande reste soumise à
`maxBuffer`. Une sortie normale avec code non nul est signalée après la
livraison de toutes les lignes de sortie, sauf si `.nothrow()` a été demandé.
Interrompre la boucle arrête la commande et attend sa terminaison ; l'impossibilité
de confirmer le nettoyage rejette toujours la promesse au lieu de signaler un
arrêt réussi. L'annulation locale est enregistrée avec `aborted: true` sur le
résultat et `CommandError` une fois la sortie du processus et le nettoyage des
flux confirmés. Cela reste distinct d'un échec ordinaire sous Windows, où l'arrêt
d'un arbre de processus peut produire le code de sortie 1 sans signal POSIX. Les
codes de sortie natifs et les signaux restent inchangés ; `ok` vaut `false`
pour une commande annulée, même si son gestionnaire d'arrêt se termine avec le
code zéro.

Une `ProcessPromise` est itérable de manière asynchrone, diffusant les lignes au
fur et à mesure de leur arrivée plutôt que d'attendre la fin de la commande —
l'outil adapté pour une commande de suivi en continu :

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Line:', line);
}
```

## Résultat d'exécution {#execution-result}

L'objet résultat auquel aboutit une `ProcessPromise` attendue (ou `execute()`).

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

## Gestion des erreurs {#error-handling}

### ExecutionError et CommandError {#executionerror-and-commanderror}

`ExecutionError` est la classe de base pour les erreurs d'exécution et
d'adaptateur. Elle porte un champ stable `kind: FailureKind` et un accesseur
`recoverable`, permettant de distinguer les branches selon la *cause* de l'échec
plutôt que selon le texte du message.

```typescript
import type { ExecutionError } from '@xec-sh/core';

type FailureDetails = Pick<ExecutionError, 'kind' | 'code' | 'details' | 'recoverable'>;
```

`CommandError` est l'erreur effectivement levée lorsqu'une commande se termine
avec un code de sortie non nul — elle étend `ExecutionError` et ajoute les
champs les plus utilisés par les appelants :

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
    console.log('Stderr:', error.stderr);
  }
}
```

Voir [Types](./types.md) pour la liste complète de `FailureKind` et les autres
classes d'erreur (`TimeoutError`, `MaxBufferExceededError`, `RetryError`,
`AdapterError`, `ConnectionError`, `DockerError`, `KubernetesError`).

## Fonctionnalités avancées {#advanced-features}

### Mise en pool des connexions {#connection-pooling}

Les connexions SSH sont mises en pool par adaptateur et réutilisées
automatiquement. Pour ajuster le pool, configurez directement l'adaptateur SSH :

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

### Traitement des flux {#stream-processing}

Traitez la sortie au fur et à mesure de son arrivée via l'itérateur asynchrone —
et non avec `.lines()`, qui attend la fin de la commande et retourne un tableau :

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Log:', line);
}
```

Pour un accès plus bas niveau aux flux en direct, utilisez `.child` une fois la
commande démarrée :

```typescript
import { $ } from '@xec-sh/core';

const p = $`tail -f /var/log/app.log`.start();
const handle = await p.spawned;
handle.stdout?.on('data', chunk => console.log('Log:', chunk.toString()));
```

### Signal d'annulation {#abort-signal}

Annulez les opérations de longue durée. La commande se termine suite au signal
résultant, le rejet est donc une `CommandError`, et non une simple `AbortError` :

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

## Caractéristiques de performance {#performance-characteristics}

La construction des commandes est paresseuse. Les moteurs dérivés partagent les instances d'adaptateur et les pools de connexions SSH. `maxBuffer` borne la sortie capturée, et `parallel` fournit une limite de concurrence. Mesurez le surcoût d'exécution avec le paquet compilé, le shell cible et le transport utilisés par votre application. La latence de connexion et la mémoire des processus enfants dépendent de cet environnement.

## Documentation connexe {#related-documentation}

- [Process Promise](./process-promise.md) - API détaillée de ProcessPromise
- [Types](./types.md) - Définitions de types TypeScript
- [Configuration](../configuration/overview.md) - Système de configuration
- [Commandes](../commands/overview.md) - Référence des commandes
- [Exemples](../scripting/basics/command-execution.md) - Exemples d'utilisation
