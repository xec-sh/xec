---
sidebar_position: 3
title: "Configuración de conexión SSH"
description: "Agrupación de conexiones, tiempos de espera y configuración global de SSH del adaptador"
slug: "/es/docs/targets/ssh/connection-config"
locale: "es"
canonicalId: "targets/ssh/connection-config"
canonicalSha256: "b7b5df76bd0e91da"
---

# Configuración de conexión SSH {#ssh-connection-configuration}

## Descripción general {#overview}

Existen dos niveles diferentes de configuración. Las opciones por comando (`host`, `username`, `privateKey`, `hostKeyChecking`, ...) se cubren en [Autenticación](./authentication.md) y van en cada llamada `$.ssh({...})`. Esta página cubre el otro nivel: ajustes globales del adaptador — tamaño del pool de conexiones, concurrencia SFTP, valores predeterminados de sudo — que se aplican a cada conexión SSH que realiza el proceso y se configuran una sola vez, no por llamada.

## Agrupación de conexiones {#connection-pooling}

La agrupación está activada de forma predeterminada. Las llamadas al mismo host a través del mismo contexto `$.ssh(...)` reutilizan una conexión subyacente:

```typescript
const web = $.ssh('deploy@web-1');
await web`uptime`;   // opens a connection
await web`df -h`;    // reuses it
```

Las conexiones se agrupan por nombre de usuario, host, puerto **y** una huella de las credenciales (clave/frase de paso/contraseña, con hash — nunca almacenadas ni registradas en texto claro). Dos llamadas con credenciales distintas para el mismo `user@host` obtienen conexiones separadas en lugar de compartir una silenciosamente.

### Valores predeterminados del pool {#pool-defaults}

| Ajuste | Predeterminado | Significado |
|---|---|---|
| `enabled` | `true` | Agrupación activada/desactivada |
| `maxConnections` | `10` | Límite por instancia de adaptador |
| `idleTimeout` | `300000` (5 min) | Las conexiones inactivas se cierran pasado este tiempo |
| `maxLifetime` | `3600000` (1 hora) | Las conexiones inactivas pasan a ser elegibles para reciclaje pasado este tiempo; los préstamos activos se conservan |
| `keepAlive` | `true` | Envía un keep-alive a intervalos |
| `keepAliveInterval` | `30000` (30s) | Con qué frecuencia |
| `autoReconnect` | `true` | Reconecta una conexión del pool detectada como muerta al tomarla |
| `maxReconnectAttempts` | `3` | Antes de desistir y abrir una nueva conexión |
| `reconnectDelay` | `1000` | Retardo base entre intentos de reconexión (multiplicado por el número de intento) |

El keep-alive utiliza solicitudes de transporte SSH. No ejecuta comandos de shell en el host remoto.

### Aplicación de la configuración global del adaptador {#applying-adapter-wide-configuration}

No existe configuración de pool por destino en `.xec/config.yaml` — el resolvedor de destinos de la CLI (`apps/xec/src/utils/command-base.ts`) solo reenvía `host`, `username`, `port`, `privateKey`, `password`, `passphrase`, `hostKeyChecking`, `knownHostsPath` y `env` desde un destino configurado hacia `$.ssh(...)`. Los ajustes de pool, SFTP y sudo se configuran en código, una vez, para todo el proceso:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 20,
        idleTimeout: 600_000,
      },
      sftp: { enabled: true, concurrency: 10 },
      hostKeyChecking: 'strict',
      sudo: { enabled: false, method: 'stdin' },
    },
  },
});
```

`configure()` reemplaza la instancia predeterminada `$`, así que llámalo una vez al inicio antes de cualquier uso de `$.ssh(...)`. Para múltiples configuraciones independientes en el mismo proceso, construye y registra adaptadores directamente en su lugar:

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const highTraffic = new SSHAdapter({
  connectionPool: { enabled: true, maxConnections: 50, idleTimeout: 600_000 },
});
$.registerAdapter('ssh', highTraffic);
```

### Comportamiento del pool {#pool-behavior}

1. Una conexión tomada del pool se prueba con `.isConnected()`; si está muerta y `autoReconnect` está activo, el adaptador reintenta la conexión (hasta `maxReconnectAttempts`, con un retardo creciente en cada intento) antes de recurrir a abrir una nueva.
2. Un fallo de conexión previo al despacho del comando puede reintentarse. Una vez que un comando pudo haber llegado al servidor, una respuesta interrumpida se informa al llamador para que pueda conciliar los efectos antes de reintentar.
3. Un barrido en segundo plano se ejecuta cada 60 segundos, cerrando conexiones inactivas más allá de `idleTimeout`, con antigüedad mayor que `maxLifetime` o detectadas como muertas — las conexiones con un comando en curso nunca se desalojan a mitad de uso.
4. Si el pool alcanza `maxConnections` cuando se necesita una nueva conexión, se desaloja la conexión inactiva usada hace más tiempo para hacer espacio.

### Métricas {#metrics}

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const adapter = new SSHAdapter({ connectionPool: { enabled: true } });
$.registerAdapter('ssh', adapter);

await $.ssh('deploy@web-1')`uptime`;

const metrics = adapter.getConnectionPoolMetrics();
// { activeConnections, idleConnections, totalConnections, connectionsCreated,
//   connectionsDestroyed, connectionsFailed, reuseCount, averageIdleTime,
//   averageUseCount, lastCleanup }
```

## Tiempos de espera {#timeouts}

Hay dos tiempos de espera independientes:

- **Tiempo de espera de ejecución de comando** — cuánto tiempo puede ejecutarse un solo comando antes de ser terminado. Se establece por llamada con `.timeout(ms)` en el contexto SSH, o globalmente mediante `configure({ defaultTimeout: 30_000 })` (30s es el valor predeterminado integrado, compartido por todos los adaptadores, no específico de SSH).

  ```typescript
  await $.ssh('deploy@web-1').timeout(300_000)`long-running-backup.sh`;
  ```

- **Tiempo de espera de conexión/negociación** — cuánto tiempo puede tardar en establecerse la negociación TCP+SSH. Configura `readyTimeout` en el destino SSH o usa `defaultConnectOptions` en el adaptador para un valor predeterminado compartido.

  ```typescript
  import { SSHAdapter } from '@xec-sh/core';

  const adapter = new SSHAdapter({ defaultConnectOptions: { readyTimeout: 30_000 } });
  $.registerAdapter('ssh', adapter);
  ```

Un comando cuyo tiempo de espera expira elimina su conexión del pool (puede estar a mitad de escritura en un canal que el llamador ya no posee) en lugar de devolverla para su reutilización.

## Concurrencia SFTP {#sftp-concurrency}

La transferencia de archivos (`uploadFile`, `downloadFile`, `uploadDirectory`) utiliza SFTP, que puede desactivarse o ajustarse:

```typescript
import { SSHAdapter } from '@xec-sh/core';

const adapter = new SSHAdapter({ sftp: { enabled: true, concurrency: 5 } }); // 5 is the default
$.registerAdapter('ssh', adapter);
```

Con `sftp.enabled: false`, `uploadFile`/`downloadFile`/`uploadDirectory` lanzan un `AdapterError` en lugar de conectarse.

## Solución de problemas {#troubleshooting}

| Síntoma | Causa probable | Qué cambiar |
|---|---|---|
| La conexión se queda colgada y luego agota el tiempo de espera | Firewall o puerto incorrecto | `defaultConnectOptions.readyTimeout`, verifica el puerto |
| `HOST KEY VERIFICATION FAILED` | El host fue reconstruido o algo está interceptando la conexión | Verifica la nueva huella a través de un canal de confianza y luego reemplaza la clave fijada |
| Pool agotado / los comandos se encolan | `maxConnections` demasiado bajo para el grado de paralelismo | Aumenta `connectionPool.maxConnections` |
| Cada comando abre una nueva conexión | Agrupación desactivada, ajustes de conexión distintos o una conexión no saludable | Inspecciona los ajustes del pool y mantén estables la autenticación y las opciones de endpoint |

## Documentación relacionada {#related-documentation}

- [Descripción general de SSH](./overview.md) - fundamentos y ejecución de comandos
- [Autenticación](./authentication.md) - opciones de conexión y autenticación por comando
- [Tunelización](./tunneling.md) - reenvío de puertos sobre una conexión agrupada
- [Operaciones por lotes](./batch-operations.md) - ejecución en múltiples hosts a la vez
