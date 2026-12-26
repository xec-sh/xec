---
sidebar_position: 5
sidebar_label: "Controlli di integrità"
title: "Framework per i controlli di integrità"
description: "Controlli asincroni HTTP, TCP, tramite comando e personalizzati con cancellazione esplicita"
slug: "/it/docs/ops/health"
locale: "it"
canonicalId: "ops/health"
canonicalSha256: "3c5364b479a33a79"
---

# Framework per i controlli di integrità {#health-check-framework}

`HealthChecker` valuta le osservazioni dichiarate e restituisce un risultato per ciascun controllo. I controlli vengono eseguiti in modo concorrente per impostazione predefinita; `run({ sequential: true })` li esegue nell'ordine in cui sono dichiarati.

## Utilizzo {#usage}

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .http('https://api.example.com/health', { status: 200, timeout: 5000 })
  .tcp('db.example.com', 5432, { timeout: 3000 })
  .command({ command: 'docker', args: ['ps', '--format', '{{.Names}}'], shell: false }, { contains: 'api' })
  .run();
console.log(report.healthy, report.checks);
```

## Tipi di controllo {#check-types}

### HTTP {#http}

`http(url, options)` confronta lo stato della risposta con `status` (predefinito 200). L'opzione facoltativa `contains` verifica anche il corpo della risposta. `method`, `headers` e `body` vengono passati a fetch. Il timeout copre gli header della risposta e la lettura del corpo; il valore predefinito è dieci secondi.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .http('https://api.example.com/health', { status: 200, contains: '"ok":true', timeout: 5000 })
  .run();
console.log(report.summary);
```

### TCP {#tcp}

`tcp(host, port, { timeout })` segnala se è possibile stabilire una connessione TCP. Non autentica né convalida il protocollo del servizio. Il socket viene chiuso prima che il controllo si risolva. Il timeout predefinito è cinque secondi.

### Comando {#command}

`command(source, options)` accetta una sorgente shell attendibile o un `Command` core con `args` letterali. Il comando utilizza il motore di esecuzione asincrono comune di Xec. La sua scadenza predefinita è dieci secondi.

Sia `exitCode` (predefinito zero) sia l'opzionale `contains` devono corrispondere. È possibile attendersi uno stato diverso da zero, ma questo non aggira mai il predicato sull'output. Un comando annullato o terminato da un segnale non è integro. Il predicato legge l'output esatto del protocollo; i messaggi diagnostici restano sanitizzati.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .command({ command: 'git', args: ['rev-parse', '--is-inside-work-tree'], shell: false }, {
    exitCode: 0, contains: 'true', timeout: 5000, cwd: process.cwd(),
  }).run();
console.log(report.healthy);
```

Le opzioni del comando accettano anche `env`, `cwd` e `signal`. Preferisci vettori di argomenti alle stringhe shell interpolate quando i valori provengono dalla configurazione o dagli utenti.

### Personalizzato {#custom}

Un controllo personalizzato restituisce un booleano oppure una stringa che indica un risultato integro con quel messaggio. Riceve il segnale di cancellazione facoltativo dell'esecuzione. Il lavoro asincrono personalizzato deve cooperare con la cancellazione.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .custom('version', async signal => {
    const response = await fetch('https://api.example.com/version', { signal });
    if (!response.ok) { await response.body?.cancel(); return false; }
    return (await response.text()).startsWith('1.');
  }).run({ signal: AbortSignal.timeout(5000) });
console.log(report.healthy);
```

## Attesa del ripristino {#wait-until-healthy}

```typescript
import { HealthChecker } from '@xec-sh/ops';

const checker = HealthChecker.create().tcp('127.0.0.1', 8080);
const report = await checker.waitUntilHealthy({ timeout: 60_000, interval: 1000 });
console.log(report.summary);
```

Il polling utilizza una scadenza complessiva unica, che include i controlli attivi e i ritardi di retry. Non esegue un ulteriore controllo illimitato dopo la scadenza. Il `signal` di un chiamante annulla il polling e i comandi attivi. La cancellazione rigetta l'esecuzione anziché mascherarsi da normale osservazione non integra.

## Struttura del report {#report-structure}

Il report contiene `healthy`, `timestamp`, la `duration` totale, `checks` ordinati e un riepilogo dei conteggi sani/non sani. Ogni controllo ha `name`, `healthy`, `duration` e gli opzionali `message` o `error`. Un checker vuoto non contiene osservazioni; dichiara i controlli richiesti dalla tua politica di readiness prima di trattare un report come prova di disponibilità.
