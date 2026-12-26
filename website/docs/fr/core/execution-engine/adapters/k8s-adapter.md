---
title: "Adaptateur Kubernetes"
description: "Exécution de commandes dans des pods Kubernetes via kubectl"
slug: "/fr/docs/core/execution-engine/adapters/k8s-adapter"
locale: "fr"
canonicalId: "core/execution-engine/adapters/k8s-adapter"
canonicalSha256: "e2e97aeb60183e1a"
---

# Adaptateur Kubernetes {#kubernetes-adapter}

L'adaptateur Kubernetes permet d'exécuter des commandes dans des pods Kubernetes existants, avec redirection de ports, accès aux journaux et copie de fichiers reposant sur `kubectl`.

## Vue d'ensemble {#overview}

L'adaptateur Kubernetes (`packages/core/src/adapters/kubernetes/index.ts`) délègue à `kubectl` et fournit :

- **L'exécution de commandes dans un pod**, y compris dans un conteneur spécifique d'un pod multi-conteneurs
- **La redirection de ports** vers un pod
- **La récupération et le streaming des journaux**
- **La copie de fichiers** vers et depuis un pod (via `kubectl cp`)
- **Le ciblage d'espace de noms et de contexte**

Il ne crée, ne modifie ni ne supprime aucune ressource du cluster — ni pods, ni Jobs, ni ConfigMaps, ni Secrets, ni Namespaces. Tout ici cible un pod déjà existant ; en créer un sort du périmètre, de la même façon que l'adaptateur SSH ne provisionne pas l'hôte auquel il se connecte.

## Utilisation de base {#basic-usage}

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

`$.k8s(target)` retourne un `K8sExecutionContext` doté de la même API chaînable que toute autre cible (`.env()`, `.cd()`, `.timeout()`, `.shell()`, `.retry()`, `.with()`, `.pwd()`, `.which()`, `.transfer`, etc.) — une étape écrite pour une cible K8s s'exécute de la même manière que sur SSH, Docker ou en local.

## Configuration du pod {#pod-configuration}

### Travailler avec des pods existants {#working-with-existing-pods}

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

`KubernetesAdapterOptions` accepte également `context` (le contexte de cluster à utiliser — sans lui, le contexte retourné par `kubectl config current-context`) et `kubeconfig` (le chemin vers un fichier kubeconfig spécifique) :

```typescript
const staging = $.k8s({
  pod: 'app-pod',
  namespace: 'staging',
  context: 'staging-cluster'
});
```

## Espace de noms et contexte {#namespace-and-context}

Il n'existe pas d'API de gestion des espaces de noms (`createNamespace`, `deleteNamespace` et équivalents n'existent pas) — `namespace` sur une cible indique uniquement à `kubectl` dans quel espace de noms chercher le pod que vous nommez :

```typescript
// Default namespace
const defaultNs = $.k8s({ pod: 'my-pod' });

// A specific one
const prodNs = $.k8s({ pod: 'app-pod', namespace: 'production' });
```

### Déplacer des données entre pods {#moving-data-between-pods}

Il n'existe pas de méthode dédiée de copie inter-espaces de noms ; capturez la sortie et interpolez-la dans la commande suivante, comme vous le feriez en local :

```typescript
const source = $.k8s({ pod: 'source-pod', namespace: 'dev' });
const dest = $.k8s({ pod: 'dest-pod', namespace: 'staging' });

const data = (await source`cat /data/export.json`).stdout;
await dest`cat > /data/import.json <<'XEC_EOF'
${data}
XEC_EOF`;
```

## Redirection de ports {#port-forwarding}

La redirection de ports est une méthode d'un **pod**, accessible via `.pod(name)` — il n'existe pas de `$.k8s.portForward(...)` ; `k8s` est une méthode, pas un espace de noms, et la redirection n'est pas exposée directement sur le contexte :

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

`K8sPortForward` dispose de `.localPort`, `.remotePort`, `.isOpen` et `.close()`. Pour ouvrir plusieurs ports sur le même pod, créez plusieurs redirections — il n'existe pas de forme groupée ou multi-ports.

## Journaux {#logs}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('app-pod');

// One-shot retrieval
const logs = await pod.logs({ tail: 100, timestamps: true });

// A specific container's logs
const nginxLogs = await pod.logs({ container: 'nginx' });

// The previous instance of a crashed/restarted container
const crashLogs = await pod.logs({ previous: true, container: 'app' });
```

### Streaming des journaux {#streaming-logs}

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

### Journaux sur plusieurs pods {#logs-across-several-pods}

Il n'y a pas d'appel d'agrégation basé sur les labels. Listez directement les pods correspondants avec `kubectl`, puis lisez chacun d'eux :

```typescript
const names = (await $`kubectl get pods -n production -l app=web-server -o jsonpath='{.items[*].metadata.name}'`.text())
  .split(/\s+/);

for (const name of names) {
  const logs = await $.k8s({ namespace: 'production' }).pod(name).logs({ tail: 50 });
  console.log(`${name}:\n${logs}`);
}
```

`KubernetesAdapter.getPodFromSelector(selector, namespace?)` et `.isPodReady(pod, namespace?)` existent également et assurent l'équivalent pour un seul pod (première correspondance pour un sélecteur de label et vérification de disponibilité), accessibles via `($.getAdapter('kubernetes'))` avec une conversion vers `KubernetesAdapter`, mais au-delà d'un pod, `kubectl get pods` est plus simple.

## Opérations sur les fichiers {#file-operations}

```typescript
const pod = $.k8s({ namespace: 'default' }).pod('app-pod');

// Copy a file (or a directory — kubectl cp handles both) to the pod
await pod.copyTo('/local/config.yaml', '/app/config.yaml');

// Copy from the pod
await pod.copyFrom('/app/logs/error.log', '/local/logs/error.log');

// With a specific container
await pod.copyTo('/local/nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
```

Il n'y a pas d'option de compression — `copyTo`/`copyFrom` exécutent `kubectl cp` exactement comme en ligne de commande. Ce sont les appels natifs au pod ; l'interface uniforme multi-cibles accède au même `kubectl cp` via `$.k8s(pod).transfer.upload(local, remote)` et `.download(remote, local)`, qui transportent l'espace de noms, le conteneur et le contexte du cluster de la cible. Seule la grammaire d'URL de `$.transfer.copy()` ne dispose pas de branche Kubernetes — elle gère uniquement les chemins locaux/SSH/Docker.

## Pods multi-conteneurs {#multi-container-pods}

Un conteneur sidecar — un proxy de maillage de services comme celui d'Istio, un agent de journalisation, ou tout ce qui tourne aux côtés du conteneur principal dans le même pod — est accessible comme n'importe quel autre conteneur : nommez-le explicitement.

```typescript
// The main container
const app = $.k8s({ pod: 'app-pod', container: 'app', namespace: 'default' });
await app`npm run migrate`;

// A sidecar
const proxy = $.k8s({ pod: 'app-pod', container: 'istio-proxy', namespace: 'default' });
await proxy`curl -s localhost:15000/clusters`;
```

Il n'existe pas d'appel dédié pour « lister les conteneurs de ce pod » — lisez directement le résultat de `kubectl get pod` : `` await $`kubectl get pod app-pod -n default -o jsonpath='{.spec.containers[*].name}'` ``.

## Gestion des erreurs {#error-handling}

Les échecs lèvent une erreur `KubernetesError` ou `CommandError`, toutes deux héritant de `ExecutionError` avec un champ `kind` sur lequel aiguiller plutôt qu'un code d'erreur spécifique :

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

## Détails d'implémentation {#implementation-details}

L'adaptateur Kubernetes est implémenté dans :
- `packages/core/src/adapters/kubernetes/index.ts` — adaptateur principal, invocation de `kubectl`, redirection de ports, streaming des journaux, copie de fichiers
- `packages/core/src/adapters/kubernetes/kubernetes-api.ts` — `K8sExecutionContext`/`K8sPod`, l'interface fluide présentée tout au long de cette page
- `packages/core/src/adapters/kubernetes/kubernetes-utils.ts` — analyse des cibles et utilitaires

## Voir aussi {#see-also}

- [Adaptateur SSH](/fr/docs/core/execution-engine/adapters/ssh-adapter)
- [Adaptateur Docker](/fr/docs/core/execution-engine/adapters/docker-adapter)
- [Streaming](/fr/docs/core/execution-engine/features/streaming)
