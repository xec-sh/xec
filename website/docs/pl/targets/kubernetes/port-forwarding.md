---
sidebar_position: 4
title: "Przekierowanie portów"
description: "Przekierowanie portów Kubernetes w celu lokalnego dostępu do usług w podach"
slug: "/pl/docs/targets/kubernetes/port-forwarding"
locale: "pl"
canonicalId: "targets/kubernetes/port-forwarding"
canonicalSha256: "b3c91ebf4007569c"
---

# Przekierowanie portów {#port-forwarding}

Przekierowanie portów uruchamia `kubectl port-forward` jako proces potomny i wiąże lokalny port z portem poda. Odnosi się ono do współdzielonej przestrzeni sieciowej poda, a nie pojedynczego kontenera — zobacz [Pody wielokontenerowe](./multi-container.md).

## Stały port lokalny {#fixed-local-port}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'default' }).pod('web-app');

const forward = await pod.portForward(8080, 80); // already open when this resolves
console.log(`Access app at: http://localhost:${forward.localPort}`);

await $`curl http://localhost:8080/health`;

await forward.close();
```

## Dynamiczny port lokalny {#dynamic-local-port}

Pozwól narzędziu kubectl poprosić system operacyjny o lokalny port. Zwrócony `localPort` jest
rzeczywistym portem nasłuchującym zgłoszonym przez kubectl, a nie losowym kandydatem zgadywanym z góry:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const forward = await pod.portForwardDynamic(3000); // remote port 3000, local port assigned
console.log(`API available at: http://localhost:${forward.localPort}`);

await forward.close();
```

## Stan przekierowania {#forward-state}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const forward = await pod.portForward(5432, 5432);

console.log(forward.localPort, forward.remotePort, forward.isOpen); // true

await forward.close();
console.log(forward.isOpen); // false
```

Zawsze zamykaj otwarte przekierowania — każde z nich jest działającym podprocesem `kubectl`:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const dbForward = await pod.portForward(5432, 5432);
try {
  await $`pg_dump -h localhost -p ${dbForward.localPort} mydb > backup.sql`;
} finally {
  await dbForward.close();
}
```

## Terminy, anulowanie i własność {#deadlines-cancellation-and-ownership}

Obie metody poda przyjmują `{ timeout, signal, maxBuffer }` jako ostatni argument.
`timeout` ogranicza czas oczekiwania na gotowość w milisekundach (`0` wyłącza ten limit).
Sygnał pozostaje podłączony po osiągnięciu gotowości, więc anulowanie zamyka również otwarte
przekierowanie. Kontekst oraz plik kubeconfig z celu poda mają zastosowanie do tej operacji.

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
import { getExecutionSignal } from '@xec-sh/core';

const forward = await pod.portForwardDynamic(3000, {
  timeout: 10_000,
  signal: getExecutionSignal(),
  maxBuffer: 1024 * 1024,
});
try {
  await $`curl http://localhost:${forward.localPort}/health`;
} finally {
  await forward.close();
}
```

Obietnica zostaje odrzucona, jeśli kubectl zakończy działanie przed zgłoszeniem gotowości, nawet z kodem
wyjścia zero. `close()` czeka na natywne zakończenie procesu; usunięcie (disposal) adaptera również czeka
na jego otwarte lub uruchamiane przekierowania. Gotowe przekierowanie może później zostać zatrzymane: `isOpen`
odzwierciedla ten stan, a łączność na poziomie aplikacji nadal wymaga sprawdzenia.

## Wiele przekierowań {#multiple-forwards}

```typescript
const k8s = $.k8s({ namespace: 'production' });

const webForward = await k8s.pod('web-server').portForward(8080, 80);
const dbForward = await k8s.pod('database').portForward(5432, 5432);

await $`curl http://localhost:${webForward.localPort}/health`;
await $`pg_isready -h localhost -p ${dbForward.localPort}`;

await Promise.all([webForward.close(), dbForward.close()]);
```

## Niskopoziomowa postać adaptera {#low-level-adapter-form}

Bez uchwytu poda własna metoda `portForward` adaptera wymaga jawnego wywołania `.open()` — w przeciwieństwie do API poda nie otwiera się automatycznie:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

const forward = await k8s.portForward('nginx-pod', 0, 80, {
  namespace: 'production',
  dynamicLocalPort: true,
});
await forward.open();

await forward.close();
```

## Obsługa błędów {#error-handling}

```typescript
async function robustPortForward(podName: string, localPort: number, remotePort: number) {
  const pod = $.k8s({ namespace: 'default' }).pod(podName);

  try {
    return await pod.portForward(localPort, remotePort);
  } catch (error) {
    if (error instanceof Error && error.message.includes('address already in use')) {
      return await pod.portForwardDynamic(remotePort);
    }
    throw error;
  }
}
```

## Najlepsze praktyki {#best-practices}

- Preferuj dynamiczne porty (`portForwardDynamic`), aby unikać konfliktów lokalnych portów.
- Oczekuj na `close()` w bloku `finally` i przekazuj sygnał operacji będącej właścicielem. Skrypty Xec CLI używają własnego zakresu anulowania zamiast konkurujących procedur obsługi sygnałów procesu.
- `kubectl port-forward` domyślnie wiąże się wyłącznie z localhost; przekierowania nie są osiągalne z innych maszyn bez dodatkowej konfiguracji.
- Przetestuj łączność przed poleganiem na przekierowaniu: `` await $`nc -z localhost ${forward.localPort}`.nothrow() ``.
