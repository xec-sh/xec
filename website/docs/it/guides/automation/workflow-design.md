---
title: "Progettare un workflow di progetto"
description: "Scegli un task o un comando, verifica un sito generato con Ops e riutilizza il grafo di build del workspace."
slug: "/it/docs/guides/automation/workflow-design"
locale: "it"
canonicalId: "guides/automation/workflow-design"
canonicalSha256: "3848dddc093ddd44"
source_files:
  - packages/ops/src/site.ts
  - .xec/commands/docs.ts
  - .xec/tests/first-automation.test.js
---

# Progettare un workflow di progetto {#design-a-project-workflow}

Parti dal risultato di cui uno sviluppatore ha bisogno. Per il
[controllo del catalogo](./first-automation.md), un solo test e un solo task sono sufficienti.
Quando uno store cresce fino a diventare un workspace, mantieni `xec run check` come punto
di ingresso e lascia che siano gli strumenti del workspace a decidere quali pacchetti testare.

## Scegliere un punto di ingresso {#choose-an-entry-point}

| Ciò di cui il progetto ha bisogno | Dove appartiene |
| --- | --- |
| Un comando con nome dotato di scadenza | Un task in [`.xec/config.yaml`](../../configuration/overview.md) |
| Un processo figlio all'interno di un'applicazione o di un test esistente | [`@xec-sh/core`](../../core/execution-engine/overview.md) |
| Codice TypeScript che calcola l'azione successiva a partire da un risultato | Uno script eseguito con [`xec run`](../../commands/built-in/run.md) |
| Opzioni e guida specifiche del progetto | Un [comando personalizzato](../../commands/custom/creating-commands.md) in `.xec/commands/` |
| Diverse operazioni con dipendenze esplicite | Una [pipeline](../../ops/pipeline.md) o un [workflow](../../ops/workflow.md) |
| Input da terminale e indicatori di avanzamento | [`@xec-sh/kit`](../../kit/index.md) |
| Pubblicazione e ripristino dei pacchetti | Il [workflow di rilascio](../../ops/release.md) |

Scegli un unico punto di ingresso per ciascun lavoro. Se un task può richiamare direttamente lo strumento,
uno script che si limita a inoltrare gli argomenti aggiunge solo un altro punto da mantenere.

## Assegnare a un'operazione esistente un comando di progetto {#give-an-existing-operation-a-project-command}

Supponiamo che lo store pubblichi una guida prodotto. Gli editor visualizzano in anteprima una build locale,
mentre la CI verifica una directory di output diversa. Il progetto fornisce il proprio dominio,
i file richiesti e le sezioni documentate. Il [verificatore di siti Ops](../../ops/index.md#modules) condiviso
sa già come analizzare l'HTML e seguire i link locali.

Con il [registro del progetto](../../introduction/installation.md#project-installation)
configurato, aggiungi `@xec-sh/ops@0.13.10` come dipendenza di sviluppo esatta.
Mantieni `@xec-sh/cli` sulla stessa versione. Dichiara `commander` per l'importazione dei tipi
se esegui il type-check dei comandi di progetto. Salva questo file come
`.xec/commands/check-site.ts`.

```typescript
import type { Command } from 'commander';
import { verifyStaticSite } from '@xec-sh/ops/site';

export function command(program: Command) {
  program
    .command('check-site')
    .description('Verify links and sections in the published guide')
    .requiredOption('--output <directory>', 'Directory containing the generated HTML')
    .allowExcessArguments(false)
    .action(({ output }: { output: string }) => {
      const { routes, anchors, links } = verifyStaticSite({
        output,
        origin: 'https://shop.example',
        baseline: [{ route: '/', anchors: ['prices'] }],
        requiredFiles: ['/guide.css'],
      });
      console.log(JSON.stringify({ pages: routes.length, anchors, links }));
    });
}
```

Per una piccola prova, crea un file `preview/guide.css` vuoto e salva questo file come
`preview/index.html`.

```html
<!doctype html>
<link rel="stylesheet" href="/guide.css">
<h1 id="prices">Prices</h1>
<a href="#prices">Price guide</a>
```

```bash
pnpm exec xec check-site --help
pnpm exec xec check-site --output preview
```

Attendi `{"pages":1,"anchors":1,"links":2}`. Cambia solo il link in
`#missing`. Il comando deve fallire e identificare quel riferimento. Ripristina il
link, quindi punta `--output` alla build reale. La baseline conta le sezioni
preservate. Il controllo dei link copre ogni pagina renderizzata, incluse le nuove pagine.
Gli URL assoluti su un'origine diversa vengono saltati. Mantieni l'origine e le
rotte richieste all'interno del comando, così la stessa politica si applica anche in CI.

La registrazione di un comando non dovrebbe avere effetti oltre la dichiarazione della sua interfaccia.
Leggi gli input ed esegui i controlli all'interno dell'azione. In questo modo `--help` funziona su
un checkout pulito. Se un job richiede diversi controlli fissi, richiama il comando da
un unico [task](./ci-cd-pipelines.md#simple-build-pipeline) con
`command: xec check-site --output build` dopo il passaggio di build.

## Separare l'esecuzione dalla destinazione {#separate-execution-from-destination}

La CLI esegue localmente uno script TypeScript. Il target seleziona dove viene eseguito un comando
Xec. Una lettura di file locale utilizza comunque il filesystem dell'host della CLI.

| Destinazione | Da verificare prima dell'esecuzione |
| --- | --- |
| Locale | Directory di lavoro, permessi ed eseguibili disponibili |
| SSH | Identità dell'host, credenziali e percorso degli input remoti |
| Docker | Accesso al daemon, contenuto dell'immagine e file montati |
| Kubernetes | Contesto, namespace, pod, container e permessi |

Ad esempio, un test in un container richiede una copia o un mount dello stesso
catalogo utilizzato dal controllo locale. Confronta la revisione dell'input prima di
indagare su risultati di test differenti.

## Mantenere il grafo di build al suo posto {#keep-the-build-graph-where-it-belongs}

Supponiamo che lo store utilizzi già Turbo. Il suo `turbo.json` definisce `build`
e `test`, specificando anche quali test richiedono dipendenze compilate. Sostituisci
il task per singolo progetto in `.xec/config.yaml` con questo task di workspace.

```yaml
version: '1.0'
tasks:
  check:
    description: Build and test the workspace
    command: pnpm exec turbo run build test
```

Installa prima dal lockfile. Gli sviluppatori e la CI eseguono poi
`pnpm exec xec run check`. Turbo pianifica il lavoro dei pacchetti e riutilizza
gli output in base agli input dichiarati. Mantieni gli script di pacchetto come
`test` focalizzati sul singolo pacchetto. Richiamare il controllo di root dal
test di un pacchetto riavvierebbe nuovamente il grafo.

## Matrici e cache hanno compiti diversi {#matrices-and-caches-have-different-jobs}

Una matrice nomina le combinazioni da testare. Una riga etichettata `node: 24` richiede
un runner o un'immagine che fornisca effettivamente Node 24. Fai in modo che la CI selezioni ciascun
runtime e registri `node --version` insieme al risultato.

Una cache di build ripristina gli artefatti. Includi gli input che modificano l'output,
come la versione del compilatore. Un risultato di processo memorizzato nella cache da solo non può ripristinare
una directory `dist/` mancante.

## Progettare il fallimento prima del deploy {#design-failure-before-deployment}

1. Fai fallire un test e verifica che il deploy non venga mai avviato.
2. Imposta un limite al lavoro concorrente. Attendi che i job avviati terminino o si fermino
   prima di pulire la loro directory condivisa.
3. Se un comando remoto va in timeout, ispeziona la destinazione. L'operazione
   potrebbe essersi completata dopo la chiusura della connessione.
4. Verifica che l'artefatto distribuito corrisponda alla revisione esaminata prima di riprovare
   o eseguire un rollback. Se non riesci a determinare quale revisione sia attiva,
   fermati e segnala l'esito incerto.
