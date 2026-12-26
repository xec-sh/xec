---
title: "Integrazione con GitHub Actions"
description: "Inizializzare un progetto Xec bloccato su un runner GitHub e richiamare lo stesso task di verifica usato localmente."
slug: "/it/docs/recipes/integration/github-actions"
locale: "it"
canonicalId: "recipes/integration/github-actions"
canonicalSha256: "e07200996bef6dec"
source_files:
  - .github/actions/setup-pnpm/action.yml
  - .github/actions/setup-pnpm/setup.mjs
  - .github/workflows/test.yml
  - .xec/commands/verify.ts
  - apps/xec/src/commands/run.ts
---

# Integrazione con GitHub Actions {#github-actions-integration}

## Problema {#problem}

Un test aggiunto al comando locale di uno sviluppatore può scomparire dalla CI se un
workflow mantiene un secondo elenco di controlli. Offri al job un unico punto di ingresso
di progetto e mantieni la configurazione del runner in GitHub Actions.

## Soluzione {#solution}

Usa un file `.xec/config.yaml` committato per i controlli e una dipendenza di sviluppo
bloccata su `@xec-sh/cli`. Una pull request può così eseguire lo stesso codice
con accesso al repository in sola lettura e senza credenziali di pubblicazione.

## Esempio rapido {#quick-example}

Inizia con il [task `ci`](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline).
Dopo il checkout e un'installazione frozen, invocalo in un unico step.

```yaml
- name: Verify the checkout
  run: pnpm exec xec run ci
```

`ci` è il nome del task del progetto. In un repository con un comando di verifica
tipizzato, usa invece la sua interfaccia dichiarata. Ad esempio, il repository Xec
usa `pnpm exec xec verify --ci` per i propri controlli di automazione.

## Ricette complete per GitHub Actions {#complete-github-actions-recipes}

### Configurazione dell'action Xec {#xec-action-setup}

La [action setup-pnpm](https://github.com/xec-sh/xec/tree/main/.github/actions/setup-pnpm)
viene eseguita con i moduli integrati di Node prima che Xec venga installato. Legge la versione esatta
di `packageManager` dal `package.json` del progetto estratto e richiede una voce corrispondente
nel primo documento di `pnpm-lock.yaml`. Piattaforma e architettura del runner selezionano l'archivio `@pnpm/exe.*`. L'action
lo scarica in modo anonimo da `https://registry.omnitron.dev/`, verifica lo SHA-512 prima dell'estrazione
e controlla la versione dell'eseguibile.

Esegui prima `actions/setup-node`. Ometti le credenziali del registro ed esegui l'installazione frozen
nello step **successivo**, in modo che veda il nuovo `PATH` e la configurazione npm isolata. Per le dipendenze
native su Linux, imposta `node-gyp: 'true'` sotto `with` per usare lo shim e gli header forniti con il runtime
Node selezionato. Altre piattaforme ignorano questa opzione.

L'esempio usa l'action da un commit Xec sottoposto a revisione. Puoi riutilizzarla
senza copiare alcuno script nel tuo repository. In Xec stesso i workflow
usano `./.github/actions/setup-pnpm` per testare la revisione estratta.
Configura l'[accesso al registro](../../introduction/installation.md#project-installation)
e committa il lockfile prima di abilitare il workflow.

### Workflow CI/CD completo {#complete-cicd-workflow}

Salva come `.github/workflows/ci.yml` nel progetto contenente il task `ci`.
Questo job copre la validazione. Mantieni il deployment in un job protetto che consumi
un artefatto accettato proveniente dal commit sottoposto a revisione.

```yaml
name: Verify project
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

permissions:
  contents: read

jobs:
  verify:
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    strategy:
      fail-fast: false
      matrix:
        node: ['22.23.4', '24.13.0']
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          persist-credentials: false
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce
        with:
          node-version: ${{ matrix.node }}
          package-manager-cache: false
      - uses: xec-sh/xec/.github/actions/setup-pnpm@e35983cf7c5ac9a5758e99f61207b5c2121bbdf6
      - name: Install dependencies
        run: pnpm install --frozen-lockfile
      - name: Verify the checkout
        run: pnpm exec xec run ci
```

L'esempio fissa le revisioni delle action. Rivedi tali riferimenti fissati e la matrice
Node insieme alle modifiche ai runtime supportati dal progetto.

### Script Xec per CI/CD {#xec-scripts-for-cicd}

Quando un task richiede opzioni tipizzate o output strutturato, registra un comando in
`.xec/commands/`. Lascia che il comando gestisca la validazione degli argomenti, l'ordine degli step,
le scadenze e la propagazione dei fallimenti. Ispeziona l'help generato prima di usarlo in un job.
Un comando di automazione può segnalare un piano senza eseguirlo se il progetto
implementa tale opzione.

### Test su matrice {#matrix-testing}

Ogni job della matrice installa il grafo bloccato sul proprio runtime. Con
`fail-fast: false`, un fallimento su una versione di Node meno recente consente comunque al job sulla versione più recente di completare.
Includi il runtime e la piattaforma nei nomi degli artefatti. Mantieni un unico produttore designato
per il batch di rilascio in modo che esecuzioni separate non possano pubblicare byte concorrenti.

### Workflow riutilizzabili {#reusable-workflows}

Condividi la configurazione del runner tramite `workflow_call` quando più progetti usano
lo stesso contratto. Mantieni fisso il comando e passa input vincolati come
le versioni di runtime supportate. Evita di accettare testo shell arbitrario o di
inoltrare ogni segreto dal chiamante.

## Esempi d'uso {#usage-examples}

Con il `pnpm` fissato già disponibile, riproduci il job della matrice fallito
da un checkout pulito sulla stessa versione di Node.

```bash
pnpm install --frozen-lockfile
pnpm exec xec run ci --dry-run
pnpm exec xec run ci
```

L'anteprima aiuta a ispezionare la sequenza. Solo l'invocazione finale esegue i
controlli. Per questo esempio, `pnpm exec xec run ci:unit` isola i test.

## Migliori pratiche {#best-practices}

Mantieni la pubblicazione privilegiata separata dalle pull request. Se la pubblicazione
richiede un `push` riuscito su `main`, verifica il workflow, l'evento, il branch,
il commit e la conclusione prima del primo caricamento. L'[API di rilascio](../../ops/release.md)
di Ops fornisce un percorso di pubblicazione condiviso per i comandi di progetto. Un test riuscito
su un ref di merge di una PR copre un'identità sorgente diversa.

## Risoluzione dei problemi {#troubleshooting}

### Debug dei workflow {#workflow-debugging}

| Sintomo | Cosa ispezionare |
| --- | --- |
| Disallineamento del lock del gestore pacchetti | Il campo `packageManager` esatto e il primo documento YAML nel lockfile. |
| `pnpm` mancante | Lo step di bootstrap, il suo stato di uscita e se l'installazione inizia in uno step successivo. |
| `Task 'ci' not found` | La directory di checkout, `.xec/config.yaml` e il nome del task. |
| Il job segnala successo dopo un test fallito | La gestione degli errori dello step, le condizioni saltate e se il comando propaga il risultato fallito. |

### Problemi di permessi {#permission-issues}

Un errore di lettura durante l'installazione delle dipendenze richiede di controllare gli URL
del registro, la configurazione dello scope e la versione richiesta. I pacchetti pubblici di Xec
sono disponibili senza token di pubblicazione. Per un errore di permessi su artefatti o deployment,
ispeziona separatamente il job interessato e l'ambiente protetto.

## Argomenti correlati {#related-topics}

- [Pipeline CI/CD](../../guides/automation/ci-cd-pipelines.md)
- [Comandi di progetto](../../commands/custom/creating-commands.md)
- [Automazione del deployment](../../guides/automation/deployment.md)
