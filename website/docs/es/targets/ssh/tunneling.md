---
sidebar_position: 4
title: "Túneles SSH"
description: "Reenvío de puertos SSH local e inverso"
slug: "/es/docs/targets/ssh/tunneling"
locale: "es"
canonicalId: "targets/ssh/tunneling"
canonicalSha256: "5f30f99e6cf32c35"
---

# Túneles SSH {#ssh-tunneling}

## Descripción general {#overview}

El contexto SSH expone dos tipos de túnel: un reenvío local (`ssh -L`) y un reenvío inverso (`ssh -R`), ambos implementados por `@xec-sh/ssh` y expuestos a través del adaptador Core en la próxima versión 0.13. No existe reenvío dinámico/SOCKS ni encadenamiento integrado de hosts de salto: ninguno de los dos existe en el adaptador.

Los ejemplos requieren un agente SSH en ejecución con la clave correcta y una entrada verificada en `known_hosts`; un agente ausente no constituye autenticación implícita. Ambos métodos establecen su conexión cuando es necesario. Ambos tipos de reenvío se vinculan directamente al destino del contexto SSH, incluso cuando distintos destinos abren túneles de forma concurrente; no se requiere ningún comando preparatorio.

## Reenvío local {#local-forwarding}

Reenvía un puerto local hacia un destino accesible desde el host remoto:

```typescript
const tunnel = await $.ssh({ host: 'bastion', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({
  localPort: 5432,           // 0 picks a free port — read back tunnel.localPort
  localHost: '127.0.0.1',    // default; the bind address for the local listener
  remoteHost: 'db.internal', // reachable from bastion, not necessarily from you
  remotePort: 5432,
});

console.log(`listening on localhost:${tunnel.localPort}`);
// connect to localhost:5432 locally — it reaches db.internal:5432 via bastion

await tunnel.close();
```

`tunnel.isOpen` refleja el estado actual. El túnel ya está escuchando cuando `tunnel()` se resuelve. El antiguo método `open()` sin efecto se elimina en 0.13; abra un nuevo túnel para crear otro oyente.

Se pueden mantener múltiples túneles abiertos a la vez, incluidos varios a través del mismo host:

```typescript
const [http, db] = await Promise.all([
  $.ssh({ host: 'host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({ localPort: 8080, remoteHost: 'localhost', remotePort: 80 }),
  $.ssh({ host: 'host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({ localPort: 5432, remoteHost: 'localhost', remotePort: 5432 }),
]);
```

## Ciclo de vida y recuperación {#lifetime-and-recovery}

Cada túnel local o inverso mantiene una concesión sobre su conexión SSH agrupada hasta que se cierra. La limpieza
por inactividad y por edad máxima no puede desalojar esa conexión mientras el túnel está abierto.
`connectionPool.maxLifetime` tiene como valor predeterminado una hora; establézcalo en `0` para desactivar la rotación
por antigüedad. La rotación se aplica cuando la conexión deja de estar en uso.

`await tunnel.close()` es idempotente. Deja de aceptar clientes, cancela las solicitudes
de reenvío pendientes y destruye los sockets reenviados existentes; no espera a que un
cliente semiabierto envíe su propio FIN. Cierre explícitamente al abandonar un túnel.
La promesa `closed` también se resuelve si falla el transporte SSH subyacente, y
`isOpen` pasa a ser falso:

```typescript
const tunnel = await $.ssh({ host: 'bastion', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({
  localPort: 0, remoteHost: 'db.internal', remotePort: 5432,
});
await tunnel.closed;
// Stop using the old endpoint. Open and authenticate a new connection if needed.
```

La apertura de cada canal reenviado tiene un plazo límite de 15 segundos. La API de bajo nivel
`SSHClient.forwardOut` acepta un argumento opcional `{ timeoutMs, signal }`;
la cancelación, el agotamiento del tiempo límite o el cierre del transporte rechazan la solicitud y liberan cualquier
canal devuelto tras la cancelación. Un túnel cerrado no se vuelve a crear silenciosamente:
su llamador es dueño de la política de reconexión/retroceso y decide qué operaciones pueden
reintentarse de forma segura.

## Reenvío inverso {#reverse-forwarding}

Hace que un servicio local sea accesible desde el host remoto:

```typescript
const tunnel = await $.ssh({ host: 'public-host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).reverseTunnel({
  remotePort: 8080,        // 0 asks the server to pick a free port — read tunnel.remotePort
  remoteHost: '127.0.0.1', // default; binds loopback-only on the remote side
  localHost: 'localhost',  // default; where the remote's connections are forwarded to
  localPort: 3000,
});

console.log(`remote :${tunnel.remotePort} now reaches local :3000`);

await tunnel.close();
```

`remoteHost` tiene como valor predeterminado `127.0.0.1`, no `0.0.0.0`: el oyente remoto solo escucha en loopback a menos que lo vincule explícitamente de forma más amplia. Exponer un servicio local a toda una red remota es algo en lo que debe optar explícitamente, no el comportamiento predeterminado.

Los túneles inversos están vinculados al destino de su contexto SSH. Puertos remotos idénticos
en servidores diferentes siguen siendo recursos separados, incluso cuando se abren de forma concurrente.
No es necesario ejecutar ningún comando primero. Un túnel inverso posee una concesión de conexión
exclusiva, de modo que una asignación global incierta no puede invalidar el transporte de otro comando.
Expone `closed`, exactamente igual que un reenvío local.

Para el reenvío inverso, `close()` se resuelve después de que el servidor confirme la eliminación del
oyente. También destruye los sockets locales de puenteo. Una confirmación fallida
deja `isOpen` en verdadero y retiene la concesión de conexión; vuelva a intentarlo con el mismo identificador. Un
cierre sin respuesta rechaza tras 15 segundos con `ETIMEDOUT`, porque el resultado no está
confirmado. Una confirmación exitosa tardía aún completa `closed`. Perder
el transporte SSH libera los recursos locales y resuelve `closed`; esto es evidencia de
que el túnel local es inutilizable, no prueba de cuándo un servidor desconectado notó
la pérdida. Xec nunca reconecta silenciosamente un oyente inverso.

Los reenvíos remotos TCP y Unix de bajo nivel (`SSHClient.forwardIn` y
`forwardInStreamLocal`) utilizan el mismo contrato `dispose()`/`closed`. El cierre del reenvío
local se confirma cerrando su oyente local; de forma similar, un cierre fallido conserva la
concesión hasta un reintento exitoso o el cierre del transporte.

## Documentación relacionada {#related-documentation}

- [Resumen de SSH](./overview.md) - fundamentos y ejecución de comandos
- [Configuración de conexión](./connection-config.md) - la conexión agrupada sobre la que se ejecutan los túneles
- [Autenticación](./authentication.md) - conexión al host por el que pasa un túnel
