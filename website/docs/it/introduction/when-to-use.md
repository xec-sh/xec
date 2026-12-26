---
sidebar_position: 4
sidebar_label: "Quando usare Xec"
title: "Quando usare Xec"
description: "Scegliere tra esecuzione di comandi, script, task di progetto e orchestrazione operativa"
slug: "/it/docs/introduction/when-to-use"
locale: "it"
canonicalId: "introduction/when-to-use"
canonicalSha256: "de015752e06da9f2"
---

# Quando usare Xec {#when-to-use-xec}

Scegli Xec quando i comandi operativi necessitano di un'interfaccia riutilizzabile e ispezionabile:
strumenti locali per sviluppatori, diagnostica remota, controlli su container, consegna di release
o una combinazione di questi. Parti dal livello più piccolo che gestisce la tua esigenza.

## Scegli il punto di ingresso {#choose-your-entry-point}

| Esigenza | Parti da qui | Confine |
| --- | --- | --- |
| Eseguire una singola osservazione remota | [`xec on` / `xec in`](../commands/overview.md) | Il target e il comando devono già avere senso nel contesto. |
| Analizzare l'output e prendere decisioni | [Script TypeScript](./quick-start.md) | Valida gli input e gestisci esplicitamente la pulizia. |
| Eseguire comandi dentro un servizio/strumento | [`@xec-sh/core`](../core/execution-engine/overview.md) | Non richiede global CLI né configurazione dei task. |
| Assegnare un nome ad azioni ripetibili di progetto | [Task YAML](../configuration/tasks/overview.md) | Esecuzione semplice, non pianificazione durevole né rollback automatico. |
| Offrire opzioni/aiuto strutturati a persone e agenti | [Comandi dinamici](../commands/custom/creating-commands.md) | Il codice del comando è responsabile di policy e validazione. |
| Coordinare dipendenze o esecuzioni a matrice | [Pipeline](../ops/pipeline.md) / [Workflow](../ops/workflow.md) | Verifica il contratto di caching, cancellazione e retry dell'API scelta. |
| Pubblicare artefatti npm già accettati | [Flusso di release](../ops/release.md) | Preparazione, accettazione e pubblicazione restano separate. |
| Costruire un'interfaccia da terminale | [Kit](../kit/index.md) | La UI affianca la stessa API operativa sottostante. |

## Automazione locale di progetto {#development-tooling}

Usa una CLI fissata nel progetto per dare a ogni sviluppatore e alla CI gli stessi comandi.
I task possono assegnare un nome a una build o a un controllo; TypeScript può gestire percorsi, analizzare JSON o
combinare risultati. Non serve infrastruttura remota per trarne vantaggio.

Se Turbo gestisce già un grafo dei pacchetti e la cache, lascialo lì. Un task Xec
può invocare Turbo; aggiungere uno scheduler alternativo delle dipendenze dei pacchetti
introdurrebbe fonti di verità in competizione.

## Diagnostica remota e manutenzione {#system-administration}

Usa target espliciti, account con privilegi minimi e concorrenza limitata. Un'ispezione
in sola lettura è un primo flusso di lavoro utile prima di aggiungere mutazioni.

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

async function inspectServer(host: string) {
  const engine = createCallableEngine(new ExecutionEngine());
  const server = engine.ssh({ host, username: 'deploy' });
  try {
    return {
      host,
      node: await server`node --version`.text(),
      disk: await server`df -h`.text(),
    };
  } finally {
    await engine.dispose();
  }
}

console.log(await inspectServer('build.example.com'));
```

Questo presuppone Node e l'utility POSIX `df` su quell'host. Selezionare SSH cambia
la posizione di esecuzione; non rende disponibili lì percorsi o programmi locali.

## Container e ambienti di test {#container-management}

Core è utile quando un test possiede un container effimero o deve eseguire comandi in
uno esistente. Usa [Testing](../guides/automation/testing.md) per fixture usa e getta
quando i suoi helper sono adatti. Distingui il filesystem del container da quello dell'host
e non confondere i comandi dell'applicazione con la gestione del demone Docker.

Un deployment applicativo attivo richiede comunque un responsabile del ciclo di vita, criteri di readiness
e una policy di ripristino. Un `docker exec` riuscito è solo una singola osservazione.

## CI, release e flussi per agenti {#cicd-pipelines}

Esponi lo stesso comando di progetto a persone, CI e agenti. Mantieni validazione e
controlli di stato nell'operazione stessa, con input strutturati ed esiti
ispezionabili. Un agente non dovrebbe ricostruire una sequenza non pubblicata di comandi shell
per eseguire una release normale.

Un flusso di lavoro di produzione dovrebbe distinguere la preparazione dall'attivazione, identificare
artefatti esatti, conservare gli input di rollback e riconciliare gli effetti remoti incerti
prima di ritentare. Queste garanzie derivano dall'implementazione del flusso di lavoro,
non dall'avvolgere comandi arbitrari in un task chiamato `deploy`.

## Quando è necessario un altro responsabile {#when-not-to-use-xec}

- **Stato desiderato dell'infrastruttura:** usa un sistema di provisioning/configurazione;
  orchestra la sua interfaccia pubblica da Xec quando utile.
- **Supervisione di applicazioni a lunga esecuzione:** usa Omnitron o il gestore di servizi
  della piattaforma per la policy di riavvio e la gestione persistente del ciclo di vita.
- **Job distribuiti durevoli:** usa uno scheduler che registri e ripristini i job
  in caso di guasto del processo o della macchina. `schedule:` in YAML non lo fornisce nella 0.12.0.
- **Calcolo hard real-time o in-process:** mantieni il lavoro sensibile alla temporizzazione o intensivo
  sui dati nel runtime appropriato. Xec può coordinarlo al confine del processo.
- **Un banale comando shell una tantum:** potrebbe non richiedere alcuno strumento aggiuntivo.

Questi confini non escludono Xec dagli script locali né dal backend di un'applicazione.
Importare Core è indipendente dalla scelta di un framework UI o di un supervisore.

## Prestazioni e sicurezza {#performance-considerations}

Misura separatamente avvio, configurazione della connessione, tempo del comando e pulizia. Riutilizza
le connessioni entro il relativo proprietario, limita la concorrenza ed evita di ripetere build
i cui input e output accettati non sono cambiati. Non esiste un valore universale di
latenza o memoria valido per ogni host e target.

L'escaping nei tagged-template protegge la costruzione degli argomenti, non l'autorizzazione.
Tratta i moduli di comando del progetto e il testo shell YAML come codice. Tieni le credenziali fuori
da argomenti e diagnostica, verifica le chiavi host SSH e limita l'account
target. Non usare l'esecuzione di script o `--dry-run` come sandbox di sicurezza.

## Vedi anche {#see-also}

- [Progettare un flusso di lavoro di progetto](../guides/automation/workflow-design.md).
- [Concetti fondamentali](./core-concepts.md).
- [Confronto con altri strumenti](./comparison.md).
- [Capacità dei task e limitazioni pubblicate](../configuration/tasks/overview.md).
