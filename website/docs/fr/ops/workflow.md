---
sidebar_position: 4
sidebar_label: "Workflow"
title: "Moteur de workflow DAG"
description: "Tâches asynchrones avec dépendances validées, transmission de données et annulation"
slug: "/fr/docs/ops/workflow"
locale: "fr"
canonicalId: "ops/workflow"
canonicalSha256: "af01201b244c79c0"
---

# Moteur de workflow {#workflow-engine}

`Workflow` exécute des tâches asynchrones, transmet leurs valeurs de retour aux tâches dépendantes et rapporte le résultat de chaque tâche. Il valide les noms en double, les dépendances inconnues, les cycles, les délais d'expiration et les politiques de nouvelle tentative avant d'invoquer toute tâche.

## Workflow de base {#basic-workflow}

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('release')
  .task('build', async ctx => {
    await ctx.exec`pnpm build`;
    return { artifact: 'dist/' };
  })
  .task('test', async ctx => {
    await ctx.exec('pnpm test');
  }, { dependsOn: ['build'] })
  .task('deliver', async ctx => {
    const { artifact } = ctx.taskOutput('build') as { artifact: string };
    await ctx.exec`rsync -az -- ${artifact} deploy@example.com:/srv/app/`;
  }, { dependsOn: ['test'] })
  .run({ env: { NODE_ENV: 'production' } });

console.log(result.success, result.tasks);
```

`ctx.exec` utilise le moteur d'exécution Core. Un modèle littéral échappe les valeurs substituées ; une chaîne est du code shell de confiance. Les deux sont asynchrones. Un code de sortie non nul fait échouer la tâche. En 0.12.0, remplacez les lectures synchrones telles que `ctx.exec(command).stdout` par `(await ctx.exec(command)).stdout`.

Pour inspecter un code de sortie non nul attendu, passez un `Command` Core normal avec `throwOnNonZeroExit: false` :

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('check')
  .task('revision', async ctx => {
    const answer = await ctx.exec({
      command: 'git', args: ['rev-parse', '--verify', 'HEAD'], shell: false,
      throwOnNonZeroExit: false,
    });
    return { initialized: answer.exitCode === 0 };
  }).run();
console.log(result.tasks);
```

Toutes les commandes lancées avec `ctx.exec` appartiennent à la tentative de la tâche. L'achèvement attend la fin de toutes ces commandes, y compris une commande dont la promesse n'aurait accidentellement pas été attendue (`await`). Un échec de commande inattendu invalide cette tentative ; utilisez une commande explicite sans levée d'exception lorsque l'échec est un résultat attendu.

## Transmission de données {#data-passing}

`ctx.taskOutput(name)` renvoie la valeur d'une tâche réussie sous forme d'`unknown`. Affinez son type selon le contrat partagé par ces tâches. `ctx.vars` correspond à l'état applicatif partagé de l'exécution ; `ctx.env` expose l'environnement et les surcharges déclarées. Cela ne remplace pas les déclarations de dépendances.

Une tâche en échec bloque ses descendants. Une branche indépendante peut tout de même se terminer. Une condition `when` fausse produit une tâche ignorée sans la traiter comme un échec.

## Exécution parallèle {#parallel-execution}

Les tâches prêtes ayant `parallel: true` s'exécutent de manière concurrente ; les autres tâches prêtes s'exécutent séquentiellement. Déclarer une dépendance empêche une tâche de démarrer avant que ses entrées ne soient stabilisées.

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('checks')
  .task('install', async ctx => { await ctx.exec`pnpm install --frozen-lockfile`; })
  .task('tests', async ctx => { await ctx.exec`pnpm test`; }, { dependsOn: ['install'], parallel: true })
  .task('types', async ctx => { await ctx.exec`pnpm typecheck`; }, { dependsOn: ['install'], parallel: true })
  .task('build', async ctx => { await ctx.exec`pnpm build`; }, { dependsOn: ['tests', 'types'] })
  .run();
console.log(result.summary);
```

## Exécution conditionnelle {#conditional-execution}

```typescript
import { Workflow } from '@xec-sh/ops';

await Workflow.create('preview')
  .task('inspect', async ctx => { await ctx.exec`git status --short`; }, {
    when: ctx => ctx.env['INSPECT'] === 'true',
  }).run({ env: { INSPECT: 'true' } });
```

## Gestion des erreurs {#error-handling}

### Gestionnaire d'échec global {#global-failure-handler}

Un gestionnaire `onFailure` configuré s'exécute une fois après que les tâches se sont stabilisées. Il dispose d'une nouvelle portée de nettoyage bornée, de sorte que l'annulation de l'exécution d'origine n'empêche pas le nettoyage demandé. Un échec de ce gestionnaire est enregistré sous `failureHandlerError` ; il ne remplace pas l'erreur d'origine de la tâche.

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('release')
  .task('build', async ctx => { await ctx.exec`pnpm build`; })
  .onFailure(async (ctx, error) => {
    ctx.log(`Build failed: ${error.message}`);
  }).run();
console.log(result.failureHandlerError);
```

### Continuer en cas d'erreur {#continue-on-error}

`continueOnError: true` permet aux tâches dépendantes de poursuivre après une tâche en échec. Son résultat reste `status: 'failed'` avec `continued: true` ; le récapitulatif comptabilise toujours l'échec. Une exécution peut réussir malgré ces échecs explicitement tolérés. L'annulation n'est jamais traitée comme un échec toléré.

### Nouvelle tentative {#retry}

`retry` représente le nombre maximal de tentatives, en incluant la première. Une nouvelle tentative ne démarre qu'après la fin du rappel précédent et de ses commandes. Ne l'activez que pour des opérations sûres à répéter.

```typescript
import { Workflow } from '@xec-sh/ops';

await Workflow.create('network-check')
  .task('probe', async ctx => {
    const response = await fetch('https://example.com/health', { signal: ctx.signal });
    await response.body?.cancel();
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  }, { timeout: 5000, retry: 3 })
  .run();
```

## Annulation {#cancellation}

Passez `signal` à `run`. Les commandes Core en héritent ainsi que du délai limite de la tentative. Les tâches de fonction doivent transmettre `ctx.signal` à leur propre travail asynchrone et terminer leur nettoyage avant de rendre la main. Un dépassement de délai ne fait pas disparaître du code JavaScript inachevé : l'exécuteur attend le rappel et ne démarre pas de nouvelle tentative tant qu'il est encore en cours d'exécution.
