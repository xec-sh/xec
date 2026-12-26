---
sidebar_position: 4
title: "Reenvío de puertos"
description: "Reenvío de puertos de Kubernetes para acceso local a servicios de pods"
slug: "/es/docs/targets/kubernetes/port-forwarding"
locale: "es"
canonicalId: "targets/kubernetes/port-forwarding"
canonicalSha256: "b3c91ebf4007569c"
---

# Reenvío de puertos {#port-forwarding}

El reenvío de puertos ejecuta `kubectl port-forward` como un subproceso y vincula un puerto local a un puerto del pod. Apunta al espacio de nombres de red compartido del pod, no a un contenedor individual; consulte [Pods multicontenedor](./multi-container.md).

## Puerto local fijo {#fixed-local-port}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'default' }).pod('web-app');

const forward = await pod.portForward(8080, 80); // already open when this resolves
console.log(`Access app at: http://localhost:${forward.localPort}`);

await $`curl http://localhost:8080/health`;

await forward.close();
```

## Puerto local dinámico {#dynamic-local-port}

Permita que kubectl solicite un puerto local al sistema operativo. El valor `localPort` devuelto es el puerto real de escucha notificado por kubectl, no un candidato aleatorio estimado de antemano:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const forward = await pod.portForwardDynamic(3000); // remote port 3000, local port assigned
console.log(`API available at: http://localhost:${forward.localPort}`);

await forward.close();
```

## Estado del reenvío {#forward-state}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const forward = await pod.portForward(5432, 5432);

console.log(forward.localPort, forward.remotePort, forward.isOpen); // true

await forward.close();
console.log(forward.isOpen); // false
```

Cierre siempre los reenvíos que abra; cada uno es un subproceso activo de `kubectl`:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const dbForward = await pod.portForward(5432, 5432);
try {
  await $`pg_dump -h localhost -p ${dbForward.localPort} mydb > backup.sql`;
} finally {
  await dbForward.close();
}
```

## Plazos límite, cancelación y propiedad {#deadlines-cancellation-and-ownership}

Ambos métodos del pod aceptan `{ timeout, signal, maxBuffer }` como último argumento.
`timeout` acota la disponibilidad en milisegundos (`0` desactiva ese plazo límite). La
señal permanece adjunta una vez listo el reenvío, por lo que la cancelación también cierra
un reenvío abierto. El contexto y el kubeconfig del destino del pod se aplican a la operación.

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
import { getExecutionSignal } from '@xec-sh/core';

const forward = await pod.portForwardDynamic(3000, {
  timeout: 10_000,
  signal: getExecutionSignal(),
  maxBuffer: 1024 * 1024,
});
try {
  await $`curl http://localhost:${forward.localPort}/health`;
} finally {
  await forward.close();
}
```

La promesa se rechaza si kubectl finaliza antes de notificar que está listo, incluso con código
de salida cero. `close()` espera la terminación nativa; la eliminación del adaptador también
espera a sus reenvíos abiertos o en inicio. Un reenvío listo puede detenerse más tarde: `isOpen`
refleja ese estado, y la conectividad a nivel de aplicación aún debe comprobarse.

## Múltiples reenvíos {#multiple-forwards}

```typescript
const k8s = $.k8s({ namespace: 'production' });

const webForward = await k8s.pod('web-server').portForward(8080, 80);
const dbForward = await k8s.pod('database').portForward(5432, 5432);

await $`curl http://localhost:${webForward.localPort}/health`;
await $`pg_isready -h localhost -p ${dbForward.localPort}`;

await Promise.all([webForward.close(), dbForward.close()]);
```

## Forma de adaptador de bajo nivel {#low-level-adapter-form}

Sin un identificador de pod, el método `portForward` propio del adaptador requiere una llamada explícita a `.open()` —a diferencia de la API del pod, no se abre automáticamente:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

const forward = await k8s.portForward('nginx-pod', 0, 80, {
  namespace: 'production',
  dynamicLocalPort: true,
});
await forward.open();

await forward.close();
```

## Manejo de errores {#error-handling}

```typescript
async function robustPortForward(podName: string, localPort: number, remotePort: number) {
  const pod = $.k8s({ namespace: 'default' }).pod(podName);

  try {
    return await pod.portForward(localPort, remotePort);
  } catch (error) {
    if (error instanceof Error && error.message.includes('address already in use')) {
      return await pod.portForwardDynamic(remotePort);
    }
    throw error;
  }
}
```

## Mejores prácticas {#best-practices}

- Prefiera puertos dinámicos (`portForwardDynamic`) para evitar conflictos de puertos locales.
- Espere a `close()` en un bloque `finally` y pase la señal de la operación propietaria. Los scripts de la CLI de Xec usan su ámbito de cancelación en lugar de manejadores de señales de proceso en conflicto.
- `kubectl port-forward` se vincula solo a localhost de forma predeterminada; los reenvíos no son accesibles desde otras máquinas sin configuración adicional.
- Pruebe la conectividad antes de confiar en un reenvío: `` await $`nc -z localhost ${forward.localPort}`.nothrow() ``.
