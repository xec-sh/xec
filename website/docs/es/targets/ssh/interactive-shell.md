---
sidebar_position: 8
title: "Shells SSH interactivos"
description: "Use la conexión existente SSHClient de Xec para PTY interactivos fijados con cancelación y solicitudes de shell acotadas."
slug: "/es/docs/targets/ssh/interactive-shell"
locale: "es"
canonicalId: "targets/ssh/interactive-shell"
canonicalSha256: "452cbfc9c8cd3203"
---

# Shells SSH interactivos {#interactive-ssh-shells}

Importe directamente la implementación SSH existente al construir un terminal
interactivo:

```typescript
import { SSHClient, sshHostFingerprint } from '@xec-sh/ssh';
```

Este paquete publicado en la versión 0.13.0 es propietario del mismo cliente y
pool que utiliza el adaptador SSH de Core. Consulte la
[guía de la biblioteca](../../ssh/overview.md) para conocer su límite público.

## Fije el host antes de enviar credenciales {#pin-the-host-before-sending-credentials}

`SSHClient.probeHostKey({ host, port?, timeoutMs?, signal? })` observa una huella
(fingerprint) SHA256 del host sin autenticar. El valor observado no es confiable
hasta compararlo con una fuente independiente.
`sshHostFingerprint(rawPublicKey)` calcula la misma huella en formato OpenSSH a
partir de una clave pública binaria; una línea de texto de clave autorizada debe
decodificarse primero desde base64.

Proporcione una huella verificada previamente a `connect`:

```typescript
import { SSHClient } from '@xec-sh/ssh';

const privateKey = process.env.SSH_PRIVATE_KEY;
const fingerprint = process.env.SSH_HOST_FINGERPRINT;
if (!privateKey || !fingerprint) throw new Error('Provide a private key and independently verified fingerprint');
const ssh = new SSHClient();
try {
  await ssh.connect({
    host: 'edge-1.example.com',
    username: 'operator',
    privateKey,
    expectedHostFingerprint: fingerprint,
    readyTimeout: 20_000,
    signal: AbortSignal.timeout(20_000),
  });
  const shell = await ssh.requestShell(
    { term: 'xterm-256color', cols: 100, rows: 30 },
    { timeoutMs: 15_000 },
  );
  shell.on('data', (bytes: Buffer) => process.stdout.write(bytes));
  shell.stderr.on('data', (bytes: Buffer) => process.stderr.write(bytes));
  shell.setWindow(40, 120, 0, 0); // rows, columns, pixel height, pixel width
  shell.write("printf 'connected\\n'\n");
  await new Promise<void>((resolve, reject) => {
    shell.once('close', () => resolve());
    shell.once('error', reject);
    shell.end('exit\n');
  });
} finally {
  ssh.dispose(true);
}
```

Exija ambos valores de configuración antes de usar este ejemplo. Sin un pin, el
cliente utiliza por defecto la verificación estricta de hosts conocidos. No
asigne directamente el resultado de `probeHostKey()` a un pin de confianza sin
verificación independiente.

Un pin que no coincide falla antes de la autenticación con `EHOSTKEY`.
`expectedHostFingerprint` no puede combinarse con un `hostVerifier` personalizado;
calcula el hash de la clave en bruto. La opción heredada `hostHash` es
rechazada. Los usuarios existentes del adaptador pueden conservar
`hostKeyChecking` y `knownHostsPath`: la política de confianza participa en la
clave del pool y se preserva al reconectar.

## Ciclo de vida y manejo de bytes {#lifecycle-and-byte-handling}

`connect` acepta un abort signal para el establecimiento de la conexión.
`requestShell` acepta su propio `{ timeoutMs, signal }`; su tiempo de espera
predeterminado es de 15 segundos. Un tiempo de espera agotado, una cancelación o
una conexión cerrada rechazan la solicitud, eliminan sus listeners y destruyen
un canal que llegue tarde. Estas opciones acotan el establecimiento; el
invocador es propietario del tiempo de vida de un shell ya establecido.

`dispose()` solicita una desconexión ordenada y tiene un respaldo de un segundo.
`dispose(true)` destruye inmediatamente la conexión. Llame siempre a `dispose`
cuando el propietario salga o pierda la autorización. Los comandos interactivos
no deben reproducirse automáticamente tras un fallo de conexión.

Mantenga la salida del terminal como bytes hasta que llegue a un decodificador
en streaming o a un emulador de terminal. Use la contrapresión (backpressure) del
canal al aceptar entradas. Las aplicaciones que expongan esta API de forma remota
también deben implementar autorización, almacenamiento de confianza de hosts,
límites de sesión por propietario, límites de salida, tiempos de espera de
desconexión y auditoría. El servicio de terminal de Omnitron es uno de esos
consumidores; estas responsabilidades del plano de control no pertenecen a la
implementación de transporte de Xec.
