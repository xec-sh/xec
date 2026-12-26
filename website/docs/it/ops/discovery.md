---
sidebar_position: 6
sidebar_label: "Rilevamento"
title: "Rilevamento dell'infrastruttura"
description: "Rilevamento asincrono limitato di container Docker, pod Kubernetes e target TCP"
slug: "/it/docs/ops/discovery"
locale: "it"
canonicalId: "ops/discovery"
canonicalSha256: "c6dcf5c0891e3233"
---

# Rilevamento dell'infrastruttura {#infrastructure-discovery}

`Discovery` legge le sorgenti configurate e restituisce descrizioni tipizzate dei target. Esegue i comandi locali Docker e kubectl attraverso il motore di esecuzione comune di Xec, utilizzando vettori di argomenti letterali. Non esegue il deploy di risorse né seleziona automaticamente i target per i comandi successivi.

## Utilizzo {#usage}

```typescript
import { Discovery } from '@xec-sh/ops';

const targets = await Discovery.create()
  .docker({ label: 'env=prod', status: 'running' })
  .kubernetes({ namespace: 'production', label: 'app=web', context: 'production' })
  .scan({ timeout: 30_000 });
console.log(targets);
```

## Sorgenti {#sources}

### Docker {#docker}

Le opzioni sono `label`, `name`, `status` (`running`, `exited` o `all`) e `network`. Diventano singoli argomenti di filtro per Docker. Richiedere container `exited` o `all` include nella query i container arrestati.

```typescript
import { Discovery } from '@xec-sh/ops';

const containers = await Discovery.create()
  .docker({ status: 'exited', label: 'managed-by=xec' })
  .scan();
console.log(containers.map(target => target.container));
```

### Kubernetes {#kubernetes}

Le opzioni sono `namespace`, `label`, `fieldSelector` e `context`. `Discovery` analizza la risposta dell'elenco dei pod e preserva namespace, identità del pod, etichette, fase, nodo e nomi dei container. Una risposta malformata costituisce un errore, non un cluster vuoto.

```typescript
import { Discovery } from '@xec-sh/ops';

const pods = await Discovery.create().kubernetes({
  namespace: 'production', context: 'prod-cluster',
  label: 'app=api', fieldSelector: 'status.phase=Running',
}).scan();
console.log(pods);
```

### SSH {#ssh}

`ssh({ hosts, port, timeout })` verifica la connettività TCP verso ciascun host esplicito. La porta predefinita è la 22 e il timeout per singolo host è di due secondi. Non espande intervalli CIDR, non esegue un handshake SSH, non autentica né verifica una chiave host. Un rilevamento riuscito non dimostra pertanto che un comando SSH sarà autorizzato.

```typescript
import { Discovery } from '@xec-sh/ops';

const hosts = await Discovery.create()
  .ssh({ hosts: ['10.0.1.1', '10.0.1.2'], port: 22, timeout: 2000 })
  .scan({ timeout: 10_000 });
console.log(hosts);
```

### Personalizzate {#custom}

Una sorgente personalizzata riceve il segnale di annullamento dell'operazione e restituisce `DiscoveredTarget[]`. Deve completare il proprio lavoro e la pulizia prima di restituire il risultato.

```typescript
import { Discovery, type DiscoveredTarget } from '@xec-sh/ops';

const discovery = Discovery.create().custom('inventory', async signal => {
  const response = await fetch('https://inventory.example.com/targets', { signal });
  if (!response.ok) { await response.body?.cancel(); throw new Error(`Inventory HTTP ${response.status}`); }
  const records = await response.json() as Array<{ id: string; host: string }>;
  return records.map((record): DiscoveredTarget => ({ id: record.id, type: 'custom', host: record.host }));
});
console.log(await discovery.scan());
```

## Risultati raggruppati {#grouped-results}

```typescript
import { Discovery } from '@xec-sh/ops';

const grouped = await Discovery.create().docker({ status: 'running' }).scanGrouped();
console.log(grouped.docker ?? []);
```

## Annullamento ed errori {#cancellation-and-failures}

`scan` e `scanGrouped` accettano `timeout` (predefinito 30 secondi), `signal`, `env` e `cwd`. L'ambiente può selezionare una particolare installazione degli strumenti; `context` di Kubernetes seleziona esplicitamente il cluster. Comandi e socket si stabilizzano prima che l'operazione restituisca il risultato.

Le sorgenti vengono eseguite in modo concorrente. Se una qualsiasi sorgente fallisce, il rilevamento attende tutte le sorgenti avviate e rifiuta l'operazione; ispeziona le cause dell'errore. Un risultato vuoto riuscito significa che le sorgenti interrogate non hanno restituito alcun target corrispondente. Non nasconde più eseguibili mancanti, errori di permesso, uscite dei comandi diverse da zero o JSON malformati. Le sorgenti personalizzate devono cooperare con il segnale fornito.

## Struttura dei target {#target-structure}

Ogni target contiene `id` e `type` (`docker`, `kubernetes`, `ssh` o `custom`). A seconda della sorgente può inoltre contenere `host`, `port`, `container`, `pod`, `namespace`, `labels` e `meta`. I valori di protocollo sono preservati esattamente, incluse le etichette; gli errori e gli eventi diagnostici vengono sanitizzati separatamente.
