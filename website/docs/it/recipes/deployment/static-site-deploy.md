---
title: "Deployment di siti statici"
description: "Pubblicare un sito statico preparato e verificarne l'effettiva origine di erogazione"
slug: "/it/docs/recipes/deployment/static-site-deploy"
locale: "it"
canonicalId: "recipes/deployment/static-site-deploy"
canonicalSha256: "cec61910572a5768"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Deployment di siti statici {#static-site-deployment}

## Problema {#problem}

Pubblicare un artefatto statico noto senza perdere il rilascio precedente né confondere il successo del caricamento con l'effettiva erogazione del nuovo contenuto.

## Soluzione {#solution}

Compila una sola volta, conserva l'output e l'identità del rilascio, quindi usa il percorso di deployment del provider di hosting. Xec orchestra quel percorso e ne verifica il risultato. L'invalidazione della cache e l'attivazione dell'origine sono operazioni separate.

## Esempio rapido {#quick-example}

Questo prepara una build su un prefisso S3 immutabile. Deliberatamente non elimina il sito corrente né ne cambia l'origine:

```typescript
const bucket = process.env.SITE_BUCKET;
const commit = args[0];
if (!bucket || !/^[a-z0-9][a-z0-9.-]+$/.test(bucket)) throw new Error('Select SITE_BUCKET');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Pass the prepared source commit');
await $`npm run verify:site-artifact -- ${commit}`;
const destination = `s3://${bucket}/releases/${commit}/`;
await $`aws s3 cp dist/ ${destination} --recursive`;
console.log(`Staged ${destination}; origin activation and acceptance are still required`);
```

`verify:site-artifact` è il controllo del progetto che accerta che `dist/` appartenga a quel commit. Configura le credenziali AWS al di fuori dello script.

## Ricette complete di deployment {#complete-deployment-recipes}

### Configurazione {#configuration}

```yaml
version: '1.0'
tasks:
  site:build:
    command: npm run build
  site:stage:
    params:
      - name: commit
        required: true
    command: xec run scripts/stage-site.ts ${params.commit}
  site:deploy:
    params:
      - name: commit
        required: true
    command: xec run scripts/deploy-site.ts ${params.commit}
```

Mantieni compilazione e caricamento distinti in modo che i tentativi di ripetizione non ricompilino silenziosamente un artefatto diverso.

### Script di deployment multipiattaforma {#multi-platform-deployment-script}

Usa un unico punto di ingresso del provider sottoposto a revisione invece di inventare un'implementazione universale per il cambio di origine. Questi script di progetto implementano i contratti di deployment e ripristino dell'host specificato:

```typescript
// scripts/deploy-site.ts
import { Deployer } from '@xec-sh/ops';
const provider = process.env.SITE_PROVIDER;
const commit = args[0];
if (provider !== 's3' && provider !== 'nginx') throw new Error('Select s3 or nginx');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Pass a full commit');
const result = await Deployer.create({
  name: 'static-site', targets: [provider], strategy: 'all-at-once', timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await ctx.exec`npm run site:prepare -- ${ctx.target} ${ctx.version}`; },
    deploy: async ctx => { await ctx.exec`npm run site:activate -- ${ctx.target} ${ctx.version}`; },
    verify: async ctx => (await ctx.exec`npm run site:verify -- ${ctx.target} ${ctx.version}`).ok,
    rollback: async ctx => { await ctx.exec`npm run site:restore-reviewed -- ${ctx.target}`; }
  }
}).deploy(commit);
console.log(result);
if (!result.success) throw new Error('Site activation or acceptance failed');
```

Per S3, il progetto controlla il prefisso del bucket e l'origine CDN. Per Nginx, controlla la directory immutabile e il selettore di erogazione. `site:verify` deve recuperare l'origine pubblica e confrontare il marcatore di rilascio atteso. Conserva il selettore e l'artefatto precedenti; il rollback del codice non ripristina i dati esterni.

### Deployment CDN con ottimizzazione {#cdn-deployment-with-optimization}

Dopo che il cambio di origine è riuscito, invalida solo i percorsi richiesti dalla politica di cache scelta e attendi tale invalidazione:

```typescript
const distribution = process.env.CLOUDFRONT_DISTRIBUTION;
if (!distribution) throw new Error('CLOUDFRONT_DISTRIBUTION is required');
const id = (await $`aws cloudfront create-invalidation --distribution-id ${distribution} --paths ${'/*'} --query Invalidation.Id --output text`.text()).trim();
if (!id || id === 'None') throw new Error('CloudFront did not return an invalidation ID');
await $`aws cloudfront wait invalidation-completed --distribution-id ${distribution} --id ${id}`.timeout(660_000);
```

L'[AWS invalidation waiter](https://docs.aws.amazon.com/cli/latest/reference/cloudfront/wait/invalidation-completed.html) conferma il completamento dell'invalidazione, non la correttezza dell'applicazione. Recupera e verifica il rilascio pubblico successivamente.

## Gestione dei certificati SSL {#ssl-certificate-management}

Usa il ciclo di vita dei certificati del provider di hosting oppure la [ricetta per il rinnovo dei certificati](../maintenance/certificate-renewal.md) per un host gestito esplicitamente. Non generare una configurazione Nginx che disabiliti silenziosamente la validazione dei certificati o sostituisca il listener di un altro sito.

## Ottimizzazione delle prestazioni {#performance-optimization}

Lascia che il bundler del sito gestisca la compressione, gli hash dei contenuti e le source map. Carica gli asset immutabili con la relativa politica di cache sottoposta a revisione e mantieni rivalidabili l'HTML e i metadati del rilascio. Non rinominare né comprimere con gzip i file dopo aver generato i riferimenti, a meno che lo strumento di build non aggiorni anche quei riferimenti.

## Esempi d'uso {#usage-examples}

```bash
xec run scripts/stage-site.ts 0123456789abcdef0123456789abcdef01234567
SITE_PROVIDER=s3 xec run scripts/deploy-site.ts 0123456789abcdef0123456789abcdef01234567
```

Usa un commit preparato reale e implementa gli hook del provider indicati prima dell'attivazione.

## Migliori pratiche {#best-practices}

Controlla i percorsi relativi degli asset, i reindirizzamenti, gli anchor dei frammenti e l'URL di base di produzione. Conserva un artefatto precedentemente accettato. Verifica sia l'HTML sia gli asset rappresentativi attraverso l'origine pubblica reale, inclusi gli header di cache.

## Risoluzione dei problemi {#troubleshooting}

### Problemi di cache {#cache-issues}

```typescript
const origin = process.env.SITE_URL;
if (!origin || new URL(origin).protocol !== 'https:') throw new Error('Select an HTTPS SITE_URL');
const response = await fetch(origin, { signal: AbortSignal.timeout(5000) });
console.log({ status: response.status, cacheControl: response.headers.get('cache-control'), age: response.headers.get('age') });
if (!response.ok) throw new Error('Published site is not reachable');
```

Ispeziona la selezione dell'origine prima di invalidare nuovamente le cache.

### Errori CORS {#cors-errors}

Configura solo le origini, i metodi e gli header necessari all'applicazione. CORS è una politica del browser; non autentica l'accesso a un bucket privato né sostituisce un controllo di autorizzazione sui file.

## Argomenti correlati {#related-topics}

- [Deployment Docker](docker-deploy.md)
- [GitHub Actions](../integration/github-actions.md)
- [Rinnovo dei certificati](../maintenance/certificate-renewal.md)
