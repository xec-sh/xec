---
sidebar_position: 3
title: "Sieci w Dockerze"
description: "Konfiguracja sieci kontenerów oraz zarządzanie nimi w Xec"
slug: "/pl/docs/targets/docker/networking"
locale: "pl"
canonicalId: "targets/docker/networking"
canonicalSha256: "0c2f10a6df9cbf8d"
---

# Sieci w Dockerze {#docker-networking}

Publikowanie portów oraz przynależność do sieci to kwestie czasu uruchomienia (`docker run`), dlatego znajdują się one na builderze kontenera efemerycznego, a nie w prostym skrócie exec/run `$.docker({...})`. Samo administrowanie sieciami (`create`/`connect`/`disconnect`/`inspect`) ma własny uchwyt wywoływany z `$.docker()`.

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

## Porty {#ports}

Tylko builder kontenera efemerycznego publikuje porty:

```typescript
const web = $.docker().ephemeral('nginx:alpine').name('web');

web.ports(['80:80']);                        // host:container, raw -p syntax
web.ports(['127.0.0.1:8080:8080']);          // bind to one interface
web.ports(['9229:9229/udp']);                // protocol suffix
web.port(3000, 3000);                        // single mapping, same effect as ports(['3000:3000'])
web.port(5000, 5000, 'udp');
```

`.ports()` dopisuje surowe ciągi znaków bezpośrednio do flagi `-p`, więc działa wszystko, co akceptuje flaga `docker run -p`, w tym zakresy portów (`'8000-8010:8000-8010'`). `.port(host, container, protocol?)` to typowane ułatwienie dla typowego przypadku pojedynczego mapowania.

Prosty skrót obiektowy nie ma odpowiednika — `$.docker({ image: 'nginx', ports: [...] })` akceptuje `ports` na poziomie typów (`DockerEphemeralOptions`), ale metoda silnika nigdy nie przekazuje tej opcji do `docker run`. Użyj buildera efemerycznego do wszystkiego poza `image`/`volumes`/`workdir`/`user`.

## Tworzenie sieci i zarządzanie nimi {#creating-and-managing-networks}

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

Adapter niższego poziomu udostępnia te same operacje tworzenia/usuwania/listowania, bez obsługi `labels`:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createNetwork('backend', { driver: 'bridge', internal: true });
const names = await docker.listNetworks();
await docker.removeNetwork('backend');
```

`createNetwork` jest idempotentne — najpierw wywołuje `listNetworks()` i zwraca wynik po cichu, jeśli nazwa już istnieje, a także tłumi własny błąd demona „already exists”, jeśli pojawi się w wyniku wyścigu.

## Podłączanie istniejącego kontenera do innej sieci {#connecting-an-existing-container-to-another-network}

Kontener efemeryczny lub trwały dołącza wyłącznie do sieci podanych w czasie wywołania `docker run` (lub do żadnej poza domyślnym mostkiem w przypadku `docker exec` na już działającym kontenerze). Aby później dodać działający kontener do kolejnej sieci, użyj `network.connect()`:

```typescript
await $.docker().network('app-network').create();
await $.docker().network('app-network').connect('db', { alias: ['database'] });
await $.docker().network('app-network').connect('app');

// Containers sharing a network resolve each other by name or alias
await $.docker('app')`ping -c 1 database`;
```

## Inspekcja stanu sieciowego kontenera {#inspecting-a-containers-network-state}

`.info()` na dowolnym builderze cyklu życia zwraca `ip` (adres w domyślnej sieci) oraz `networks` (nazwy wszystkich sieci, do których należy kontener):

```typescript
const info = await $.docker().container('app').info();
console.log(info?.ip, info?.networks);
```

## Powiązane tematy {#related-topics}

- [Przegląd Dockera](./overview.md) – podstawy Dockera
- [Cykl życia kontenera](./container-lifecycle.md) – zarządzanie kontenerami
- [Integracja z Compose](./compose-integration.md) – sieci wielokontenerowe
- [Zarządzanie wolumenami](./volume-management.md) – trwałość danych
