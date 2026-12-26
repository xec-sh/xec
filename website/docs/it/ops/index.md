---
sidebar_position: 1
sidebar_label: "Panoramica"
title: "@xec-sh/ops — Libreria per operazioni DevOps"
description: "Deploy, pipeline, workflow, controlli di integrità, rilevamento — tutto come libreria"
slug: "/it/docs/ops"
locale: "it"
canonicalId: "ops/index"
canonicalSha256: "2e91a933f5aad7e8"
---

# @xec-sh/ops {#xec-shops}

Usa Ops direttamente in un programma Node.js oppure importa le stesse funzioni in un [comando di progetto Xec](../guides/automation/workflow-design.md). Inserisci gli input del progetto nel chiamante e condividi l'implementazione tra più repository.

## Installazione {#installation}

Imposta il [registro di progetto](../introduction/installation.md#project-installation) per pnpm 12.

```bash
pnpm add --save-exact @xec-sh/ops@0.13.10
```

## Moduli {#modules}

| Modulo | Scopo | Punto di ingresso |
|--------|-------|-------------------|
| [Deploy](./deploy) | Deploy con strategie e rollback | `Deployer` |
| [Pipeline](./pipeline) | Pipeline CI/CD con build a matrice | `Pipeline` |
| [Workflow](./workflow) | Orchestrazione dei task basata su DAG | `Workflow` |
| [Health](./health) | Controlli di integrità HTTP/TCP/comando | `HealthChecker` |
| [Discovery](./discovery) | Rilevamento infrastruttura Docker/K8s/SSH | `Discovery` |
| [Release](./release) | Prepara pacchetti immutabili e riconcilia la pubblicazione | `@xec-sh/ops/release` |
| [Site](../guides/automation/workflow-design.md) | Verifica un sito compilato rispetto a un contratto di rotte | `@xec-sh/ops/site` |
| [Audit delle dipendenze](#design-principles) | Controlla ogni documento del lockfile pnpm rispetto a OSV | `@xec-sh/ops/audit` |
| [Retry](./retry) | Policy di ripetizione con backoff | `RetryPolicy` |
| [Config](./config) | Gestione della configurazione | `ConfigurationManager` |
| [Secrets](./secrets) | Archiviazione cifrata dei segreti | `SecretManager` |

## Esempio rapido {#quick-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

// Read-only checks on the current machine; each step owns its executable.
const result = await Pipeline.create('toolchain')
  .step('node', { run: 'node --version' })
  .step('git', { run: 'git --version' })
  .run();

if (!result.success) throw new Error('Toolchain check failed');
console.log(result.summary);
```

Per operazioni remote, associa esplicitamente un esecutore SSH, Docker o Kubernetes. I nomi dei target di deploy sono etichette; non trasformano un esecutore locale in una connessione remota. Vedi [associazione dei target di deploy](./deploy.md).

## Riutilizzare le operazioni di progetto {#design-principles}

Usa un [task](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline) per una sequenza fissa. Quando più repository necessitano della stessa validazione, richiama la sua API pubblica da un comando di progetto. Ad esempio, questo controllo online legge il lockfile pnpm sottoposto a commit dalla directory di lavoro.

```typescript
import { readFile } from 'node:fs/promises';
import { auditPnpmLock } from '@xec-sh/ops/audit';

const lock = await readFile('pnpm-lock.yaml', 'utf8');
const count = await auditPnpmLock(lock);
console.log('Checked ' + count + ' locked package versions');
```

L'audit include il package manager e i pacchetti della piattaforma, anche quando la macchina corrente non li ha installati. Invia nomi e versioni dei pacchetti a OSV. Verifica che questo sia consentito per i nomi di pacchetti privati. Risultati positivi, una risposta incompleta o un errore di rete fanno fallire l'operazione. Nel checkout di Xec, `pnpm exec xec verify --audit` esegue questo controllo.

L'[esempio del sito](../guides/automation/workflow-design.md) verifica l'HTML generato offline. Per il rilascio di un workspace pnpm, dichiara il workflow e la policy sugli archivi una sola volta con [`workspaceRelease`](./release.md#use-the-library-in-another-workspace) da `@xec-sh/cli/release`. La sua implementazione utilizza le stesse API di rilascio di Ops.

## Cache di build locali condivise {#shared-local-build-caches}

`withKernelFileLock` serializza i processi utilizzando lo stesso file di lock locale. Supporta macOS con `lockf` e Linux con `flock`. Le altre piattaforme ricevono un errore esplicito.

```typescript
import { mkdir } from 'node:fs/promises';
import { $ } from '@xec-sh/core';
import { withKernelFileLock } from '@xec-sh/ops/utils/file-lock';

await mkdir('.build-cache', { recursive: true, mode: 0o700 });
await withKernelFileLock('.build-cache/runtime.lock', async () => {
  await $`pnpm run build`;
}, 30);
```

La directory padre deve appartenere all'utente corrente e avere permessi privati. I collegamenti simbolici, i file di lock con hard link e i file scrivibili da altri utenti vengono rifiutati. Il timeout di acquisizione viene fornito in secondi. Zero richiede un tentativo immediato.

Il descrittore di file aperto mantiene il lock finché il callback non si conclude. La terminazione del processo lo rilascia nel kernel. Mantieni il file di lock al suo posto tra un'operazione e l'altra affinché ogni partecipante acquisisca lo stesso inode. Il risultato e il fallimento del callback si propagano al chiamante.

## Utilità per gli script {#script-utilities}

Gli script Xec ricevono le stesse utilità esposte da `@xec-sh/ops`.

```typescript
import { which, ps, parseArgs } from '@xec-sh/ops';

const executable = await which('node');
const processes = await ps();
const args = parseArgs(['--format=json', '--verbose', '--', '-literal']);
console.log({ executable, count: processes.length, args });
```

Dalla versione 0.12.0, `which` è asincrona. Utilizza il motore di esecuzione condiviso e restituisce `null` solo in caso di assenza confermata. I fallimenti di esecuzione e trasporto si propagano. Anche `ps` segnala al chiamante eventuali errori di comando e di analisi.

`parseArgs` preserva gli argomenti posizionali in `_`, i valori che contengono `=`, i valori numerici negativi e gli argomenti dopo `--`. Il suo dizionario non ha un prototipo oggetto. Il nome di opzione `_` è riservato agli argomenti posizionali. Per uno schema dichiarato delle opzioni e gruppi di opzioni brevi, usa `util.parseArgs` di Node.
