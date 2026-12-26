---
sidebar_position: 3
title: "Réseau Docker"
description: "Configuration et gestion du réseau des conteneurs avec Xec"
slug: "/fr/docs/targets/docker/networking"
locale: "fr"
canonicalId: "targets/docker/networking"
canonicalSha256: "0c2f10a6df9cbf8d"
---

# Réseau Docker {#docker-networking}

La publication de ports et l'appartenance à un réseau sont toutes deux des préoccupations au moment de `docker run` ; elles résident donc sur le constructeur de conteneur éphémère, et non sur le raccourci simple d'exécution/lancement `$.docker({...})`. L'administration réseau elle-même (`create`/`connect`/`disconnect`/`inspect`) dispose de son propre gestionnaire issu de `$.docker()`.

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

Seul le constructeur éphémère publie des ports :

```typescript
const web = $.docker().ephemeral('nginx:alpine').name('web');

web.ports(['80:80']);                        // host:container, raw -p syntax
web.ports(['127.0.0.1:8080:8080']);          // bind to one interface
web.ports(['9229:9229/udp']);                // protocol suffix
web.port(3000, 3000);                        // single mapping, same effect as ports(['3000:3000'])
web.port(5000, 5000, 'udp');
```

`.ports()` ajoute des chaînes brutes directement à `-p`, donc tout ce que l'option `docker run -p` accepte fonctionne, y compris les plages de ports (`'8000-8010:8000-8010'`). `.port(host, container, protocol?)` est un raccourci typé pratique pour le cas courant de mappage unique.

Le raccourci sous forme d'objet simple n'a pas d'équivalent — `$.docker({ image: 'nginx', ports: [...] })` accepte `ports` au niveau des types (`DockerEphemeralOptions`), mais la méthode du moteur ne le transmet jamais à `docker run`. Utilisez le constructeur éphémère pour tout ce qui dépasse `image`/`volumes`/`workdir`/`user`.

## Création et gestion des réseaux {#creating-and-managing-networks}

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

L'adaptateur de plus bas niveau propose les mêmes opérations de création, suppression et listage, sans `labels` :

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createNetwork('backend', { driver: 'bridge', internal: true });
const names = await docker.listNetworks();
await docker.removeNetwork('backend');
```

`createNetwork` est idempotent — il vérifie d'abord `listNetworks()` et rend la main silencieusement si le nom existe déjà, et absorbe également l'erreur « already exists » du démon si elle survient lors d'une situation de compétition.

## Connexion d'un conteneur existant à un autre réseau {#connecting-an-existing-container-to-another-network}

Un conteneur éphémère ou persistant ne rejoint que le ou les réseaux indiqués au moment de `docker run` (ou aucun, hormis le pont par défaut, pour `docker exec` sur un conteneur déjà en cours d'exécution). Pour ajouter ensuite un conteneur actif à un autre réseau, utilisez `network.connect()` :

```typescript
await $.docker().network('app-network').create();
await $.docker().network('app-network').connect('db', { alias: ['database'] });
await $.docker().network('app-network').connect('app');

// Containers sharing a network resolve each other by name or alias
await $.docker('app')`ping -c 1 database`;
```

## Inspection de l'état réseau d'un conteneur {#inspecting-a-containers-network-state}

`.info()` sur l'un ou l'autre des constructeurs de cycle de vie renvoie `ip` (l'adresse sur le réseau par défaut) et `networks` (les noms de chaque réseau auquel le conteneur est connecté) :

```typescript
const info = await $.docker().container('app').info();
console.log(info?.ip, info?.networks);
```

## Sujets connexes {#related-topics}

- [Aperçu de Docker](./overview.md) - Bases de Docker
- [Cycle de vie des conteneurs](./container-lifecycle.md) - Gestion des conteneurs
- [Intégration Compose](./compose-integration.md) - Réseau multi-conteneurs
- [Gestion des volumes](./volume-management.md) - Persistance des données
