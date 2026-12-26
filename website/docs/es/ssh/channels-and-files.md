---
title: "Canales y archivos"
description: "Use PTYs tipados, flujos SFTP y reenvío de puertos con propiedad explícita y limpieza acotada."
slug: "/es/docs/ssh/channels-and-files"
locale: "es"
canonicalId: "ssh/channels-and-files"
canonicalSha256: "df41c98cd07f508a"
---

# Canales y archivos {#channels-and-files}

Los comandos, terminales interactivas, transferencias de archivos y reenvíos comparten una misma
implementación de conexión SSH. Mantenga el ciclo de vida del recurso dentro de la función de retorno que
lo posee, o libere explícitamente el identificador devuelto.

## Canales interactivos {#interactive-channels}

`withShell` posee un PTY durante el ciclo de vida de la función de retorno. Espere a que el canal remoto
se cierre antes de retornar. El tiempo de espera de la solicitud acota la apertura; la aplicación
acota por separado el uso del canal devuelto:

```typescript
import { once } from 'node:events';
import { SSHClient } from '@xec-sh/ssh';

async function terminalProbe(ssh: SSHClient): Promise<void> {
  const signal = AbortSignal.timeout(10_000);
  await ssh.withShell(async channel => {
    channel.setWindow(40, 120, 0, 0);
    const closed = once(channel, 'close', { signal });
    channel.end('exit\n');
    await closed;
  }, { term: 'xterm-256color' }, { timeoutMs: 5_000, signal });
}
```

Use `requestShell` cuando otro propietario necesite el canal más allá de una función de retorno.
El canal es un flujo dúplex tipado con operaciones de stdout, stderr, cambio de tamaño y envío de
señales. Enviar una señal solicita una acción remota; no prueba la entrega
ni la terminación. Adjunte escuchas de error y terminación antes de escribir. Una señal de solicitud detiene
la apertura; tras la entrega del recurso, el propietario del canal debe gestionar su ciclo de vida continuo. En
el ejemplo, la misma señal acota la espera de cierre y `withShell` destruye
el canal cuando finaliza la función de retorno.

Para ver un ejemplo completo de conexión y clave fijada de una aplicación de terminal, consulte
[SSH interactivo](../targets/ssh/interactive-shell.md).

## Flujos SFTP {#sftp-streams}

Use composición de flujos de Node para que los errores de lectura, los errores de escritura y la contrapresión lleguen
al mismo propietario:

```typescript
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { SSHClient } from '@xec-sh/ssh';

async function download(ssh: SSHClient, destination: string): Promise<void> {
  await ssh.withSFTP(async sftp => {
    await pipeline(
      sftp.createReadStream('/srv/export/data.csv'),
      createWriteStream(destination, { flags: 'wx', mode: 0o600 }),
    );
  }, {
    signal: AbortSignal.timeout(60_000),
    operationTimeoutMs: 15_000,
    maxPendingRequests: 32,
  });
}
```

El plazo límite acota el tiempo total; el límite de inactividad SFTP acota las solicitudes
estancadas. La contrapresión normal aguas abajo no cuenta como un bloqueo de red.
Una descarga interrumpida puede dejar un archivo local parcial. Para publicar, escriba
un archivo temporal propiedad de la aplicación, verifíquelo y luego ejecute la
operación de confirmación prevista de la aplicación.

`requestSFTP` expone la interfaz tipada de función de retorno/flujo cuando la propiedad basada en función de retorno
resulta inconveniente. Quien la invoca debe finalizar o destruir ese subsistema. El cierre de la sesión
resuelve las operaciones pendientes; las funciones de retorno tardías no pueden resucitar la propiedad.

Para archivos pequeños, `sftp.readFile(path, options, callback)` recopila hasta 64 MiB
de forma predeterminada. Su opción `maxBytes` acepta enteros desde 0 hasta 1 GiB y se comprueba
antes de abrir el archivo; superar el límite hace fallar la lectura y cierra el identificador
propio. El límite se aplica a los bytes recibidos, no al tamaño de archivo declarado por el servidor.
Use flujos para archivos más grandes. El número de trabajadores de transferencia y los tamaños de fragmento están acotados;
una operación de identificador fallida no se reintenta silenciosamente sobre la ruta.

## Transferencias de conveniencia {#convenience-transfers}

```typescript
import { SSHClient } from '@xec-sh/ssh';

async function transferAssets(ssh: SSHClient): Promise<void> {
  await ssh.putFile('./dist/app.js', '/srv/assets/app.js');
  await ssh.getFile('./downloaded.log', '/srv/log/app.log');
  await ssh.putFiles([
    { local: './dist/index.html', remote: '/srv/assets/index.html' },
    { local: './dist/app.css', remote: '/srv/assets/app.css' },
  ], { concurrency: 2 });
}
```

Tanto `putFile` como `getFile` reciben primero la **ruta local**. Para controlar el
plazo de una transferencia individual o los límites de admisión SFTP, llámela dentro de
`withSFTP` y pase ese subsistema como su tercer argumento. El cuarto argumento
contiene opciones de transferencia, no las opciones de ciclo de vida del subsistema. Las transferencias no
ofrecen transacciones de despliegue, verificación de contenido ni reversión. Una confirmación
exitosa de escritura no es una garantía de durabilidad para el sistema de archivos remoto.
Use la extensión compatible SFTP fsync cuando el servidor y la aplicación la
requieran, e inspeccione su resultado real.

Los métodos de transferencia de directorios preservan directorios vacíos, no recorren enlaces simbólicos
ni archivos especiales y rechazan nombres de entrada remotos inseguros antes de unir rutas.
El recorrido tiene un valor predeterminado de profundidad máxima de 64 y 10 000 entradas, contando también las entradas
filtradas; configure estos límites mediante las opciones de directorio. Las descargas preparan cada
archivo de forma privada antes de reemplazarlo, rechazan destinos con enlaces simbólicos existentes y
verifican las identidades de directorio observadas. El destino debe ser propiedad exclusiva
del llamador durante la operación. Las API portables de sistema de archivos no hacen que esto sea
seguro frente a reemplazos concurrentes arbitrarios de directorios ancestros por otro escritor local;
el directorio completo no es una transacción atómica.
`mkdir` utiliza SFTP; no construye un comando de shell como alternativa de respaldo.

## Reenvío {#forwarding}

| API | Propiedad |
| --- | --- |
| `forwardOut` | Un canal TCP saliente, propiedad de quien lo invoca |
| `forwardOutStreamLocal` | Un canal saliente de socket Unix |
| `forwardIn` / `forwardInStreamLocal` | Un oyente remoto confirmado con `dispose()` y `closed` |
| `SSHConnectionPool.tunnel` | Un oyente local y su concesión de conexión |
| `SSHConnectionPool.reverseTunnel` | Una conexión dedicada y propiedad del oyente remoto |

Ambos métodos StreamLocal requieren un par compatible con OpenSSH. Con la comprobación
predeterminada del proveedor, el par debe anunciar OpenSSH 5 o posterior. El par también debe
admitir reenvío de sockets Unix y permitirlo en la configuración de su servidor.

Prefiera la [API de túneles vinculada al destino de Core](../targets/ssh/tunneling.md) para
la automatización de comandos. Los métodos directos de reenvío de un pool requieren una
configuración explícita de conexión.

Las solicitudes de oyentes remotos no tienen un ID de solicitud de aplicación en el FIFO de respuestas
SSH. Perder una confirmación de asignación invalida esa conexión e
informa un resultado desconocido; no debe emitir silenciosamente una segunda asignación.
Cerrar un oyente remoto espera la confirmación de desvinculación. Una desvinculación rechazada o con tiempo
agotado conserva la propiedad para una reconciliación o un reintento deliberado.

## Véase también {#see-also}

- [Conexiones y fallos](./connections.md)
- [Confianza y criptografía](./security.md)
- [Operaciones con archivos en Core](../core/execution-engine/features/file-operations.md)
