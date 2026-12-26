---
sidebar_position: 2
sidebar_label: "Distribuzione"
title: "Motore di deployment"
description: "Hook di deployment espliciti, concorrenza sui target, verifica e ripristino"
slug: "/it/docs/ops/deploy"
locale: "it"
canonicalId: "ops/deploy"
canonicalSha256: "e05bd0ee7d6358a1"
---

# Motore di deployment {#deployment-engine}

`Deployer` coordina gli hook per un elenco di identificatori di target. Gli hook
eseguono il deployment e qualsiasi commutazione del traffico. Il solo nome del
target non seleziona una connessione SSH: `ctx.exec` viene eseguito in locale
a meno che il suo `Command` non indichi esplicitamente un adattatore.

## Utilizzo di base {#basic-usage}

```typescript
import { Deployer } from '@xec-sh/ops';

const deployer = Deployer.create({
  name: 'api', targets: ['web-1.example.com', 'web-2.example.com'],
  strategy: 'rolling', maxConcurrent: 1, abortOnFirstFailure: true,
  timeout: 120_000,
  hooks: {
    deploy: async ctx => {
      await ctx.exec({
        command: 'deployctl', args: ['activate', ctx.version],
        adapter: 'ssh',
        adapterOptions: { type: 'ssh', host: ctx.target, username: 'deploy' },
      });
    },
    rollback: async ctx => {
      if (!ctx.previousVersion) throw new Error('No previous version recorded');
      await ctx.exec({
        command: 'deployctl', args: ['activate', ctx.previousVersion],
        adapter: 'ssh',
        adapterOptions: { type: 'ssh', host: ctx.target, username: 'deploy' },
      });
    },
  },
});

const result = await deployer.deploy('v1.2.3');
console.log(result.success, result.targets);
```

In questo esempio `deployctl` è il comando di deployment proprio
dell'applicazione. Xec gestisce trasporto, cancellazione e risultati di
esecuzione; l'applicazione definisce come una release diventa attiva.

## Strategie {#strategies}

| Strategia | Pianificazione |
| --- | --- |
| `rolling` | Al massimo `maxConcurrent` target; il limite predefinito è uno. |
| `canary` | Prima un solo target, lo verifica, quindi procede sugli altri target rimanenti. |
| `all-at-once` | Avvia tutti i target contemporaneamente. |
| `blue-green` | Stessa pianificazione concorrente degli hook; provisioning e commutazione del traffico restano responsabilità esplicite degli hook. |

`strategy` è obbligatoria. Con `abortOnFirstFailure`, la pianificazione rolling
interrompe l'ammissione di nuovi target dopo un fallimento, ma attende tutti i
target già in corso. I target non tentati vengono registrati con `skipped: true`
e `success: false`.

## Health check {#health-checks}

Un health check configurato viene eseguito dopo l'hook di deploy, a meno che un
hook `verify` personalizzato non lo sostituisca. Se vengono forniti sia l'URL sia
il comando, devono superare il controllo entrambi. `retries` conta i tentativi;
`interval` è il ritardo tra tentativi falliti.

```typescript
import { Deployer } from '@xec-sh/ops';

const deployer = Deployer.create({
  name: 'api', targets: ['web-1.example.com'], strategy: 'rolling',
  healthCheck: { url: 'https://{{target}}/health', timeout: 5000, retries: 3, interval: 1000 },
  hooks: {
    deploy: async ctx => {
      await ctx.exec`deployment-tool --target ${ctx.target} --version ${ctx.version}`;
    },
  },
});
console.log(await deployer.deploy('v1.2.3'));
```

`healthCheck.command` è sorgente shell locale attendibile. Un segnaposto
`{{target}}` non quotato viene sostituito con un argomento dotato di quoting
shell. Non racchiudere quel segnaposto con ulteriori virgolette di shell. Preferisci
`verify` e un normale template `ctx.exec` o un vettore letterale di argomenti per
controlli più complessi.

## Hook {#hooks}

| Hook | Quando |
| --- | --- |
| `beforeDeploy` | Prima del deployment del target. |
| `deploy` | Azione di deployment obbligatoria. |
| `verify` | Verifica opzionale; restituire false fa fallire il target. |
| `afterDeploy` | Dopo una verifica riuscita. |
| `rollback` | Ripristino esplicito dopo il fallimento di un target. |
| `onError` | Gestione dell'errore dopo che il ripristino si è concluso. |

Il contesto contiene `target`, `version`, `previousVersion`, `attempt`, `signal`,
`exec`, `healthCheck()` e `log()`. I template applicano l'escape ai dati
sostituiti. I comandi stringa restano supportati come sorgente shell
attendibile. Entrambe le forme restituiscono una promise dell'`ExecutionResult`
di Core e rifiutano in caso di uscita inattesa diversa da zero.

Tutti i comandi `ctx.exec` avviati vengono attesi con join prima che
l'operazione dell'hook si completi. Usa un `Command` con
`throwOnNonZeroExit: false` per un risultato atteso diverso da zero. `env` e
`cwd` nella configurazione di deployment si applicano ai comandi locali degli
hook.

## Rollback {#rollback}

Il fallimento di un target invoca il suo hook di rollback configurato soltanto
dopo che l'operazione originale si è conclusa. Il ripristino riceve un nuovo
ambito di cancellazione limitato. `rolledBack: true` indica che quell'hook è
stato completato con successo; `rollbackError` e `handlerError` espongono gli
eventuali fallimenti del ripristino o del gestore di errori.

Il metodo esplicito `deployer.rollback()` ridistribuisce l'ultima versione nota
come valida tramite gli hook di deployment. Dopo un deployment riuscito è la
versione riuscita precedente; dopo un deployment fallito è l'ultima versione
riuscita. La cronologia delle versioni risiede in memoria e un primo deployment
fallito non ha alcuna versione valida precedente da ripristinare.

## Risultato {#result}

`success` richiede risultati positivi per ogni target. `targets` mantiene l'ordine
configurato e include i campi di errore, durata e ripristino. `summary` conta i
target totali, i target riusciti, i fallimenti e gli hook di rollback riusciti.

## Cancellazione {#cancellation}

`deploy(version, { signal })` e `rollback({ signal })` accettano un `AbortSignal`.
I comandi Core ereditano la cancellazione e una scadenza per target (`timeout`,
cinque minuti per impostazione predefinita). Gli hook personalizzati devono
passare `ctx.signal` al lavoro asincrono. L'operazione attende la pulizia degli
hook e il completamento dei comandi nativi; non restituisce successo finché sono
ancora in esecuzione.
