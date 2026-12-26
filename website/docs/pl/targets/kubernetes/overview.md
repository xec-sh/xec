---
sidebar_position: 1
title: "Przegląd celu Kubernetes"
description: "Wykonywanie poleceń w podach Kubernetes przez kubectl exec z adresowaniem pod/przestrzeń nazw/kontener oraz obsługą wielu klastrów"
slug: "/pl/docs/targets/kubernetes/overview"
locale: "pl"
canonicalId: "targets/kubernetes/overview"
canonicalSha256: "7c3f7ed6c488b883"
---

# Przegląd celu Kubernetes {#kubernetes-target-overview}

## Przegląd {#overview}

Cele Kubernetes uruchamiają polecenia wewnątrz podów poprzez wywołanie `kubectl exec` w powłoce. Xec nie komunikuje się bezpośrednio z API Kubernetesa — steruje binarką `kubectl` dokładnie tak, jak zrobiłbyś to z terminala. Adapter znajduje się w `packages/core/src/adapters/kubernetes/`.

## Wymagania wstępne {#prerequisites}

```bash
kubectl version --client
kubectl cluster-info
kubectl config current-context
```

Adapter szuka `kubectl` w typowych lokalizacjach instalacji (Homebrew, Docker Desktop, standardowe ścieżki Linuxa), a w przeciwnym razie sięga po `kubectl` ze zmiennej `PATH`. Ustaw `kubectlPath` jawnie, jeśli Twoje narzędzie znajduje się w innym miejscu.

## Podstawowe wykonywanie {#basic-execution}

```typescript
import { $ } from '@xec-sh/core';

// Shorthand: [namespace/]pod[:container]
await $.k8s('api-pod')`ls -la /app`;
await $.k8s('prod/api-7d9f')`hostname`;
await $.k8s('prod/api-7d9f:sidecar')`ps aux`;

// Object form — the only form that accepts every option
await $.k8s({ pod: 'api-pod', namespace: 'production', container: 'app' })`npm test`;
```

`$.k8s(target)` przyjmuje dokładnie jeden argument — skrócony ciąg znaków albo obiekt opcji — i tych dwóch form nie można łączyć. Nie ma metody `.container(...)` do późniejszego dołączenia w łańcuchu; ustaw kontener w wywołaniu początkowym lub przez przyrostek `:container` w skróconym zapisie.

## Łączenie w łańcuchy {#chaining}

`$.k8s(...)` zwraca kontekst, który możesz doprecyzować przed uruchomieniem czegokolwiek:

```typescript
const app = $.k8s({ pod: 'api-pod' })
  .cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30000)                              // milliseconds; duration strings such as '30s' also work
  .retry({ maxRetries: 3, initialDelay: 1000 });

await app`npm test`;
```

Każde wywołanie zwraca nowy kontekst zamiast mutować bieżący, dzięki czemu komponuje się tak jak inne adaptery. `.env(...)` scala się z tym, co było już ustawione; pozostałe metody zastępują ustawienia.

## API poda {#the-pod-api}

`.pod(name)` zwraca uchwyt powiązany z jednym podem w przestrzeni nazw już ustawionej w kontekście, oferujący więcej niż zwykłe exec:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');

await pod.exec`hostname`;                // through a shell, interpolated values quoted
await pod.raw`echo "no escaping here"`;  // values interpolated literally

await pod.logs({ tail: 100 });
await pod.portForward(8080, 80);
await pod.copyTo('./config.json', '/app/config.json');
```

Zarówno `pod.exec`, jak i `pod.raw` zwracają ten sam obiekt `ProcessPromise`, co każde polecenie Xec — działają wszystkie metody: `.nothrow()`, `.timeout()`, iteracja po liniach `for await`, `.pipe()`. Zobacz [Wykonywanie w podach](./pod-execution.md) i [Pody wielokontenerowe](./multi-container.md) dla wyboru kontenera oraz [Strumieniowanie logów](./log-streaming.md), [Przekierowanie portów](./port-forwarding.md) i [Operacje na plikach](./file-operations.md), aby poznać szczegóły każdej funkcji.

## Klaster i kontekst {#cluster-and-context}

Każde wywołanie może wskazać własny klaster:

```typescript
await $.k8s({ pod: 'api', context: 'production-cluster', kubeconfig: '/etc/kubernetes/production.yaml' })`whoami`;
```

Bez podania `context` cel działa przeciwko temu klastrowi, na który aktualnie wskazuje `kubectl config current-context` na maszynie wykonującej polecenie — ustaw go jawnie dla wszystkiego, co musi trafić na konkretny klaster niezależnie od lokalnego stanu kubectl operatora.

Aby ustawić wartości domyślne dla każdego wywołania `$.k8s(...)` zamiast powtarzać je wielokrotnie, skonfiguruj adapter raz na początku:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    kubernetes: {
      context: 'production-cluster',
      kubeconfig: '/etc/kubernetes/production.yaml',
      namespace: 'production',
      kubectlPath: '/usr/local/bin/kubectl',
      kubectlTimeout: 30000,
    },
  },
});
```

Wartości specyficzne dla celu przekazane do pojedynczego wywołania `$.k8s(...)` nadpisują te ustawienia domyślne.

## Niskopoziomowy dostęp do adaptera {#low-level-adapter-access}

W przypadkach, których nie obejmuje API poda — sprawdzanie gotowości poda, rozwiązywanie selektora etykiet, uruchamianie dowolnego polecenia `kubectl` — sięgnij bezpośrednio po adapter:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

await k8s.isPodReady('api-pod', 'production');
const pod = await k8s.getPodFromSelector('app=web', 'production');
const { stdout } = await k8s.executeKubectl(['get', 'pods', '-o', 'name'], {
  context: 'production-cluster', throwOnNonZeroExit: true,
  timeout: 10_000, maxBuffer: 1024 * 1024,
});
```

`new KubernetesAdapter(config)` tworzy niezależną instancję poza silnikiem, przyjmując tę samą strukturę konfiguracji co `configure()` powyżej. Nie jest ona zarządzana przez `$`, więc po zakończeniu pracy wywołaj na niej własne `.dispose()`.

## Obsługa błędów {#error-handling}

`executeKubectl` domyślnie zwraca `{ stdout, stderr, exitCode }` dla zwykłego niezerowego kodu wyjścia. Przekaż `throwOnNonZeroExit: true`, aby odrzucić obietnicę. Błąd uruchomienia procesu, limit wyjścia, przekroczenie limitu czasu lub anulowanie nadal odrzucają obietnicę; nigdy nie są zamieniane na pomyślny pusty wynik. Przekroczenia limitu czasu i anulowanie oczekują na posprzątanie posiadanego procesu.

Odrzucone wyjście kubectl używa `ExecutionError` z `code: 'KUBERNETES_ERROR'` — stdout/stderr znajdują się w `.details`, a nie bezpośrednio w obiekcie błędu:

```typescript
import { ExecutionError } from '@xec-sh/core';

try {
  await $.k8s('worker-pod')`failing-command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    console.error(error.code, error.details?.stderr);
  }
}

// Or without throwing
const result = await $.k8s('worker-pod')`risky-operation`.nothrow();
if (!result.ok) {
  console.error(result.exitCode, result.stderr);
}
```

## Powiązane {#related}

- [Wykonywanie w podach](./pod-execution.md)
- [Pody wielokontenerowe](./multi-container.md)
- [Przekierowanie portów](./port-forwarding.md)
- [Strumieniowanie logów](./log-streaming.md)
- [Operacje na plikach](./file-operations.md)
- [Cele Kubernetes w `.xec/config.yaml`](../../configuration/targets/kubernetes-targets.md)
- [`xec in` — wykonywanie w podach z CLI](../../commands/built-in/in.md)
