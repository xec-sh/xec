---
title: "Estendere Xec"
description: "Comporre ed estendere il motore senza un sistema di plugin"
slug: "/it/docs/core/execution-engine/api/extensions"
locale: "it"
canonicalId: "core/execution-engine/api/extensions"
canonicalSha256: "c6816b4bd65e1f94"
---

# Estendere Xec {#extending-xec}

Xec non dispone di un sistema di plugin, ed è una scelta intenzionale. `$` è una
funzione e `$.with()` restituisce un altro `$`, quindi i modi con cui già componi
funzioni e oggetti in TypeScript sono gli stessi con cui estendi Xec. Non c'è
nulla da registrare e nulla di ciò che costruisci può essere compromesso da una
modifica al contratto di un plugin.

Questa pagina illustra i quattro punti di estensione esistenti: motori
configurati, wrapper, eventi e configurazione a livello di processo.

## Motori configurati {#configured-engines}

`$.with(config)` restituisce un nuovo motore che include le tue impostazioni.
L'originale rimane invariato, quindi un preset è semplicemente un valore che
puoi esportare e condividere.

```typescript
import { $ } from '@xec-sh/core';

export const production = $.with({
  cwd: '/srv/app',
  env: { NODE_ENV: 'production' },
  timeout: 60_000,
});

await production`pnpm build`;
```

I preset si compongono, perché anche il risultato di `.with()` espone `.with()`:

```typescript
import { $ } from '@xec-sh/core';

const production = $.cd('/srv/app').env({ NODE_ENV: 'production' });
const patient = production.with({ timeout: 300_000 });
await patient`pnpm build`;
```

La stessa chiamata seleziona un target, ed è così che un preset diventa specifico
per un ambiente:

```typescript
export const web1 = $.ssh('deploy@web-1').with({ defaultCwd: '/srv/app' });
```

## Wrapper {#wrappers}

Per aggiungere comportamento invece di configurazione, avvolgi `$`. È una normale
funzione, quindi un wrapper è una normale funzione.

```typescript
import { $ } from '@xec-sh/core';

/** Run a command, and log how long it took. */
export async function timed(strings: TemplateStringsArray, ...values: unknown[]) {
  const started = performance.now();
  const result = await $(strings, ...values);
  console.log(`${result.command} took ${Math.round(performance.now() - started)}ms`);
  return result;
}

await timed`npm run build`;
```

Per qualsiasi operazione che non sia per singolo comando — una fase di deploy,
un controllo di integrità, un rilascio — scrivi una semplice funzione async che
accetta un motore. Funzionerà poi su qualsiasi ambiente senza sapere quale ha
ricevuto:

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type CommandTarget = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;

export async function restart(target: CommandTarget, service: string) {
  await target`systemctl restart ${service}`;
  return target`systemctl is-active ${service}`.text();
}

await restart($.ssh({ host: 'web-1', username: 'deploy' }), 'api');
```

Quella firma — accetta un motore, restituisce un risultato — è l'intero modello
di estensione. È il motivo per cui un passaggio scritto per un ambiente viene
eseguito invariato su un altro.

## Eventi {#events}

Il motore emette eventi per comandi, connessioni, trasferimenti e caching. Usali
per logging, metriche e audit trail.

```typescript
import { $ } from '@xec-sh/core';

$.on('command:start', event => {
  console.log(`→ ${event.command}`);
});

$.on('command:complete', event => {
  console.log(`✓ ${event.command} (${event.duration}ms)`);
});

$.on('command:error', event => {
  console.error(`✗ ${event.command}: ${event.error}`);
});
```

I valori sensibili vengono mascherati prima che un evento venga emesso, quindi un
listener che scrive su un log non può far trapelare una password comparsa in un
comando.

### Nomi degli eventi {#event-names}

| Gruppo | Eventi |
|---|---|
| Comandi | `command:start`, `command:complete`, `command:error`, `command:retry` |
| SSH | `ssh:connect`, `ssh:disconnect`, `ssh:execute`, `ssh:reconnect`, `ssh:key-validated`, `ssh:pool-metrics`, `ssh:pool-cleanup`, `ssh:tunnel-created`, `ssh:tunnel-closed` |
| Docker | `docker:run`, `docker:exec` |
| File | `file:read`, `file:write`, `file:delete`, `transfer:start`, `transfer:complete`, `transfer:error` |
| Connessioni | `connection:open`, `connection:close` |
| Cache | `cache:hit`, `cache:miss`, `cache:set`, `cache:evict` |
| Nuovi tentativi | `retry:attempt`, `retry:success`, `retry:failed` |
| File temporanei | `temp:create`, `temp:cleanup` |

### Pattern e filtri {#patterns-and-filters}

`onFiltered` accetta un carattere jolly `*` e un predicato opzionale che decide
se il listener deve essere eseguito.

```typescript
import { $ } from '@xec-sh/core';

$.onFiltered('ssh:*', event => console.log(event.adapter, event.timestamp));
$.onFiltered('command:complete', event => console.log(event.command, event.duration), event => event.duration > 1000);
```

I listener sono fortemente tipizzati per evento, quindi `event.duration` su un
`command:complete` e `event.host` su un `ssh:connect` sono entrambi verificati in
fase di compilazione.

## Configurazione a livello di processo {#process-wide-configuration}

`configure()` imposta i valori predefiniti per il `$` predefinito. Chiamalo una
sola volta, all'avvio.

```typescript
import { configure } from '@xec-sh/core';

configure({
  defaultTimeout: 30_000,
  throwOnNonZeroExit: true,
});
```

Preferisci `$.with()` quando possibile. `configure()` modifica uno stato
globale, quindi è adatto al punto di ingresso di un programma ma errato per una
libreria.

Per modificare la configurazione per una sola parte di un programma anziché per
intero, usa `within()`, che confina la modifica al proprio ambito anche tra
task concorrenti:

```typescript
import { within, $ } from '@xec-sh/core';

await within(async () => {
  $.defaults({ env: { DEBUG: '1' } });
  await $`npm test`;      // sees DEBUG
});

await $`npm test`;        // does not
```

## Adapter personalizzati {#custom-adapters}

`$.registerAdapter(name, adapter)` esiste, ma `BaseAdapter` non fa parte
dell'API pubblica, quindi al momento non è possibile scrivere un adapter al di
fuori di questo pacchetto. Se hai bisogno che Xec raggiunga un ambiente non
supportato, apri una issue invece di aggirare il limite — un nuovo ambiente
rappresenta una modifica al contratto core e va esaminato come tale.

Per eseguire oggi qualcosa per cui Xec non dispone di un adapter, avvolgi la CLI
dello strumento stesso in una funzione che accetta un motore, come mostrato nella
sezione [Wrapper](#wrappers). Ciò mantiene uniforme il punto di chiamata senza
fingere che l'ambiente sia nativo.
