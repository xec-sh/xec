---
sidebar_position: 6
sidebar_label: "Wykrywanie"
title: "Wykrywanie infrastruktury"
description: "Ograniczone asynchroniczne wykrywanie kontenerów Docker, podów Kubernetes i celów TCP"
slug: "/pl/docs/ops/discovery"
locale: "pl"
canonicalId: "ops/discovery"
canonicalSha256: "c6dcf5c0891e3233"
---

# Wykrywanie infrastruktury {#infrastructure-discovery}

`Discovery` odczytuje skonfigurowane źródła i zwraca typowane opisy celów. Uruchamia lokalne polecenia Docker oraz kubectl za pośrednictwem wspólnego silnika wykonywania Xec, używając dosłownych wektorów argumentów. Nie wdraża zasobów ani nie wybiera automatycznie celów dla kolejnych poleceń.

## Użycie {#usage}

```typescript
import { Discovery } from '@xec-sh/ops';

const targets = await Discovery.create()
  .docker({ label: 'env=prod', status: 'running' })
  .kubernetes({ namespace: 'production', label: 'app=web', context: 'production' })
  .scan({ timeout: 30_000 });
console.log(targets);
```

## Źródła {#sources}

### Docker {#docker}

Opcje to `label`, `name`, `status` (`running`, `exited` lub `all`) oraz `network`. Stają się one pojedynczymi argumentami filtrów Docker. Żądanie kontenerów w stanie `exited` lub `all` uwzględnia w zapytaniu zatrzymane kontenery.

```typescript
import { Discovery } from '@xec-sh/ops';

const containers = await Discovery.create()
  .docker({ status: 'exited', label: 'managed-by=xec' })
  .scan();
console.log(containers.map(target => target.container));
```

### Kubernetes {#kubernetes}

Opcje to `namespace`, `label`, `fieldSelector` oraz `context`. `Discovery` parsuje odpowiedź z listą podów i zachowuje przestrzeń nazw, tożsamość poda, etykiety, fazę, węzeł oraz nazwy kontenerów. Zniekształcona odpowiedź jest błędem, a nie pustym klastrem.

```typescript
import { Discovery } from '@xec-sh/ops';

const pods = await Discovery.create().kubernetes({
  namespace: 'production', context: 'prod-cluster',
  label: 'app=api', fieldSelector: 'status.phase=Running',
}).scan();
console.log(pods);
```

### SSH {#ssh}

`ssh({ hosts, port, timeout })` sonduje łączność TCP z każdym jawnie podanym hostem. Domyślny port to 22, a limit czasu na hosta wynosi dwie sekundy. Nie rozwija zakresów CIDR, nie wykonuje uzgadniania SSH, nie uwierzytelnia ani nie weryfikuje klucza hosta. Pomyślne wykrycie nie dowodzi więc, że polecenie SSH uzyska autoryzację.

```typescript
import { Discovery } from '@xec-sh/ops';

const hosts = await Discovery.create()
  .ssh({ hosts: ['10.0.1.1', '10.0.1.2'], port: 22, timeout: 2000 })
  .scan({ timeout: 10_000 });
console.log(hosts);
```

### Własne źródła {#custom}

Własne źródło otrzymuje sygnał anulowania operacji i zwraca `DiscoveredTarget[]`. Musi zakończyć swoją pracę oraz czyszczenie przed powrotem.

```typescript
import { Discovery, type DiscoveredTarget } from '@xec-sh/ops';

const discovery = Discovery.create().custom('inventory', async signal => {
  const response = await fetch('https://inventory.example.com/targets', { signal });
  if (!response.ok) { await response.body?.cancel(); throw new Error(`Inventory HTTP ${response.status}`); }
  const records = await response.json() as Array<{ id: string; host: string }>;
  return records.map((record): DiscoveredTarget => ({ id: record.id, type: 'custom', host: record.host }));
});
console.log(await discovery.scan());
```

## Wyniki pogrupowane {#grouped-results}

```typescript
import { Discovery } from '@xec-sh/ops';

const grouped = await Discovery.create().docker({ status: 'running' }).scanGrouped();
console.log(grouped.docker ?? []);
```

## Anulowanie i błędy {#cancellation-and-failures}

`scan` oraz `scanGrouped` akceptują `timeout` (domyślnie 30 sekund), `signal`, `env` oraz `cwd`. Środowisko może wybrać konkretną instalację narzędzia; `context` dla Kubernetes jawnie wybiera klaster. Polecenia i gniazda kończą działanie przed powrotem operacji.

Źródła działają współbieżnie. Jeśli którekolwiek źródło zawiedzie, wykrywanie czeka na wszystkie uruchomione źródła i odrzuca obietnicę; sprawdź przyczyny błędu. Pusty wynik zakończony powodzeniem oznacza, że odpytane źródła nie zwróciły pasujących celów. Nie ukrywa już brakujących plików binarnych, błędów uprawnień, niezerowych kodów wyjścia poleceń ani zniekształconego JSON-a. Własne źródła muszą współpracować z przekazanym sygnałem.

## Struktura celu {#target-structure}

Każdy cel zawiera `id` oraz `type` (`docker`, `kubernetes`, `ssh` lub `custom`). W zależności od źródła może również zawierać `host`, `port`, `container`, `pod`, `namespace`, `labels` oraz `meta`. Wartości protokołu są zachowywane dokładnie, w tym etykiety; błędy i zdarzenia diagnostyczne są oczyszczane osobno.
