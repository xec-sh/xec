---
title: "new"
description: "Crea progetti, script, comandi, task e profili iniziali eseguibili"
slug: "/it/docs/commands/built-in/new"
locale: "it"
canonicalId: "commands/built-in/new"
canonicalSha256: "ef1ee28157377344"
---

# new {#new}

`new` genera un piccolo punto di partenza che possiedi e puoi revisionare. Non effettua il deploy di un'applicazione né registra un runtime di estensioni.

:::note Scaffolding in Xec 0.13.0
Gli esempi utilizzano Xec 0.13.10. La versione 0.12.0 presenta template più vecchi per progetti, task e profili, un generatore di estensioni non funzionante e opzioni che non implementano il comportamento dichiarato. Il sorgente attuale corregge tali template iniziali, rifiuta le anteprime non supportate e rimuove `--from` e l'opzione inefficace `new --profile`. Usa configurazioni esplicite e revisionate su 0.12.0.
:::

## Sinossi {#synopsis}

```bash
pnpm exec xec new [type] [name] [options]
pnpm exec xec n [type] [name] [options]
pnpm exec xec init [type] [name] [options]
```

## Argomenti {#arguments}

I tipi supportati sono `project`, `script`, `command`, `task` e `profile`.
In un terminale interattivo, le scelte omesse vengono richieste tramite prompt. In una pipe o in CI, fornisci esplicitamente tipo e nome; `new project` può inizializzare la directory corrente.

## Opzioni {#options}

| Opzione | Ambito |
| --- | --- |
| `-d, --desc <text>` | Descrizione dell'artefatto |
| `-f, --force` | Sostituisce esplicitamente l'artefatto esistente indicato |
| `-m, --minimal` | Progetto senza lo script di esempio e la documentazione |
| `--skip-git` | Non inizializza Git per un progetto |
| `--advanced` | Script/comando esteso oppure task multi-step/profilo con target locale |
| `--js` | Genera JavaScript invece di TypeScript per uno script/comando |
| `-c, --config <path>` | File esplicito modificato da `new task` o `new profile` |

Non esiste alcun download di template né alcuna operazione di attivazione del profilo. Il sorgente attuale rifiuta `--dry-run` e `--output` non testuale prima di scrivere qualsiasi cosa: non può produrre un'anteprima generale fedele dello scaffold né una ricevuta strutturata. Genera in una directory isolata per ispezionare un template iniziale prima di adottarlo.

## Inizializzare un progetto {#project-creation}

Prima di `pnpm add`, configura il [registro pnpm 12](../../introduction/installation.md#project-installation) nel progetto generato.

```bash
pnpm exec xec new project automation --skip-git --desc 'Project operations'
cd automation
pnpm add -D -E @xec-sh/cli@0.13.10
pnpm exec xec run check
```

In un progetto Node esistente, il comando utilizza la directory del progetto corrente e i suoi metadati. Verifica la directory rilevata; passare un nome non forza la creazione di un progetto annidato quando `package.json` è già presente. `--force` autorizza la sostituzione della configurazione Xec di quel progetto.

Lo scaffold standard include un task eseguibile `hello` e una sequenza `check` che ispeziona Node e richiama `hello`. La modalità minimale mantiene solo la configurazione ridotta. Il comando non installa le dipendenze al posto tuo.

:::filetree{title="Progetto standard"}
- `.xec/`
  - `config.yaml` — Definizioni dei task eseguibili
  - `.gitignore` — Esclusioni generate per gli artefatti locali
  - `scripts/`
    - `example.ts` — Esempio di script locale
  - `commands/` — Comandi nativi del progetto
- `package.json` — Metadati del nuovo progetto e tipi dei comandi
- `README.md` — Istruzioni d'uso; il contenuto esistente di README viene preservato
:::

### Inizializzazione Git {#git-integration}

In un terminale interattivo, viene proposta l'inizializzazione di Git a meno che non venga fornito `--skip-git`. Lo scaffolding non interattivo non inizializza Git. Il sorgente attuale esegue solo `git init` dopo la conferma; non aggiunge file nell'area di staging né crea un commit. Revisiona il contenuto generato ed effettua il commit manualmente.

## Script {#script-creation}

```bash
pnpm exec xec new script inspect-runtime --desc 'Inspect the local runtime'
pnpm exec xec run .xec/scripts/inspect-runtime.ts
pnpm exec xec new script inspect-target --advanced --js
pnpm exec xec run .xec/scripts/inspect-target.js -- --dry-run
```

### File degli script {#file-permissions}

Gli script vengono scritti in `.xec/scripts/` e contrassegnati come eseguibili. Il template base esegue osservazioni locali. Il template avanzato analizza i propri argomenti `--env`, `--dry-run` e `--verbose`. Lo sviluppo seleziona il target locale; staging/produzione richiedono il corrispondente target SSH configurato e non ripiegano mai sull'esecuzione locale. I tentativi di ripetizione coprono esclusivamente il controllo idempotente del runtime.

Nel sorgente attuale, la sua anteprima impedisce la valutazione dei comandi nella configurazione e non esegue il controllo del runtime. Resta comunque un normale programma che devi revisionare prima di aggiungere effetti collaterali o ulteriori logiche di retry.

## Comandi nativi {#command-creation}

```bash
pnpm exec xec new command inspect-app
pnpm exec xec inspect-app --help
pnpm exec xec new command inventory --advanced --js
pnpm exec xec inventory list
```

I comandi vengono scritti in `.xec/commands/` e registrati tramite Commander. L'esempio avanzato mostra i sottocomandi e la conferma esplicita. Le relative azioni di esempio create/delete sono dimostrazioni; non persistono alcun inventario. Sostituiscile con la reale operazione proprietaria prima di presentare il comando come API applicativa.

Non sono richiesti alcun manifest di estensione, alcuna classe base CLI privata né un secondo parser di inoltro. Vedi [sviluppo di comandi nativi](../custom/creating-commands.md).

## Task e profili {#task-creation}

```bash
pnpm exec xec new task inspect --advanced --desc 'Check runtime and print a message'
pnpm exec xec run inspect --message 'Reviewed input'
pnpm exec xec new profile staging --advanced
XEC_PROFILE=staging pnpm exec xec run inspect
```

Task e profili vengono aggiunti al file del progetto, oppure al file `--config` selezionato esplicitamente. Le voci esistenti con lo stesso nome richiedono `--force` per essere sostituite. La configurazione generata viene validata prima del salvataggio e le descrizioni restano dati YAML letterali anche quando contengono punteggiatura o interruzioni di riga.

Il task avanzato ha un parametro stringa dichiarato, una mappatura dell'ambiente del task e due passaggi di comando locali. Non inventa pianificazioni, hook di eventi, deploy automatici o rollback.

### Profili {#profile-creation}

Il profilo avanzato aggiunge `NODE_ENV` per il target locale; non fa riferimento a un profilo base inesistente né a un server remoto. L'ultimo esempio utilizza la sintassi POSIX di assegnazione delle variabili d'ambiente.

## Estensioni non supportate {#extension-creation}

`new extension` ora fallisce prima di creare file, perché Xec non dispone di un loader di estensioni. Anche una vecchia chiave di configurazione `extensions` viene rifiutata prima dell'inizializzazione del provider o della sostituzione dei comandi. Usa invece comandi nativi, task espliciti o normali pacchetti importati.

## Validazione ed errori {#validation}

I nomi non possono contenere separatori di percorso. I nomi dei progetti utilizzano lettere, cifre, trattini e underscore; i nomi degli script consentono inoltre i punti; i nomi di comandi/task/profili consentono inoltre i due punti. La directory corrente rappresenta un caso esplicito di inizializzazione del progetto, non un'evasione arbitraria del percorso.

### Errori {#error-handling}

In un processo non interattivo non si presume mai l'accettazione di alcun prompt. Input non validi, funzionalità non supportate e sovrascritture rifiutate producono uno stato di errore. Vedi il [contratto condiviso sui codici di uscita](../cli-reference.md#exit-codes); non sono garantiti codici numerici specifici per singolo artefatto.

## Vedi anche {#see-also}

- [Run](./run.md)
- [Modifica della configurazione](./config.md)
- [Sviluppo di comandi nativi](../custom/creating-commands.md)
- [Installazione](../../introduction/installation.md)
