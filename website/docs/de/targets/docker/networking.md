---
sidebar_position: 3
title: "Docker-Netzwerk"
description: "Konfiguration und Verwaltung von Container-Netzwerken mit Xec"
slug: "/de/docs/targets/docker/networking"
locale: "de"
canonicalId: "targets/docker/networking"
canonicalSha256: "0c2f10a6df9cbf8d"
---

# Docker-Netzwerk {#docker-networking}

Port-Veröffentlichung und Netzwerkzugehörigkeit sind beides Belange zur `docker run`-Laufzeit und liegen daher auf dem Builder für kurzlebige Container (Ephemeral Container Builder), nicht auf der einfachen Kurzschreibweise `$.docker({...})` für `exec`/`run`. Die Netzwerkverwaltung selbst (`create`/`connect`/`disconnect`/`inspect`) ist ein eigenes Handle direkt an `$.docker()`.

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

## Ports {#ports}

Nur der Ephemeral-Builder veröffentlicht Ports:

```typescript
const web = $.docker().ephemeral('nginx:alpine').name('web');

web.ports(['80:80']);                        // host:container, raw -p syntax
web.ports(['127.0.0.1:8080:8080']);          // bind to one interface
web.ports(['9229:9229/udp']);                // protocol suffix
web.port(3000, 3000);                        // single mapping, same effect as ports(['3000:3000'])
web.port(5000, 5000, 'udp');
```

`.ports()` hängt Rohzeichenketten direkt an `-p` an, sodass alles funktioniert, was das Flag `docker run -p` akzeptiert, einschließlich Portbereichen (`'8000-8010:8000-8010'`). `.port(host, container, protocol?)` ist eine typisierte Hilfsmethode für den häufigen Fall einer einzelnen Zuordnung.

Die einfache Objekt-Kurzschreibweise hat keine Entsprechung — `$.docker({ image: 'nginx', ports: [...] })` akzeptiert `ports` auf Typebene (`DockerEphemeralOptions`), aber die Engine-Methode leitet es niemals an `docker run` weiter. Verwenden Sie den Ephemeral-Builder für alles, was über `image`/`volumes`/`workdir`/`user` hinausgeht.

## Netzwerke erstellen und verwalten {#creating-and-managing-networks}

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

Der darunterliegende Adapter bietet dieselben Operationen zum Erstellen, Entfernen und Auflisten, jedoch ohne `labels`:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createNetwork('backend', { driver: 'bridge', internal: true });
const names = await docker.listNetworks();
await docker.removeNetwork('backend');
```

`createNetwork` ist idempotent — es prüft zuerst `listNetworks()` und kehrt still zurück, falls der Name bereits existiert, und fängt außerdem die eigene „already exists“-Fehlermeldung des Daemons ab, falls diese durch eine Race Condition auftritt.

## Einen bestehenden Container mit einem weiteren Netzwerk verbinden {#connecting-an-existing-container-to-another-network}

Ein kurzlebiger oder persistenter Container tritt nur dem bzw. den Netzwerken bei, die zum Zeitpunkt von `docker run` angegeben wurden (bzw. keinem über die Standard-Bridge hinaus bei `docker exec` auf einem bereits laufenden Container). Um einen laufenden Container nachträglich zu einem weiteren Netzwerk hinzuzufügen, verwenden Sie `network.connect()`:

```typescript
await $.docker().network('app-network').create();
await $.docker().network('app-network').connect('db', { alias: ['database'] });
await $.docker().network('app-network').connect('app');

// Containers sharing a network resolve each other by name or alias
await $.docker('app')`ping -c 1 database`;
```

## Den Netzwerkzustand eines Containers untersuchen {#inspecting-a-containers-network-state}

`.info()` auf beiden Lebenszyklus-Buildern liefert `ip` (die Adresse im Standardnetzwerk) und `networks` (Namen aller Netzwerke, in denen sich der Container befindet):

```typescript
const info = await $.docker().container('app').info();
console.log(info?.ip, info?.networks);
```

## Verwandte Themen {#related-topics}

- [Docker-Überblick](./overview.md) – Docker-Grundlagen
- [Container-Lebenszyklus](./container-lifecycle.md) – Container-Verwaltung
- [Compose-Integration](./compose-integration.md) – Multi-Container-Netzwerke
- [Volume-Verwaltung](./volume-management.md) – Datenpersistenz
