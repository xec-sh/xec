---
title: "Adaptador de Kubernetes"
description: "Ejecución de comandos en pods de Kubernetes mediante kubectl"
slug: "/es/docs/core/execution-engine/adapters/k8s-adapter"
locale: "es"
canonicalId: "core/execution-engine/adapters/k8s-adapter"
canonicalSha256: "e2e97aeb60183e1a"
---

# Adaptador de Kubernetes {#kubernetes-adapter}

El adaptador de Kubernetes permite ejecutar comandos dentro de pods de Kubernetes existentes, con reenvío de puertos, acceso a registros y copia de archivos integrados sobre `kubectl`.

## Descripción general {#overview}

El adaptador de Kubernetes (`packages/core/src/adapters/kubernetes/index.ts`) invoca `kubectl` y proporciona:

- **Ejecución de comandos en pods**, incluido un contenedor específico dentro de un pod multicontenedor
- **Reenvío de puertos** hacia un pod
- **Obtención y transmisión continua (streaming) de registros**
- **Copia de archivos** hacia/desde un pod (mediante `kubectl cp`)
- **Selección de espacio de nombres y contexto**

No crea, aplica parches ni elimina recursos del clúster: ni pods, Jobs,
ConfigMaps, Secrets ni Namespaces. Todo aquí apunta a un pod que ya
existe; crear uno queda fuera del alcance, del mismo modo que el adaptador SSH
no aprovisiona el host al que se conecta.

## Uso básico {#basic-usage}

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

`$.k8s(target)` devuelve un `K8sExecutionContext` con la misma API encadenable
que tiene cualquier otro destino (`.env()`, `.cd()`, `.timeout()`, `.shell()`,
`.retry()`, `.with()`, `.pwd()`, `.which()`, `.transfer`, etc.): un paso
escrito para un destino K8s se ejecuta de la misma manera que para SSH, Docker
o local.

## Configuración de pods {#pod-configuration}

### Trabajar con pods existentes {#working-with-existing-pods}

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

`KubernetesAdapterOptions` también acepta `context` (qué contexto de clúster
usar; sin él, el que sea `kubectl config current-context` en ese momento)
y `kubeconfig` (ruta a un archivo kubeconfig específico):

```typescript
const staging = $.k8s({
  pod: 'app-pod',
  namespace: 'staging',
  context: 'staging-cluster'
});
```

## Espacio de nombres y contexto {#namespace-and-context}

No existe una API de gestión de espacios de nombres (`createNamespace`, `deleteNamespace`
y similares no existen): `namespace` en un destino solo selecciona en qué
espacio de nombres busca `kubectl` el pod que usted nombra:

```typescript
// Default namespace
const defaultNs = $.k8s({ pod: 'my-pod' });

// A specific one
const prodNs = $.k8s({ pod: 'app-pod', namespace: 'production' });
```

### Mover datos entre pods {#moving-data-between-pods}

No hay un método dedicado para copiar entre espacios de nombres; capture la salida
e interpólela en el siguiente comando, igual que lo haría localmente:

```typescript
const source = $.k8s({ pod: 'source-pod', namespace: 'dev' });
const dest = $.k8s({ pod: 'dest-pod', namespace: 'staging' });

const data = (await source`cat /data/export.json`).stdout;
await dest`cat > /data/import.json <<'XEC_EOF'
${data}
XEC_EOF`;
```

## Reenvío de puertos {#port-forwarding}

El reenvío de puertos es un método en un **pod**, al que se accede mediante `.pod(name)`:
no existe `$.k8s.portForward(...)`; `k8s` es un método, no un espacio de nombres, y
el reenvío no está expuesto directamente en el contexto:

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

`K8sPortForward` dispone de `.localPort`, `.remotePort`, `.isOpen` y `.close()`.
Para más de un puerto en el mismo pod, abra más de un reenvío; no existe
una forma por lotes o multipuerto.

## Registros {#logs}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('app-pod');

// One-shot retrieval
const logs = await pod.logs({ tail: 100, timestamps: true });

// A specific container's logs
const nginxLogs = await pod.logs({ container: 'nginx' });

// The previous instance of a crashed/restarted container
const crashLogs = await pod.logs({ previous: true, container: 'app' });
```

### Transmisión continua de registros {#streaming-logs}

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

### Registros en varios pods {#logs-across-several-pods}

No hay una llamada de agregación basada en etiquetas. Liste los pods coincidentes
con `kubectl` directamente y luego lea cada uno:

```typescript
const names = (await $`kubectl get pods -n production -l app=web-server -o jsonpath='{.items[*].metadata.name}'`.text())
  .split(/\s+/);

for (const name of names) {
  const logs = await $.k8s({ namespace: 'production' }).pod(name).logs({ tail: 50 });
  console.log(`${name}:\n${logs}`);
}
```

`KubernetesAdapter.getPodFromSelector(selector, namespace?)` y
`.isPodReady(pod, namespace?)` también existen y realizan una versión para un solo pod
de esto (primera coincidencia para un selector de etiquetas y comprobación de disponibilidad), accesibles
mediante `($.getAdapter('kubernetes'))` con una conversión a `KubernetesAdapter`, pero
para cualquier caso más allá de un pod, `kubectl get pods` es más sencillo.

## Operaciones de archivos {#file-operations}

```typescript
const pod = $.k8s({ namespace: 'default' }).pod('app-pod');

// Copy a file (or a directory — kubectl cp handles both) to the pod
await pod.copyTo('/local/config.yaml', '/app/config.yaml');

// Copy from the pod
await pod.copyFrom('/app/logs/error.log', '/local/logs/error.log');

// With a specific container
await pod.copyTo('/local/nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
```

No hay opción de compresión: `copyTo`/`copyFrom` ejecutan `kubectl cp`
exactamente como se comporta en la línea de comandos. Estas son las llamadas nativas del pod;
la superficie uniforme entre destinos accede al mismo `kubectl cp` mediante
`$.k8s(pod).transfer.upload(local, remote)` y `.download(remote, local)`,
que conservan el espacio de nombres, contenedor y contexto de clúster del destino. Únicamente la
gramática de URL de `$.transfer.copy()` no tiene soporte para Kubernetes; maneja
rutas locales/SSH/Docker.

## Pods multicontenedor {#multi-container-pods}

Un contenedor sidecar —un proxy de malla de servicios como el de Istio, un agente de registros,
o cualquier cosa que se ejecute junto al contenedor principal en el mismo pod— se alcanza
del mismo modo que cualquier otro contenedor: nómbrelo explícitamente.

```typescript
// The main container
const app = $.k8s({ pod: 'app-pod', container: 'app', namespace: 'default' });
await app`npm run migrate`;

// A sidecar
const proxy = $.k8s({ pod: 'app-pod', container: 'istio-proxy', namespace: 'default' });
await proxy`curl -s localhost:15000/clusters`;
```

No hay una llamada dedicada para «listar contenedores en este pod»; léalo directamente
desde `kubectl get pod`: `` await $`kubectl get pod app-pod -n default -o jsonpath='{.spec.containers[*].name}'` ``.

## Manejo de errores {#error-handling}

Los fallos lanzan `KubernetesError` o `CommandError`, ambos extendiendo
`ExecutionError` con un campo `kind` para bifurcar en lugar de un código de error
específico:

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

## Detalles de implementación {#implementation-details}

El adaptador de Kubernetes está implementado en:
- `packages/core/src/adapters/kubernetes/index.ts` — adaptador principal, invocación de `kubectl`, reenvío de puertos, streaming de registros y copia de archivos
- `packages/core/src/adapters/kubernetes/kubernetes-api.ts` — `K8sExecutionContext`/`K8sPod`, la interfaz fluida mostrada a lo largo de esta página
- `packages/core/src/adapters/kubernetes/kubernetes-utils.ts` — análisis de destinos y utilidades auxiliares

## Véase también {#see-also}

- [Adaptador SSH](/es/docs/core/execution-engine/adapters/ssh-adapter)
- [Adaptador de Docker](/es/docs/core/execution-engine/adapters/docker-adapter)
- [Transmisión continua (Streaming)](/es/docs/core/execution-engine/features/streaming)
