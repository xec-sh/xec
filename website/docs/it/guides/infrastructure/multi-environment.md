---
sidebar_position: 3
title: "Lavorare tra più ambienti"
description: "Condividi passaggi tipizzati tra target locali, SSH, Docker e Kubernetes"
slug: "/it/docs/guides/infrastructure/multi-environment"
locale: "it"
canonicalId: "guides/infrastructure/multi-environment"
canonicalSha256: "21625d0d71af98a5"
---

# Lavorare tra più ambienti {#working-across-environments}

Xec usa un'unica interfaccia di comando per processi locali, host SSH, container
Docker e pod Kubernetes. Condividi il passaggio del comando, poi seleziona il suo target
nel punto di chiamata. Gli esempi presumono che gli host, i container e i pod indicati
esistano già e che il chiamante vi abbia accesso.

## Un passaggio è una funzione che accetta un motore {#a-step-is-a-function-that-takes-an-engine}

Un passaggio condiviso richiede soltanto l'interfaccia di comando invocabile. I contesti dei target espongono
operazioni aggiuntive come i trasferimenti SSH o i log di Kubernetes.

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type CommandTarget = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;

async function diskFree(target: CommandTarget): Promise<string> {
  return target`df -Pk /`.text();
}

await diskFree($);
await diskFree($.ssh('deploy@web-1'));
await diskFree($.docker('api'));
await diskFree($.k8s({ pod: 'api-pod', namespace: 'prod', context: 'production' }));
```

## Eseguire un passaggio su più target {#running-one-step-against-many-targets}

`parallel` avvia comandi lazy con il limite di concorrenza dichiarato e ne attende
i risultati. Una sonda di sola lettura sull'intera flotta può ispezionare ogni target in un'unica esecuzione.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2', 'web-3', 'web-4'];
const outcome = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 }
);

console.log(`${outcome.succeeded.length} active, ${outcome.failed.length} failed`);
```

Il comportamento predefinito `stopOnError: false` raccoglie sia i comandi rifiutati sia i risultati
non-zero restituiti. `.nothrow()` preserva il risultato di un comando fallito per l'ispezione.

### Identificare quale target è fallito {#naming-which-target-failed}

`results` preserva l'ordine di input. Un fallimento può contenere un risultato di esecuzione oppure
un errore sollevato prima che il comando potesse completarsi.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2'];
const outcome = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 }
);

for (const [index, result] of outcome.results.entries()) {
  if (result instanceof Error) {
    console.error(hosts[index], result.message);
  } else if (!result.ok) {
    console.error(hosts[index], result.exitCode, result.stderr);
  }
}
```

### Fermarsi al primo target difettoso {#stopping-at-the-first-bad-target}

Usa `stopOnError` con concorrenza pari a uno per un rollout sequenziale. I comandi che
sono già stati avviati possono completarsi normalmente. Mantieni lazy i comandi in ingresso così che il
limite controlli quando vengono avviati.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2'];
const rollout = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`).cd('/srv/app')`./deploy.sh`.nothrow()),
  { maxConcurrent: 1, stopOnError: true }
);

if (rollout.failed.length > 0) {
  throw new Error(`Stopped after ${rollout.succeeded.length} successful deployments`);
}
```

## Ripetere un passaggio instabile {#retrying-a-flaky-step}

`retry` classifica i risultati dei comandi usando `isRetryable`. Questo esempio ripete una
richiesta di readiness di sola lettura per specifici errori curl. Una perdita di connessione SSH
con esito remoto sconosciuto viene propagata al chiamante per l'ispezione.

```typescript
import { $, retry, RetryError } from '@xec-sh/core';

const web = $.ssh('deploy@web-1');
try {
  await retry(
    () => web`curl --fail --silent --show-error --max-time 5 http://localhost:8080/health`,
    {
      maxRetries: 5,
      initialDelay: 500,
      maxDelay: 4000,
      isRetryable: result => [7, 22, 28].includes(result.exitCode),
    }
  );
} catch (error) {
  if (error instanceof RetryError) {
    console.error(`Readiness failed after ${error.attempts} attempts`);
    console.error(error.lastResult.stderr);
  }
  throw error;
}
```

Per le operazioni che modificano lo stato, determina l'esito del tentativo precedente e
il suo contratto di idempotenza prima di decidere se eseguire nuovamente.

## Fasi che dipendono l'una dall'altra {#stages-that-depend-on-each-other}

Per uno script breve, `await` rende esplicito l'ordine. I metodi pubblici di trasferimento
SSH condividono la configurazione del target e la gestione delle connessioni.

```typescript
import { $ } from '@xec-sh/core';

const web = $.ssh('deploy@web-1');
await $`npm ci`;
await $`npm run build`;
await web`mkdir -p /srv/app/candidate`;
await web.uploadDirectory('./dist', '/srv/app/candidate');
await web`test -f /srv/app/candidate/index.html`;
```

Per grafi di build riutilizzabili, usa i task Xec con `dependsOn`, concorrenza, matrice
e configurazione della cache. Per il deployment delle applicazioni, usa le operazioni condivise
di deployment e definisci le procedure di verifica salute e rollback dell'applicazione. [Configurazione
dei task](../../configuration/tasks/overview.md), [Operazioni di
deployment](../../ops/deploy.md)

## Condividere la configurazione tra target {#sharing-configuration-between-targets}

Crea un target configurato una sola volta e passalo ai passaggi che ne hanno bisogno.

```typescript
import { $ } from '@xec-sh/core';

export const web = (host: string) =>
  $.ssh(`deploy@${host}`).with({
    defaultCwd: '/srv/app',
    defaultEnv: { NODE_ENV: 'production' },
    timeout: '5m',
  });

console.log(await web('web-1')`node --version`.text());
```

`within()` limita l'ambito della configurazione a un'operazione asincrona, inclusi i suoi
task concorrenti.

```typescript
import { $, within } from '@xec-sh/core';

await within({ defaultEnv: { DEPLOY_ID: 'candidate-42' } }, async () => {
  await Promise.all([
    $`node -e 'console.log(process.env.DEPLOY_ID)'`,
    $`node --version`,
  ]);
});
```

## Cosa non ti offre questo approccio {#what-this-does-not-give-you}

Il ripristino specifico dell'applicazione richiede comunque una procedura dichiarata e un health
check. Un comando completato dimostra soltanto il proprio codice di uscita. Verifica la versione
distribuita e lo stato del servizio prima di registrare un rollout come accettato. I controller
persistenti possono basarsi su queste API di comando, task e deployment mantenendo la proprietà
del registro dell'applicazione e della relativa politica di ripristino.
