---
title: "Conexiones y fallos"
description: "Administra concesiones de conexión SSH, cancelaciones y resultados remotos sin repetir operaciones inciertas."
slug: "/es/docs/ssh/connections"
locale: "es"
canonicalId: "ssh/connections"
canonicalSha256: "95d4e8940bfb879f"
---

# Conexiones y fallos {#connections-and-failures}

Una conexión exitosa establece un transporte autenticado. No hace que los comandos posteriores sean transaccionales. Distingue entre un fallo de conexión, un fallo remoto explícito y una respuesta que nunca se recibió.

## Propiedad de la conexión {#connection-ownership}

Cada `SSHClient` es propietario de un transporte. Las llamadas concurrentes a `connect` y el reemplazo de una conexión activa se rechazan. Llama a `dispose()` al finalizar; inicia un cierre local ordenado con limpieza forzada acotada. El cierre no es prueba de que un proceso remoto se haya detenido.

Usa un pool cuando operaciones independientes deban reutilizar conexiones autenticadas:

```typescript
import { SSHConnectionPool } from '@xec-sh/ssh';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const pool = new SSHConnectionPool({ maxConnections: 4 });
try {
  const lease = await pool.acquire({
    host: 'build.example.net',
    username: 'builder',
    agent,
    hostKeyChecking: 'strict',
  }, { signal: AbortSignal.timeout(10_000) });
  try {
    const result = await lease.client.exec('uname -s');
    if (result.code !== 0) throw new Error('Remote inspection failed');
    process.stdout.write(result.stdout);
  } catch (error) {
    lease.markFailed();
    throw error;
  } finally {
    lease.release();
  }
} finally {
  await pool.dispose();
}
```

Una concesión tiene un `release()` idempotente: llamarlo dos veces no puede liberar la propiedad de otro prestatario. La capacidad incluye las conexiones que se están estableciendo. El retiro espera a los prestatarios activos; la limpieza por inactividad no interrumpe su trabajo. Cuando toda la capacidad está activa o reservada y no se puede reutilizar ninguna conexión coincidente, `acquire` rechaza con `ENOBUFS`; no desaloja concesiones activas ni espera en una cola global ilimitada. Un `pool.dispose()` explícito finaliza las conexiones y túneles restantes del pool, así que espera a que terminen las operaciones activas antes de desecharlo.

La identidad del pool cubre la política de autenticación y confianza, incluida la identidad de devoluciones de llamada, los algoritmos y los bytes de la clave privada. Por lo tanto, rotar un archivo de clave no puede tomar prestada una conexión autenticada con su contenido anterior. Los sockets suministrados son exclusivos. Antes de volver a prestar una conexión en caché, el pool vuelve a comprobar la política actual de confianza del host. Las operaciones activas existentes no se revocan retroactivamente.

## Plazos límite y cancelación {#deadlines-and-cancellation}

| Límite | Control | Significado |
| --- | --- | --- |
| Conexión y verificación de host | `readyTimeout`, `signal` de conexión | Acota el establecimiento y la espera por un verificador |
| Comando en cola o en ejecución | `exec(..., { signal })` | Cancela la admisión o el canal propio |
| Confirmación de solicitud de comando | `channelOpenTimeoutMs` | Acota la aceptación de la solicitud por parte del servidor |
| Solicitud de shell, subsistema o reenvío | `timeoutMs`, `signal` | Acota la apertura y resuelve respuestas tardías de forma segura |
| Actividad SFTP | `operationTimeoutMs` | Acota la inactividad; el progreso renueva el plazo límite |
| Admisión SFTP | `maxPendingRequests` | Acota las solicitudes y flujos pendientes |

Un plazo de confirmación no es un tiempo límite de duración del comando. Usa un `AbortSignal` con el plazo límite deseado para el comando. La cancelación antes del despacho del comando informa `ABORT_ERR`. Después del despacho, perder la evidencia de finalización informa `SSHOutcomeUnknownError`. Cerrar el canal local no puede demostrar que una escritura o proceso remoto se haya deshecho.

## Manejo explícito de resultados {#handle-outcomes-explicitly}

```typescript
import { SSHClient, SSHOutcomeUnknownError, SSHOutputLimitError } from '@xec-sh/ssh';

async function inspectHost(ssh: SSHClient): Promise<string> {
  try {
    const result = await ssh.exec('uname -s', {
      signal: AbortSignal.timeout(10_000),
      maxBuffer: 64 * 1024,
    });
    if (result.code !== 0) throw new Error('Remote inspection failed');
    return result.stdout;
  } catch (error) {
    if (error instanceof SSHOutcomeUnknownError || error instanceof SSHOutputLimitError) {
      // Reconcile the operation with its application before deciding to retry.
      console.error('Remote completion is unconfirmed', { code: error.code });
    }
    throw error;
  }
}
```

`SSHError.code` es legible por máquina. `SSHOutcomeUnknownError` porta `outcome: 'unknown'` y conserva su causa. `SSHOutputLimitError` también porta un resultado desconocido, el flujo y límite de bytes, y `stdout`/`stderr` parciales acotados. Trata la salida parcial como datos de aplicación: puede contener secretos y no pertenece a diagnósticos sin restricciones.

El pool puede reintentar fallos `ECONNRESET` y `EPIPE` durante el establecimiento de la conexión. Su valor por defecto es tres intentos adicionales con un retraso de un segundo; usa `autoReconnect`, `maxReconnectAttempts` y `reconnectDelay` para configurarlos. Nunca repite un comando ya despachado. El rechazo de autenticación, el rechazo de clave de host y la cancelación no son fallos transitorios de autoridad que deban reintentarse automáticamente.

## Límites de recursos {#resource-limits}

Por defecto, un cliente admite ocho canales de comandos concurrentes y como máximo 256 solicitudes en espera. Estos límites de admisión de comandos son fijos en esta versión; otros tipos de canales también consumen la capacidad de sesión del servidor. La retención de salida de comandos tiene un valor predeterminado de 10 MiB por flujo. El plazo límite de apertura de solicitudes tiene un valor predeterminado de 15 segundos; la inactividad de SFTP tiene un valor predeterminado de 30 segundos, con como máximo 256 solicitudes y flujos pendientes por subsistema. Usa transmisión en flujo (streaming) con la retención deshabilitada para salidas grandes y mantén intacta la contrapresión aguas abajo.

Los valores predeterminados del pool son diez conexiones, cinco minutos de tiempo de vida inactivo y una hora de tiempo de vida máximo. Son políticas de admisión y reutilización, no plazos límite de procesos remotos. Un tiempo de vida cero deshabilita esa expiración específica; no deshabilita los límites de capacidad.

## Véase también {#see-also}

- [Confianza y criptografía](./security.md)
- [Canales y archivos](./channels-and-files.md)
- [Manejo de errores en Core](../core/execution-engine/features/error-handling.md)
- [Confiabilidad del destino SSH](../targets/ssh/reliability.md)
