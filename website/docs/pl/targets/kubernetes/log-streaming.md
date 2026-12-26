---
sidebar_position: 5
title: "Strumieniowanie logów"
description: "Pobieranie lub śledzenie logów Kubernetes z ograniczonym buforowaniem i jawnym zakończeniem"
slug: "/pl/docs/targets/kubernetes/log-streaming"
locale: "pl"
canonicalId: "targets/kubernetes/log-streaming"
canonicalSha256: "fea44fe0cdf39fbd"
---

# Strumieniowanie logów {#log-streaming}

Uchwyty podów uruchamiają `kubectl logs` z przestrzenią nazw, kontekstem i plikiem kubeconfig wybranymi w `$.k8s(...)`. Jednorazowe pobranie zwraca tekst; strumieniowanie udostępnia uchwyt z obserwowalnym zakończeniem oraz oczekiwanym zamknięciem.

## Pobieranie statyczne {#static-retrieval}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const logs = await pod.logs({ tail: 100, timestamps: true });
console.log(logs);

// Requires an actual previous container instance.
const previous = await pod.logs({ previous: true, tail: 200 });
```

`pod.logs()` nie śledzi logów na bieżąco. Niezerowy kod wyjścia kubectl odrzuca obietnicę z błędem `ExecutionError` oraz `code: 'KUBERNETES_ERROR'`.

## Strumieniowanie w czasie rzeczywistym {#real-time-streaming}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const stream = await pod.streamLogs(
  line => process.stdout.write(line),
  { follow: true, tail: 10, maxBuffer: 1024 * 1024 }
);

try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

Wywołanie zwrotne otrzymuje kompletne linie wraz z ich oryginalnym znakiem nowej linii. Puste linie, białe znaki oraz sekwencje UTF-8 podzielone między natywne fragmenty są zachowywane. Niezakończona znakiem nowej linii ostatnia linia jest dostarczana raz bez dodawania nowej linii. Przycinanie lub formatowanie należy do wywołującego.

`stream.completion` rozstrzyga się po zakończeniu procesu potomnego i jego wyjścia. Odrzuca przy niepowodzeniu wyjścia, błędzie wywołania zwrotnego, anulowaniu, upłynięciu terminu lub przekroczeniu limitu bufora. `await stream.stop()` żąda zakończenia i oczekuje na to samo zakończenie; wielokrotne wywołania współdzielą wynik. Celowe zatrzymanie nie generuje błędu kubectl, ale wcześniej zaobserwowane niepowodzenie pozostaje niepowodzeniem.

`follow()` włącza `follow: true`; jego opcje pomijają `follow` oraz `previous`:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const stream = await pod.follow(line => process.stdout.write(line), {
  tail: 20, timestamps: true,
});

// When the owning operation is finished:
await stream.stop();
```

## Terminy i anulowanie {#deadlines-and-cancellation}

Strumienie śledzące nie mają domyślnego terminu. `timeout` jest podawany w milisekundach; `0` wyłącza limit. Strumienie bez śledzenia używają terminu skonfigurowanego w adapterze. `maxBuffer` ogranicza pojedynczą linię logu oraz przechwycone stderr zamiast przetrzymywać cały strumień. Przekroczenie limitu lub terminu zatrzymuje posiadany proces kubectl przed odrzuceniem ukończenia.

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const cancellation = new AbortController();
const stream = await pod.follow(line => process.stdout.write(line), {
  signal: cancellation.signal,
  timeout: 60_000,
  maxBuffer: 1024 * 1024,
});

try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

Przekaż `AbortSignal` operacji nadrzędnej podczas osadzania tego API. W skrypcie CLI Xec `getExecutionSignal()` udostępnia kooperatywny zakres anulowania polecenia; nie instaluj konkurujących procedur obsługi sygnałów procesu.

## Strumieniowanie z konkretnego kontenera {#container-specific-streaming}

```typescript
const multiPod = $.k8s({ namespace: 'production' }).pod('multi-container-pod');
const stream = await multiPod.follow(line => process.stdout.write(line), {
  container: 'nginx', tail: 50,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

## Wariant niskopoziomowego adaptera {#low-level-adapter-form}

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;
const stream = await k8s.streamLogs('web-server-pod', line => process.stdout.write(line), {
  namespace: 'production', context: 'production-cluster',
  follow: true, timestamps: true,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

## Wiele podów {#multiple-pods}

Nie ma wbudowanej agregacji. Zarządzaj każdym strumieniem osobno, dołącz procedury obsługi zakończenia i poczekaj na zamknięcie wszystkich. Blok `finally` obejmuje również sytuację, gdy uruchomienie kolejnego strumienia nie powiedzie się po otwarciu wcześniejszego.

```typescript
import type { K8sLogStream } from '@xec-sh/core';

async function streamAll(pods: string[], namespace: string, signal: AbortSignal) {
  const streams: K8sLogStream[] = [];
  try {
    for (const name of pods) {
      streams.push(await $.k8s({ namespace }).pod(name).follow(
        line => process.stdout.write(`[${name}] ${line}`), { signal, tail: 50 },
      ));
    }
    await Promise.all(streams.map(stream => stream.completion));
  } finally {
    await Promise.allSettled(streams.map(stream => stream.stop()));
  }
}
```

## Najlepsze praktyki {#best-practices}

- Ogranicz `tail`, aby zawęzić początkową historię dostarczaną przed rozpoczęciem śledzenia.
- Obserwuj `completion`; samo otrzymanie uchwytu nie gwarantuje, że strumień pozostanie sprawny.
- Poczekaj na `stop()` przed zwolnieniem zasobów należących do Twojej operacji.
- `previous: true` wymaga rzeczywistej poprzedniej instancji kontenera; nie ma mechanizmu rezerwowego.
