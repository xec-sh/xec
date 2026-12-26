---
title: "Distribuzione di applicazioni Node.js"
description: "Distribuisci servizi Node.js con contratti espliciti di rilascio e accettazione"
slug: "/it/docs/recipes/deployment/node-app-deploy"
locale: "it"
canonicalId: "recipes/deployment/node-app-deploy"
canonicalSha256: "e0c36e193119b77b"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Distribuzione di applicazioni Node.js {#nodejs-application-deployment}

## Problema {#problem}

Un aggiornamento dei sorgenti, l'installazione delle dipendenze, lo switch del processo e un'applicazione sana sono stati diversi. La distribuzione deve preservare questa distinzione e fornire un percorso di ripristino noto.

## Soluzione {#solution}

Usa il `Deployer` condiviso per coordinare i target. L'applicazione è proprietaria dell'installazione del rilascio, del process manager, della compatibilità del database e del registro durevole del rilascio precedente. Xec coordina gli hook e segnala l'esito di ogni target; non deduce quel protocollo da `git pull` o dal nome di un processo.

## Esempio rapido {#quick-example}

Il target contiene già gli script di pacchetto verificati `deploy:release` e `verify:release`. Passa un identificativo di rilascio immutabile anziché `latest`.

```typescript
const version = args[0];
if (!version || !/^[a-f0-9]{40}$/.test(version)) throw new Error('Pass a full release commit');
const server = $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app');
await server`npm run deploy:release -- ${version}`;
await server`npm run verify:release -- ${version}`;
```

Questi due script di pacchetto devono effettivamente installare/attivare e verificare quel rilascio. Xec non fornisce comandi con questi nomi specifici dell'applicazione.

## Ricetta completa di distribuzione {#complete-deployment-recipe}

### Configurazione {#configuration}

```yaml
version: '1.0'
targets:
  hosts:
    staging:
      type: ssh
      host: staging.example.com
      user: deploy
      hostKeyChecking: strict
    production:
      type: ssh
      host: production.example.com
      user: deploy
      hostKeyChecking: strict
tasks:
  deploy:
    description: Deploy and verify a prepared release
    params:
      - name: commit
        required: true
    command: xec run scripts/deploy.ts ${params.commit}
```

Fornisci la chiave host attesa e le credenziali prima dell'esecuzione. Il punto di ingresso della distribuzione dell'applicazione deve serializzare gli aggiornamenti in conflitto sulla stessa installazione.

### Script di distribuzione {#deployment-script}

```typescript
// scripts/deploy.ts
import { ConfigurationManager, TargetResolver, createTargetEngine, Deployer } from '@xec-sh/ops';
const version = args[0] ?? process.env.RELEASE_COMMIT;
const environment = process.env.DEPLOY_TARGET ?? 'staging';
if (environment !== 'staging' && environment !== 'production') throw new Error('Select staging or production');
if (!version || !/^[a-f0-9]{40}$/.test(version)) throw new Error('Pass a full release commit');
const config = new ConfigurationManager();
await config.load();
const target = await new TargetResolver(config.getConfig()).resolve(`hosts.${environment}`);
const server = (await createTargetEngine(target)).cd('/srv/app');
const result = await Deployer.create({
  name: 'node-service',
  targets: [target.id],
  strategy: 'rolling',
  maxConcurrent: 1,
  abortOnFirstFailure: true,
  timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await server`npm run deploy:prepare -- ${ctx.version}`.signal(ctx.signal); },
    deploy: async ctx => { await server`npm run deploy:activate -- ${ctx.version}`.signal(ctx.signal); },
    verify: async ctx => (await server`npm run verify:release -- ${ctx.version}`.signal(ctx.signal).nothrow()).ok,
    rollback: async ctx => { await server`npm run deploy:restore-reviewed`.signal(ctx.signal); }
  }
}).deploy(version);
console.log(result);
if (!result.success) throw new Error('Deployment failed; inspect target and rollback results');
```

`deploy:prepare` verifica l'archivio, la compatibilità e il rilascio di ripristino disponibile senza cambiare processo. `deploy:activate` commuta l'installazione. `verify:release` controlla sia l'identità sia il comportamento. `deploy:restore-reviewed` ripristina lo stato precedentemente accettato in modo durevole e lo verifica; deve essere sicuro quando la preparazione è fallita prima dell'attivazione. Definisci questi script nel progetto target. Il risultato in memoria di `Deployer` non è un registro durevole dei rilasci.

### Controlli pre-distribuzione {#pre-deployment-checks}

Prima della prima mutazione, verifica l'identità del target, lo spazio su disco disponibile, il digest esatto dell'artefatto, la compatibilità dello schema e l'artefatto di ripristino. Esegui i controlli dichiarati dal progetto:

```typescript
const server = $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app');
await server`node --version`;
await server`npm run deploy:preflight`;
```

Non reinstallare le dipendenze di produzione nella directory attiva come verifica preliminare.

### Validazione post-distribuzione {#post-deployment-validation}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const expected = args[0];
if (!expected) throw new Error('Pass the expected release identity');
await HealthChecker.create().http('https://staging.example.com/health', { status: 200, timeout: 3000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 1000 });
await $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app')
  `npm run verify:release -- ${expected}`;
```

Un codice HTTP 200 da solo non può distinguere il nuovo rilascio dal vecchio processo che sta ancora servendo il traffico.

## Distribuzione senza interruzioni {#zero-downtime-deployment}

La disponibilità dipende dal contratto di readiness dell'applicazione, dalla capacità di riserva, dal draining delle connessioni e dalle transizioni di stato compatibili. Una strategia rolling controlla solo l'ordine dei target; non può trasformare un singolo processo o una migrazione incompatibile in un aggiornamento senza interruzioni. Testa la transizione effettiva e il ripristino prima di offrire tale garanzia.

## Distribuzione basata su Docker {#docker-based-deployment}

Usa la [ricetta di distribuzione Docker](docker-deploy.md) per un'immagine immutabile e un progetto Compose esplicito. Evita di compilare su ogni host di produzione o di rietichettare un'immagine sconosciuta come rilascio precedente.

## Esempi d'uso {#usage-examples}

```bash
xec run scripts/deploy.ts 0123456789abcdef0123456789abcdef01234567
```

L'identificativo di esempio deve essere sostituito con un rilascio reale e preparato disponibile sul target.

## Best practice {#best-practices}

Mantieni separati preparazione, attivazione e accettazione. Conserva l'artefatto precedente e la politica di ripristino dei dati. Usa un lock per installazione, operazioni delimitate e controlli espliciti sull'identità dell'applicazione. Non ritentare una mutazione parzialmente completata finché il suo esito non è noto.

## Pattern comuni {#common-patterns}

### Configurazione specifica per ambiente {#environment-specific-configuration}

Risolvi la configurazione dichiarata anziché interpretare il nome dell'ambiente come un hostname:

```typescript
import { ConfigurationManager, TargetResolver, createTargetEngine } from '@xec-sh/ops';
const environment = args[0];
if (environment !== 'staging' && environment !== 'production') throw new Error('Select staging or production');
const config = new ConfigurationManager();
await config.load();
const target = await new TargetResolver(config.getConfig()).resolve(`hosts.${environment}`);
const engine = await createTargetEngine(target);
await engine`hostname`;
```

Un target di produzione mancante fallisce; non seleziona mai silenziosamente la macchina locale.

### Distribuzione parallela {#parallel-deployment}

Per installazioni indipendenti, configura `Deployer` con `strategy: 'rolling'` e un limite `maxConcurrent` verificato. Gli hook devono risolvere `ctx.target` verso il motore di quell'installazione. Evita un secondo `Promise.all` illimitato attorno a una distribuzione già gestita.

### Distribuzione sequenziale con validazione {#sequential-deployment-with-validation}

Usa `maxConcurrent: 1` e `abortOnFirstFailure: true`. Il target successivo inizia solo dopo il completamento degli hook e della verifica del target precedente; un target fallito e i target saltati rimangono visibili nel risultato.

## Risoluzione dei problemi {#troubleshooting}

### La distribuzione fallisce {#deployment-fails}

Ispeziona il risultato e il target indicato prima di riprovare:

```typescript
await $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app')`npm run deploy:status`;
```

Il comando `deploy:status` dell'applicazione dovrebbe identificare il rilascio selezionato e qualsiasi transizione incompleta.

### Procedura di rollback {#rollback-procedure}

Usa il rilascio di ripristino registrato e il suo artefatto verificato, non una revisione Git indovinata. L'hook di rollback ha un proprio ambito di ripristino delimitato e il suo eventuale fallimento viene segnalato separatamente. Ripristinare il codice non annulla le modifiche al database; le migrazioni di dati incompatibili richiedono un proprio piano di ripristino.

## Argomenti correlati {#related-topics}

- [Distribuzione Docker](docker-deploy.md)
- [Controlli di integrità](../maintenance/health-checks.md)
- [Backup e ripristino](../maintenance/backup-restore.md)
- [API di distribuzione](../../ops/deploy.md)
