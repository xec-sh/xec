---
sidebar_position: 5
title: "Transmisión continua de registros"
description: "Obtención o seguimiento de registros de Kubernetes con búfer acotado y finalización explícita"
slug: "/es/docs/targets/kubernetes/log-streaming"
locale: "es"
canonicalId: "targets/kubernetes/log-streaming"
canonicalSha256: "fea44fe0cdf39fbd"
---

# Transmisión continua de registros {#log-streaming}

Los identificadores de pod ejecutan `kubectl logs` con el espacio de nombres, contexto y kubeconfig
seleccionados en `$.k8s(...)`. La obtención en una sola llamada devuelve texto; la transmisión continua expone un identificador con
finalización observable y cierre esperado.

## Obtención estática {#static-retrieval}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const logs = await pod.logs({ tail: 100, timestamps: true });
console.log(logs);

// Requires an actual previous container instance.
const previous = await pod.logs({ previous: true, tail: 200 });
```

`pod.logs()` no realiza seguimiento continuo. Una salida distinta de cero de kubectl rechaza con
`ExecutionError` y `code: 'KUBERNETES_ERROR'`.

## Transmisión en tiempo real {#real-time-streaming}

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

La función callback recibe líneas completas, incluido su salto de línea original. Las líneas
vacías, espacios en blanco y secuencias UTF-8 divididas entre fragmentos nativos se conservan. Una
línea final sin terminar se entrega una vez sin agregar un salto de línea. Recortar o
formatear el texto queda a elección del invocador.

`stream.completion` se resuelve después de que el proceso hijo y su salida hayan terminado.
Rechaza ante una salida fallida, error en el callback, cancelación, fecha límite o límite de búfer.
`await stream.stop()` solicita la terminación y espera esa misma finalización;
las llamadas repetidas comparten el resultado. Detenerlo deliberadamente no fabrica un error de
kubectl, pero un fallo ya observado sigue siendo un fallo.

`follow()` habilita `follow: true`; sus opciones omiten `follow` y `previous`:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const stream = await pod.follow(line => process.stdout.write(line), {
  tail: 20, timestamps: true,
});

// When the owning operation is finished:
await stream.stop();
```

## Fechas límite y cancelación {#deadlines-and-cancellation}

Los flujos de seguimiento no tienen fecha límite de forma predeterminada. `timeout` está en milisegundos; `0`
lo desactiva. Los flujos sin seguimiento utilizan la fecha límite configurada del adaptador. `maxBuffer`
acota cada línea de registro y el stderr capturado en lugar de retener todo el flujo.
Un límite o fecha límite detiene el proceso kubectl propio antes de que la finalización rechace.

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

Pase el `AbortSignal` de la operación propietaria al integrar esta API. En un script
CLI de Xec, `getExecutionSignal()` expone el ámbito de cancelación cooperativa del comando;
no instale manejadores de señales de proceso que compitan con él.

## Transmisión específica por contenedor {#container-specific-streaming}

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

## Forma de adaptador de bajo nivel {#low-level-adapter-form}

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

## Múltiples pods {#multiple-pods}

No existe una agregación integrada. Gestione cada flujo por separado, adjunte manejadores de finalización y
espere todos los cierres. El bloque `finally` también cubre el caso en que un flujo posterior falle al
iniciarse después de haber abierto uno anterior.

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

## Mejores prácticas {#best-practices}

- Acote `tail` para limitar el historial inicial entregado antes de iniciar el seguimiento.
- Observe `completion`; recibir un identificador no garantiza que un flujo se mantenga saludable.
- Espere a `stop()` antes de liberar los recursos propiedad de su operación.
- `previous: true` requiere una instancia de contenedor anterior real; no existe alternativa de respaldo.
