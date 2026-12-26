---
sidebar_position: 1
title: "Descripción general del destino Kubernetes"
description: "Ejecución de comandos dentro de pods de Kubernetes mediante kubectl exec, con selección de pod, espacio de nombres, contenedor y contexto multiclúster"
slug: "/es/docs/targets/kubernetes/overview"
locale: "es"
canonicalId: "targets/kubernetes/overview"
canonicalSha256: "7c3f7ed6c488b883"
---

# Descripción general del destino Kubernetes {#kubernetes-target-overview}

## Descripción general {#overview}

Los destinos de Kubernetes ejecutan comandos dentro de pods invocando `kubectl exec`. Xec no se comunica directamente con la API de Kubernetes: controla el binario `kubectl` del mismo modo que usted lo haría desde una terminal. El adaptador reside en `packages/core/src/adapters/kubernetes/`.

## Requisitos previos {#prerequisites}

```bash
kubectl version --client
kubectl cluster-info
kubectl config current-context
```

El adaptador busca `kubectl` en rutas de instalación habituales (Homebrew, Docker Desktop, rutas estándar de Linux) y, en caso contrario, recurre al `kubectl` de `PATH`. Configure `kubectlPath` explícitamente si el suyo se encuentra en otra ubicación.

## Ejecución básica {#basic-execution}

```typescript
import { $ } from '@xec-sh/core';

// Shorthand: [namespace/]pod[:container]
await $.k8s('api-pod')`ls -la /app`;
await $.k8s('prod/api-7d9f')`hostname`;
await $.k8s('prod/api-7d9f:sidecar')`ps aux`;

// Object form — the only form that accepts every option
await $.k8s({ pod: 'api-pod', namespace: 'production', container: 'app' })`npm test`;
```

`$.k8s(target)` acepta exactamente un argumento, ya sea la cadena abreviada o un objeto de opciones; ambos no pueden combinarse. No existe un `.container(...)` encadenable después; establézcalo en la llamada inicial o mediante el sufijo `:container` de la forma abreviada.

## Encadenamiento {#chaining}

`$.k8s(...)` devuelve un contexto que puede refinar antes de ejecutar nada:

```typescript
const app = $.k8s({ pod: 'api-pod' })
  .cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30000)                              // milliseconds; duration strings such as '30s' also work
  .retry({ maxRetries: 3, initialDelay: 1000 });

await app`npm test`;
```

Cada llamada devuelve un nuevo contexto en lugar de mutar el actual, por lo que se compone igual que los demás adaptadores. `.env(...)` se fusiona con lo que ya estaba establecido; el resto reemplaza.

## La API de Pod {#the-pod-api}

`.pod(name)` devuelve un identificador vinculado a un pod, en el espacio de nombres ya configurado en el contexto, con más funciones que un simple exec:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');

await pod.exec`hostname`;                // through a shell, interpolated values quoted
await pod.raw`echo "no escaping here"`;  // values interpolated literally

await pod.logs({ tail: 100 });
await pod.portForward(8080, 80);
await pod.copyTo('./config.json', '/app/config.json');
```

Tanto `pod.exec` como `pod.raw` devuelven la misma `ProcessPromise` que cualquier comando de Xec: `.nothrow()`, `.timeout()`, iteración de líneas con `for await` y `.pipe()` funcionan sin cambios. Consulte [Ejecución en pods](./pod-execution.md) y [Pods multicontenedor](./multi-container.md) para la selección de contenedores, y [Transmisión continua de registros](./log-streaming.md), [Reenvío de puertos](./port-forwarding.md) y [Operaciones de archivos](./file-operations.md) para cada capacidad en detalle.

## Clúster y contexto {#cluster-and-context}

Cada llamada puede indicar su propio clúster:

```typescript
await $.k8s({ pod: 'api', context: 'production-cluster', kubeconfig: '/etc/kubernetes/production.yaml' })`whoami`;
```

Sin `context`, un destino se ejecuta contra el clúster al que apunte `kubectl config current-context` en la máquina que lo ejecuta; establézcalo explícitamente para cualquier operación que deba dirigirse a un clúster específico sin depender del estado local de kubectl del operador.

Para establecer valores predeterminados para todas las llamadas a `$.k8s(...)` en lugar de repetirlos, configure el adaptador una vez al principio:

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

Los valores por destino pasados a una llamada individual de `$.k8s(...)` anulan estos valores predeterminados.

## Acceso al adaptador de bajo nivel {#low-level-adapter-access}

Para tareas que la API de pod no cubre —comprobar la disponibilidad de un pod, resolver un selector de etiquetas o ejecutar un comando `kubectl` arbitrario—, acceda directamente al adaptador:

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

`new KubernetesAdapter(config)` crea una instancia independiente fuera del motor, aceptando la misma forma de configuración que `configure()` arriba. No está gestionada por `$`, así que llame a su propio `.dispose()` cuando termine de usarla.

## Manejo de errores {#error-handling}

`executeKubectl` devuelve `{ stdout, stderr, exitCode }` ante una salida normal
distinta de cero de forma predeterminada. Pase `throwOnNonZeroExit: true` para rechazarla. Un fallo al iniciar el proceso,
un límite de salida, un tiempo de espera agotado o una cancelación siempre rechazan; nunca se convierten en
un resultado vacío exitoso. Los tiempos de espera agotados y la cancelación esperan a la limpieza
del proceso propio.

Una salida rechazada de kubectl utiliza `ExecutionError` con `code: 'KUBERNETES_ERROR'`; stdout/stderr residen en `.details`, no directamente en el error:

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

## Relacionado {#related}

- [Ejecución en pods](./pod-execution.md)
- [Pods multicontenedor](./multi-container.md)
- [Reenvío de puertos](./port-forwarding.md)
- [Transmisión continua de registros](./log-streaming.md)
- [Operaciones de archivos](./file-operations.md)
- [Destinos de Kubernetes en `.xec/config.yaml`](../../configuration/targets/kubernetes-targets.md)
- [`xec in` — Ejecución en pods desde la CLI](../../commands/built-in/in.md)
