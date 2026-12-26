---
sidebar_position: 3
title: "Pods multicontenedor"
description: "Selección de contenedores específicos en pods de Kubernetes multicontenedor"
slug: "/es/docs/targets/kubernetes/multi-container"
locale: "es"
canonicalId: "targets/kubernetes/multi-container"
canonicalSha256: "8446113f56cce4d9"
---

# Pods multicontenedor {#multi-container-pods}

Un pod puede ejecutar varios contenedores — un proceso principal junto con sidecars para registro de logs, proxy o métricas. `kubectl exec` se ejecuta exactamente en un contenedor por llamada, por lo que la opción `container` de Xec elige cuál.

## Seleccionar un contenedor {#targeting-a-container}

`container` se establece donde se crea el destino — mediante la forma de objeto o el sufijo `:container` de la forma abreviada — no encadenándolo:

```typescript
import { $ } from '@xec-sh/core';

await $.k8s({ pod: 'web-app-pod', container: 'app', namespace: 'production' })`curl -s http://localhost:8080/health`;

await $.k8s({ pod: 'web-app-pod', container: 'log-collector', namespace: 'production' })`tail -n 50 /var/log/app.log`;

// Shorthand form
await $.k8s('production/web-app-pod:log-collector')`tail -n 50 /var/log/app.log`;
```

Sin `container`, `kubectl exec` utiliza el predeterminado del pod (su primer contenedor).

## Descubrir contenedores {#discovering-containers}

No existe un listado de contenedores a nivel de Xec — consulta a `kubectl` directamente mediante el adaptador:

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

## Ejecutar un comando en cada contenedor {#running-a-command-in-every-container}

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

Cada contenedor obtiene su propio proceso `kubectl exec` — no hay agrupación por lotes, por lo que es un subproceso por contenedor y por comando.

## Los contenedores comparten la red del pod {#containers-share-the-pods-network}

Todos los contenedores de un pod comparten un único espacio de nombres de red y, por tanto, una única IP. Un contenedor que escucha en el puerto 8080 es accesible en `localhost:8080` desde cualquier otro contenedor del mismo pod, y el [reenvío de puertos](./port-forwarding.md) apunta al pod, no a un contenedor específico — no existe ninguna opción `container` en `portForward`. Elige el contenedor eligiendo el puerto remoto correcto, no nombrando el contenedor.

## Relacionado {#related}

- [Ejecución en pods](./pod-execution.md) para TTY, stdin, shell/raw y manejo de errores — todo se aplica de la misma manera por contenedor.
- [Reenvío de puertos](./port-forwarding.md)
- [Operaciones con archivos](./file-operations.md)
