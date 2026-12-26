---
title: "Adattatore Kubernetes"
description: "Esecuzione di comandi nei pod Kubernetes tramite kubectl"
slug: "/it/docs/core/execution-engine/adapters/k8s-adapter"
locale: "it"
canonicalId: "core/execution-engine/adapters/k8s-adapter"
canonicalSha256: "e2e97aeb60183e1a"
---

# Adattatore Kubernetes {#kubernetes-adapter}

L'adattatore Kubernetes consente l'esecuzione di comandi all'interno di pod Kubernetes esistenti, con port forwarding, accesso ai log e copia dei file basati su `kubectl`.

## Panoramica {#overview}

L'adattatore Kubernetes (`packages/core/src/adapters/kubernetes/index.ts`) invoca `kubectl` e fornisce:

- **Esecuzione di comandi nei pod**, incluso un container specifico in un pod multi-container
- **Port forwarding** verso un pod
- **Recupero e streaming dei log**
- **Copia dei file** verso/da un pod (tramite `kubectl cp`)
- **Targeting di namespace e contesto**

Non crea, modifica né elimina risorse del cluster — niente pod, Job,
ConfigMap, Secret o Namespace. Tutto qui agisce su un pod che
esiste già; crearne uno è fuori ambito, nello stesso modo in cui l'adattatore SSH
non effettua il provisioning dell'host a cui si connette.

## Utilizzo di base {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Execute in an existing pod — string shorthand or options object
const pod = $.k8s('production/my-app-7d9f8c6b5-x2vjm');
// same as: $.k8s({ pod: 'my-app-7d9f8c6b5-x2vjm', namespace: 'production' })

const files = await pod`ls -la /app`.text();
console.log(files);

// Execute in a specific container of a multi-container pod
const container = $.k8s({
  pod: 'multi-container-pod',
  container: 'app',
  namespace: 'default'
});

await container`cat /etc/config/app.yaml`;
```

`$.k8s(target)` restituisce un `K8sExecutionContext` con la stessa API concatenabile
di ogni altro target (`.env()`, `.cd()`, `.timeout()`, `.shell()`,
`.retry()`, `.with()`, `.pwd()`, `.which()`, `.transfer`, e così via) — uno step
scritto per un target K8s viene eseguito allo stesso modo di un target SSH, Docker
o locale.

## Configurazione del pod {#pod-configuration}

### Lavorare con pod esistenti {#working-with-existing-pods}

```typescript
// Connect to a running pod
const existing = $.k8s({
  pod: 'web-server-abc123',
  namespace: 'production'
});

// Execute commands
await existing`ps aux`;
for await (const line of existing`tail -f /var/log/app.log`) {
  console.log(line);
}

// A specific container
const sidecar = $.k8s({
  pod: 'app-pod',
  container: 'logging-agent',
  namespace: 'monitoring'
});
```

`KubernetesAdapterOptions` accetta anche `context` (quale contesto del cluster
usare — in assenza, quello restituito da `kubectl config current-context`)
e `kubeconfig` (percorso di un file kubeconfig specifico):

```typescript
const staging = $.k8s({
  pod: 'app-pod',
  namespace: 'staging',
  context: 'staging-cluster'
});
```

## Namespace e contesto {#namespace-and-context}

Non esiste un'API di gestione dei namespace (`createNamespace`, `deleteNamespace`
e simili non esistono) — `namespace` su un target seleziona solo in quale
namespace `kubectl` cerca il pod specificato:

```typescript
// Default namespace
const defaultNs = $.k8s({ pod: 'my-pod' });

// A specific one
const prodNs = $.k8s({ pod: 'app-pod', namespace: 'production' });
```

### Spostare dati tra pod {#moving-data-between-pods}

Non esiste un metodo dedicato per la copia tra namespace diversi; acquisisci l'output e
interpolalo nel comando successivo, esattamente come faresti in locale:

```typescript
const source = $.k8s({ pod: 'source-pod', namespace: 'dev' });
const dest = $.k8s({ pod: 'dest-pod', namespace: 'staging' });

const data = (await source`cat /data/export.json`).stdout;
await dest`cat > /data/import.json <<'XEC_EOF'
${data}
XEC_EOF`;
```

## Port forwarding {#port-forwarding}

Il port forwarding è un metodo su un **pod**, raggiungibile tramite `.pod(name)` —
non esiste `$.k8s.portForward(...)`; `k8s` è un metodo, non un namespace, e il
forwarding non è esposto direttamente sul contesto:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-service-7d9f8c6b5-x2vjm');

// Forward a fixed local port to a pod port
const forward = await pod.portForward(8080, 80);

// Access the pod locally
const response = await fetch('http://localhost:8080');

// Close forwarding
await forward.close();
```

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'data', context: 'development' }).pod('database-pod');
const forward = await pod.portForwardDynamic(5432);
try {
  await $`psql -h 127.0.0.1 -p ${forward.localPort} -U app -d app -c 'SELECT 1'`;
} finally {
  await forward.close();
}
```

`K8sPortForward` dispone di `.localPort`, `.remotePort`, `.isOpen` e `.close()`.
Per più porte sullo stesso pod, apri più forwarding — non
esiste una forma batch o multi-porta.

## Log {#logs}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('app-pod');

// One-shot retrieval
const logs = await pod.logs({ tail: 100, timestamps: true });

// A specific container's logs
const nginxLogs = await pod.logs({ container: 'nginx' });

// The previous instance of a crashed/restarted container
const crashLogs = await pod.logs({ previous: true, container: 'app' });
```

### Streaming dei log {#streaming-logs}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'production', context: 'production' }).pod('worker-0');
const stream = await pod.follow(line => { process.stdout.write(line); }, {
  container: 'app', tail: 100, timeout: 60_000,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

### Log su più pod {#logs-across-several-pods}

Non esiste una chiamata di aggregazione basata sulle label. Elenca i pod corrispondenti con
`kubectl` direttamente, quindi leggi ciascuno di essi:

```typescript
const names = (await $`kubectl get pods -n production -l app=web-server -o jsonpath='{.items[*].metadata.name}'`.text())
  .split(/\s+/);

for (const name of names) {
  const logs = await $.k8s({ namespace: 'production' }).pod(name).logs({ tail: 50 });
  console.log(`${name}:\n${logs}`);
}
```

Esistono anche `KubernetesAdapter.getPodFromSelector(selector, namespace?)` e
`.isPodReady(pod, namespace?)` che eseguono una versione su singolo pod di
questa operazione (primo risultato per un selettore di label e verifica di readiness), accessibili
tramite `($.getAdapter('kubernetes'))` con un cast a `KubernetesAdapter`, ma
per qualsiasi caso oltre a un singolo pod, `kubectl get pods` è più semplice.

## Operazioni sui file {#file-operations}

```typescript
const pod = $.k8s({ namespace: 'default' }).pod('app-pod');

// Copy a file (or a directory — kubectl cp handles both) to the pod
await pod.copyTo('/local/config.yaml', '/app/config.yaml');

// Copy from the pod
await pod.copyFrom('/app/logs/error.log', '/local/logs/error.log');

// With a specific container
await pod.copyTo('/local/nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
```

Non è disponibile alcuna opzione di compressione — `copyTo`/`copyFrom` eseguono `kubectl cp`
esattamente come si comporta da riga di comando. Queste sono le chiamate native del pod;
l'interfaccia uniforme cross-target richiama lo stesso `kubectl cp` tramite
`$.k8s(pod).transfer.upload(local, remote)` e `.download(remote, local)`,
che conservano namespace, container e contesto cluster del target. Solo la
grammatica URL di `$.transfer.copy()` non ha un ramo Kubernetes — gestisce
percorsi locali/SSH/Docker.

## Pod multi-container {#multi-container-pods}

Un container sidecar — un proxy di service mesh come quello di Istio, un agente di logging,
qualunque cosa sia in esecuzione accanto al container principale nello stesso pod — si raggiunge
allo stesso modo di qualsiasi altro container: specificandone esplicitamente il nome.

```typescript
// The main container
const app = $.k8s({ pod: 'app-pod', container: 'app', namespace: 'default' });
await app`npm run migrate`;

// A sidecar
const proxy = $.k8s({ pod: 'app-pod', container: 'istio-proxy', namespace: 'default' });
await proxy`curl -s localhost:15000/clusters`;
```

Non esiste una chiamata dedicata per elencare i container di un pod — leggili direttamente da
`kubectl get pod`: `` await $`kubectl get pod app-pod -n default -o jsonpath='{.spec.containers[*].name}'` ``.

## Gestione degli errori {#error-handling}

I fallimenti lanciano `KubernetesError` o `CommandError`, entrambi estensioni di
`ExecutionError` con una proprietà `kind` su cui diramare anziché un codice di errore
specifico:

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const pod = $.k8s({ pod: 'app-pod', namespace: 'default' });

try {
  await pod`command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    if (error.kind === 'not-found') {
      console.error('Pod or container does not exist');
    } else if (error.kind === 'connection-refused' || error.kind === 'connection-lost') {
      console.error('Cluster unreachable — check kubeconfig and context');
    }
  }
}
```

## Dettagli di implementazione {#implementation-details}

L'adattatore Kubernetes è implementato in:
- `packages/core/src/adapters/kubernetes/index.ts` — adattatore principale, invocazione di `kubectl`, port forwarding, streaming dei log, copia dei file
- `packages/core/src/adapters/kubernetes/kubernetes-api.ts` — `K8sExecutionContext`/`K8sPod`, l'interfaccia fluida mostrata in questa pagina
- `packages/core/src/adapters/kubernetes/kubernetes-utils.ts` — parsing dei target e helper

## Vedi anche {#see-also}

- [Adattatore SSH](/it/docs/core/execution-engine/adapters/ssh-adapter)
- [Adattatore Docker](/it/docs/core/execution-engine/adapters/docker-adapter)
- [Streaming](/it/docs/core/execution-engine/features/streaming)
