---
sidebar_position: 3
sidebar_label: "Pipeline"
title: "Moteur de pipeline CI/CD"
description: "Exécution séquentielle et parallèle d'étapes avec la classe Pipeline"
slug: "/fr/docs/ops/pipeline"
locale: "fr"
canonicalId: "ops/pipeline"
canonicalSha256: "5a4ca4271de47010"
---

# Moteur de pipeline {#pipeline-engine}

Définissez des pipelines CI/CD multi-étapes avec un DAG de dépendances, des builds matriciels, une exécution conditionnelle et des tentatives de reprise.

## Pipeline de base {#basic-pipeline}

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

## Fonctionnalités {#features}

### Dépendances {#dependencies}
Les étapes ne s'exécutent qu'une fois leurs dépendances terminées :

```typescript
import { Pipeline } from '@xec-sh/ops';

await Pipeline.create('build')
  .step('a', { run: 'echo a' })
  .step('b', { run: 'echo b', dependsOn: ['a'] })
  .step('c', { run: 'echo c', dependsOn: ['a'] })  // b and c can run in parallel
  .step('d', { run: 'echo d', dependsOn: ['b', 'c'] }) // waits for both
  .run({}, { concurrency: 2 });
```

### Builds matriciels {#matrix-builds}
Exécutez la même étape pour chaque combinaison de paramètres. Les valeurs de la matrice deviennent des variables d'environnement. Sélectionnez explicitement l'environnement d'exécution ou la cible distante correspondante dans la commande lorsqu'une variante nécessite une version de Node ou un système d'exploitation différent.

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

### Environnement de commande {#command-environment}

Par défaut, les commandes reçoivent les variables déclarées sur le pipeline, l'exécution, la variante matricielle, l'étape et la commande, dans cet ordre. Utilisez le champ `env` d'une étape pour transmettre une valeur à une cible SSH. Les commandes locales héritent également de l'environnement du processus local. Les conditions et les étapes de fonction s'exécutent localement et peuvent lire les variables de l'hôte via `ctx.env`.

L'**API 0.13.0** ajoute `envMode: 'replace'` à un objet `Command` local. Seul le champ `env` de cette commande est transmis au processus enfant ; omettre `env` équivaut à une table vide. Les variables du pipeline/de l'exécution/de la matrice/de l'étape, les valeurs par défaut du moteur, les variables ambiantes et les ajouts au `PATH` issus de `preferLocal` sont exclus. Fournissez explicitement `PATH` lors de la résolution d'exécutables par nom. Un shell ou un outil lancé peut créer ses propres variables ; cette option contrôle l'entrée du processus, et non un bac à sable au niveau du système d'exploitation. Les adaptateurs distants rejettent le remplacement plutôt que de prétendre effacer l'environnement d'une session SSH, d'un conteneur ou d'un pod. Il s'agit d'une option de commande de la bibliothèque, pas d'un champ de tâche YAML. Le comportement de fusion par défaut reste inchangé.

### Exécution conditionnelle {#conditional-execution}
Ignorez des étapes en fonction de conditions à l'exécution :

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('deploy', {
    run: 'pnpm deploy',
    condition: (ctx) => ctx.branch === 'main',
  })
  .run({ branch: 'feature' }); // skipped
```

### Reprise sur échec {#retry}
Dans le code source actuel, Xec valide toutes les étapes avant de lancer l'exécution. Pour le nombre de tentatives, utilisez un entier strictement positif dans la plage des entiers sûrs de JavaScript. Exprimez le délai d'expiration de l'étape en millisecondes entières, avec une valeur strictement positive. Le délai entre deux tentatives peut être nul ou positif. Le paramètre `run.timeout` de la commande prime sur le délai d'expiration de l'étape et accepte les durées au format Core, par exemple `'1.5s'`. Une valeur de zéro désactive la limite de temps de la commande. Les deux délais sont plafonnés à 2 147 483 647 ms chacun.

Ne réessayez que les étapes dont les effets peuvent être répétés sans danger. Cette politique répète une étape en échec ; elle ne réconcilie pas un effet distant antérieur incertain :

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('e2e', {
    run: 'pnpm test:e2e',
    retry: { maxAttempts: 3, delay: 5000 },
  })
  .run();
```

### Continuer en cas d'erreur {#continue-on-error}
N'utilisez `continueOnError` que lorsqu'un échec est acceptable. Une étape dotée de cette option peut s'exécuter après une dépendance en échec. Si ses propres tentatives échouent, le pipeline enregistre `continued: true` avec l'erreur et considère l'étape comme réussie pour les vérifications de dépendances. L'annulation arrête tout de même l'exécution.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('lint', {
    run: 'pnpm lint',
    continueOnError: true,
  })
  .run();
```

### Étapes de fonction {#function-steps}
Utilisez des fonctions TypeScript plutôt que des commandes shell :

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

## Contexte {#context}

Le contexte du pipeline est disponible dans les conditions et les étapes de fonction :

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

## Exécution observable et annulable {#observable-cancellable-execution}

Les commandes utilisent le moteur asynchrone de Xec. Définissez explicitement `concurrency` pour exécuter des groupes d'étapes indépendants en parallèle ; sa valeur par défaut est un. Les variantes matricielles partagent le créneau de leur groupe et s'exécutent séquentiellement. L'ensemble du graphe est validé avant l'exécution : les noms dupliqués, les dépendances inconnues et les cycles constituent des erreurs.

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

Chaque étape conserve une fin de sortie UTF-8 bornée par flux ; `outputTruncated` indique si du contenu a été omis. Les observateurs de flux reçoivent tous les morceaux avec gestion de contre-pression. Une commande verbeuse n'échoue pas simplement parce que son journal conservé est plein. Persistez ou expurgez la sortie dans l'hôte selon sa propre politique.

**Dans la source actuelle**, une étape en échec propage le statut ignoré aux étapes dépendantes déclarées avant elle. La queue conservée ne contient que des caractères complets et peut être vide lorsque le dernier caractère dépasse la limite d'octets. Les deux flux de sortie peuvent notifier les observateurs simultanément. La fin de l'étape attend les deux flux et leurs rappels en cours, même si l'un des flux se ferme prématurément. La première erreur d'observateur rejette l'exécution.

L'observateur de fin d'étape reçoit un instantané. Le modifier n'a aucun effet sur la sortie enregistrée ni sur les vérifications de dépendances. Si une annulation est demandée via le contexte ou les options d'exécution pendant que Xec attend la fin du traitement de l'observateur `step-start`, la tentative en question ne démarre pas.

Les commandes sous forme de chaîne utilisent un shell. Un objet `Command` utilise par défaut l'exécution directe ; utilisez donc `{ command: process.execPath, args: ['script.mjs', userInput] }` lorsque des valeurs doivent rester des données. `execute` peut fournir le moteur Xec existant de l'hôte.

Lorsque l'hôte renvoie un résultat complet de Core, le code source actuel vérifie `ok`, `signal` et `aborted` en plus du code de sortie. L'étape conserve le signal de terminaison même si un flux de sortie se ferme prématurément. Si une commande signale une annulation, le pipeline ne relance pas l'étape et ne poursuit pas l'exécution comme si elle avait réussi. Le champ `signal` propre à l'objet `Command` s'applique avant le lancement, pendant l'exécution et tout au long des délais entre les tentatives. Une demande d'annulation via ce signal annule l'étape sans empêcher l'exécution des étapes indépendantes.

L'annulation interrompt l'admission de nouvelles étapes et attend les exécuteurs actifs. Les étapes de fonction doivent coopérer avec `ctx.signal` ; une fonction JavaScript ne peut pas être interrompue de force en toute sécurité à l'intérieur de son hôte. Pour les scripts rédigés par l'utilisateur, utilisez l'API de processus séparé ci-dessous. L'annulation distante envoie un signal au canal SSH ; elle ne peut pas garantir qu'une tâche distante passée en démon ou ayant ignoré les signaux s'est arrêtée. Vérifiez son état avant de réessayer des effets. Les tentatives de reprise exigent des étapes idempotentes. `cache` reste un champ réservé et ne met pas l'exécution en cache.

## Scripts TypeScript dans un processus séparé {#typescript-scripts-in-a-separate-process}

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

`prepareScript` compile TypeScript via le chargeur existant et fournit une commande à Xec, sans évaluer le code source chez l'appelant. Les scripts reçoivent `$`, `$target`, `params`, `args`, `argv`, `__filename` et `__dirname`. `$` s'adresse à l'hôte local. Avec `target: { type: 'ssh', host, username, hostKeyChecking: 'strict' }`, `$target` s'adresse à cet hôte SSH, tandis que l'orchestration du script et les opérations JavaScript sur le système de fichiers restent locales.

Le code source est placé dans un répertoire temporaire privé sous `cwd`, permettant la résolution normale des modules du projet. Les dépendances doivent déjà être installées. Appelez toujours `dispose()` après la fin de la commande, y compris en cas d'annulation ; un plantage de l'hôte peut laisser son répertoire temporaire en vue d'un nettoyage administratif. Les paramètres et les identifiants SSH transitent par stdin, et non par les arguments de commande. Aucun fichier d'identifiants n'est créé. Il s'agit d'une isolation par processus, **et non d'un bac à sable de sécurité** : le script dispose de l'autorité de l'utilisateur OS appelant. Le code rédigé par un agent ou non fiable exige un bac à sable externe et une frontière d'exécution autorisée séparément.
