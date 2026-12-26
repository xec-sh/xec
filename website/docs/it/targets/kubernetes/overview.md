---
sidebar_position: 1
title: "Panoramica sul target Kubernetes"
description: "Esecuzione di comandi nei pod Kubernetes tramite kubectl exec, con targeting di pod/namespace/container e contesto multi-cluster"
slug: "/it/docs/targets/kubernetes/overview"
locale: "it"
canonicalId: "targets/kubernetes/overview"
canonicalSha256: "7c3f7ed6c488b883"
---

# Panoramica sul target Kubernetes {#kubernetes-target-overview}

## Panoramica {#overview}

I target Kubernetes eseguono comandi all'interno dei pod invocando `kubectl exec`. Xec non comunica direttamente con l'API di Kubernetes — guida il binario `kubectl` esattamente come faresti da un terminale. L'adattatore si trova in `packages/core/src/adapters/kubernetes/`.

## Prerequisiti {#prerequisites}

```bash
kubectl version --client
kubectl cluster-info
kubectl config current-context
```

L'adattatore cerca `kubectl` nei percorsi di installazione più comuni (Homebrew, Docker Desktop, percorsi Linux standard) e altrimenti ripiega su `kubectl` nel `PATH`. Imposta `kubectlPath` esplicitamente se il tuo si trova altrove.

## Esecuzione di base {#basic-execution}

```typescript
import { $ } from '@xec-sh/core';

// Shorthand: [namespace/]pod[:container]
await $.k8s('api-pod')`ls -la /app`;
await $.k8s('prod/api-7d9f')`hostname`;
await $.k8s('prod/api-7d9f:sidecar')`ps aux`;

// Object form — the only form that accepts every option
await $.k8s({ pod: 'api-pod', namespace: 'production', container: 'app' })`npm test`;
```

`$.k8s(target)` accetta esattamente un argomento, o la stringa abbreviata oppure un oggetto di opzioni — i due non possono essere combinati. Non esiste `.container(...)` da concatenare successivamente; impostalo nella chiamata iniziale o nel suffisso `:container` della forma abbreviata.

## Concatenazione {#chaining}

`$.k8s(...)` restituisce un contesto che puoi perfezionare prima di eseguire qualsiasi comando:

```typescript
const app = $.k8s({ pod: 'api-pod' })
  .cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30000)                              // milliseconds; duration strings such as '30s' also work
  .retry({ maxRetries: 3, initialDelay: 1000 });

await app`npm test`;
```

Ogni chiamata restituisce un nuovo contesto invece di mutare quello corrente, quindi si compone come gli altri adattatori. `.env(...)` si fonde con quanto già impostato; gli altri metodi sostituiscono i valori precedenti.

## L'API Pod {#the-pod-api}

`.pod(name)` restituisce un handle associato a un singolo pod, nel namespace già impostato sul contesto, con funzionalità aggiuntive rispetto al semplice exec:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');

await pod.exec`hostname`;                // through a shell, interpolated values quoted
await pod.raw`echo "no escaping here"`;  // values interpolated literally

await pod.logs({ tail: 100 });
await pod.portForward(8080, 80);
await pod.copyTo('./config.json', '/app/config.json');
```

Sia `pod.exec` sia `pod.raw` restituiscono la stessa `ProcessPromise` di qualsiasi comando Xec — `.nothrow()`, `.timeout()`, l'iterazione per riga con `for await` e `.pipe()` funzionano tutti. Consulta [Esecuzione nei pod](./pod-execution.md) e [Pod multi-container](./multi-container.md) per la selezione del container, [Streaming dei log](./log-streaming.md), [Port forwarding](./port-forwarding.md) e [Operazioni sui file](./file-operations.md) per approfondire ciascuna funzionalità.

## Cluster e contesto {#cluster-and-context}

Ogni chiamata può specificare il proprio cluster:

```typescript
await $.k8s({ pod: 'api', context: 'production-cluster', kubeconfig: '/etc/kubernetes/production.yaml' })`whoami`;
```

Senza `context`, un target viene eseguito rispetto a qualunque contesto `kubectl config current-context` punti attualmente sulla macchina che lo esegue — impostalo esplicitamente per qualsiasi operazione che debba raggiungere un cluster specifico indipendentemente dallo stato locale di kubectl dell'operatore.

Per impostare valori predefiniti per ogni chiamata `$.k8s(...)` invece di ripeterli, configura l'adattatore una sola volta all'inizio:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    kubernetes: {
      context: 'production-cluster',
      kubeconfig: '/etc/kubernetes/production.yaml',
      namespace: 'production',
      kubectlPath: '/usr/local/bin/kubectl',
      kubectlTimeout: 30000,
    },
  },
});
```

I valori specifici passati a una singola chiamata `$.k8s(...)` prevalgono su questi valori predefiniti.

## Accesso all'adattatore a basso livello {#low-level-adapter-access}

Per ciò che l'API pod non copre — verificare la readiness di un pod, risolvere un selettore di label, eseguire comandi `kubectl` arbitrari — accedi direttamente all'adattatore:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

await k8s.isPodReady('api-pod', 'production');
const pod = await k8s.getPodFromSelector('app=web', 'production');
const { stdout } = await k8s.executeKubectl(['get', 'pods', '-o', 'name'], {
  context: 'production-cluster', throwOnNonZeroExit: true,
  timeout: 10_000, maxBuffer: 1024 * 1024,
});
```

`new KubernetesAdapter(config)` crea un'istanza autonoma al di fuori dell'engine, accettando la stessa struttura di configurazione di `configure()` vista sopra. Non è gestita da `$`, quindi chiama il suo metodo `.dispose()` quando hai finito di usarla.

## Gestione degli errori {#error-handling}

`executeKubectl` restituisce `{ stdout, stderr, exitCode }` per un'uscita normale con codice diverso da zero
per impostazione predefinita. Passa `throwOnNonZeroExit: true` per rigettare la promise. Un fallimento di spawn,
un limite di output, un timeout o un annullamento rigetta comunque; non viene mai convertito in
un risultato vuoto con successo. Timeout e annullamenti attendono la pulizia del
processo gestito.

Un'uscita kubectl rigettata utilizza `ExecutionError` con `code: 'KUBERNETES_ERROR'` — stdout/stderr si trovano in `.details`, non direttamente sull'errore:

```typescript
import { ExecutionError } from '@xec-sh/core';

try {
  await $.k8s('worker-pod')`failing-command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    console.error(error.code, error.details?.stderr);
  }
}

// Or without throwing
const result = await $.k8s('worker-pod')`risky-operation`.nothrow();
if (!result.ok) {
  console.error(result.exitCode, result.stderr);
}
```

## Argomenti correlati {#related}

- [Esecuzione nei pod](./pod-execution.md)
- [Pod multi-container](./multi-container.md)
- [Port forwarding](./port-forwarding.md)
- [Streaming dei log](./log-streaming.md)
- [Operazioni sui file](./file-operations.md)
- [Target Kubernetes in `.xec/config.yaml`](../../configuration/targets/kubernetes-targets.md)
- [`xec in` — esecuzione nei pod da CLI](../../commands/built-in/in.md)
