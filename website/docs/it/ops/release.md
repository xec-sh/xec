---
title: "Release di pacchetti verificate"
description: "Dichiara una policy di rilascio una sola volta. Prepara archivi sigillati, conferma i byte sul registry e riconcilia GitHub dallo stesso tag Git."
slug: "/it/docs/ops/release"
locale: "it"
canonicalId: "ops/release"
canonicalSha256: "4a767c56b197e928"
---

# Release di pacchetti verificate {#verified-package-releases}

Un workspace dispone di un unico comando di rilascio. I suoi input sono la versione prevista, un commit pulito e una policy. Una release completata produce due output verificati in modo indipendente: l'inventario dei pacchetti pubblicati e una GitHub Release pubblica per lo stesso tag. Un tag pushato da solo non dimostra nessuno dei due.

Per un nuovo progetto, [registra prima il comando del workspace](#use-the-library-in-another-workspace). Eseguilo dalla root del repository, accanto al lockfile del progetto.

## Rilasciare Xec {#release-xec}

Usa il driver pubblicato e fissato dalla root del workspace. La CLI individua `.xec/commands/release.ts`. Mantieni il grafo dei pacchetti in pnpm e la build nel task esistente del progetto. Devono essere disponibili Git, npm, pnpm, tar e una CLI GitHub autenticata. Xec stesso compila anche con Bun e Zig 0.15.2.

### Pubblicare sul registry Omnitron {#private-registry}

Un progetto imposta la propria destinazione nella ricetta. L'adapter Omnitron usa letture pubbliche e un publisher locale per le scritture approvate. Il registry accetta tutti e tre gli scope del progetto in lettura senza token. Segui le [istruzioni di installazione](../introduction/installation.md#project-installation) per i consumer.

Per una release stabile gestita, passa `--managed-registry` nello step di pubblicazione. Un controller locale fornisce una credenziale a breve durata solo per un upload approvato. Mantieni il publisher fuori dalla CI, dal repository e dalla build dei pacchetti.

### Completare una release su GitHub e sul registry {#full-release}

Scegli una versione inutilizzata ed esamina l'inventario e il piano. Questi comandi presuppongono che il progetto utilizzi il registry Omnitron. Sostituisci VERSION con la versione esatta, senza la `v` iniziale.

```sh
pnpm exec xec release --list-packages
pnpm exec xec release VERSION --prepare --dry-run
pnpm exec xec release VERSION --prepare --yes
pnpm exec xec release VERSION --push --dry-run
pnpm exec xec release VERSION --push --yes
```

La preparazione esegue il commit degli aggiornamenti di versione e changelog. Installa uno snapshot congelato con gli script di installazione disabilitati, esegue la build selezionata e verifica gli archivi prima di creare il tag. Passa `--offline` alla preparazione se lo store pnpm contiene già ogni dipendenza. Esamina il commit risultante e i digest prima di eseguire il push. Il push invia il branch e il tag esatto in modo atomico. Attendi che il workflow configurato per il push su quel commit venga superato.

```sh
pnpm exec xec release VERSION --ship --managed-registry --dry-run
pnpm exec xec release VERSION --ship --managed-registry --yes
```

Un dry run riporta solo evidenze locali. Non può prevedere permessi remoti, stato della CI o stato di un registry. La fase di shipping verifica questi elementi separatamente, carica i pacchetti mancanti, verifica gli archivi e riconcilia la release su GitHub. La ricevuta finale registra entrambe le fonti, la versione, il commit, il conteggio dei pacchetti e l'URL.

Per Xec, l'ultima GitHub Release stabile richiede anche una distribuzione separata su Pages. Controlla il job **verify** nell'esecuzione **Deploy Website** su `main` per confermare che il sito sia online. Per un nuovo tentativo o un aggiornamento della documentazione, segui la [guida al deployment del sito web](https://github.com/xec-sh/xec/blob/main/website/README.md#deploy).

## Changelog e note di rilascio {#changelog-and-release-notes}

Esegui il commit delle modifiche sotto la prima intestazione `## Unreleased` in ciascun `CHANGELOG.md` applicabile. Quando le versioni cambiano, la preparazione sposta quelle voci in una sezione datata. Verifica il risultato nel commit di versione.

Le note di GitHub derivano dalla cronologia Git e dall'inventario dei pacchetti. Senza un riferimento di base, coprono l'intera cronologia dei commit. Per un delta di rilascio, passa `--notes-from` con l'ID completo del commit della release pubblicata precedente durante lo shipping o il ripristino. Mantieni lo stesso riferimento per i tentativi successivi. Un corpo differente su una GitHub release già esistente arresta l'operazione.

## Driver pubblicato e riutilizzo del producer {#published-driver}

Mantieni il driver fissato indipendentemente dai pacchetti in corso di compilazione. Conserva `.release-artifacts/VERSION/COMMIT` e il relativo journal fino al termine della verifica. Il ripristino consuma gli archivi originali. I progetti che richiedono il riutilizzo costoso del producer tra più tentativi di accettazione possono usare l'opzione di basso livello `retainProducer` di `prepareReleaseArtifacts`. Richiede un digest di tutti gli input esterni e una funzione di accettazione separata su uno snapshot di soli sorgenti.

## Errori e ripristino {#failure-and-recovery}

| Evidenza | Azione |
| --- | --- |
| La preparazione è fallita prima della sigillatura | Correggi la causa, ispeziona il commit di versione e ripeti la preparazione. |
| Un candidato pushato ha fallito la CI richiesta | Correggi la causa. Usa una nuova versione per il codice modificato e mantieni immutabile il vecchio tag. |
| Una risposta di upload o di GitHub è andata persa | Ripeti lo stesso identico comando di shipping oppure usa `--resume` al posto di `--ship`. Mantieni i flag del registry e l'intervallo delle note. |
| Tutti i pacchetti sul registry esistono già, ma GitHub manca | Usa `--github-only --yes` con il batch sigillato originale. Ogni artefatto sul registry deve superare la verifica prima che GitHub possa essere scritto. |

Usa `--github-only` solo quando tutti gli upload sono già riusciti. Questa operazione verifica il tag esatto e tutti i byte sul registry prima di riconciliare GitHub. Salta il controllo del workflow di push e non richiede mai un publisher del registry. Ometti `--managed-registry` anche per il registry Omnitron.

Per il ripristino storico, esegui il driver installato con `--workspace` puntato al checkout pulito con tag che contiene le evidenze originali della release.

```sh
pnpm exec xec release VERSION --github-only --workspace ../original --dry-run
pnpm exec xec release VERSION --github-only --workspace ../original --yes
```

Un'anteprima riuscita richiede comunque gli archivi sigillati, il tag remoto esatto e la rilettura dal registry al momento della conferma.

### Un upload è ancora in attesa del registry {#an-upload-is-still-awaiting-the-registry}

Conserva il journal. Confronta l'integrità del registry e i byte scaricati con l'archivio sigillato. Un timeout di rete lascia un esito sconosciuto. Riconcilia prima di tentare un'altra scrittura. Non sostituire mai una versione esistente con byte differenti.

Se un pacchetto inviato risulta ancora mancante dopo un timeout, `--resume` può arrestarsi con `Upload outcome unknown`. Attendi che il registry esponga l'archivio e riprova lo stesso comando. Un pacchetto assente non autorizza da solo un altro upload. Solo un rifiuto di autorizzazione corrispondente (`E401`, `ENEEDAUTH`, `E403` o `EOTP`) consente un nuovo tentativo. Se il journal contiene risultati in conflitto, conserva sia il journal sia gli archivi originali per l'indagine. Non eliminare mai voci per forzare un nuovo tentativo.

### Riprendere quando GitHub rifiuta la chiave SSH {#resume-when-github-rejects-the-ssh-key}

Verifica separatamente `git ls-remote --tags origin` e `gh auth status`. Il trasporto Git e l'accesso alle API GitHub sono indipendenti. Ripristina l'identità approvata e ripeti lo stage interrotto con gli input originali.

## Usare la libreria in un altro workspace {#use-the-library-in-another-workspace}

Supponi che un workspace pnpm pubblichi `@example/catalog` su npm. Contrassegna la sua root come `private` se gestisce solo il workspace. Assegna a ogni pacchetto pubblico una versione e uno script `build`. Escludi da Git le evidenze generate aggiungendo `node_modules/`, `.release-artifacts/`, `.xec/cache/` e `.xec/.tmp/` a `.gitignore`. Mantieni disponibili gli archivi accettati e il journal per eventuali tentativi di ripristino.

[Configura le letture dei pacchetti](../introduction/installation.md#project-installation) e fissa il driver nella root del workspace.

```sh
pnpm add --workspace-root --save-dev --save-exact @xec-sh/cli@0.13.10
```

Salva il codice seguente come `.xec/commands/release.ts`. Sostituisci insieme scope, pacchetto obbligatorio e repository GitHub. Seleziona un workflow che viene eseguito sui push al branch di release. Un workflow attivato solo da tag o pull request non può soddisfare questo controllo.

```ts
import { fileURLToPath } from 'node:url';
import { workspaceRelease } from '@xec-sh/cli/release';

export const command = workspaceRelease({
  root: fileURLToPath(new URL('../../', import.meta.url)),
  scope: '@example',
  requiredPackages: ['@example/catalog'],
  repository: 'example/sample',
  requiredCI: { workflow: 'ci.yml', branch: 'main' },
});
```

La build predefinita esegue i workspace pubblici in ordine di dipendenza. Fornisci `build` solo per sostituire quella build. Per controllare i file effettivamente impacchettati prima della sigillatura, usa un [verificatore di archivi tipizzato](../scripting/basics/typescript-setup.md#complete-typescript-example) come `verifyArtifact`.

La destinazione predefinita del rilascio è npm anche quando pnpm installa le dipendenze da un mirror. Per uno scope Omnitron approvato, imposta `registry` su `https://registry.omnitron.dev/` e segui i passaggi della [release gestita](#full-release). La pubblicazione gestita richiede una versione stabile e viene eseguita fuori dalla CI.

## Eseguire la ricetta tramite Xec {#run-the-recipe-through-xec}

Esegui il commit di comando, manifest, lockfile e regole di ignore. Esegui i seguenti controlli locali da un checkout pulito. Sostituisci `1.2.0` con la versione proposta.

```sh
pnpm exec xec release --help
pnpm exec xec release --list-packages
pnpm exec xec release 1.2.0 --prepare --dry-run
```

Verifica l'inventario, il repository, il registry e il workflow. L'elenco mostra tutti i workspace pubblici. Il piano controlla anche scope e pacchetti obbligatori. Conferma ogni passaggio separatamente. Per la destinazione npm dell'esempio, usa questi comandi con un publisher npm configurato e una CLI GitHub autenticata.

```sh
pnpm exec xec release 1.2.0 --prepare --yes
pnpm exec xec release 1.2.0 --push --yes
# Wait for ci.yml to succeed on main at the exact pushed commit.
pnpm exec xec release 1.2.0 --ship --yes
```

## Scegliere un'API pubblica {#public-release-api}

| Esigenza | API pubblica |
| --- | --- |
| Registrare l'intero workflow pnpm con help e opzioni native | `workspaceRelease` da `@xec-sh/cli/release` |
| Ispezionare programmaticamente le evidenze locali di Git e dei pacchetti | `planRelease(root, version)` da `@xec-sh/ops/release`. Controlla `blockers` nel risultato. |
| Accettare un archivio specifico del progetto | `PrepareReleaseOptions['verifyArtifact']` da `@xec-sh/ops/release` |
| Integrare un producer esistente sotto il proprio lock di release | `shipRelease` da `@xec-sh/ops/release` |

Per l'ultimo caso, fornisci l'inventario accettato, il commit esatto, il repository, le note e la policy CI. Il callback `publish` del chiamante riconcilia gli upload mancanti. Il callback separato `verifyRegistry` deve controllare l'intero batch e lanciare un'eccezione in caso di discrepanza. La creazione su GitHub viene eseguita solo dopo il successo di tale verifica.

### Ispezionare un archivio o accettare un batch {#accept-a-batch}

Queste API sono disponibili in Xec 0.13.10. Aggiorna insieme il driver fissato e la libreria Ops prima di utilizzarle.

Usa `verifyArtifact` quando il controllo riguarda un singolo pacchetto. I suoi `manifest` e `files` provengono dallo stesso passaggio di validazione che ha controllato gli entry point impacchettati. Ad esempio, `files.has('binding.gyp')` rileva un input implicito di installazione nativa senza avviare un altro processo tar. I percorsi sono relativi alla root del pacchetto ed escludono le directory. Un consumer indipendente può chiamare `inspectPackedPackage(root, file, pkg, run)` per ottenere la stessa coppia. Verifica lo SHA-512 atteso con `verifyReleaseArtifact(artifact)` quando leggi un file sigillato in precedenza.

Usa `verifyArtifacts({ workspace, artifacts, run, signal })` per una verifica di integrazione che necessita di più pacchetti provenienti da un'unica build. Viene eseguita una sola volta dopo il successo di tutti i verificatori individuali. Seleziona gli archivi per nome del pacchetto dall'elenco immutabile, esegui il consumer tramite `run` e lancia un'eccezione in caso di fallimento. Xec ricontrolla l'inventario e l'integrità di ogni archivio prima della conservazione. Una verifica annullata o fallita impedisce la sigillatura. Quando usi `retainProducer`, inserisci l'accettazione nel suo callback `verify`. Tale callback riceve uno snapshot fresco dei sorgenti e non può essere combinato con nessuno dei due verificatori del workspace.

### Verificare il progresso locale e le evidenze CI {#release-evidence}

`publicationProgress(prepared, registry)` legge il journal locale per una destinazione. Restituisce i conteggi per `total`, `confirmed` e `unattempted`, i nomi per `waiting` e `uncertain`, e il nome del pacchetto insieme al codice di rifiuto per ogni voce `rejected`. Non esegue mai upload né contatta il registry. Usa `verifyPublishedRelease` per una rilettura indipendente dal registry.

Quando un workflow può avere successo con job saltati, fornisci i nomi esatti visualizzati dei job in `requiredCI.jobs`. Xec verifica un risultato riuscito per ciascun nome sull'ultimo push e controlla che run e tentativo non siano cambiati prima di pubblicare. Per un tentativo di workflow selezionato separatamente, chiama `verifyReleaseJobs(root, { repository, id, attempt, jobs }, run)` dopo averne verificato i sorgenti. Corrispondenze duplicate, elenchi di job incompleti e workflow con più di 100 job arrestano la verifica.

## Vedi anche {#see-also}

- [Moduli Ops](./index.md)
- [Prima automazione](../guides/automation/first-automation.md)
