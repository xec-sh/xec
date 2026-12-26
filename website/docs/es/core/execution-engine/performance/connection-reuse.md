---
title: "Reutilización de conexiones"
description: "Evitar negociaciones SSH repetidas sin compartir los ciclos de vida de las operaciones"
slug: "/es/docs/core/execution-engine/performance/connection-reuse"
locale: "es"
canonicalId: "core/execution-engine/performance/connection-reuse"
canonicalSha256: "8c7a48b1eb5a822a"
---

# Reutilización de conexiones {#connection-reuse}

Reutilice conexiones SSH autenticadas para operaciones relacionadas. Mantenga separados
la cancelación, la salida y la evidencia de finalización de cada comando.

## Descripción general {#overview}

La reutilización de conexiones es específica de cada adaptador:

- **SSH** agrupa conexiones activas según su identidad completa de autenticación y confianza.
- **Docker** y **Kubernetes** invocan su CLI nativa para cada comando. Cualquier
  reutilización de conexión con el daemon pertenece a esas herramientas, no a un pool de Xec.
- La ejecución **local** inicia un proceso y no tiene conexión de transporte que reutilizar.

La próxima implementación 0.13 traslada la agrupación SSH a `@xec-sh/ssh`. Core utiliza
ese único propietario en lugar de mantener su propio pool duplicado. Consulte
[Agrupación de conexiones](/es/docs/core/execution-engine/features/connection-pooling) para
conocer los límites de versión, valores predeterminados y comportamiento ante fallos.

## Agrupación de conexiones SSH {#ssh-connection-pooling}

### Reutilización automática {#automatic-reuse}

```typescript
import { $ } from '@xec-sh/core';

const target = {
  host: 'server.example.com', username: 'deploy',
  agent: process.env.SSH_AUTH_SOCK,
  hostKeyChecking: 'strict' as const,
};
if (!target.agent) throw new Error('Start an SSH agent and load the deployment key');

try {
  await $.ssh(target)`uptime`;
  await $.ssh(target)`df -h`;
} finally {
  await $.dispose();
}
```

Ambos contextos comparten el mismo motor e identidad de conexión efectiva. Crear un
contexto no establece la conexión; el primer comando abre y autentica un transporte.
Una contraseña, clave, agente o política de confianza diferente obtiene una conexión distinta.

### Configuración del pool {#pool-configuration}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        maxConnections: 10,
        idleTimeout: 60_000,
        maxLifetime: 3_600_000,
        keepAliveInterval: 30_000,
      },
    },
  },
}));

try {
  // A bounded operation owns run and any target contexts derived from it.
} finally {
  await run.dispose();
}
```

La capacidad incluye autenticaciones pendientes y concesiones de túneles de larga duración. Un
pool ocupado rechaza una nueva identidad en lugar de desalojar una operación activa. La antigüedad
máxima y la limpieza por inactividad se aplican cuando una conexión deja de estar en uso. Los antiguos
ajustes de `multiplexing` no implementaban sockets de control de OpenSSH y se rechazan en 0.13.

### Observación del pool {#observing-the-pool}

```typescript
import { $ } from '@xec-sh/core';

$.on('ssh:pool-metrics', ({ metrics }) => {
  console.log({ active: metrics.activeConnections, idle: metrics.idleConnections,
    reused: metrics.reuseCount });
});
$.on('ssh:reconnect', ({ host, attempts }) => {
  console.log('retrying handshake', host, attempts);
});
```

`activeConnections` cuenta conexiones, no comandos. Un evento de reconexión anuncia
un intento, no su éxito. Ninguno de estos eventos constituye evidencia de que una mutación remota
se haya completado; utilice el resultado del comando y concilie los resultados desconocidos.

## Docker y Kubernetes {#docker-and-kubernetes}

Cada comando es una invocación independiente de `docker exec`/`docker run` o `kubectl exec`.
Mantenga los contextos de destino por legibilidad y configuración común; no espere un
transporte persistente al estilo SSH ni configure un pool inexistente para estos adaptadores.

## Mejores prácticas {#best-practices}

Reutilice un motor en tareas relacionadas, libérelo cuando finalice ese trabajo y limite
la concurrencia a la capacidad real del servidor. Observe las negociaciones fallidas por separado
de la latencia de los comandos. No realice pruebas de rendimiento de una conexión ya preparada como si fuera
un inicio de sesión en frío, y no omita la verificación del host para reducir la latencia. En 0.13 cada
préstamo del pool vuelve a comprobar la clave de host guardada frente a la política de confianza actual.

## Implementación {#implementation}

- `packages/ssh/src/connection-pool.ts`: propiedad de conexiones y listeners.
- `packages/core/src/adapters/ssh/index.ts`: adaptación de comandos, flujos y resultados en Core.

## Véase también {#see-also}

- [Agrupación de conexiones](/es/docs/core/execution-engine/features/connection-pooling)
- [Optimización del rendimiento](/es/docs/core/execution-engine/performance/optimization)
- [Adaptador SSH](/es/docs/core/execution-engine/adapters/ssh-adapter)
- [Ejecución en paralelo](/es/docs/core/execution-engine/performance/parallel-execution)
