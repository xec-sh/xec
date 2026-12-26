---
sidebar_position: 1
title: "Introduzione"
description: "Scegli tra CLI Xec, API di esecuzione TypeScript, task o orchestrazione per il tuo flusso di lavoro"
slug: "/it/docs/introduction"
locale: "it"
canonicalId: "introduction/index"
canonicalSha256: "64b1c64f01a4ff86"
---

# Xec {#universal-command-execution-for-the-modern-stack}

Xec trasforma i comandi operativi in flussi di lavoro TypeScript riutilizzabili. Esegui una verifica locale, ispeziona più host SSH, esegui comandi dentro un container oppure dota un progetto di una propria CLI. La stessa API di esecuzione trasporta output, stato di uscita ed errori attraverso tutti questi target; continuano comunque a contare la shell, i permessi e gli strumenti installati sul target.

## Scegli un punto di ingresso {#choose-an-entry-point}

| Il tuo obiettivo | Usa | Perché |
| --- | --- | --- |
| Eseguire un comando su un host, container o pod | [Comandi CLI integrati](../commands/overview.md) | Seleziona un target senza scrivere un programma. |
| Combinare comandi con parsing, condizioni o pulizia | [Script TypeScript](./quick-start.md) | Usa il normale flusso di controllo e risultati di esecuzione tipizzati. |
| Eseguire comandi all'interno di un'applicazione esistente | [`@xec-sh/core`](../core/execution-engine/overview.md) | Importa la libreria senza adottare la CLI. |
| Dare a un repository azioni nominali ripetibili | [Task YAML](../configuration/tasks/overview.md) | Mantieni i comandi e i loro parametri nella configurazione del progetto. |
| Offrire opzioni, aiuto e un'interfaccia operatore dedicata | [Comandi di progetto dinamici](../commands/custom/creating-commands.md) | Registra i comandi in `.xec/commands/`. |
| Coordinare un grafo delle dipendenze, una matrice o una release | [Ops](./ecosystem.md) | Componi il motore di esecuzione tramite l'API di orchestrazione responsabile. |
| Costruire un'applicazione da terminale | [Kit](../kit/index.md) | Riutilizza prompt, indicatori di avanzamento, formattazione e interazione da tastiera. |

Questi sono livelli componibili. Un comando di progetto può richiamare una pipeline di Ops, i cui step usano Core. Un task può invocare uno strumento di build del pacchetto già esistente. Non hai bisogno di un'implementazione separata per il terminale, la CI e un agente AI.

## Inizia con un'operazione osservabile {#your-first-script}

In un progetto con `@xec-sh/core` installato, questo script ESM riporta la revisione Git corrente e le modifiche non ancora sottoposte a commit:

```typescript
import { $ } from '@xec-sh/core';

const revision = await $`git rev-parse --short HEAD`.text();
const changes = await $`git status --short`.text();
console.log({ revision, changes });
```

Esegui un file TypeScript con `xec run inspect.ts`, oppure importa Core in un'applicazione TypeScript esistente. La [guida rapida](./quick-start.md) fornisce la sequenza completa di installazione, file e comandi.

## Seleziona dove viene eseguito un comando {#execution-engine}

```typescript
import { $ } from '@xec-sh/core';

const localVersion = await $`node --version`.text();
console.log(localVersion);

// Requires an existing SSH host with a configured credential and trusted key.
const host = $.ssh({ host: 'build.example.com', username: 'deploy' });
try {
  console.log(await host`node --version`.text());
} finally {
  await $.dispose();
}
```

L'esecuzione Docker avviene all'interno di un container; l'esecuzione Kubernetes avviene all'interno di un pod. Comandi come `kubectl rollout` vengono normalmente eseguiti sulla macchina dell'operatore con le relative credenziali del cluster, non dentro un pod applicativo. Consulta [target](../configuration/targets/overview.md) per questi confini operativi.

## Cosa gestisce Xec {#-architecture}

Xec gestisce la costruzione dei comandi, gli adapter dei target e i meccanismi di workflow che scegli di utilizzare. Non deduce la policy di deployment di un'applicazione dai comandi shell. Un comando riuscito non dimostra di per sé che un servizio sia pronto, che un backup sia ripristinabile o che un rollout sia reversibile.

Mantieni la responsabilità sul componente giusto:

- Turbo o un altro strumento di build può gestire il grafo delle dipendenze dei pacchetti e la cache di build.
- Omnitron o un gestore di servizi può gestire il ciclo di vita di applicazioni a lunga esecuzione.
- Un sistema di provisioning può gestire lo stato desiderato dell'infrastruttura.
- Xec può orchestrare questi strumenti e renderne visibili gli esiti attraverso un'unica interfaccia di progetto.

Per una modifica critica, definisci nel workflow il suo target, lo stato precedente atteso, la verifica di accettazione e il comportamento di ripristino. Riconcilia un esito remoto incerto prima di ripetere l'effetto. I tipi TypeScript e l'escape degli argomenti aiutano, ma non sostituiscono l'autorizzazione né la verifica dello stato.

## Consulta la documentazione per obiettivo {#-next-steps}

- [Installazione](./installation.md) e [guida rapida](./quick-start.md): avvia il tuo primo progetto.
- [Concetti fondamentali](./core-concepts.md): comprendi esecuzione, target ed esiti.
- [Quando usare Xec](./when-to-use.md): scegli il livello e i confini appropriati.
- [Progettare un flusso di lavoro di progetto](../guides/automation/workflow-design.md): passa da uno script a un'interfaccia di progetto.
- [Ecosistema di pacchetti](./ecosystem.md): scegli le API di cui la tua applicazione ha bisogno.
