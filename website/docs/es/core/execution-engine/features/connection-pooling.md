---
title: "Agrupación de conexiones"
description: "Reutilización acotada de conexiones SSH, concesiones concurrentes y recuperación"
slug: "/es/docs/core/execution-engine/features/connection-pooling"
locale: "es"
canonicalId: "core/execution-engine/features/connection-pooling"
canonicalSha256: "1aab4f03ead03eef"
---

# Agrupación de conexiones {#connection-pooling}

La autenticación SSH es costosa. Reutilice una conexión autenticada para comandos
que compartan las mismas credenciales y política de confianza, manteniendo separadas
la cancelación y la duración de cada operación.

> Los contratos de propiedad y confianza estricta que se describen a continuación corresponden
> a la próxima implementación 0.13. La versión publicada 0.12 no incluye el paquete
> independiente `@xec-sh/ssh` ni vuelve a comprobar `known_hosts` antes de cada préstamo del pool.

## Resumen {#overview}

`@xec-sh/ssh` gestiona las conexiones, la admisión acotada, las concesiones (leases) y los listeners de túneles.
El adaptador SSH de Core utiliza ese pool para la ejecución de comandos y la transferencia de archivos. Se encarga
del escapado de shell, `sudo` y los resultados de ejecución; no mantiene un segundo pool.

Un pool pertenece a un único adaptador. Crear otro contexto de destino en el mismo motor
es económico y puede reutilizar ese pool. Motores distintos no comparten conexiones.

## Agrupación de conexiones SSH {#ssh-connection-pooling}

### Uso básico {#basic-usage}

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $ } from '@xec-sh/core';

const remote = $.ssh({
  host: 'server.example.com',
  username: 'deploy',
  privateKeyPath: join(homedir(), '.ssh', 'id_ed25519'),
  hostKeyChecking: 'strict',
});

try {
  await remote`uptime`;
  await remote`df -h`;
} finally {
  await $.dispose();
}
```

Confíe primero en la clave verificada del servidor en el archivo `known_hosts` seleccionado. Un destino
debe declarar un método de autenticación; crear un contexto no realiza la autenticación.

### Configuración del pool {#pool-configuration}

Configure la propiedad de las conexiones en el adaptador, en lugar de en cada destino:

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 10,
        idleTimeout: 300_000,
        maxLifetime: 3_600_000,
        keepAlive: true,
        keepAliveInterval: 30_000,
        autoReconnect: true,
        maxReconnectAttempts: 3,
        reconnectDelay: 1_000,
      },
    },
  },
}));

try {
  // Use run.ssh(...) for this operation's remote work.
} finally {
  await run.dispose();
}
```

Estos son los valores predeterminados. Las duraciones se expresan en milisegundos. `maxConnections` debe ser un
entero positivo e incluye apretones de manos (handshakes) pendientes, conexiones activas y conexiones
inactivas. Al alcanzar la capacidad máxima, el pool puede retirar una conexión inactiva; rechaza la
admisión con `ENOBUFS` si solo quedan conexiones activas. No finaliza un comando
activo para hacer espacio ni mantiene una cola de espera ilimitada por capacidad.

`idleTimeout: 0` desactiva el desalojo por inactividad. `maxLifetime: 0` desactiva la rotación por antigüedad.
La limpieza periódica se ejecuta cada minuto y nunca desaloja una concesión activa. Una conexión expirada
se cierra cuando se libera su última concesión. `enabled: false` crea una conexión
independiente por operación y la cierra al liberarse; el límite de capacidad sigue aplicándose.

### Métricas del pool {#pool-metrics}

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const adapter = $.getAdapter('ssh') as SSHAdapter;
const metrics = adapter.getConnectionPoolMetrics();
console.log(metrics.activeConnections, metrics.idleConnections, metrics.reuseCount);
```

`activeConnections` cuenta las conexiones con una o más concesiones, en lugar del
número de comandos. `totalConnections` cuenta las entradas establecidas en el pool; los apretones de manos
pendientes consumen capacidad, pero aún no son entradas establecidas. La instantánea también
contiene `connectionsCreated`, `connectionsDestroyed`, `connectionsFailed`,
`averageIdleTime`, `averageUseCount` y `lastCleanup`.

Deseche (`dispose`) el motor propietario para cerrar todos los recursos. Un contexto de destino no tiene
operaciones independientes `disconnect`, `warmPool` ni `drainPool`.

## Eventos del ciclo de vida de la conexión {#connection-lifecycle-events}

```typescript
import { $ } from '@xec-sh/core';

$.on('ssh:connect', ({ host, port }) => console.log('connected', host, port));
$.on('ssh:disconnect', ({ host, reason }) => console.log('disconnected', host, reason));
$.on('ssh:reconnect', ({ host, attempts }) => console.log('retrying handshake', host, attempts));
$.on('ssh:pool-metrics', ({ metrics }) => console.log(metrics));
$.on('ssh:pool-cleanup', ({ cleaned, remaining }) => console.log('cleanup', cleaned, remaining));
```

Un evento de reconexión anuncia el siguiente intento de handshake; no es un comprobante
de conexión exitosa. Mantenga los observadores sin lanzamiento de excepciones. Un fallo en un observador de admisión
libera dicha admisión e informa `SSH_OBSERVER_ERROR`. Los fallos de observación en segundo plano
se notifican durante la eliminación (disposal) sin interrumpir trabajos activos no relacionados.

### Comprobaciones de estado {#health-checks}

Los keepalives de protocolo detectan transportes interrumpidos. Antes de reutilizar una conexión activa,
el cliente comprueba su clave de host guardada frente al archivo `known_hosts` actual, pin explícito
o verificador. Una clave revocada o rechazada detiene la admisión sin reconectar
y retira la conexión después de que finalicen las concesiones existentes. El trabajo remoto activo no
se interrumpe silenciosamente por una edición posterior del archivo de confianza.

## Agrupación multi-host {#multi-host-pooling}

La identidad abarca la configuración efectiva de conexión: host, puerto, cuenta,
material de autenticación, identidad de agente, algoritmos y política de verificación.
Las credenciales se someten a hash en la clave interna y no se exponen en las métricas.
Distintas contraseñas, bytes de clave o políticas de confianza no pueden compartir una conexión.
Un archivo de clave privada se lee con un límite de tamaño en cada adquisición; esos mismos
bytes se usan tanto para la identidad como para la autenticación, por lo que rotar el archivo cambia
la identidad de la conexión. Las señales de cancelación pertenecen a una operación, no a la identidad.

La concurrencia hacia un mismo destino comparte su conexión mediante concesiones independientes.
Destinos no relacionados se adquieren de forma independiente hasta alcanzar la capacidad del pool.

## Optimización de rendimiento {#performance-optimization}

### Patrones de reutilización de conexiones {#connection-reuse-patterns}

Mantenga un motor activo durante una secuencia de operaciones relacionadas. Recrear el motor
para cada comando descarta el ahorro de costos de autenticación. Por el contrario, acote el
motor a un propietario con una limpieza fiable en `finally`; no deje sockets globales
activos después de que finalice el trabajo de una tarea.

Elija la capacidad en función del número de identidades de conexión simultáneas distintas,
no únicamente del número de comandos. Una conexión SSH puede transportar
varios canales de comandos. Los límites de canales del servidor SSH siguen aplicándose.

## Multiplexación de conexiones {#connection-multiplexing}

Los canales SSH multiplexan comandos y transferencias sobre conexiones agrupadas. Esto no
utiliza sockets `ControlMaster` de OpenSSH. La antigua configuración `multiplexing` no tenía
implementación en tiempo de ejecución; la versión 0.13 la elimina y rechaza los valores proporcionados. Configure
`connectionPool` para obtener una reutilización real de conexiones.

## Manejo de errores {#error-handling}

`autoReconnect` reintenta únicamente un handshake que falló con un error autoritativo
`ECONNRESET` o `EPIPE` antes de que se despachara ningún comando. `maxReconnectAttempts`
es el número de intentos adicionales; `3` permite como máximo cuatro handshakes. La cancelación,
el rechazo de autenticación y el rechazo de clave de host nunca se reintentan.

El pool nunca vuelve a ejecutar un comando ya despachado. Perder un acuse de recibo, cancelar
un comando en ejecución o alcanzar su tiempo límite puede dejar el resultado remoto como
desconocido. Core informa `ExecutionOutcomeUnknownError`; `.nothrow()` no convierte
esa incertidumbre en un resultado de comando completado. Reconcilie los efectos remotos antes de
considerar otro intento. Consulte [fiabilidad de SSH](/es/docs/targets/ssh/reliability).

## Buenas prácticas {#best-practices}

### Qué hacer ✅ {#dos-}

- Declare explícitamente la autenticación y la confianza verificada.
- Reutilice un único motor propietario para operaciones relacionadas y espere su eliminación (`dispose`).
- Dimensione la capacidad para identidades concurrentes distintas y túneles de larga duración.
- Utilice las métricas y los resultados reales para distinguir entre presión de recursos y fallos.

### Qué evitar ❌ {#donts-}

- No trate un tiempo de espera agotado o una respuesta perdida como prueba de que una mutación remota falló.
- No desactive la verificación de host para hacer reutilizable una conexión agrupada.
- No aumente la capacidad para ocultar concesiones filtradas o manejadores de túneles sin cerrar.
- No finalice el proceso antes de que el motor propietario complete la limpieza.

## Detalles de implementación {#implementation-details}

- `packages/ssh/src/connection-pool.ts`: admisión, concesiones, retirada y túneles.
- `packages/ssh/src/connection-identity.ts`: identidad efectiva de autenticación y confianza.
- `packages/ssh/src/connection-pool-metrics.ts`: instantáneas del pool.
- `packages/core/src/adapters/ssh/index.ts`: adaptación de comandos y resultados.

## Véase también {#see-also}

- [Adaptador SSH](/es/docs/core/execution-engine/adapters/ssh-adapter)
- [Reutilización de conexiones](/es/docs/core/execution-engine/performance/connection-reuse)
- [Túneles SSH](/es/docs/targets/ssh/tunneling)
- [Manejo de errores](/es/docs/core/execution-engine/features/error-handling)
