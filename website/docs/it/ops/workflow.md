---
sidebar_position: 4
sidebar_label: "Workflow"
title: "Motore di workflow DAG"
description: "Task asincroni con dipendenze validate, passaggio di dati e cancellazione"
slug: "/it/docs/ops/workflow"
locale: "it"
canonicalId: "ops/workflow"
canonicalSha256: "af01201b244c79c0"
---

# Motore di workflow {#workflow-engine}

`Workflow` esegue task asincroni, passa i loro valori di ritorno ai dipendenti e segnala l'esito di ciascun task. Valida nomi duplicati, dipendenze sconosciute, cicli, timeout e policy di retry prima di invocare qualsiasi task.

## Workflow di base {#basic-workflow}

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

`ctx.exec` utilizza il motore di esecuzione core. Un template applica l'escaping ai valori sostituiti; una stringa è sorgente shell attendibile. Entrambi sono asincroni. Un'uscita diversa da zero fa fallire il task. Nella 0.12.0, sostituisci le letture sincrone come `ctx.exec(command).stdout` con `(await ctx.exec(command)).stdout`.

Per ispezionare un'uscita diversa da zero attesa, passa un normale `Command` core con `throwOnNonZeroExit: false`:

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

Tutti i comandi avviati con `ctx.exec` appartengono al tentativo del task. Il completamento attende tutti questi comandi, incluso un comando la cui promise non sia stata attesa per errore. Un fallimento imprevisto di un comando invalida quel tentativo; usa un comando esplicito che non lancia eccezioni quando il fallimento è un risultato atteso.

## Passaggio dei dati {#data-passing}

`ctx.taskOutput(name)` restituisce il valore di un task riuscito come `unknown`. Restringine il tipo in base al contratto condiviso da quei task. `ctx.vars` è lo stato applicativo condiviso dell'esecuzione; `ctx.env` espone l'ambiente e le sovrascritture dichiarate. Questi meccanismi non sostituiscono le dichiarazioni di dipendenza.

Un task fallito blocca i suoi discendenti. Un ramo indipendente può comunque concludersi. Una condizione `when` falsa produce un task saltato senza trattarlo come un fallimento.

## Esecuzione parallela {#parallel-execution}

I task pronti con `parallel: true` vengono eseguiti in modo concorrente; gli altri task pronti vengono eseguiti in sequenza. Dichiarare una dipendenza impedisce a un task di avviarsi prima che i suoi input si siano stabilizzati.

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

## Esecuzione condizionale {#conditional-execution}

```typescript
import { Workflow } from '@xec-sh/ops';

await Workflow.create('preview')
  .task('inspect', async ctx => { await ctx.exec`git status --short`; }, {
    when: ctx => ctx.env['INSPECT'] === 'true',
  }).run({ env: { INSPECT: 'true' } });
```

## Gestione degli errori {#error-handling}

### Gestore di fallimento globale {#global-failure-handler}

Un gestore `onFailure` configurato viene eseguito una volta dopo che i task si sono conclusi. Dispone di un nuovo ambito di pulizia limitato, quindi la cancellazione dell'esecuzione originale non impedisce la pulizia richiesta. Un errore di questo gestore viene registrato come `failureHandlerError`; non sostituisce l'errore originale del task.

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('release')
  .task('build', async ctx => { await ctx.exec`pnpm build`; })
  .onFailure(async (ctx, error) => {
    ctx.log(`Build failed: ${error.message}`);
  }).run();
console.log(result.failureHandlerError);
```

### Continua in caso di errore {#continue-on-error}

`continueOnError: true` consente ai task dipendenti di procedere dopo un task fallito. Il risultato di quest'ultimo rimane `status: 'failed'` con `continued: true`; il riepilogo continua a conteggiare il fallimento. Un'esecuzione può riuscire con questi fallimenti esplicitamente tollerati. La cancellazione non viene mai trattata come un fallimento tollerato.

### Retry {#retry}

`retry` è il numero massimo di tentativi, incluso il primo. Un nuovo tentativo inizia solo dopo che la callback precedente e i suoi comandi sono terminati. Impostalo solo per operazioni che possono essere ripetute in sicurezza.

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

## Cancellazione {#cancellation}

Passa `signal` a `run`. I comandi core lo ereditano insieme alla scadenza del tentativo. I task funzione devono passare `ctx.signal` al proprio lavoro asincrono e completare la propria pulizia prima di terminare. Un timeout non fa scomparire il codice JavaScript incompiuto: il runner attende la callback e non avvia un retry mentre è ancora in esecuzione.
