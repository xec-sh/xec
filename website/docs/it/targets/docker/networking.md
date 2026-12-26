---
sidebar_position: 3
title: "Reti Docker"
description: "Configurazione e gestione delle reti dei container con Xec"
slug: "/it/docs/targets/docker/networking"
locale: "it"
canonicalId: "targets/docker/networking"
canonicalSha256: "0c2f10a6df9cbf8d"
---

# Reti Docker {#docker-networking}

La pubblicazione delle porte e l'appartenenza a una rete sono entrambe configurazioni del momento di esecuzione di `docker run`, quindi risiedono sul builder dei container effimeri e non sulla forma abbreviata semplice `$.docker({...})` per exec/run. L'amministrazione stessa delle reti (`create`/`connect`/`disconnect`/`inspect`) dispone invece di un proprio handle accessibile da `$.docker()`.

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

## Porte {#ports}

Solo il builder effimero pubblica porte:

```typescript
const web = $.docker().ephemeral('nginx:alpine').name('web');

web.ports(['80:80']);                        // host:container, raw -p syntax
web.ports(['127.0.0.1:8080:8080']);          // bind to one interface
web.ports(['9229:9229/udp']);                // protocol suffix
web.port(3000, 3000);                        // single mapping, same effect as ports(['3000:3000'])
web.port(5000, 5000, 'udp');
```

`.ports()` accoda stringhe grezze direttamente a `-p`, quindi tutto ciò che il flag `docker run -p` accetta funziona, inclusi gli intervalli di porte (`'8000-8010:8000-8010'`). `.port(host, container, protocol?)` è una comodità tipizzata per il caso comune della singola mappatura.

La forma abbreviata a oggetto semplice non ha equivalenti: `$.docker({ image: 'nginx', ports: [...] })` accetta `ports` a livello di tipi (`DockerEphemeralOptions`), ma il metodo del motore non lo inoltra mai a `docker run`. Usa il builder effimero per tutto ciò che va oltre `image`/`volumes`/`workdir`/`user`.

## Creazione e gestione delle reti {#creating-and-managing-networks}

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

L'adattatore di livello inferiore dispone delle stesse operazioni di creazione/rimozione/elenco, senza `labels`:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createNetwork('backend', { driver: 'bridge', internal: true });
const names = await docker.listNetworks();
await docker.removeNetwork('backend');
```

`createNetwork` è idempotente: controlla prima `listNetworks()` e ritorna silenziosamente se il nome esiste già, e ignora anche l'errore "already exists" del demone stesso se dovesse verificarsi per una race condition.

## Connettere un container esistente a un'altra rete {#connecting-an-existing-container-to-another-network}

Un container effimero o persistente si unisce solo alle reti specificate al momento di `docker run` (o nessuna, oltre al bridge predefinito, per `docker exec` su un container già in esecuzione). Per aggiungere successivamente un container in esecuzione a un'altra rete, usa `network.connect()`:

```typescript
await $.docker().network('app-network').create();
await $.docker().network('app-network').connect('db', { alias: ['database'] });
await $.docker().network('app-network').connect('app');

// Containers sharing a network resolve each other by name or alias
await $.docker('app')`ping -c 1 database`;
```

## Ispezionare lo stato di rete di un container {#inspecting-a-containers-network-state}

`.info()` su entrambi i builder di ciclo di vita restituisce `ip` (l'indirizzo sulla rete predefinita) e `networks` (i nomi di ogni rete a cui il container è connesso):

```typescript
const info = await $.docker().container('app').info();
console.log(info?.ip, info?.networks);
```

## Argomenti correlati {#related-topics}

- [Panoramica su Docker](./overview.md) - Fondamenti di Docker
- [Ciclo di vita dei container](./container-lifecycle.md) - Gestione dei container
- [Integrazione con Compose](./compose-integration.md) - Reti multi-container
- [Gestione dei volumi](./volume-management.md) - Persistenza dei dati
