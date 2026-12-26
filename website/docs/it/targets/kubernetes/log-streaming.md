---
sidebar_position: 5
title: "Streaming dei log"
description: "Recupera o segui i log di Kubernetes con buffering limitato e completamento esplicito"
slug: "/it/docs/targets/kubernetes/log-streaming"
locale: "it"
canonicalId: "targets/kubernetes/log-streaming"
canonicalSha256: "fea44fe0cdf39fbd"
---

# Streaming dei log {#log-streaming}

Gli handle dei pod eseguono `kubectl logs` con namespace, contesto e kubeconfig selezionati
su `$.k8s(...)`. Il recupero una tantum restituisce testo; lo streaming espone un handle con
completamento osservabile e arresto atteso.

## Recupero statico {#static-retrieval}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const logs = await pod.logs({ tail: 100, timestamps: true });
console.log(logs);

// Requires an actual previous container instance.
const previous = await pod.logs({ previous: true, tail: 200 });
```

`pod.logs()` non segue i log in tempo reale. Un codice di uscita diverso da zero di kubectl rigetta la promise con
`ExecutionError` e `code: 'KUBERNETES_ERROR'`.

## Streaming in tempo reale {#real-time-streaming}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const stream = await pod.streamLogs(
  line => process.stdout.write(line),
  { follow: true, tail: 10, maxBuffer: 1024 * 1024 }
);

try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

La callback riceve righe complete, incluso il carattere di nuova riga originale. Righe vuote,
spazi bianchi e sequenze UTF-8 suddivise tra chunk nativi vengono preservati. Una
riga finale non terminata viene consegnata una sola volta senza aggiungere una nuova riga. Eventuale trimming o
formattazione spetta al chiamante.

`stream.completion` si risolve o rigetta dopo che il processo figlio e il relativo output sono terminati.
Rigetta in caso di uscita con errore, errore nella callback, annullamento, scadenza del timeout o limite del buffer.
`await stream.stop()` richiede la terminazione e attende quello stesso completamento;
chiamate ripetute condividono il risultato. L'arresto intenzionale non genera un
errore kubectl, ma un errore già osservato rimane un fallimento.

`follow()` abilita `follow: true`; le sue opzioni omettono `follow` e `previous`:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const stream = await pod.follow(line => process.stdout.write(line), {
  tail: 20, timestamps: true,
});

// When the owning operation is finished:
await stream.stop();
```

## Scadenze e annullamento {#deadlines-and-cancellation}

Gli stream in modalità follow non hanno una scadenza predefinita. `timeout` è espresso in millisecondi; `0`
lo disabilita. Gli stream non follow utilizzano la scadenza configurata sull'adattatore. `maxBuffer`
limita ogni riga di log e lo stderr acquisito, invece di trattenere l'intero stream in memoria.
Il raggiungimento di un limite o di una scadenza arresta il processo kubectl gestito prima che il completamento rigetti.

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const cancellation = new AbortController();
const stream = await pod.follow(line => process.stdout.write(line), {
  signal: cancellation.signal,
  timeout: 60_000,
  maxBuffer: 1024 * 1024,
});

try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

Passa l'`AbortSignal` dell'operazione proprietaria quando integri questa API. In uno script CLI
Xec, `getExecutionSignal()` espone l'ambito di annullamento cooperativo del comando;
non installare gestori di segnali di processo in competizione.

## Streaming specifico per container {#container-specific-streaming}

```typescript
const multiPod = $.k8s({ namespace: 'production' }).pod('multi-container-pod');
const stream = await multiPod.follow(line => process.stdout.write(line), {
  container: 'nginx', tail: 50,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

## Forma adattatore a basso livello {#low-level-adapter-form}

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;
const stream = await k8s.streamLogs('web-server-pod', line => process.stdout.write(line), {
  namespace: 'production', context: 'production-cluster',
  follow: true, timestamps: true,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

## Pod multipli {#multiple-pods}

Non esiste un'aggregazione integrata. Gestisci la proprietà di ogni stream, collega i gestori di completamento e
attendi tutti gli arresti. Il blocco `finally` gestisce anche il caso in cui uno stream successivo fallisca
all'avvio dopo che uno precedente è già stato aperto.

```typescript
import type { K8sLogStream } from '@xec-sh/core';

async function streamAll(pods: string[], namespace: string, signal: AbortSignal) {
  const streams: K8sLogStream[] = [];
  try {
    for (const name of pods) {
      streams.push(await $.k8s({ namespace }).pod(name).follow(
        line => process.stdout.write(`[${name}] ${line}`), { signal, tail: 50 },
      ));
    }
    await Promise.all(streams.map(stream => stream.completion));
  } finally {
    await Promise.allSettled(streams.map(stream => stream.stop()));
  }
}
```

## Best practice {#best-practices}

- Limita `tail` per ridurre la cronologia iniziale recapitata prima di seguire i nuovi log.
- Osserva `completion`; ricevere un handle non garantisce che uno stream resti sano.
- Attendi `stop()` prima di rilasciare le risorse possedute dalla tua operazione.
- `previous: true` richiede un'istanza precedente effettiva del container; non è previsto alcun fallback.
