---
sidebar_position: 3
title: "Pody wielokontenerowe"
description: "Wskazywanie konkretnych kontenerów w wielokontenerowych podach Kubernetes"
slug: "/pl/docs/targets/kubernetes/multi-container"
locale: "pl"
canonicalId: "targets/kubernetes/multi-container"
canonicalSha256: "8446113f56cce4d9"
---

# Pody wielokontenerowe {#multi-container-pods}

Pod może uruchamiać kilka kontenerów — główny proces wraz z kontenerami pomocniczymi (sidecar) do logowania, proxy lub metryk. `kubectl exec` działa dokładnie w jednym kontenerze na wywołanie, dlatego opcja `container` w Xec wybiera, w którym z nich.

## Wskazywanie kontenera {#targeting-a-container}

Opcję `container` ustawia się w miejscu tworzenia celu — przez formę obiektową lub przyrostek `:container` w zapisie skróconym — a nie przez łańcuchowanie:

```typescript
import { $ } from '@xec-sh/core';

await $.k8s({ pod: 'web-app-pod', container: 'app', namespace: 'production' })`curl -s http://localhost:8080/health`;

await $.k8s({ pod: 'web-app-pod', container: 'log-collector', namespace: 'production' })`tail -n 50 /var/log/app.log`;

// Shorthand form
await $.k8s('production/web-app-pod:log-collector')`tail -n 50 /var/log/app.log`;
```

Bez podania `container`, `kubectl exec` używa domyślnego kontenera poda (jego pierwszego kontenera).

## Wykrywanie kontenerów {#discovering-containers}

Nie ma wbudowanego w Xec listowania kontenerów — odpytaj `kubectl` bezpośrednio przez adapter:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

async function getContainers(pod: string, namespace: string): Promise<string[]> {
  const { stdout } = await k8s.executeKubectl([
    'get', 'pod', pod,
    '-n', namespace,
    '-o', 'jsonpath={.spec.containers[*].name}',
  ], { throwOnNonZeroExit: true });
  return stdout.trim().split(' ').filter(Boolean);
}
```

## Uruchamianie polecenia w każdym kontenerze {#running-a-command-in-every-container}

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const adapter = $.getAdapter('kubernetes') as KubernetesAdapter;
const { stdout } = await adapter.executeKubectl([
  'get', 'pod', 'multi-container-pod', '-n', 'production',
  '-o', 'jsonpath={.spec.containers[*].name}',
], { throwOnNonZeroExit: true });
const containers = stdout.trim().split(/\s+/).filter(Boolean);

const results = await Promise.all(
  containers.map((container) =>
    $.k8s({ pod: 'multi-container-pod', container, namespace: 'production' })`hostname`.nothrow()
  )
);

containers.forEach((container, i) => {
  console.log(container, results[i]!.ok ? 'ok' : results[i]!.stderr);
});
```

Każdy kontener otrzymuje własny proces `kubectl exec` — nie ma tu grupowania wywołań, więc oznacza to jeden podproces na kontener i na polecenie.

## Kontenery współdzielą sieć poda {#containers-share-the-pods-network}

Wszystkie kontenery w podzie współdzielą jedną przestrzeń nazw sieci, a tym samym jeden adres IP. Kontener nasłuchujący na porcie 8080 jest osiągalny pod adresem `localhost:8080` z dowolnego innego kontenera w tym samym podzie, a [przekierowywanie portów](./port-forwarding.md) kieruje ruch do poda, nie do konkretnego kontenera — na `portForward` nie ma opcji `container`. Wybierz kontener, wskazując odpowiedni zdalny port, a nie nazywając kontener.

## Powiązane {#related}

- [Wykonywanie w podach](./pod-execution.md) dla TTY, stdin, trybu shell/raw oraz obsługi błędów — wszystko działa tak samo w przeliczeniu na kontener.
- [Przekierowywanie portów](./port-forwarding.md)
- [Operacje na plikach](./file-operations.md)
