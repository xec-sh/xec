---
title: "Aggregazione dei log"
description: "Ispeziona e correla i log tramite i target configurati di Xec"
slug: "/it/docs/recipes/maintenance/log-aggregation"
locale: "it"
canonicalId: "recipes/maintenance/log-aggregation"
canonicalSha256: "4000ad360e6f2b9f"
source_files:
  - apps/xec/src/commands/logs.ts
  - packages/ops/src/config/target-resolver.ts
---

# Aggregazione dei log {#log-aggregation}

## Problema {#problem}

Un incidente può coinvolgere file locali, host SSH, container Docker e pod Kubernetes. Gli operatori hanno bisogno di una selezione esplicita delle sorgenti e di timestamp utili senza dover ricostruire il sistema di logging dell'applicazione all'interno di uno script di distribuzione.

## Soluzione {#solution}

Usa il comando `logs` di Xec per l'ispezione. Un servizio di raccolta e archiviazione configurato separatamente gestisce la consegna durevole, la retention e gli avvisi. Visualizzare uno stream non è la prova che ogni record abbia raggiunto l'archiviazione durevole.

## Esempio rapido {#quick-example}

```bash
xec logs hosts.web-1 /var/log/app.log --tail 100 --timestamps
xec logs containers.app --tail 100 --timestamps
xec logs pods.api --tail 100 --timestamps
```

## Ricette complete di aggregazione dei log {#complete-log-aggregation-recipes}

### Configurazione {#configuration}

```yaml
version: '1.0'
targets:
  hosts:
    web-1:
      type: ssh
      host: web-1.example.com
      user: observer
    web-2:
      type: ssh
      host: web-2.example.com
      user: observer
  containers:
    app:
      type: docker
      container: app-container
  pods:
    api:
      type: kubernetes
      pod: api-server
      namespace: production
      context: production-cluster
tasks:
  follow-logs:
    command: xec run scripts/follow-logs.ts
  setup-logging:
    command: xec run scripts/setup-logging.ts
```

Fornisci separatamente le credenziali dei target e i permessi di lettura. I comandi dei log Docker e Kubernetes vengono eseguiti sul controller che dispone del client corrispondente; non vengono eseguiti all'interno del container target.

### Aggregazione dei log da più sorgenti {#multi-source-log-aggregation}

Per una vista delimitata dell'incidente, usa un pattern di target tra virgolette:

```bash
xec logs 'hosts.web-*' /var/log/app.log --tail 100 --aggregate --prefix
```

L'aggregazione ordina i timestamp riconosciuti; non inventa la sincronizzazione degli orologi. Le righe prive di un timestamp riconosciuto rimangono associate alla rispettiva sorgente. L'ispezione multi-target preserva l'output riuscito e fa fallire il comando se una qualsiasi delle sorgenti selezionate fallisce. Esamina la diagnostica di ciascuna sorgente prima di dichiarare una copertura completa.

Per uno script rigoroso, attendi un comando per ciascuna sorgente dichiarata. Il fallimento di un singolo target rigetta il comando:

```typescript
// scripts/collect-logs.ts
await $`xec logs hosts.web-1 /var/log/app.log --tail 100 --timestamps`;
await $`xec logs containers.app --tail 100 --timestamps`;
await $`xec logs pods.api --tail 100 --timestamps`;
```

Per seguire le stesse sorgenti, lascia che il ciclo di vita di esecuzione condiviso gestisca tutti e tre i processi CLI:

```typescript
// scripts/follow-logs.ts
await $.parallel.all([
  $`xec logs hosts.web-1 /var/log/app.log --follow --prefix`,
  $`xec logs containers.app --follow --prefix`,
  $`xec logs pods.api --follow --prefix`
], { maxConcurrency: 3 });
```

### Configurazione dello stack di logging centralizzato {#setup-centralized-logging-stack}

Mantieni una dichiarazione di distribuzione verificata nell'applicazione. Blocca le versioni delle immagini del collector e dello storage, limita gli indirizzi di ascolto, configura l'autenticazione e definisci lì gli healthcheck e i volumi persistenti. Xec avvia e verifica tale dichiarazione:

```typescript
// scripts/setup-logging.ts
await $`docker compose -f observability/compose.yaml config --quiet`;
await $`docker compose -f observability/compose.yaml up -d --wait --wait-timeout 120`;
// This project-owned command sends a unique probe and verifies it in the store.
await $`npm run verify:log-delivery`;
```

`up --wait` verifica gli healthcheck dei container dichiarati. Solo la sonda di consegna dell'applicazione può stabilire l'ingestion end-to-end; nessuna configurazione ELK o Loki viene generata implicitamente da Xec.

### Analisi dei log e avvisi {#log-analysis-and-alerting}

Per un file NDJSON dell'applicazione già acquisito, convalida ogni record prima di conteggiarlo. Questo esempio riporta solo i conteggi; non inoltra messaggi di log potenzialmente sensibili a un altro servizio.

```typescript
// scripts/analyze-logs.ts
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

const file = args[0];
if (!file) throw new Error('Pass an application NDJSON log file');
const input = createReadStream(file, { encoding: 'utf8' });
const lines = createInterface({ input, crlfDelay: Infinity });
const counts = new Map<string, number>();
let records = 0;
try {
  for await (const line of lines) {
    if (!line.trim()) continue;
    const record: unknown = JSON.parse(line);
    if (!record || typeof record !== 'object' || !('level' in record) || typeof record.level !== 'string') {
      throw new Error(`Invalid structured record after ${records} accepted records`);
    }
    counts.set(record.level, (counts.get(record.level) ?? 0) + 1);
    records++;
  }
} finally {
  lines.close();
  input.destroy();
}
console.log(JSON.stringify({ records, counts: Object.fromEntries(counts) }));
```

Le soglie di allerta, le credenziali di notifica e la deduplicazione appartengono al sistema di monitoraggio. Un file malformato fa fallire questa analisi anziché ridurre silenziosamente il conteggio degli errori osservati.

## Esempi d'uso {#usage-examples}

```bash
xec logs hosts.web-1 /var/log/app.log --grep ERROR --context 3
xec logs pods.api --previous --tail 100
xec follow-logs
xec run scripts/analyze-logs.ts .observations/app.ndjson
```

## Best practice {#best-practices}

- Usa record applicativi strutturati con sorgente, timestamp e ID di correlazione.
- Distingui il timestamp dell'evento dal tempo di ingestion e registra l'incertezza dell'orologio.
- Mantieni le politiche di retention e oscuramento nel collector/store, non in pulizie shell ad hoc.
- Verifica la consegna usando una sonda univoca prima di accettare una distribuzione del logging.
- Limita le query sugli incidenti e restringi l'accesso in lettura ai log.

## Risoluzione dei problemi {#troubleshooting}

### Volume elevato di log {#high-log-volume}

Ispeziona il backpressure del collector, il ritardo di ingestion e l'uso del disco. Modifica il livello di log dell'applicazione tramite la sua configurazione supportata. Non comprimere né eliminare file ancora gestiti da un writer in esecuzione.

```bash
docker compose -f observability/compose.yaml ps
docker compose -f observability/compose.yaml logs --tail 100
```

### Log mancanti {#missing-logs}

Controlla prima una sorgente specifica, poi il collector e infine la query sullo storage. Una sorgente fallita, un timestamp non valido e una query riuscita ma vuota sono osservazioni diverse. Preserva questa distinzione nei report degli incidenti.

## Argomenti correlati {#related-topics}

- [Controlli di integrità](health-checks.md)
- [Backup e ripristino](backup-restore.md)
- [Integrazione GitHub Actions](../integration/github-actions.md)
