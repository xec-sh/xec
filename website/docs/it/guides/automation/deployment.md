---
sidebar_position: 3
title: "Automazione del deployment"
description: "Prova un canary Xec in locale, verifica l'artefatto e testa il rollback prima di collegare un target di deployment."
slug: "/it/docs/guides/automation/deployment"
locale: "it"
canonicalId: "guides/automation/deployment"
canonicalSha256: "25c04a843814c157"
source_files:
  - packages/ops/src/deploy/index.ts
  - .xec/commands/verify.ts
---

# Automazione del deployment {#deployment-automation}

Inizia con una [verifica CI](./ci-cd-pipelines.md) riproducibile e un artefatto
immutabile. Usa un comando di progetto per decidere quali target possono cambiare, come
verificare il risultato e quando fermarsi. Prova il percorso di errore prima di dare
al comando accesso a un ambiente condiviso.

## Panoramica {#overview}

Un task in `.xec/config.yaml` può invocare direttamente uno strumento di deployment esistente.
Quando il progetto richiede opzioni e recupero per singolo target, inserisci l'implementazione
in `.xec/commands/` e usa [`Deployer`](../../ops/deploy.md) da
`@xec-sh/ops/deploy`. Chiama il comando direttamente dalla CI e dal terminale.

`Deployer` pianifica i target ed esegue i tuoi hook. Un target è una stringa passata
a tali hook. Nominare un server non apre una connessione verso di esso. Gli hook
scelgono il trasporto, verificano l'identità del target e applicano la modifica.

## Pattern di deployment di base {#basic-deployment-patterns}

### Deployment semplice basato su file {#simple-file-based-deployment}

Prova questo esempio con un `dist/index.html` non vuoto proveniente da una build locale. L'esempio
richiede `@xec-sh/cli`, `@xec-sh/ops` e `commander` nel progetto. Salvalo
come `.xec/commands/rehearse.ts`. Entrambi i target sono file in una nuova directory
temporanea. Il comando non modifica mai la tua build né contatta un server.

```typescript
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Command } from 'commander';
import { Deployer } from '@xec-sh/ops/deploy';

const digest = (bytes: Uint8Array) =>
  createHash('sha256').update(bytes).digest('hex');

export function command(program: Command): void {
  program
    .command('rehearse')
    .description('Verify a static build in two temporary locations')
    .option('--fail-canary', 'Write an empty first copy to exercise recovery')
    .allowExcessArguments(false)
    .action(async (options: { failCanary?: boolean }) => {
      const bytes = await readFile('dist/index.html');
      if (!bytes.length) throw new Error('Empty build');
      const root = await mkdtemp(join(tmpdir(), 'xec-preview-'));
      try {
        const preview = Deployer.create({
          name: 'preview',
          targets: ['canary', 'second'],
          strategy: 'canary',
          maxConcurrent: 1,
          abortOnFirstFailure: true,
          timeout: 10_000,
          hooks: {
            deploy: async ({ target, signal }) => {
              const corrupt = target === 'canary' && options.failCanary;
              await writeFile(join(root, target), corrupt ? Buffer.alloc(0) : bytes,
                { flag: 'wx', signal });
            },
            verify: async ({ target, version, signal }) => {
              const copy = await readFile(join(root, target), { signal });
              return digest(copy) === version;
            },
            rollback: async ({ target }) => {
              await rm(join(root, target), { force: true });
            },
          },
        });
        const result = await preview.deploy(digest(bytes));
        console.log(JSON.stringify(result));
        if (!result.success) throw new Error('Preview failed');
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    });
}
```

Esegui ciascun caso dalla root del progetto. La seconda invocazione fallisce deliberatamente.

```bash
pnpm exec xec rehearse
pnpm exec xec rehearse --fail-canary
```

| Caso | Primo target | Secondo target | Processo |
| --- | --- | --- | --- |
| Build valida | Il digest corrisponde | Il digest corrisponde | Termina con successo |
| Prima copia danneggiata | Verifica fallita, `rolledBack: true` | `skipped: true` | Termina con un errore |

La ricevuta conta i target saltati in `summary.failed`. Ispeziona `targets` per
distinguere una verifica fallita da un target che non è mai stato toccato. Il comando
di progetto converte un risultato fallito in un'uscita con errore del processo per la CI.

### Deployment basato su Git {#git-based-deployment}

Registra il commit sorgente insieme al digest della build. Per la produzione, confronta
i byte con il digest della build approvata prima di qualsiasi scrittura. La
prova locale calcola il proprio digest e può rilevare soltanto errori di copia.
Per il rilascio di pacchetti, usa l'[API di release](../../ops/release.md).

## Deployment senza downtime {#zero-downtime-deployments}

Mantieni disponibile la release corrente finché una candidata non supera una verifica reale
di disponibilità. Controlla capacità, compatibilità del database e drenaggio delle connessioni prima di
instradare il traffico. Misura errori e latenza anche dall'esterno del target.

### Deployment Blue-Green {#blue-green-deployment}

`blue-green` e `all-at-once` avviano i target contemporaneamente. L'applicazione
deve comunque preparare l'ambiente inattivo, verificarlo e commutare il
router solo se la revisione attiva corrisponde a quella attesa. Conserva la rotta
precedente e i relativi asset finché non si chiude la finestra di rollback.

### Deployment Rolling {#rolling-deployment}

Usa `rolling` con `maxConcurrent: 1` e `abortOnFirstFailure: true` quando
solo una replica può essere non disponibile. Un limite più alto consente al lavoro già in
corso di terminare dopo il fallimento di un altro target.

## Deployment di container {#container-deployments}

Usa il digest di un'immagine nel record di deployment. Lascia che sia la piattaforma a gestire la pianificazione
all'interno di un servizio e usa Xec per mettere in sequenza ambienti indipendenti.

### Deployment Docker {#docker-deployment}

Verifica l'identità dell'immagine e lo stato di salute del container in esecuzione. Controlla i mount
persistenti prima di sostituire qualsiasi container che gestisce stato.

### Deployment Docker Compose {#docker-compose-deployment}

Esamina il progetto risolto e i servizi interessati. Tieni i volumi dei database e le
reti condivise fuori da un normale rollback dell'applicazione.

### Deployment Kubernetes {#kubernetes-deployment}

Attendi che la generazione prevista del workload diventi pronta. Un pod sano di
una revisione precedente non dimostra che la candidata stia servendo richieste.

## Deployment su piattaforme cloud {#cloud-platform-deployments}

Passa l'ID di revisione del provider dall'operazione di deployment alla verifica.
Se una risposta va persa, consulta lo stato di quell'operazione prima di tentare un'altra scrittura.

### Deployment AWS ECS {#aws-ecs-deployment}

Identifica la task definition candidata e verifica i relativi task sani in servizio
separatamente rispetto al deployment precedente.

### Deployment Google Cloud Run {#google-cloud-run-deployment}

Controlla la revisione candidata e registra le allocazioni del traffico prima di
modificarle. Ripristina l'allocazione registrata se la nuova rotta fallisce.

### Deployment Azure App Service {#azure-app-service-deployment}

Verifica lo slot di staging e le impostazioni specifiche dello slot prima dello swap. Sonda
l'endpoint pubblico in seguito e conferma quale build sta servendo.

## Strategie di deployment {#deployment-strategies}

### Deployment Canary {#canary-deployment}

`canary` esegue da solo il primo elemento di `targets`. Solo un risultato positivo
avvia un deployment rolling sul resto. Scegli il primo elemento con attenzione.
Se hai bisogno di una percentuale di traffico o di una finestra di osservazione, implementa tale
politica nei tuoi hook di instradamento e verifica.

### Deployment con Feature Flag {#feature-flag-deployment}

Traccia separatamente il rilascio e lo stato del flag. Verifica che ripristinare il
valore precedente del flag sia sicuro per i dati già scritti dal nuovo codice.

## Strategie di rollback {#rollback-strategies}

### Rollback automatizzato {#automated-rollback}

Se l'hook di un target fallisce, Xec invoca il `rollback` configurato e poi
`onError` con ambiti di recupero separati. Il rollback può essere eseguito dopo un errore
in `beforeDeploy`, quindi controlla se qualcosa è cambiato. Non annullare mai un deployment
successivo eseguito da un altro operatore. Un target fallito non annulla automaticamente
i successi precedenti sugli altri target.

`deployer.rollback()` ridistribuisce una versione nota funzionante tramite la stessa
istanza e richiede un hook di rollback. La cronologia delle versioni vive in memoria.
Per un job CI successivo, salva la versione precedente, le identità dei target e il risultato del
deployment in uno store con controllo degli accessi. Prova il ripristino con reali verifiche di
compatibilità dei dati prima di abilitare il rollback automatico.

## Configurazione del deployment {#deployment-configuration}

### Configurazione basata sull'ambiente {#environment-based-config}

Risolvi un nome di ambiente sottoposto a revisione in un elenco consentito di target. Conserva i secret
nell'ambiente di deployment. Imposta un `timeout` per singolo target in millisecondi
e passa il `signal` dell'hook alle operazioni che supportano l'annullamento.

## Best practice {#best-practices}

### 1. Verifiche pre-deployment {#1-pre-deployment-checks}

Controlla l'identità prevista, il digest dell'artefatto, la revisione corrente, la capacità
e il percorso di ripristino prima della prima modifica. Fallisci in presenza di un target sconosciuto.

### 2. Notifiche di deployment {#2-deployment-notifications}

Notifica il responsabile utilizzando l'esito registrato. Segnala separatamente il fallimento del deployment,
il fallimento del rollback e il fallimento della notifica.

### 3. Logging del deployment {#3-deployment-logging}

Conserva versione, target, durata ed esito. La prova locale stampa l'intero
risultato locale. Per la produzione, oscura errori e credenziali prima di
pubblicare qualsiasi report.

## Risoluzione dei problemi {#troubleshooting}

### Problemi comuni {#common-issues}

| Osservazione | Verifica |
| --- | --- |
| Tutti i target passano immediatamente | Senza `verify` o `healthCheck`, il controllo di salute predefinito ha esito positivo. |
| La sonda configurata non viene mai eseguita | Un `verify` personalizzato sostituisce il controllo integrato. Chiama `await ctx.healthCheck()` in quell'hook per includerlo. |
| Un rollout distribuito è fallito parzialmente | Ispeziona ciascun target, inclusi `skipped`, `rollbackError` e `handlerError`. Riconcilia lo stato live prima di riprovare. |
| Una richiesta scaduta per timeout potrebbe aver modificato il target | Leggi la revisione attiva e lo stato dell'operazione. Evita tentativi alla cieca. |

## Passi successivi {#next-steps}

Consulta [comandi personalizzati](../../commands/custom/creating-commands.md) per la registrazione
dei comandi e [automazione dei test](./testing.md) per testare i percorsi di errore.

## Riepilogo {#summary}

Usa lo stesso comando per provare sia il successo sia il fallimento. Prima della produzione,
sostituisci le operazioni sui file temporanei con un meccanismo di deployment verificato
e dimostra che una candidata fallita lascia disponibile una release funzionante.
