---
title: "Kubernetes-Adapter"
description: "Befehlsausführung in Kubernetes-Pods über kubectl"
slug: "/de/docs/core/execution-engine/adapters/k8s-adapter"
locale: "de"
canonicalId: "core/execution-engine/adapters/k8s-adapter"
canonicalSha256: "e2e97aeb60183e1a"
---

# Kubernetes-Adapter {#kubernetes-adapter}

Der Kubernetes-Adapter ermöglicht die Befehlsausführung in bestehenden Kubernetes-Pods – inklusive Portweiterleitung, Log-Zugriff und Dateikopieren auf Basis von `kubectl`.

## Übersicht {#overview}

Der Kubernetes-Adapter (`packages/core/src/adapters/kubernetes/index.ts`) ruft `kubectl` auf und bietet:

- **Befehlsausführung im Pod**, einschließlich eines bestimmten Containers in einem Multi-Container-Pod
- **Portweiterleitung** zu einem Pod
- **Log-Abruf und -Streaming**
- **Dateikopieren** in einen oder aus einem Pod (über `kubectl cp`)
- **Namespace- und Kontext-Auswahl**

Er erstellt, patcht oder löscht keine Cluster-Ressourcen — keine Pods, Jobs, ConfigMaps, Secrets oder Namespaces. Alles hier richtet sich an einen bereits existierenden Pod; das Erstellen eines Pods liegt außerhalb des Funktionsumfangs, genauso wie der SSH-Adapter den Host, zu dem er sich verbindet, nicht provisioniert.

## Grundlegende Verwendung {#basic-usage}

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

`$.k8s(target)` gibt einen `K8sExecutionContext` mit derselben Verkettungs-API wie alle anderen Targets zurück (`.env()`, `.cd()`, `.timeout()`, `.shell()`, `.retry()`, `.with()`, `.pwd()`, `.which()`, `.transfer` usw.) — ein gegen ein K8s-Target geschriebener Schritt läuft genauso wie gegen SSH, Docker oder lokal.

## Pod-Konfiguration {#pod-configuration}

### Mit bestehenden Pods arbeiten {#working-with-existing-pods}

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

`KubernetesAdapterOptions` akzeptiert außerdem `context` (welcher Cluster-Kontext verwendet werden soll — ohne Angabe wird der aktuelle `kubectl config current-context` verwendet) und `kubeconfig` (Pfad zu einer bestimmten kubeconfig-Datei):

```typescript
const staging = $.k8s({
  pod: 'app-pod',
  namespace: 'staging',
  context: 'staging-cluster'
});
```

## Namespace und Kontext {#namespace-and-context}

Es gibt keine API zur Namespace-Verwaltung (`createNamespace`, `deleteNamespace` und Ähnliches existieren nicht) — `namespace` auf einem Target wählt lediglich aus, in welchem Namespace `kubectl` nach dem angegebenen Pod sucht:

```typescript
// Default namespace
const defaultNs = $.k8s({ pod: 'my-pod' });

// A specific one
const prodNs = $.k8s({ pod: 'app-pod', namespace: 'production' });
```

### Daten zwischen Pods übertragen {#moving-data-between-pods}

Es gibt keine dedizierte Methode für das Kopieren über Namespace-Grenzen hinweg; erfassen Sie die Ausgabe und interpolieren Sie sie in den nächsten Befehl, genau wie lokal:

```typescript
const source = $.k8s({ pod: 'source-pod', namespace: 'dev' });
const dest = $.k8s({ pod: 'dest-pod', namespace: 'staging' });

const data = (await source`cat /data/export.json`).stdout;
await dest`cat > /data/import.json <<'XEC_EOF'
${data}
XEC_EOF`;
```

## Portweiterleitung {#port-forwarding}

Die Portweiterleitung ist eine Methode auf einem **Pod**, erreichbar über `.pod(name)` — es gibt kein `$.k8s.portForward(...)`; `k8s` ist eine Methode, kein Namespace, und die Weiterleitung wird nicht direkt auf dem Kontext bereitgestellt:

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

`K8sPortForward` verfügt über `.localPort`, `.remotePort`, `.isOpen` und `.close()`.
Für mehr als einen Port auf demselben Pod öffnen Sie mehrere Weiterleitungen — eine Batch-/Multi-Port-Variante gibt es nicht.

## Logs {#logs}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('app-pod');

// One-shot retrieval
const logs = await pod.logs({ tail: 100, timestamps: true });

// A specific container's logs
const nginxLogs = await pod.logs({ container: 'nginx' });

// The previous instance of a crashed/restarted container
const crashLogs = await pod.logs({ previous: true, container: 'app' });
```

### Logs streamen {#streaming-logs}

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

### Logs über mehrere Pods hinweg {#logs-across-several-pods}

Es gibt keinen Aufruf zur Label-basierten Log-Aggregation. Listen Sie passende Pods direkt mit `kubectl` auf und lesen Sie dann jeden einzelnen:

```typescript
const names = (await $`kubectl get pods -n production -l app=web-server -o jsonpath='{.items[*].metadata.name}'`.text())
  .split(/\s+/);

for (const name of names) {
  const logs = await $.k8s({ namespace: 'production' }).pod(name).logs({ tail: 50 });
  console.log(`${name}:\n${logs}`);
}
```

`KubernetesAdapter.getPodFromSelector(selector, namespace?)` und `.isPodReady(pod, namespace?)` existieren ebenfalls und führen eine Einzel-Pod-Variante davon aus (erster Treffer für einen Label-Selektor und eine Bereitschaftsprüfung), erreichbar über `($.getAdapter('kubernetes'))` mit einem Cast auf `KubernetesAdapter`, aber für alles über einen einzelnen Pod hinaus ist `kubectl get pods` einfacher.

## Dateioperationen {#file-operations}

```typescript
const pod = $.k8s({ namespace: 'default' }).pod('app-pod');

// Copy a file (or a directory — kubectl cp handles both) to the pod
await pod.copyTo('/local/config.yaml', '/app/config.yaml');

// Copy from the pod
await pod.copyFrom('/app/logs/error.log', '/local/logs/error.log');

// With a specific container
await pod.copyTo('/local/nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
```

Es gibt keine Komprimierungsoption — `copyTo`/`copyFrom` führen `kubectl cp` exakt so aus, wie es sich auf der Befehlszeile verhält. Dies sind die Pod-nativen Aufrufe; die einheitliche Target-übergreifende Oberfläche erreicht dasselbe `kubectl cp` über `$.k8s(pod).transfer.upload(local, remote)` und `.download(remote, local)`, die Namespace, Container und Cluster-Kontext des Targets übernehmen. Nur die URL-Grammatik von `$.transfer.copy()` kennt keinen Kubernetes-Zweig — sie verarbeitet lokale, SSH- und Docker-Pfade.

## Multi-Container-Pods {#multi-container-pods}

Ein Sidecar-Container — ein Service-Mesh-Proxy wie der von Istio, ein Logging-Agent oder alles, was neben dem Hauptcontainer im selben Pod läuft — wird genauso angesprochen wie jeder andere Container: benennen Sie ihn explizit.

```typescript
// The main container
const app = $.k8s({ pod: 'app-pod', container: 'app', namespace: 'default' });
await app`npm run migrate`;

// A sidecar
const proxy = $.k8s({ pod: 'app-pod', container: 'istio-proxy', namespace: 'default' });
await proxy`curl -s localhost:15000/clusters`;
```

Es gibt keinen dedizierten Aufruf zum Auflisten von Containern in einem Pod — lesen Sie dies direkt über `kubectl get pod` aus: `` await $`kubectl get pod app-pod -n default -o jsonpath='{.spec.containers[*].name}'` ``.

## Fehlerbehandlung {#error-handling}

Fehlschläge werfen `KubernetesError` oder `CommandError`, die beide `ExecutionError` erweitern und über `kind` statt über einen spezifischen Fehlercode verzweigt werden können:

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

## Implementierungsdetails {#implementation-details}

Der Kubernetes-Adapter ist implementiert in:
- `packages/core/src/adapters/kubernetes/index.ts` — Hauptadapter, `kubectl`-Aufruf, Portweiterleitung, Log-Streaming, Dateikopie
- `packages/core/src/adapters/kubernetes/kubernetes-api.ts` — `K8sExecutionContext`/`K8sPod`, die auf dieser Seite gezeigte Fluent-API
- `packages/core/src/adapters/kubernetes/kubernetes-utils.ts` — Target-Parsing und Hilfsfunktionen

## Siehe auch {#see-also}

- [SSH-Adapter](/de/docs/core/execution-engine/adapters/ssh-adapter)
- [Docker-Adapter](/de/docs/core/execution-engine/adapters/docker-adapter)
- [Streaming](/de/docs/core/execution-engine/features/streaming)
