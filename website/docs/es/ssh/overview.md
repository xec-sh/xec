---
title: "Biblioteca SSH"
description: "Use @xec-sh/ssh para conexiones tipadas, canales, SFTP y reenvío, de forma independiente a la ejecución de comandos de Xec."
slug: "/es/docs/ssh/overview"
locale: "es"
canonicalId: "ssh/overview"
canonicalSha256: "0acf72fb7148b98e"
---

# Biblioteca SSH {#ssh-library}

`@xec-sh/ssh` es la capa de conexión y protocolo utilizada por Xec Core. Úsela
cuando construya un terminal, un gestor de archivos, un servicio de
transferencia u otra aplicación que necesite controlar directamente canales SSH.
Use [destinos SSH](../targets/ssh/overview.md) para automatización de comandos:
Core añade escape de argumentos, directorios de trabajo, variables de entorno,
política de sudo y resultados de ejecución comunes.

**Disponibilidad:** `@xec-sh/ssh` se publica a partir de Xec 0.13.0. Fije esa
versión o una posterior al utilizar esta guía. Xec 0.12.0 no incluye el paquete
SSH.

## Comience con una conexión {#start-with-one-connection}

El siguiente ejemplo utiliza un agente cuyo socket ya está configurado.
Aprovisione primero en `~/.ssh/known_hosts` una clave de servidor verificada de
forma independiente.

```typescript
import { SSHClient } from '@xec-sh/ssh';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const ssh = await new SSHClient().connect({
  host: 'build.example.net',
  username: 'builder',
  agent,
  hostKeyChecking: 'strict',
  readyTimeout: 10_000,
});

try {
  const result = await ssh.exec('uname -s', {
    signal: AbortSignal.timeout(10_000),
    maxBuffer: 64 * 1024,
  });
  if (result.code !== 0) throw new Error('The remote command did not exit successfully');
  process.stdout.write(result.stdout);
} finally {
  ssh.dispose();
}
```

`exec` acepta una cadena de comando completa interpretada por el servidor
remoto. No escapa texto arbitrario insertado en esa cadena. Prefiera las
plantillas etiquetadas de Core para argumentos dinámicos. La salida devuelta
conserva los espacios en blanco. Una salida remota distinta de cero es un
resultado; la pérdida del acuse de recibo de finalización rechaza la promesa con
un error explícito de resultado desconocido.

## Elija la API propietaria {#choose-the-owning-api}

| Necesidad | Punto de entrada público |
| --- | --- |
| Ejecutar comandos con argumentos entrecomillados y resultados comunes | `$` de `@xec-sh/core` |
| Controlar una conexión y sus canales | `SSHClient` de `@xec-sh/ssh` |
| Compartir conexiones autenticadas con capacidad acotada | `SSHConnectionPool` |
| Comprobar claves sin conectar | `SSHKeyValidator` |
| Inspeccionar o mantener la confianza explícita de hosts | `KnownHostsVerifier` y `sshHostFingerprint` |
| Implementar firma controlada por la aplicación | `SSHAgent` |
| Orquestar despliegues y flujos de trabajo recuperables | `@xec-sh/ops` |

El paquete gestiona la autenticación, la confianza de hosts, la multiplexación,
los límites de canales, SFTP, el reenvío y la limpieza del transporte. Core
consume esta implementación en lugar de mantener un segundo pool o envoltorio
de protocolo. Los detalles internos del protocolo no tienen exportación pública
en el paquete.

## Contrato del entorno de ejecución {#runtime-contract}

La versión mínima de Node.js es 20.19.0. La implementación utiliza ESM y las
API estándar `node:crypto`, `node:net`, `node:fs` y `node:stream`. No contiene
ningún complemento en C++, dependencia NAN, criptografía WASM ni compilación en
tiempo de instalación.

Bun y Deno utilizan sus API de compatibilidad con Node y requieren calificación
de interoperabilidad para la versión que se esté consumiendo. La disponibilidad
de algoritmos se detecta a partir de las capacidades reales del entorno de
ejecución, no se infiere de un número de versión. Una capacidad ausente elimina
ese algoritmo de la negociación; no selecciona un sustituto más débil.

Esta es una biblioteca cliente. No expone un servidor SSH, no reproduce el
intérprete de archivos de configuración de OpenSSH ni implementa un transporte
SSH para navegadores. Las pruebas privadas de la implementación no certifican
todos los sistemas operativos ni todos los servidores.

## Véase también {#see-also}

- [Conexiones y fallos](./connections.md)
- [Canales y archivos](./channels-and-files.md)
- [Confianza y criptografía](./security.md)
- [Comparación y migración desde ssh2](./comparison.md)
