---
sidebar_position: 2
title: "Autenticación SSH"
description: "Configura claves, agentes, contraseñas y confianza estricta de hosts mediante el contrato compartido de conexión SSH de Xec."
slug: "/es/docs/targets/ssh/authentication"
locale: "es"
canonicalId: "targets/ssh/authentication"
canonicalSha256: "58ff14a24982d742"
---

# Autenticación SSH {#ssh-authentication}

## Descripción general {#overview}

La API publicada 0.13.0 de Xec utiliza un único `SSHConnectionConfig` de `@xec-sh/ssh`.
Core acepta esa política de conexión en `$.ssh(...)`. La autenticación puede usar
el contenido o la ruta de una clave privada, una contraseña, un agente o un manejador de
teclado interactivo. La autenticación de host es un requisito independiente y su valor predeterminado
es la verificación estricta de hosts conocidos.

## Autenticación con clave privada {#private-key-authentication}

`privateKey` contiene la clave, mientras que `privateKeyPath` nombra un archivo. Proporciona uno
de esos campos, no ambos. Las APIs del sistema de archivos no expanden `~`; construye una ruta
absoluta relativa al directorio personal:

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $ } from '@xec-sh/core';

try {
  await $.ssh({
    host: 'build.example.net',
    username: 'builder',
    privateKeyPath: join(homedir(), '.ssh', 'id_ed25519'),
    passphrase: process.env.SSH_KEY_PASSPHRASE,
    hostKeyChecking: 'strict',
  })`uname -s`;
} finally {
  await $.dispose();
}
```

Los contenedores OpenSSH y las claves PEM sin cifrar usan el mismo decodificador para validación
y autenticación. El formato PEM/PKCS8 cifrado se rechaza antes del análisis nativo; usa en su lugar
una clave OpenSSH cifrada acotada o un agente SSH. Los algoritmos admitidos y los límites de tamaño/trabajo están documentados en
[confianza y criptografía](../../ssh/security.md#keys-and-signing). Se rechazan las claves PuTTY PPK y
las claves DSA heredadas.

### Validación de una clave antes de usarla {#validating-a-key-before-use}

Usa el paquete SSH cuando un formulario de configuración o una herramienta de aprovisionamiento necesite una comprobación
antes de conectarse. La validación no autentica un host ni autoriza el uso de
una clave.

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { SSHKeyValidator } from '@xec-sh/ssh';

const keyPath = join(homedir(), '.ssh', 'id_ed25519');
const result = await SSHKeyValidator.validateKeyFile(keyPath);
if (!result.isValid) throw new Error(result.issues.join('; '));

const access = await SSHKeyValidator.checkKeyFilePermissions(keyPath);
if (!access.isSecure) throw new Error(access.issues.join('; '));
```

`validatePrivateKey` y `validatePublicKey` son asíncronas y decodifican material criptográfico real
de la clave. `validateSSHOptions` comprueba las entradas de conexión y la presencia de
un método explícito de autenticación. La autenticación analiza una clave una sola vez; el grupo de conexiones
no vuelve a analizarla por separado antes de entregarla al transporte.

La comprobación de permisos es independiente de la validación criptográfica. Las comprobaciones POSIX
rechazan el acceso de grupo/otros y requieren un archivo regular legible por el propietario. La protección
mediante ACL de Windows necesita una comprobación adecuada a la plataforma y se notifica como no admitida
por el auxiliar POSIX.

## Autenticación con contraseña {#password-authentication}

Solicita la credencial antes de construir el destino y mantenla fuera de los
argumentos de comandos y diagnósticos:

```typescript
import { $ } from '@xec-sh/core';

const password = process.env.SSH_PASSWORD;
if (!password) throw new Error('Provide SSH_PASSWORD through the credential provider');
try {
  await $.ssh({
    host: 'build.example.net',
    username: 'builder',
    password,
    hostKeyChecking: 'strict',
  })`uname -s`;
} finally {
  await $.dispose();
}
```

Para un agente, proporciona su ruta de socket o una implementación tipada de `SSHAgent`.
Reenviar un agente otorga al lado remoto acceso a su capacidad de firma;
habilita `agentForward` solo para un destino previsto. `authHandler` controla una
secuencia explícita de autenticación; `tryKeyboard` y `onKeyboardInteractive`
gestionan los desafíos interactivos.

## Verificación de clave de host {#host-key-verification}

| Configuración | Efecto |
| --- | --- |
| `hostKeyChecking: 'strict'` | Predeterminado: rechaza una clave desconocida, cambiada o revocada |
| `hostKeyChecking: 'accept-new'` | Registra explícitamente una clave desconocida; rechaza cambios y revocaciones |
| `hostKeyChecking: 'off'` | Deshabilita explícitamente la autenticación de host |
| `expectedHostFingerprint` | Requiere una huella SHA256 verificada de forma independiente |
| `hostVerifier` | Aplica un verificador booleano/Promise de clave sin procesar proporcionado por la aplicación |

Establece `knownHostsPath` para un archivo de confianza explícito; de lo contrario, el cliente usa
`~/.ssh/known_hosts`. No combines un pin con un verificador personalizado. Se rechaza la opción
heredada `hostHash`. Se admiten restricciones de algoritmos, pero no pueden
habilitar algoritmos que el entorno de ejecución o la política del paquete no admitan.

Un rechazo de autenticación o de clave de host no se reintenta automáticamente. Una clave nueva
observada mediante `probeHostKey` sigue sin ser de confianza hasta que se verifique de forma
independiente. Para el comportamiento de recuperación de escritura en el primer uso y revocación, consulta
[confianza de hosts](../../ssh/security.md#host-trust).

## Mejores prácticas de seguridad {#security-best-practices}

Aprovisiona la confianza de hosts antes de las conexiones de producción. Mantén las claves privadas y
contraseñas en un proveedor de credenciales adecuado. Prefiere un agente o una clave con
la autoridad mínima requerida. Evita reenviar un agente cuando la operación remota
pueda usar una credencial dedicada.

La rotación de claves cambia la identidad de autenticación del grupo. La confianza de host se vuelve a comprobar
antes de volver a prestar una conexión en caché, pero las sesiones activas no se revocan remotamente
mediante la edición de un archivo. Retira esas sesiones según la política de autorización
de la aplicación.

El inicio de sesión SSH y sudo son límites distintos: la entrega de credenciales de sudo se describe
en [seguridad de sudo](./sudo-security.md).

## Documentación relacionada {#related-documentation}

- [Biblioteca SSH](../../ssh/overview.md)
- [Configuración de conexión](./connection-config.md)
- [Shells interactivos y pines de host](./interactive-shell.md)
- [Confianza y criptografía](../../ssh/security.md)
