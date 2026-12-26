---
sidebar_position: 3
title: "Pod multi-container"
description: "Selezione di container specifici in pod Kubernetes multi-container"
slug: "/it/docs/targets/kubernetes/multi-container"
locale: "it"
canonicalId: "targets/kubernetes/multi-container"
canonicalSha256: "8446113f56cce4d9"
---

# Pod multi-container {#multi-container-pods}

Un pod può eseguire più container — un processo principale affiancato da sidecar per logging, proxy o metriche. `kubectl exec` viene eseguito in esattamente un container per chiamata, quindi l'opzione `container` di Xec sceglie quale.

## Selezione di un container {#targeting-a-container}

`container` viene impostato nel punto in cui si crea il target — tramite la forma ad oggetto oppure il suffisso `:container` della forma abbreviata — e non tramite concatenazione:

```typescript
import { $ } from '@xec-sh/core';

await $.k8s({ pod: 'web-app-pod', container: 'app', namespace: 'production' })`curl -s http://localhost:8080/health`;

await $.k8s({ pod: 'web-app-pod', container: 'log-collector', namespace: 'production' })`tail -n 50 /var/log/app.log`;

// Shorthand form
await $.k8s('production/web-app-pod:log-collector')`tail -n 50 /var/log/app.log`;
```

Senza `container`, `kubectl exec` utilizza il container predefinito del pod (il primo).

## Individuazione dei container {#discovering-containers}

Non esiste un elenco dei container a livello di Xec — interroga direttamente `kubectl` tramite l'adattatore:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

async function getContainers(pod: string, namespace: string): Promise<string[]> {
  const { stdout } = await k8s.executeKubectl([
    'get', 'pod', pod,
    '-n', namespace,
    '-o', 'jsonpath={.spec.containers[*].name}',
  ], { throwOnNonZeroExit: true });
  return stdout.trim().split(' ').filter(Boolean);
}
```

## Esecuzione di un comando in ogni container {#running-a-command-in-every-container}

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const adapter = $.getAdapter('kubernetes') as KubernetesAdapter;
const { stdout } = await adapter.executeKubectl([
  'get', 'pod', 'multi-container-pod', '-n', 'production',
  '-o', 'jsonpath={.spec.containers[*].name}',
], { throwOnNonZeroExit: true });
const containers = stdout.trim().split(/\s+/).filter(Boolean);

const results = await Promise.all(
  containers.map((container) =>
    $.k8s({ pod: 'multi-container-pod', container, namespace: 'production' })`hostname`.nothrow()
  )
);

containers.forEach((container, i) => {
  console.log(container, results[i]!.ok ? 'ok' : results[i]!.stderr);
});
```

Ogni container ottiene il proprio processo `kubectl exec` — non c'è batching, quindi si tratta di un sottoprocesso per container per comando.

## I container condividono la rete del pod {#containers-share-the-pods-network}

Tutti i container in un pod condividono un unico namespace di rete e quindi un unico IP. Un container in ascolto sulla porta 8080 è raggiungibile su `localhost:8080` da qualsiasi altro container nello stesso pod, e il [port forwarding](./port-forwarding.md) punta al pod, non a un container specifico — non esiste un'opzione `container` su `portForward`. Seleziona il container scegliendo la porta remota corretta, non indicando il nome del container.

## Correlati {#related}

- [Esecuzione nei pod](./pod-execution.md) per TTY, stdin, shell/raw e gestione degli errori — tutti si applicano allo stesso modo per ciascun container.
- [Port Forwarding](./port-forwarding.md)
- [Operazioni sui file](./file-operations.md)
