---
sidebar_position: 3
title: "Redes en Docker"
description: "Configuración y gestión de redes de contenedores con Xec"
slug: "/es/docs/targets/docker/networking"
locale: "es"
canonicalId: "targets/docker/networking"
canonicalSha256: "0c2f10a6df9cbf8d"
---

# Redes en Docker {#docker-networking}

La publicación de puertos y la pertenencia a redes son responsabilidades de tiempo de `docker run`, por lo que residen en el constructor de contenedores efímeros y no en el atajo simple `$.docker({...})` para `exec`/`run`. La administración de redes en sí (`create`/`connect`/`disconnect`/`inspect`) tiene su propio manejador a partir de `$.docker()`.

```typescript
import { $ } from '@xec-sh/core';

await $.docker().network('app-network').create({ driver: 'bridge' });

await $.docker()
  .ephemeral('nginx:alpine')
  .name('web')
  .network('app-network')
  .ports(['80:80'])
  .start();
```

## Puertos {#ports}

Solo el constructor efímero publica puertos:

```typescript
const web = $.docker().ephemeral('nginx:alpine').name('web');

web.ports(['80:80']);                        // host:container, raw -p syntax
web.ports(['127.0.0.1:8080:8080']);          // bind to one interface
web.ports(['9229:9229/udp']);                // protocol suffix
web.port(3000, 3000);                        // single mapping, same effect as ports(['3000:3000'])
web.port(5000, 5000, 'udp');
```

`.ports()` añade cadenas sin procesar directamente a `-p`, por lo que cualquier formato que acepte la bandera `docker run -p` funciona, incluidos rangos de puertos (`'8000-8010:8000-8010'`). `.port(host, container, protocol?)` es un método auxiliar tipado para el caso común de un mapeo único.

El atajo de objeto simple no tiene equivalente — `$.docker({ image: 'nginx', ports: [...] })` acepta `ports` a nivel de tipos (`DockerEphemeralOptions`), pero el método del motor nunca lo reenvía a `docker run`. Use el constructor efímero para cualquier opción más allá de `image`/`volumes`/`workdir`/`user`.

## Creación y gestión de redes {#creating-and-managing-networks}

```typescript
const network = $.docker().network('app-network');

await network.create({
  driver: 'bridge',        // 'bridge' | 'host' | 'overlay' | 'macvlan' | 'none'
  subnet: '172.20.0.0/16',
  gateway: '172.20.0.1',
  ipRange: '172.20.1.0/24',
  attachable: true,
  internal: false,
  labels: { app: 'myapp' },
});

await network.connect('my-app', { alias: ['app', 'web'] });  // note: `alias`, singular field, array value
await network.connect('my-app', { ip: '172.20.0.5' });
await network.disconnect('my-app');
await network.disconnect('my-app', true);  // force

console.log(await network.inspect());      // raw `docker network inspect` JSON
console.log(await network.exists());
await network.remove();
```

El adaptador de nivel inferior tiene las mismas operaciones de creación, eliminación y listado, salvo `labels`:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createNetwork('backend', { driver: 'bridge', internal: true });
const names = await docker.listNetworks();
await docker.removeNetwork('backend');
```

`createNetwork` es idempotente — comprueba `listNetworks()` primero y retorna silenciosamente si el nombre ya existe, y también ignora el error propio "already exists" del demonio si alguno se produce por una condición de carrera.

## Conexión de un contenedor existente a otra red {#connecting-an-existing-container-to-another-network}

Un contenedor efímero o persistente solo se une a las redes indicadas en el momento de `docker run` (o a ninguna, aparte del bridge predeterminado, para `docker exec` sobre algo que ya está en ejecución). Para añadir posteriormente un contenedor en ejecución a otra red, utilice `network.connect()`:

```typescript
await $.docker().network('app-network').create();
await $.docker().network('app-network').connect('db', { alias: ['database'] });
await $.docker().network('app-network').connect('app');

// Containers sharing a network resolve each other by name or alias
await $.docker('app')`ping -c 1 database`;
```

## Inspección del estado de red de un contenedor {#inspecting-a-containers-network-state}

`.info()` en cualquiera de los constructores de ciclo de vida devuelve `ip` (la dirección de la red predeterminada) y `networks` (nombres de todas las redes en las que se encuentra el contenedor):

```typescript
const info = await $.docker().container('app').info();
console.log(info?.ip, info?.networks);
```

## Temas relacionados {#related-topics}

- [Resumen de Docker](./overview.md) - Conceptos básicos de Docker
- [Ciclo de vida de contenedores](./container-lifecycle.md) - Gestión de contenedores
- [Integración con Compose](./compose-integration.md) - Redes multicontenedor
- [Gestión de volúmenes](./volume-management.md) - Persistencia de datos
