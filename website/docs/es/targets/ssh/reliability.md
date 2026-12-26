---
sidebar_position: 8
title: "Confiabilidad y propiedad en SSH"
description: "Xec gestiona la política de conexión, las operaciones acotadas y el reporte inequívoco de fallos."
slug: "/es/docs/targets/ssh/reliability"
locale: "es"
canonicalId: "targets/ssh/reliability"
canonicalSha256: "bc489996c07a4235"
---

# Confiabilidad y propiedad en SSH {#ssh-reliability-and-ownership}

Use `@xec-sh/core` para operaciones orientadas a destinos y `@xec-sh/ssh` cuando una aplicación necesite canales interactivos o el cliente SFTP completo. Los tipos públicos, los adaptadores de autenticación y los ciclos de vida de las operaciones pertenecen a Xec. Las aplicaciones importan el paquete SSH propio y sus contratos; su protocolo privado deriva de ssh2. No se requiere ningún ejecutable SSH del sistema ni tipos de transporte separados. Esta página describe la API publicada 0.13.0.

## Comandos y resultados inciertos {#commands-and-uncertain-outcomes}

Un comando exitoso requiere un estado de salida o señal y la entrega completada del canal. Un canal que se cierra sin ninguno de los dos falla con `EXECUTION_OUTCOME_UNKNOWN`, `kind: 'outcome-unknown'` y `recoverable: false`. Lo mismo aplica cuando la conexión o el acuse de recibo se pierden tras el envío del comando. Ni el adaptador ni `.retry()` reintentan esa operación. Esto evita ejecutar dos veces un despliegue o un cambio en base de datos simplemente porque se perdió su respuesta.

El establecimiento de la conexión puede reintentarse antes del envío. Un rechazo explícito de apertura de canal puede reintentarse dentro de un presupuesto acotado porque el comando no ha comenzado. Una vez que la ejecución pudo haber empezado, la recuperación requiere inspeccionar sus efectos o usar un ID de operación a nivel de aplicación y un comprobante duradero.

`SSHClient.exec` limita la salida retenida a 10 MiB por flujo de forma predeterminada. Configure `maxBuffer`, o use `collectStdout: false` / `collectStderr: false` con consumidores en streaming. La salida UTF-8 se decodifica tras ensamblar los paquetes; la entrada `Buffer` conserva sus bytes. `AbortSignal` cancela tanto el trabajo en cola como el que está en ejecución. No certifica que un proceso remoto o sus descendientes hayan terminado.

## Transferencias de archivos gestionadas {#managed-file-transfers}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'storage.example.com', username: 'deploy', hostKeyChecking: 'strict' });
const controller = new AbortController();
await remote.downloadDirectory('/srv/assets', './assets', {
  signal: controller.signal,
  timeoutMs: 15_000,
  operationTimeoutMs: 30_000,
  maxPendingRequests: 64,
  concurrency: 4,
  validate: path => !path.endsWith('.tmp'),
});
```

Las mismas opciones de solicitud aplican a `uploadFile`, `downloadFile` y `uploadDirectory`. `timeoutMs` acota la apertura del subsistema; `operationTimeoutMs` mide la inactividad de la solicitud. El progreso de la transferencia renueva la fecha límite de inactividad. La cancelación o una solicitud bloqueada cierra ese subsistema SFTP y resuelve todas sus operaciones pendientes, sin cerrar otros canales SSH no relacionados. Los flujos respetan la contrapresión del consumidor; un escritor abierto e inactivo no agota el tiempo simplemente porque el invocador no haya suministrado más datos.

Los valores predeterminados son 15 segundos para abrir un subsistema, 30 segundos sin progreso en la solicitud y 256 solicitudes/flujos pendientes por subsistema. Una operación de archivo retiene la conexión agrupada hasta la limpieza; el desalojo del pool por inactividad no puede interrumpirla. Un lote fallido deja de despachar trabajo nuevo y drena el trabajo ya despachado antes de liberar su subsistema. Las transferencias de directorios de alto nivel rechazan ante transferencias incompletas en lugar de tratar silenciosamente una copia parcial como exitosa.

Las escrituras interrumpidas reportan un resultado desconocido: es posible que ya existan bytes en el destino. Las transferencias no son reemplazos atómicos, instantáneas, transacciones reanudables ni replicación automática entre servidores. Verifique o elimine destinos parciales según la política de la aplicación antes de reintentar. Se incluyen archivos ocultos y directorios vacíos; los enlaces simbólicos y archivos especiales no se copian. Se rechazan los nombres de directorios descargados que contengan separadores de ruta. El invocador debe seguir eligiendo un destino local confiable: estas utilidades no son un entorno aislado (sandbox) del sistema de archivos y no protegen un directorio local modificado concurrentemente frente a la sustitución por enlaces simbólicos.

## Conexiones y escuchas inversas {#connections-and-reverse-listeners}

`connectionPool.maxConnections` limita las conexiones listas **y las negociaciones en curso** (10 por defecto). Los comandos, transferencias y túneles locales adquieren una concesión antes de que la conexión pueda ser desalojada. Al alcanzar la capacidad máxima, Xec puede reemplazar una conexión inactiva; si todas las ranuras están ocupadas, la nueva operación falla con `ENOBUFS`. Cancele o finalice trabajos, o aumente explícitamente el presupuesto. Desactivar la reutilización sigue rastreando conexiones, aplicando el presupuesto y cerrándolas después de su última operación. `dispose()` es terminal y cancela las negociaciones pendientes; cree un nuevo adaptador para un nuevo ciclo de vida.

Los diagnósticos del pool cuentan las conexiones con concesiones activas como activas y las conexiones sin concesión como inactivas. Los keepalives del protocolo SSH comprueban la disponibilidad sin ejecutar comandos en el destino. Las conexiones inactivas expiradas y su estado de bloqueo por destino se reclaman; la limpieza no puede desvincular una cola de bloqueo activa.

Un túnel inverso posee una **conexión dedicada**, utilizando el mismo destino, credenciales, verificación de host y presupuesto de conexión que otras operaciones. Esto aísla las solicitudes globales SSH inciertas respecto a los comandos y transferencias. `reverseTunnel({ remotePort: 0, localPort: 3000, timeoutMs: 15_000, signal })` espera un puerto confirmado por el servidor. `timeoutMs` acota el acuse de recibo de asignación tras la autenticación; el `readyTimeout` de la conexión acota la autenticación. La cancelación aplica al establecimiento de la conexión y la asignación, no a un túnel ya devuelto; cierre ese túnel explícitamente.

`SSHClient.forwardIn(address, port, onConnection, request)` y `forwardInStreamLocal(path, onConnection, request)` usan la misma fecha límite predeterminada de acuse de recibo de 15 segundos. Un rechazo explícito del servidor deja la conexión de bajo nivel reutilizable. Un tiempo de espera agotado, desconexión o cancelación tras el envío reporta `SSH_OUTCOME_UNKNOWN` (mapeado a `EXECUTION_OUTCOME_UNKNOWN` por Core) e invalida esa conexión, porque el escucha puede existir ya de forma remota y las respuestas globales de SSH no tienen ID de solicitud. Una respuesta tardía no puede revivir el escucha. Los invocadores de bajo nivel que compartan un cliente deben tener en cuenta este fallo de toda la conexión; utilice un cliente dedicado para escuchas inversas.

Un `close()` exitoso espera el acuse de recibo de desvinculación. Si la desvinculación es rechazada o agota el tiempo, el identificador sigue siendo propio y el cierre puede reintentarse. `closed` también se resuelve cuando el transporte desaparece; eso libera la **propiedad local**, no es prueba de una limpieza remota inmediata durante una partición de red. No repita a ciegas una asignación con resultado desconocido.

## Clientes interactivos y avanzados {#interactive-and-advanced-clients}

```typescript
import { SSHClient, type SFTPClient, type SSHChannel } from '@xec-sh/ssh';

const ssh = await new SSHClient().connect({
  host: 'storage.example.com', username: 'deploy',
  agent: process.env['SSH_AUTH_SOCK'], hostKeyChecking: 'strict',
});
try {
  ssh.connection?.once('close', () => console.error('SSH connection closed'));
  await ssh.withSFTP(async (sftp: SFTPClient) => {
    await new Promise<void>((resolve, reject) => sftp.stat('/srv/assets', error => error ? reject(error) : resolve()));
  }, { operationTimeoutMs: 10_000 });
  await ssh.withShell(async (channel: SSHChannel) => {
    channel.setWindow(40, 120, 0, 0);
    await new Promise<void>((resolve, reject) => {
      channel.once('close', () => resolve()); channel.once('error', reject);
      channel.end('exit\n');
    });
  }, { term: 'xterm-256color' });
} finally { ssh.dispose(); }
```

El cliente proporciona shell, exec, subsistema, reenvío TCP y de sockets Unix, reenvío inverso, flujos/identificadores/metadatos/extensiones SFTP, autenticación interactiva por teclado, fijación de claves de host (pins) y agentes personalizados. Importe `SSHAgent` para implementar un firmante respaldado por hardware o controlado por la aplicación; Xec lo adapta a su transporte. `connection` expone únicamente eventos del ciclo de vida. Reemplace las llamadas directas al transporte por `requestSubsystem`, `setNoDelay`, `denyNewSessions`, `requestSFTP`, o métodos de reenvío o comando. Libere un cliente existente antes de conectarlo a otro host. Las llamadas directas a `SSHAdapter.tunnel` y `reverseTunnel` requieren un argumento de destino explícito; utilice `$.ssh(target).tunnel(...)` para el enlace automático de destino. Ejecutar un comando previamente ya no selecciona un destino de reenvío.

Use `stat` para distinguir un archivo inexistente de un error de conexión. La función callback de compatibilidad `exists` también proporciona un error opcional como segundo argumento. Un booleano negativo por sí solo no puede establecer que un archivo esté ausente.

## Un único contrato de conexión {#one-connection-contract}

`$.ssh(...)`, los destinos de `SSHAdapter` y `SSHClient.connect(...)` comparten la configuración `SSHConnectionConfig` de Xec. Los sockets de agente y objetos `SSHAgent` simples, manejadores interactivos por teclado, huellas de host explícitas, algoritmos y cancelación de negociación no requieren importaciones de la librería de transporte. Los valores predeterminados del adaptador proporcionan una política común; las opciones de destino definidas la anulan.

```typescript
import { $ } from '@xec-sh/core';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const host = $.ssh({
  host: 'build.example.net',
  username: 'builder',
  agent,
  expectedHostFingerprint: 'SHA256:replace-with-an-independently-verified-pin',
  readyTimeout: 10_000,
});
await host`uname -s`;
```

Las identidades del pool cubren la política de conexión efectiva, incluida la identidad del agente o callback y las restricciones de algoritmos. Los archivos de claves se leen antes de la adquisición, de modo que los bytes de claves rotadas no pueden tomar prestada la conexión anterior. Los sockets suministrados permanecen exclusivos. Un préstamo cancelado no puede adquirir un socket ya autenticado. Los tiempos de espera agotados de comandos cancelan su canal; los fallos repetidos retiran una conexión después de que terminen sus usuarios restantes. La confianza actual en el host se revalida antes de cada reutilización; revocar un agente o autoridad no detiene retroactivamente las operaciones activas. Libere esas sesiones según la política de la aplicación.

## Transporte propio y artefactos de lanzamiento {#transport-patches-and-release-artifacts}

El protocolo y el ciclo de vida de bajo nivel pertenecen a @xec-sh/ssh. Core delega en
ese paquete; se eliminan los parches de dependencias exclusivos de la raíz, el empaquetado de transporte y las copias especiales
previas al empaquetado. Consulte [la comparación](../../ssh/comparison.md) para conocer
la procedencia del código fuente, las correcciones específicas y los cambios de compatibilidad intencionales.

La puerta de lanzamiento SSH instala exactamente los archivos de Core y SSH aceptados para su
publicación y comprueba su API pública, declaraciones estrictas y comportamiento ante un par
hostil. En una copia de trabajo de desarrollo, el mismo comando puede empaquetar las compilaciones
existentes una sola vez. La preparación del lanzamiento suministra sus archivos ya empaquetados; la aceptación
no los recompila ni los reempaqueta. Las comprobaciones de red sintéticas usan loopback y
fechas límite externas, sin Docker ni credenciales de aplicación funcionales.

## Verificación y límites {#verification-and-limits}

Las pruebas de protocolo nativas ejercitan criptografía, claves, tramado de agente, renovación de claves (rekeying),
crédito de canal y acuses de recibo SFTP. Las pruebas de ciclo de vida cubren callbacks faltantes,
cancelación, respuestas perdidas, colas acotadas y rutas del sistema de archivos.
Las pruebas de interoperabilidad con OpenSSH son una suite independiente; una prueba requerida no
disponible supone un fallo de configuración, no una prueba aprobada.

Estas son comprobaciones específicas de escenarios, no una afirmación de que se hayan eliminado
todos los posibles defectos de protocolo. La publicación y la activación de flota tienen límites de evidencia
y autorización independientes.

## Véase también {#see-also}

- [Librería SSH](../../ssh/overview.md)
- [Confianza y criptografía](../../ssh/security.md)
- [Comparación con ssh2](../../ssh/comparison.md)
