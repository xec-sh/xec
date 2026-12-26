---
sidebar_position: 2
sidebar_label: "Cos'è Xec?"
title: "Cos'è Xec?"
description: "Un toolkit TypeScript per l'esecuzione di comandi, CLI di progetto e flussi di lavoro operativi"
slug: "/it/docs/introduction/what-is-xec"
locale: "it"
canonicalId: "introduction/what-is-xec"
canonicalSha256: "a8a1ccc1dfe7f6da"
---

# Cos'è Xec? {#what-is-xec}

Xec è un toolkit TypeScript per tutto il lavoro attorno a un'applicazione: script, comandi di progetto, interfacce da terminale, orchestrazione e rilasci. La sua libreria Core esegue comandi localmente, su SSH, in container Docker e in pod Kubernetes tramite un'unica API.

## Il problema che risolve {#the-problem-xec-solves}

Un flusso di lavoro operativo spesso inizia come pochi comandi. Nel tempo accumula parametri, più target, parsing dell'output, verifiche e procedure di ripristino. Mantenere frammenti shell separati, client SSH e implementazioni CI rende il comportamento difficile da revisionare e riutilizzare.

Xec permette a quel flusso di lavoro di vivere nel codice ordinario e gli assegna un'interfaccia pubblica di progetto. La stessa funzione può servire un'azione da riga di comando e un chiamante automatizzato, con un target e un esito espliciti invece di una procedura riservata agli agenti.

## Usa solo ciò di cui il progetto ha bisogno {#the-xec-solution}

| Livello | Responsabilità |
| --- | --- |
| Libreria Core | Costruisce ed esegue comandi; espone output ed errori. |
| Script CLI | Esegue automazioni TypeScript senza un passaggio separato di compilazione dello script. |
| Configurazione/task | Assegna un nome agli ambienti e alle azioni ripetibili del progetto. |
| Comandi dinamici | Presenta argomenti, guida e decisioni dell'operatore. |
| Ops | Compone pipeline, flussi di lavoro, operazioni di deployment e rilascio. |
| Kit | Offre un'interfaccia utente da terminale coerente. |

Un repository esclusivamente locale può beneficiare dell'interfaccia a task e degli script TypeScript di Xec. Avere più target remoti non è un prerequisito. Al contrario, un'applicazione può usare Core senza adottare la configurazione o la CLI di Xec.

## Cosa garantisce l'API condivisa — e cosa no {#core-concepts}

I template di comandi con tag eseguono l'escaping dei valori interpolati per la shell selezionata. I risultati di esecuzione espongono lo stato di uscita e l'output catturato. Gli adapter dei target mantengono l'esecuzione locale, SSH, Docker e Kubernetes dietro un'interfaccia comune.

Il target determina comunque gli strumenti disponibili, la sintassi della shell, i percorsi e i diritti di accesso. I tipi non autorizzano modifiche all'infrastruttura. Un codice di uscita da solo non dimostra la disponibilità o la recuperabilità dell'applicazione. Le stringhe di shell caricate da YAML sono testo eseguibile considerato attendibile, non l'API a template con tag.

## Dove si collocano gli altri strumenti {#when-should-you-use-xec}

Usa Xec per orchestrare gli strumenti che già detengono lo stato: uno strumento di build dei package per il grafo di build, un sistema di provisioning per l'infrastruttura desiderata e un gestore di servizi come Omnitron per i processi di lunga durata. Il task runner di Xec non è uno scheduler distribuito durevole né un supervisore di applicazioni.

La [guida ai casi d'uso](./when-to-use.md) spiega quale livello si adatta a ogni scenario. La [guida rapida](./quick-start.md) inizia con uno script locale e una configurazione completa dei task, senza dare per scontata un'infrastruttura di produzione.

## Vedi anche {#see-also}

- [Guida rapida](./quick-start.md).
- [Concetti fondamentali](./core-concepts.md).
- [Ecosistema dei package](./ecosystem.md).
- [Progettare un flusso di lavoro di progetto](../guides/automation/workflow-design.md).
