---
sidebar_position: 5
title: "Operazioni batch SSH"
description: "Esecuzione di comandi su più host SSH"
slug: "/it/docs/targets/ssh/batch-operations"
locale: "it"
canonicalId: "targets/ssh/batch-operations"
canonicalSha256: "5a3da9f5184f7339"
---

# Operazioni batch SSH {#ssh-batch-operations}

## Panoramica {#overview}

Non esiste un'API dedicata per "esegui questo su N host". L'esecuzione multi-host si realizza con semplici `Promise.all`/`Promise.allSettled` su un elenco di contesti `$.ssh(host)`, oppure con `xec on` della CLI usando un pattern di target. (`$.batch()` esiste ma è estraneo a questo scopo: parallelizza un array di stringhe di comando o oggetti `Command` su un singolo target e restituisce direttamente una `Promise`, invece di essere invocabile come template taggato — `$.batch(hosts)\`cmd\`` non funziona.)

## Esecuzione su ogni host {#running-on-every-host}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com', 'web3.example.com'];

// Fails fast: rejects as soon as any host fails
const uptimes = await Promise.all(
  hosts.map(host => $.ssh(`deploy@${host}`)`uptime`.text())
);
uptimes.forEach((up, i) => console.log(`${hosts[i]}: ${up}`));
```

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

// Resilient: every host runs regardless of others failing
const settled = await Promise.allSettled(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl status nginx`.text())
);

for (const [i, result] of settled.entries()) {
  if (result.status === 'fulfilled') {
    console.log(`${hosts[i]}: ${result.value}`);
  } else {
    console.error(`${hosts[i]} failed:`, result.reason.message);
  }
}
```

`.nothrow()` è di solito più adatto rispetto a `Promise.allSettled` quando vuoi semplicemente ottenere il risultato di ogni host senza dover estrarre i valori da una promise rifiutata:

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

const results = await Promise.all(hosts.map(host => $.ssh(`deploy@${host}`)`uptime`.nothrow()));
const failed = results.filter(r => !r.ok);
```

## Limitazione della concorrenza {#limiting-concurrency}

Eseguire `Promise.all` su centinaia di host apre altrettante connessioni SSH contemporaneamente. Suddividi invece il lavoro in blocchi:

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

async function runWithConcurrency<T>(items: string[], limit: number, fn: (item: string) => Promise<T>): Promise<T[]> {
  const results: T[] = [];
  for (let i = 0; i < items.length; i += limit) {
    const chunk = items.slice(i, i + limit);
    results.push(...await Promise.all(chunk.map(fn)));
  }
  return results;
}

await runWithConcurrency(hosts, 5, host => $.ssh(`deploy@${host}`)`apt-get update`);
```

## Nuovo tentativo sugli host falliti {#retrying-failed-hosts}

`$.ssh(target).retry({ maxRetries, initialDelay, maxDelay })` riprova il comando su un singolo host in caso di errore (vedi [Panoramica SSH](./overview.md)). Usa i nuovi tentativi per operazioni i cui effetti possono essere ripetuti in sicurezza. Qui `command` è uno script shell di proprietà dell'applicazione. Per riprovare solo gli host falliti in un batch, ispeziona ogni risultato completato.

```typescript
async function withHostRetry(hosts: string[], command: string, maxAttempts = 3) {
  let remaining = hosts;
  const succeeded: string[] = [];

  for (let attempt = 1; attempt <= maxAttempts && remaining.length > 0; attempt++) {
    const results = await Promise.allSettled(
      remaining.map(host => $.ssh(`deploy@${host}`)`sh -c ${command}`)
    );

    const stillFailing: string[] = [];
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') succeeded.push(remaining[i]!);
      else stillFailing.push(remaining[i]!);
    });

    remaining = stillFailing;
    if (remaining.length > 0 && attempt < maxAttempts) {
      await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
    }
  }

  return { succeeded, failed: remaining };
}
```

## Esecuzione progressiva / sequenziale {#rolling--sequential-execution}

Per modifiche che non devono colpire tutti gli host contemporaneamente, esegui in ordine e interrompi al primo errore:

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

for (const host of hosts) {
  console.log(`Deploying to ${host}...`);
  await $.ssh(`deploy@${host}`)`
    cd /app &&
    git pull &&
    npm ci &&
    npm run build &&
    pm2 reload app
  `;
}
```

Racchiudi il corpo del ciclo in `try`/`catch` se gli host successivi devono comunque essere eseguiti dopo un fallimento.

## Dalla CLI {#from-the-cli}

`xec on` esegue un comando su uno o più host configurati. Un pattern di target contenente `*` o `{...}` viene espanso rispetto a `targets.hosts` in `.xec/config.yaml`:

```bash
xec on hosts.web-1 "uptime"
xec on "hosts.web-*" "systemctl status nginx" --parallel
xec on "hosts.*" --task deploy --parallel --max-concurrent 5 --fail-fast
```

`--parallel` esegue contemporaneamente sugli host corrispondenti (massimo predefinito 10 concorrenti, impostabile con `--max-concurrent`); senza di esso, gli host vengono eseguiti uno alla volta. `--fail-fast` interrompe l'avvio di nuovi host non appena uno fallisce (gli host già in esecuzione non vengono annullati). I pattern di target corrispondono ai nomi degli host — non esiste alcuna selezione basata su tag.

## Documentazione correlata {#related-documentation}

- [Panoramica SSH](./overview.md) - `.retry()` e altri metodi a catena per singolo comando
- [Configurazione della connessione](./connection-config.md) - dimensionamento del pool quando si distribuisce verso molti host
- [Autenticazione](./authentication.md) - credenziali per singolo host
