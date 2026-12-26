---
sidebar_position: 2
title: "Esecuzione nei pod"
description: "Eseguire comandi all'interno dei pod Kubernetes con Xec"
slug: "/it/docs/targets/kubernetes/pod-execution"
locale: "it"
canonicalId: "targets/kubernetes/pod-execution"
canonicalSha256: "7fe9f32da19637d7"
---

# Esecuzione nei pod {#pod-execution}

L'esecuzione dei comandi in un pod passa attraverso `kubectl exec`. Questa pagina descrive le opzioni che modellano tale chiamata: selezione del pod, TTY/stdin, esecuzione shell rispetto a raw, ambiente e directory di lavoro, timeout e gestione degli errori. Vedi [Panoramica del target Kubernetes](./overview.md) per le basi di `$.k8s(...)` e [Pod multi-container](./multi-container.md) per indirizzare un container specifico.

## Esecuzione diretta nel pod {#direct-pod-execution}

```typescript
import { $ } from '@xec-sh/core';

const processes = await $.k8s({
  pod: 'web-server-abc123',
  namespace: 'production',
})`ps aux`.text();

console.log(processes);
```

## Utilizzo di un'istanza di pod {#using-a-pod-instance}

Per più comandi sullo stesso pod, ottieni un handle una sola volta:

```typescript
const pod = $.k8s({ namespace: 'default' }).pod('my-app-pod');

const hostname = await pod.exec`hostname`.text();
const processes = await pod.exec`ps aux | grep node`;

console.log(`Pod: ${hostname}`);
```

## Selezione del pod per etichetta {#pod-selection-by-label}

Un valore `pod` che inizia con `-l` viene risolto nel nome di un pod corrispondente prima che venga eseguita la chiamata exec: l'adapter cerca il primo pod che corrisponde al selettore ed esegue al suo interno, non sul selettore stesso:

```typescript
await $.k8s({
  pod: '-l app=web,env=production',
  namespace: 'production',
})`systemctl status nginx`;
```

Non esiste corrispondenza tramite glob o regex sui nomi dei pod: un valore `pod` privo del prefisso `-l` viene usato come nome letterale del pod.

## TTY e Stdin {#tty-and-stdin}

```typescript
// Full interactive TTY (implies stdin)
await $.k8s({ pod: 'debug-pod', tty: true })`top -b -n 1`;

// Explicitly disable stdin (no -i passed to kubectl)
await $.k8s({ pod: 'worker-pod', stdin: false })`batch-process --config /app/config.json`;
```

`kubectl exec` riceve `-i` per impostazione predefinita ogni volta che `stdin` non è esplicitamente `false` — i comandi semplici vengono già eseguiti con stdin collegato. `tty: true` aggiunge anche `-t` e implica sempre `-i`, indipendentemente dall'opzione `stdin`.

## Flag personalizzati di kubectl {#custom-kubectl-flags}

`execFlags` accoda argomenti raw all'invocazione di `kubectl exec`:

```typescript
await $.k8s({
  pod: 'my-pod',
  execFlags: ['--request-timeout=30s'],
})`long-running-command`;
```

## Esecuzione shell vs. raw {#shell-vs-raw-execution}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
// Through a shell — interpolated values are quoted for it
await pod.exec`ps aux | grep node | wc -l`;
await pod.exec`echo $HOME`;                 // shell expands this

const userInput = 'x; rm -rf /tmp/*';
await pod.exec`echo ${userInput}`;          // safe: shell-escaped, printed literally
await pod.raw`echo ${userInput}`;           // unsafe: spliced into the command as-is
```

Entrambe vengono comunque eseguite attraverso una shell nel pod (pipe, `&&` e reindirizzamenti funzionano in entrambe) — la differenza riguarda esclusivamente il fatto che i valori interpolati `${}` vengano prima sottoposti a escape. `exec` è il comportamento predefinito ed è sicuro per valori non attendibili; usa `raw` solo per valori di cui ti fidi già o che sono pensati come sintassi di shell.

## Ambiente e directory di lavoro {#environment-and-working-directory}

`namespace` e `container` vengono impostati una sola volta, al momento di `$.k8s(...)` o dello shorthand — non possono essere modificati tramite concatenamento. `env` e `cwd` invece sì:

```typescript
const configured = $.k8s({ pod: 'my-pod' })
  .env({ DATABASE_URL: 'postgres://localhost:5432/mydb' })
  .cd('/app');

await configured`echo "DB: $DATABASE_URL" && pwd`;
```

Entrambi arrivano al pod come preludio di shell (`cd ... && export ... && <command>`) — vengono eseguiti all'interno del pod, non sulla macchina che esegue Xec.

## Timeout e nuovi tentativi {#timeouts-and-retries}

```typescript
const longRunning = $.k8s({ pod: 'batch-processor' }).timeout(300_000); // ms
await longRunning`large-batch-job --input /data/large-file.csv`;

const resilient = $.k8s({ pod: 'api-pod' }).retry({
  maxRetries: 3,
  initialDelay: 1000,
});
await resilient`curl -f http://external-api/data`;
```

## Streaming dell'output {#streaming-output}

`ProcessPromise` supporta l'iterazione asincrona per riga per qualsiasi comando di lunga durata, incluso Kubernetes:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const tail = pod.exec`tail -f /var/log/app.log`;

for await (const line of tail) {
  if (line.includes('ERROR')) console.error(line);
}
```

Esci dal ciclo e chiama `tail.kill()` per arrestarlo. Nello specifico per i log del pod (a differenza di un comando in streaming arbitrario), preferisci `pod.streamLogs()` / `pod.follow()` — vedi [Streaming dei log](./log-streaming.md).

## Gestione degli errori {#error-handling}

```typescript
import { ExecutionError } from '@xec-sh/core';

try {
  await $.k8s({ pod: 'worker-pod' })`failing-command`;
} catch (error) {
  if (error instanceof ExecutionError && error.code === 'KUBERNETES_ERROR') {
    console.log('kubectl failed:', error.message);
    console.log('stderr:', error.details?.stderr);
  }
}
```

Usa `.nothrow()` per ottenere un risultato anziché un'eccezione lanciata:

```typescript
const result = await $.k8s({ pod: 'test-pod' })`risky-operation`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed with code:', result.exitCode);
  console.log('Error:', result.stderr);
}
```

## Verifica della disponibilità del pod {#checking-pod-readiness}

`isPodReady` e `getPodFromSelector` risiedono sull'adapter, non sul contesto del pod — accedivi tramite `$.getAdapter('kubernetes')`:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

if (await k8s.isPodReady('my-pod', 'default')) {
  await $.k8s({ pod: 'my-pod' })`echo ready`;
}
```
