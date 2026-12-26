---
sidebar_position: 2
title: "Ejecución en pods"
description: "Ejecución de comandos dentro de pods de Kubernetes con Xec"
slug: "/es/docs/targets/kubernetes/pod-execution"
locale: "es"
canonicalId: "targets/kubernetes/pod-execution"
canonicalSha256: "7fe9f32da19637d7"
---

# Ejecución en pods {#pod-execution}

La ejecución de comandos en un pod pasa por `kubectl exec`. Esta página cubre las opciones que dan forma a esa llamada: selección de pods, TTY/stdin, modo shell frente a modo raw, variables de entorno y directorio de trabajo, tiempos de espera y manejo de errores. Consulta la [descripción general del destino Kubernetes](./overview.md) para los conceptos básicos de `$.k8s(...)` y [Pods multicontenedor](./multi-container.md) para apuntar a un contenedor específico.

## Ejecución directa en pods {#direct-pod-execution}

```typescript
import { $ } from '@xec-sh/core';

const processes = await $.k8s({
  pod: 'web-server-abc123',
  namespace: 'production',
})`ps aux`.text();

console.log(processes);
```

## Uso de una instancia de pod {#using-a-pod-instance}

Para ejecutar múltiples comandos contra el mismo pod, obtén una referencia una sola vez:

```typescript
const pod = $.k8s({ namespace: 'default' }).pod('my-app-pod');

const hostname = await pod.exec`hostname`.text();
const processes = await pod.exec`ps aux | grep node`;

console.log(`Pod: ${hostname}`);
```

## Selección de pods por etiqueta {#pod-selection-by-label}

Un valor de `pod` que empieza por `-l` se resuelve al nombre de un pod coincidente antes de que se ejecute la llamada `exec`: el adaptador busca el primer pod que coincide con el selector y ejecuta `exec` dentro de él, no sobre el selector en sí:

```typescript
await $.k8s({
  pod: '-l app=web,env=production',
  namespace: 'production',
})`systemctl status nginx`;
```

No hay coincidencia mediante glob o expresiones regulares en los nombres de pod: un valor de `pod` sin el prefijo `-l` se utiliza como nombre literal del pod.

## TTY y Stdin {#tty-and-stdin}

```typescript
// Full interactive TTY (implies stdin)
await $.k8s({ pod: 'debug-pod', tty: true })`top -b -n 1`;

// Explicitly disable stdin (no -i passed to kubectl)
await $.k8s({ pod: 'worker-pod', stdin: false })`batch-process --config /app/config.json`;
```

`kubectl exec` recibe `-i` por defecto siempre que `stdin` no sea explícitamente `false`: los comandos normales ya se ejecutan con `stdin` adjuntado. `tty: true` añade también `-t` y siempre implica `-i`, independientemente de la opción `stdin`.

## Banderas personalizadas de kubectl {#custom-kubectl-flags}

`execFlags` añade argumentos sin procesar a la invocación de `kubectl exec`:

```typescript
await $.k8s({
  pod: 'my-pod',
  execFlags: ['--request-timeout=30s'],
})`long-running-command`;
```

## Ejecución Shell frente a Raw {#shell-vs-raw-execution}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
// Through a shell — interpolated values are quoted for it
await pod.exec`ps aux | grep node | wc -l`;
await pod.exec`echo $HOME`;                 // shell expands this

const userInput = 'x; rm -rf /tmp/*';
await pod.exec`echo ${userInput}`;          // safe: shell-escaped, printed literally
await pod.raw`echo ${userInput}`;           // unsafe: spliced into the command as-is
```

Ambos siguen ejecutándose a través de un shell dentro del pod (tuberías, `&&`, redirecciones funcionan en cualquiera de los dos): la diferencia radica únicamente en si los valores interpolados `${}` se escapan primero. `exec` es el valor predeterminado y es seguro para valores no confiables; usa `raw` solo para valores en los que ya confíes o que estén pensados para ser sintaxis de shell.

## Entorno y directorio de trabajo {#environment-and-working-directory}

`namespace` y `container` se establecen una vez, en `$.k8s(...)` o al usar la forma abreviada; no pueden cambiarse mediante encadenamiento. `env` y `cwd` sí pueden:

```typescript
const configured = $.k8s({ pod: 'my-pod' })
  .env({ DATABASE_URL: 'postgres://localhost:5432/mydb' })
  .cd('/app');

await configured`echo "DB: $DATABASE_URL" && pwd`;
```

Ambos llegan al pod como un preludio de shell (`cd ... && export ... && <command>`): se ejecutan dentro del pod, no en la máquina que ejecuta Xec.

## Tiempos de espera y reintentos {#timeouts-and-retries}

```typescript
const longRunning = $.k8s({ pod: 'batch-processor' }).timeout(300_000); // ms
await longRunning`large-batch-job --input /data/large-file.csv`;

const resilient = $.k8s({ pod: 'api-pod' }).retry({
  maxRetries: 3,
  initialDelay: 1000,
});
await resilient`curl -f http://external-api/data`;
```

## Transmisión de salida (streaming) {#streaming-output}

`ProcessPromise` admite iteración asíncrona línea por línea para cualquier comando de larga duración, incluido Kubernetes:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const tail = pod.exec`tail -f /var/log/app.log`;

for await (const line of tail) {
  if (line.includes('ERROR')) console.error(line);
}
```

Sal del bucle y llama a `tail.kill()` para detenerlo. Para registros de pods específicamente (a diferencia de un comando arbitrario con salida en flujo), prefiere `pod.streamLogs()` / `pod.follow()` — consulta [Transmisión de registros](./log-streaming.md).

## Manejo de errores {#error-handling}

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

Usa `.nothrow()` para obtener un resultado en lugar de lanzar una excepción:

```typescript
const result = await $.k8s({ pod: 'test-pod' })`risky-operation`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed with code:', result.exitCode);
  console.log('Error:', result.stderr);
}
```

## Comprobación de disponibilidad del pod {#checking-pod-readiness}

`isPodReady` y `getPodFromSelector` residen en el adaptador, no en el contexto del pod — accede a ellos mediante `$.getAdapter('kubernetes')`:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

if (await k8s.isPodReady('my-pod', 'default')) {
  await $.k8s({ pod: 'my-pod' })`echo ready`;
}
```
