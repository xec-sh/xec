---
sidebar_position: 1
title: "Descripción general del destino SSH"
description: "Ejecución remota de comandos por SSH con agrupación de conexiones, sudo y túneles"
slug: "/es/docs/targets/ssh/overview"
locale: "es"
canonicalId: "targets/ssh/overview"
canonicalSha256: "cb68d800bb592637"
---

# Descripción general del destino SSH {#ssh-target-overview}

## Descripción general {#overview}

Los destinos SSH ejecutan comandos en hosts remotos mediante el grupo de conexiones (connection pool), la verificación de host, el ciclo de vida de comandos, SFTP y las API de reenvío de puertos de Xec. El adaptador publicado 0.13.0 delega las conexiones y los tiempos de vida del protocolo en [la biblioteca SSH](../../ssh/overview.md). Un fallo de conexión antes del envío puede reintentarse; una respuesta de comando perdida no puede repetirse de forma segura. Consulta [Fiabilidad y propiedad de SSH](./reliability.md).

```typescript
import { $ } from '@xec-sh/core';
import path from 'node:path';
import os from 'node:os';

// Shorthand: user@host[:port] — omitted user defaults to the local OS user
await $.ssh('deploy@web-1')`systemctl status nginx`;

// Object form — username is required here
await $.ssh({ host: 'web-1', username: 'deploy', privateKeyPath: path.join(os.homedir(), '.ssh/id_ed25519') })`uptime`;
```

## Configuración de destinos {#target-configuration}

La CLI (`xec on`, `xec in`, `$target` en scripts) resuelve los destinos definidos en `.xec/config.yaml` exactamente en estos campos; cualquier otra cosa en el YAML de un destino no se reenvía a la conexión:

```yaml
# .xec/config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      port: 22                    # optional, default 22
      privateKey: ~/.ssh/id_ed25519
      passphrase: ${SSH_KEY_PASSPHRASE}
      hostKeyChecking: strict     # strict (default) | accept-new | off
      knownHostsPath: ~/.ssh/known_hosts
      env:
        NODE_ENV: production
```

```bash
xec on hosts.production "systemctl status nginx"
xec on "hosts.web-*" "uptime" --parallel
```

La agrupación de conexiones, sudo y la concurrencia SFTP no son ajustes YAML por destino: son configuración del adaptador a nivel de todo el proceso. Consulta [Configuración de conexión](./connection-config.md).

## Ejecución de comandos {#command-execution}

`$.ssh(target)` devuelve un contexto invocable. Al llamarlo con una plantilla literal se ejecuta por SSH; encadena métodos antes de invocarlo para configurar el comando:

```typescript
const web = $.ssh('deploy@web-1');

await web`ls -la`;
await web.env({ NODE_ENV: 'production' })`npm run build`;
await web.cd('/app')`git pull`;
await web.timeout(60_000)`./long-script.sh`;

// sudo prepends `sudo` to the command — do not write `sudo` yourself
await web`sudo systemctl restart nginx`.nothrow(); // fails without NOPASSWD; see sudo-security.md
```

Cada uno de estos métodos devuelve un nuevo contexto, por lo que se pueden componer: `$.ssh(target).cd('/app').timeout('30s')`. Un tiempo de espera acepta milisegundos o una cadena de duración.

Los contextos de destino comparten la ejecución de comandos etiquetada y la configuración fluida de comandos. Acepta la función de comando cuando un paso solo necesite ejecutar un comando:

```typescript
import type { CallableExecutionEngine } from '@xec-sh/core';

const restart = (target: CallableExecutionEngine['run'], service: string) =>
  target`systemctl restart ${service}`;

await restart($.ssh('deploy@web-1'), 'api');
await restart($.docker('api'), 'nginx');
```

Además, un contexto SSH añade lo que solo SSH puede ofrecer: `.tunnel()`, `.reverseTunnel()`, `.uploadFile()`, `.downloadFile()`, `.uploadDirectory()` y `.downloadDirectory()`. Estos métodos se conservan tras `.with()`, de modo que configurar un destino no te hace perder la razón por la que lo elegiste.

### Transmisión en tiempo real {#streaming}

El objeto devuelto al invocar el contexto es una `ProcessPromise` normal:

```typescript
await $.ssh('deploy@web-1')`tail -f /var/log/app.log`.stdout(process.stdout);

for await (const line of $.ssh('deploy@web-1')`cat large-file.txt`) {
  console.log(line);
}

// Pipe between two hosts
await $.ssh('deploy@host1')`cat data.csv`
  .pipe($.ssh('deploy@host2')`import-data`);
```

## Transferencia de archivos {#file-transfer}

Las operaciones SFTP son métodos del contexto SSH, no un cliente independiente:

```typescript
const web = $.ssh('deploy@web-1');

await web.uploadFile('./dist/app.js', '/var/www/app.js');
await web.downloadFile('/var/log/app.log', './app.log');
await web.uploadDirectory('./dist', '/var/www/html');
await web.downloadDirectory('/var/log/app', './logs');
```

Las transferencias de directorios conservan los directorios vacíos e incluyen archivos ocultos a menos que una función `validate` los excluya. Los enlaces simbólicos y archivos especiales no se recorren ni se copian. SFTP puede deshabilitarse a nivel de todo el adaptador (`sftp: { enabled: false }`); consulta [Configuración de conexión](./connection-config.md).

## Sudo {#sudo}

```typescript
await $.ssh({
  host: 'web-1',
  username: 'deploy',
  sudo: { enabled: true, password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' }
})`apt-get update`;
```

Establecer `sudo.enabled` envuelve todo el comando en `sudo` (o `sudo -u <user>`); el comando que escribas no debe empezar por `sudo`. Consulta [Manejo seguro de contraseñas de sudo](./sudo-security.md) para conocer los métodos de contraseña y sus propiedades de seguridad reales.

## Reenvío de puertos {#port-forwarding}

```typescript
const tunnel = await $.ssh('deploy@bastion').tunnel({
  localPort: 5432,
  remoteHost: 'db.internal',
  remotePort: 5432,
});
// localhost:5432 now reaches db.internal:5432 through bastion
await tunnel.close();
```

No existe reenvío dinámico (SOCKS) ni encadenamiento de hosts de salto (jump hosts); consulta [Túneles](./tunneling.md) para ver qué hacen realmente los dos tipos de túnel compatibles.

## Manejo de errores {#error-handling}

```typescript
import { ConnectionError, TimeoutError, CommandError } from '@xec-sh/core';

try {
  await $.ssh('deploy@web-1')`command`;
} catch (error) {
  if (error instanceof ConnectionError) {
    console.error(`Could not reach ${error.host}:`, error.originalError.message);
  } else if (error instanceof TimeoutError) {
    console.error(`Timed out after ${error.timeout}ms`);
  } else if (error instanceof CommandError) {
    console.error(`Exit ${error.exitCode}:`, error.stderr);
  }
}
```

Cada error lanzado por el adaptador extiende `ExecutionError`, que lleva una propiedad estable `.kind` (`'connection-lost' | 'connection-refused' | 'timeout' | 'authentication' | 'host-key-mismatch' | 'command-failed' | ...`) y un getter `.recoverable`; bifurca sobre `.kind`, no sobre `.message`, el cual cambia entre versiones. `error.code` es una cadena fija como `'CONNECTION_FAILED'`, no un `errno` del sistema operativo; el `errno` (`ECONNREFUSED`, etc.) está en `error.originalError` para `ConnectionError`.

Un comando cuya finalización no pueda confirmarse falla con `kind: 'outcome-unknown'` y `recoverable: false`. Xec no lo repite, ni siquiera mediante `.retry()`. Verifica el efecto remoto antes de realizar un reintento explícito. La cancelación y el cierre del canal no demuestran la terminación de procesos remotos desacoplados.

## Eventos {#events}

```typescript
$.on('ssh:connect', ({ host, port }) => console.log(`connected to ${host}:${port}`));
$.on('ssh:reconnect', ({ host, attempts }) => console.log(`reconnecting to ${host}, attempt ${attempts}`));
$.on('ssh:pool-metrics', ({ metrics }) => console.log(metrics));
```

Otros eventos reales: `ssh:disconnect`, `ssh:execute`, `ssh:key-validated`, `ssh:pool-cleanup`, `ssh:tunnel-created`, `ssh:tunnel-closed`, además de los eventos independientes del adaptador `connection:open` y `connection:close`.

## Terminales interactivos {#interactive-terminals}

Usa la clase existente `SSHClient` a través de `@xec-sh/ssh` para [shells PTY interactivos](./interactive-shell.md), fijación de claves de host verificada de forma independiente, configuración cancelable y solicitudes de shell acotadas.

## Documentación relacionada {#related-documentation}

- [Autenticación](./authentication.md) - autenticación con contraseña y clave privada, verificación de claves de host
- [Configuración de conexión](./connection-config.md) - agrupación de conexiones, tiempos de espera y ajustes globales del adaptador
- [Túneles](./tunneling.md) - reenvío de puertos local e inverso
- [Operaciones por lotes](./batch-operations.md) - ejecución de comandos en múltiples hosts
- [Manejo seguro de contraseñas de sudo](./sudo-security.md) - métodos de entrega de contraseña de sudo
- [API del adaptador SSH](../../core/execution-engine/adapters/ssh-adapter.md) - referencia de la API
