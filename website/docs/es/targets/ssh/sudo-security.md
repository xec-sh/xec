---
sidebar_position: 6
title: "Manejo seguro de contraseñas de sudo"
description: "Cómo entrega el adaptador SSH las contraseñas de sudo y las propiedades reales de seguridad de cada método"
slug: "/es/docs/targets/ssh/sudo-security"
locale: "es"
canonicalId: "targets/ssh/sudo-security"
canonicalSha256: "d11210b407d06d3a"
---

# Manejo seguro de contraseñas de sudo {#secure-sudo-password-handling}

## Descripción general {#overview}

Configurar `sudo` en un comando SSH envuelve el comando *completo* en `sudo` (o `sudo -u <user>`) —no escriba `sudo` en la cadena del comando usted mismo, y no pase el comando como un argumento separado a `$.ssh()`: el destino es el único argumento que acepta `$.ssh()`, y el comando proviene de la plantilla etiquetada.

```typescript
await $.ssh({
  host: 'server.example.com',
  username: 'user',
  sudo: {
    enabled: true,
    password: process.env['SUDO_PASSWORD'],
    passwordMethod: 'secure',
  },
})`apt-get update`;
```

`sudo` solo puede establecerse en la llamada inicial `$.ssh({...})` (la forma de objeto) —no existe ningún método encadenado `.sudo(...)` para añadirlo después como ocurre con `.env()` o `.timeout()`, y la forma abreviada en cadena (`$.ssh('user@host')`) no tiene dónde incluirlo.

## Métodos de contraseña {#password-methods}

`sudo.passwordMethod` selecciona cómo llega la contraseña a `sudo` en el host remoto. Comportamiento real, verificado frente a `packages/core/src/adapters/ssh/index.ts`:

### `'secure'` (recomendado) {#secure-recommended}

Escribe un script askpass de un solo uso en `/tmp/.xec-askpass-<random>` en el host **remoto** mediante un heredoc, le aplica `chmod 700`, ejecuta el comando mediante `SUDO_ASKPASS=<path> sudo -A`, luego elimina el script y conserva el código de salida real del comando —todo en un único viaje de ida y vuelta. La contraseña nunca aparece en la salida de `ps` ni en la lista de procesos del host remoto.

```typescript
await $.ssh({ host: 'server.example.com', username: 'deploy', sudo: { enabled: true, password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' } })`systemctl restart nginx`;
```

### `'stdin'` (predeterminado cuando se establece una contraseña) {#stdin-default-when-a-password-is-set}

Envía la contraseña por tubería a `sudo -S` con `printf`: `printf '%s\n' <password> | sudo -S sh -c '<command>'`. El adaptador registra un `console.warn` recomendando `'secure'` en su lugar. La contraseña queda incrustada en el comando del shell remoto. Prefiera `secure` para la entrega de contraseñas.

### `'echo'` {#echo}

En la implementación actual esto ejecuta exactamente la misma ruta `printf ... | sudo -S` que `'stdin'` —no hay diferencia de comportamiento entre ambos. Existe únicamente como valor aceptado por compatibilidad hacia atrás; prefiera `'stdin'` o, mejor aún, `'secure'`.

### `'askpass'` {#askpass}

Utiliza el mismo script askpass privado aleatorio y la misma ruta de limpieza que `'secure'`.

### Sin `password` configurado {#no-password-set}

Si `sudo.enabled` es `true` pero no se proporciona `password`, el comando se ejecuta como `sudo sh -c '<command>'` sin ningún envío de contraseña. Esto solo tiene éxito si la cuenta dispone de permisos sudo `NOPASSWD` en el destino, ya que no hay una terminal interactiva en un canal exec de SSH donde `sudo` pueda solicitarla.

## Ejecución como un usuario específico {#running-as-a-specific-user}

```typescript
await $.ssh({
  host: 'db.example.com', username: 'deploy',
  sudo: { enabled: true, user: 'postgres', password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' },
})`psql --version`;
```

produce `sudo -u postgres sh -c '<command>'`. El nombre de usuario se valida frente a `[A-Za-z0-9._][A-Za-z0-9._-]*` (máximo 32 caracteres) antes de llegar a la línea de comandos remota —un valor como `root; rm -rf /` se rechaza directamente en lugar de entrecomillarse y fallar de forma silenciosa.

## Establecer un valor predeterminado para cada comando {#setting-a-default-for-every-command}

Para evitar repetir `sudo` en cada llamada, configúrelo una vez en el adaptador en lugar de hacerlo por comando:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    ssh: {
      sudo: { enabled: false, method: 'secure-askpass' }, // per-command sudo.enabled still overrides this
    },
  },
});
```

En este nivel de configuración del adaptador el campo se llama `method` (no `passwordMethod`), y además acepta `'secure-askpass'` como alias de `'secure'` —ambos siguen la misma ruta de código descrita arriba. El tipo `sudo.passwordMethod` por comando solo expone `'secure'`.

## `SecurePasswordHandler` {#securepasswordhandler}

`SecurePasswordHandler` (`packages/core/src/adapters/ssh/secure-password.ts`) es un contenedor de credenciales en memoria de propósito general: cifra con AES-256-GCM los valores que le proporcione, puede escribir un script askpass *local* y pone a cero sus búferes en `dispose()`. **No** es lo que construye el script askpass remoto para el método sudo SSH `'secure'` descrito arriba —ese método construye su script directamente en el host remoto mediante un heredoc de shell. `sudo.secureHandler` acepta una instancia de `SecurePasswordHandler` por compatibilidad futura, pero proporcionarla actualmente no tiene efecto sobre el comportamiento de sudo por SSH.

Su API real y funcional:

```typescript
import { SecurePasswordHandler } from '@xec-sh/core';

const handler = new SecurePasswordHandler();
handler.storePassword('id', 'secret');
const value = handler.retrievePassword('id'); // 'secret'
await handler.cleanup(); // wipes memory and any local temp files it created
```

También están disponibles: el método estático `SecurePasswordHandler.maskPassword(command, password)` para limpiar una contraseña de una cadena antes de registrarla, y los métodos auxiliares estáticos `generatePassword(length?)` / `validatePassword(password)`. No existe `getPassword(service)`, `promptPassword()` ni integración con el llavero del sistema —no lee ni solicita entrada en una sesión interactiva.

## Consideraciones de seguridad {#security-considerations}

1. Exposición en la lista de procesos: `'stdin'`/`'echo'` exponen brevemente la contraseña a cualquiera que pueda leer la tabla de procesos remota durante la tubería; `'secure'` no lo hace.
2. Historial del shell: ninguno de estos métodos escribe la contraseña en el archivo de historial del shell remoto, ya que se envía por tubería o se lee desde un script en lugar de pasarse como argumento de comando.
3. Limpieza: `'secure'` elimina su script temporal de forma incondicional, incluso cuando el comando envuelto falla.
4. Prefiera claves SSH junto con entradas `NOPASSWD` en sudoers para escenarios totalmente automatizados antes que pasar una contraseña de sudo.

## Resolución de problemas {#troubleshooting}

- **"sudo: no askpass program specified"** — verifique que la cuenta remota pueda crear y ejecutar su script askpass temporal privado.
- **El comando parece tener éxito pero no hizo nada** — compruebe que el comando no comience a su vez con `sudo`; envolver un comando que ya tiene `sudo` ejecuta `sudo sh -c 'sudo …'`, lo que normalmente sigue funcionando pero no es lo pretendido y duplica la ruta de solicitud de contraseña.
- **Funciona de forma interactiva por `ssh` pero falla mediante Xec** — los comandos sudo aquí se ejecutan sobre un canal exec no interactivo; cualquier cosa que dependa de una TTY (un aviso interactivo de contraseña, políticas de `sudo` que requieran una) necesita `passwordMethod: 'secure'` o una entrada `NOPASSWD`, no una contraseña simple.

## Véase también {#see-also}

- [Descripción general de SSH](./overview.md) - el campo `sudo` en contexto
- [Autenticación](./authentication.md) - credenciales a nivel de conexión (un aspecto distinto de la contraseña de sudo)
- [Configuración de conexión](./connection-config.md) - configuración a nivel de adaptador mediante `configure()`
