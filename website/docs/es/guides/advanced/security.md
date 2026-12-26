---
sidebar_position: 3
title: "Buenas prácticas de seguridad"
description: "Uso de credenciales de Xec, límites de comandos y destinos remotos verificados"
slug: "/es/docs/guides/advanced/security"
locale: "es"
canonicalId: "guides/advanced/security"
canonicalSha256: "956bb70462a56e66"
---

# Buenas prácticas de seguridad {#security-best-practices}

## Problema {#problem}

La automatización conlleva la autoridad de la cuenta que la ejecuta. Vincule cada comando
a un destino previsto, valide las entradas de la aplicación y limite las credenciales a la
operación que las necesita.

## Requisitos previos {#prerequisites}

- CLI de Xec y sus paquetes públicos
- Una cuenta con los permisos requeridos por la operación
- Identidades de host SSH verificadas de forma independiente para destinos remotos
- Un proveedor de credenciales configurado para el entorno

## Solución {#solution}

### Diagnósticos de comandos {#command-diagnostics}

Xec enmascara formas de credenciales reconocidas en errores de comandos, salidas capturadas y
eventos. Registre los secretos en tiempo de ejecución antes de que puedan aparecer en un comando o en su
salida. Utilice el gestor de secretos existente para recuperar el valor.

```typescript
import { registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
const password = await secrets.getRequired('service-password');
if (!registerSecret(password)) throw new Error('Secret is too short to register');
```

El proveedor de entorno predeterminado lee `SECRET_SERVICE_PASSWORD` para esta clave.
La redacción en diagnósticos cubre el valor registrado. Restrinja por separado el acceso a la memoria
del proceso, a las variables de entorno y a los programas externos.

### Paso 1: Gestión segura de credenciales {#step-1-secure-credential-management}

`SecretManager` proporciona el contrato de proveedor compartido. Los tipos de proveedor implementados
son `env`, `local` y `git`. Configure uno explícitamente y deje que una credencial faltante
falle antes de iniciar una operación. El proveedor de entorno almacena
valores para el proceso actual. Su origen puede ser un almacén de secretos de CI o el
entorno de credenciales aprobado por el operador.

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
const token = await secrets.getRequired('registry-token');
if (!registerSecret(token)) throw new Error('Registry token is too short to register');

await $.exec('docker', {
  args: ['login', 'registry.example.com', '--username', 'automation', '--password-stdin'],
  shell: false,
  stdin: token,
  timeout: '30s',
});
```

Aquí el token llega a Docker mediante la entrada estándar. Limite la cuenta del registro
a los repositorios y operaciones que necesite. El almacenamiento de los proveedores `local` y `git` tiene
sus propios requisitos de claves y acceso. [Configuración de proveedores de secretos](../../ops/secrets.md)

### Paso 2: Validación y saneamiento de entradas {#step-2-input-validation-and-sanitization}

Seleccione comandos a partir de operaciones propiedad de la aplicación. Pase las entradas como argumentos y
use el terminador de opciones del ejecutable cuando sea compatible. `shell: false` conserva
el vector de argumentos local.

```typescript
import { $ } from '@xec-sh/core';

const branch = process.argv[2];
if (!branch || !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(branch)) {
  throw new Error('Provide a branch name');
}
await $.exec('git', { args: ['check-ref-format', '--branch', branch], shell: false });
await $.exec('git', { args: ['show', '--stat', '--end-of-options', branch], shell: false });
```

Para comandos de shell, la interpolación con etiquetas escapa los valores para el shell de destino.
El script controla la sintaxis del shell y el nombre del ejecutable.

```typescript
import { $ } from '@xec-sh/core';

const fileName = process.argv[2];
if (!fileName) throw new Error('Provide a file name');
await $`ls -ld -- ${fileName}`;
```

Para acceso a archivos acotado a un directorio, resuelva la ruta real y verifique la
contención. La siguiente lectura requiere que el directorio y sus directorios padre pertenezcan
a una cuenta de confianza para que otro actor no pueda reemplazar rutas después de la
comprobación.

```typescript
import { realpath, readFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';

const root = await realpath('./reports');
const requested = process.argv[2];
if (!requested) throw new Error('Provide a report path');
const file = await realpath(resolve(root, requested));
const inside = relative(root, file);
if (!inside || isAbsolute(inside) || inside === '..' || inside.startsWith(`..${sep}`)) {
  throw new Error('Report must be inside the configured directory');
}
const content = await readFile(file, 'utf8');
console.log(content);
```

Los tiempos de espera de comandos y los límites de salida acotan el uso de recursos. Operan dentro de los
permisos del proceso. Use un sandbox del sistema operativo, una política de contenedor o una cuenta
dedicada al ejecutar programas que no sean de confianza.

### Paso 3: Conexiones SSH y remotas seguras {#step-3-secure-ssh-and-remote-connections}

Utilice un archivo `known_hosts` poblado a partir de una identidad verificada de forma independiente. El modo
estricto de Xec rechaza claves desconocidas o modificadas.

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $, dispose } from '@xec-sh/core';

const server = $.ssh({
  host: 'deploy.example.com',
  username: 'deploy',
  privateKeyPath: join(homedir(), '.ssh', 'deploy_ed25519'),
  knownHostsPath: join(homedir(), '.ssh', 'known_hosts'),
  hostKeyChecking: 'strict',
});

try {
  console.log(await server`id -un`.timeout('10s').text());
} finally {
  await dispose();
}
```

Un cambio de clave de host requiere verificación a través del canal de administración de confianza del servidor.
`ssh-keyscan` puede recopilar una clave candidata, pero aceptar su salida
sin verificación independiente implicaría confiar en la ruta de red que se está probando.
Use una clave de despliegue dedicada y restrinja los privilegios de la cuenta remota.

### Paso 4: Operaciones seguras con archivos {#step-4-secure-file-operations}

Cree credenciales temporales dentro de un directorio privado, utilice creación exclusiva
y espere con `await` la limpieza. Este ejemplo escribe una credencial sintética únicamente en su propio
directorio nuevo.

```typescript
import { chmod, mkdtemp, open, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = await mkdtemp(join(tmpdir(), 'xec-private-'));
try {
  await chmod(directory, 0o700);
  const file = await open(join(directory, 'credential.txt'), 'wx', 0o600);
  try {
    await file.writeFile('synthetic-example-credential', 'utf8');
    await file.sync();
  } finally {
    await file.close();
  }
} finally {
  await rm(directory, { recursive: true });
}
```

Los permisos mostrados se aplican a sistemas de archivos POSIX. Configure ACL equivalentes en
Windows. Eliminar un archivo libera su entrada de directorio. El cifrado en reposo y las
políticas de ciclo de vida de claves protegen las copias retenidas por instantáneas,
copias de seguridad y dispositivos de almacenamiento.

### Paso 5: Registro de auditoría y monitoreo {#step-5-audit-logging-and-monitoring}

Suscríbase a los eventos del motor y registre un esquema pequeño y explícito. Core enmascara
los eventos de comandos. El contexto agregado por la aplicación debe contener identificadores y
resultados en lugar de credenciales o entornos completos.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ defaultTimeout: '10s' });
engine.on('command:start', event => {
  console.log(JSON.stringify({
    event: 'command:start',
    at: event.timestamp,
    adapter: event.adapter,
    command: event.command,
  }));
});
engine.on('command:complete', event => {
  console.log(JSON.stringify({
    event: 'command:complete',
    at: event.timestamp,
    duration: event.duration,
    exitCode: event.exitCode,
  }));
});
engine.on('command:error', event => {
  console.error(JSON.stringify({ event: 'command:error', at: event.timestamp, error: event.error }));
});

try {
  await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
} finally {
  await engine.dispose();
}
```

Reenvíe estos registros al servicio de logging del entorno y configure su
retención, controles de acceso y monitoreo de entrega.

## Buenas prácticas {#best-practices}

- Fije el destino remoto, la identidad del host y el artefacto de despliegue.
- Mantenga los valores secretos en el proveedor compartido y en el flujo de redacción.
- Asigne a la automatización credenciales dedicadas con el alcance requerido.
- Use la entrada estándar para las credenciales cuando el programa de destino lo admita.
- Valide rutas y nombres de operaciones antes de que un comando pueda mutar el estado.
- Espere la finalización del proceso y verifique el estado resultante de la aplicación.

## Errores comunes {#common-pitfalls}

Una lista de bloqueo de comandos deja disponibles sintaxis alternativas y otros ejecutables.
Defina la operación permitida y valide sus argumentos. Para código arbitrario,
aplique aislamiento en la frontera del sistema operativo o del contenedor.

Un tiempo de espera de transporte agotado puede dejar desconocido el resultado de una mutación remota. Inspeccione el
estado duradero de la aplicación antes de decidir si reintentar. [Manejo de errores](./error-handling.md)

## Solución de problemas {#troubleshooting}

### Problema: Errores de permiso denegado {#issue-permission-denied-errors}

Inspeccione la cuenta prevista y los permisos de archivo antes de modificarlos.

```bash
id
ls -ld ~/.ssh
ls -l ~/.ssh/deploy_ed25519
```

Para una clave de despliegue POSIX propia, los permisos habituales son `0700` en `.ssh`
y `0600` en la clave privada. Ajuste únicamente los archivos previstos.

### Problema: Fallo en la autenticación por clave SSH {#issue-ssh-key-authentication-failing}

Compruebe la ruta de la clave, el nombre de usuario remoto y la entrada de host verificada. Utilice la misma
cuenta y clave en la política de acceso del servidor.

```bash
ssh-keygen -F deploy.example.com -f ~/.ssh/known_hosts
ssh -o StrictHostKeyChecking=yes -i ~/.ssh/deploy_ed25519 deploy@deploy.example.com id -un
```

### Problema: Secreto no encontrado {#issue-secret-not-found}

Pruebe su presencia sin imprimir el valor.

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
console.log(await secrets.has('registry-token') ? 'Credential configured' : 'Credential missing');
```

Este proveedor utiliza `SECRET_REGISTRY_TOKEN`. Inspeccione la configuración del proveedor cuando
la credencial se haya almacenado bajo otro prefijo o proveedor.

### Problema: El registro de auditoría crece demasiado {#issue-audit-log-growing-too-large}

Configure la rotación y retención en el recopilador de registros. Verifique la entrega antes de
retirar registros locales y conserve los registros necesarios para la recuperación de despliegues.

## Guías relacionadas {#related-guides}

- [Proveedores de secretos](../../ops/secrets.md)
- [Manejo de errores](./error-handling.md)
- [Gestión de servidores](../infrastructure/server-management.md)
