---
sidebar_position: 2
title: "Wykonywanie w podach"
description: "Wykonywanie poleceń wewnątrz podów Kubernetes za pomocą Xec"
slug: "/pl/docs/targets/kubernetes/pod-execution"
locale: "pl"
canonicalId: "targets/kubernetes/pod-execution"
canonicalSha256: "7fe9f32da19637d7"
---

# Wykonywanie w podach {#pod-execution}

Wykonywanie poleceń w podzie odbywa się przez `kubectl exec`. Ta strona omawia opcje kształtujące to wywołanie: wybór podu, TTY/stdin, tryb powłoki vs. surowy, zmienne środowiskowe i katalog roboczy, limity czasu oraz obsługę błędów. Zobacz [Przegląd celu Kubernetes](./overview.md), aby poznać podstawy `$.k8s(...)`, oraz [Pody wielokontenerowe](./multi-container.md), aby dowiedzieć się, jak wskazać konkretny kontener.

## Bezpośrednie wykonywanie w podzie {#direct-pod-execution}

```typescript
import { $ } from '@xec-sh/core';

const processes = await $.k8s({
  pod: 'web-server-abc123',
  namespace: 'production',
})`ps aux`.text();

console.log(processes);
```

## Używanie instancji podu {#using-a-pod-instance}

Aby uruchomić wiele poleceń na tym samym podzie, pobierz uchwyt raz:

```typescript
const pod = $.k8s({ namespace: 'default' }).pod('my-app-pod');

const hostname = await pod.exec`hostname`.text();
const processes = await pod.exec`ps aux | grep node`;

console.log(`Pod: ${hostname}`);
```

## Wybór podu według etykiety {#pod-selection-by-label}

Wartość `pod` zaczynająca się od `-l` jest rozwiązywana do nazwy pasującego podu przed uruchomieniem wywołania exec — adapter wyszukuje pierwszy pod pasujący do selektora i wykonuje polecenie w nim, a nie na samym selektorze:

```typescript
await $.k8s({
  pod: '-l app=web,env=production',
  namespace: 'production',
})`systemctl status nginx`;
```

Nazwy podów nie obsługują dopasowywania przez globy ani wyrażenia regularne — wartość `pod` bez prefiksu `-l` jest używana jako dosłowna nazwa podu.

## TTY i Stdin {#tty-and-stdin}

```typescript
// Full interactive TTY (implies stdin)
await $.k8s({ pod: 'debug-pod', tty: true })`top -b -n 1`;

// Explicitly disable stdin (no -i passed to kubectl)
await $.k8s({ pod: 'worker-pod', stdin: false })`batch-process --config /app/config.json`;
```

`kubectl exec` domyślnie otrzymuje `-i`, gdy tylko `stdin` nie jest jawnie ustawione na `false` — zwykłe polecenia już są uruchamiane z podłączonym stdin. `tty: true` dodaje również `-t` i zawsze implikuje `-i`, niezależnie od opcji `stdin`.

## Niestandardowe flagi kubectl {#custom-kubectl-flags}

`execFlags` dopisuje surowe argumenty do wywołania `kubectl exec`:

```typescript
await $.k8s({
  pod: 'my-pod',
  execFlags: ['--request-timeout=30s'],
})`long-running-command`;
```

## Wykonywanie przez powłokę vs. surowe {#shell-vs-raw-execution}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
// Through a shell — interpolated values are quoted for it
await pod.exec`ps aux | grep node | wc -l`;
await pod.exec`echo $HOME`;                 // shell expands this

const userInput = 'x; rm -rf /tmp/*';
await pod.exec`echo ${userInput}`;          // safe: shell-escaped, printed literally
await pod.raw`echo ${userInput}`;           // unsafe: spliced into the command as-is
```

Oba warianty nadal uruchamiają się przez powłokę w podzie (potoki, `&&` i przekierowania działają w obu) — różnica polega wyłącznie na tym, czy interpolowane wartości `${}` są najpierw eskejpowane. `exec` jest trybem domyślnym i bezpiecznym dla niezaufanych wartości; używaj `raw` tylko dla wartości, którym już ufasz lub które mają stanowić składnię powłoki.

## Środowisko i katalog roboczy {#environment-and-working-directory}

`namespace` i `container` ustawia się raz, przy `$.k8s(...)` lub wywołaniu skrótu — nie można ich zmienić przez łańcuchowanie. `env` i `cwd` można:

```typescript
const configured = $.k8s({ pod: 'my-pod' })
  .env({ DATABASE_URL: 'postgres://localhost:5432/mydb' })
  .cd('/app');

await configured`echo "DB: $DATABASE_URL" && pwd`;
```

Oba trafiają do podu jako preambuła powłoki (`cd ... && export ... && <command>`) — wykonują się wewnątrz podu, a nie na maszynie uruchamiającej Xec.

## Limity czasu i ponawianie {#timeouts-and-retries}

```typescript
const longRunning = $.k8s({ pod: 'batch-processor' }).timeout(300_000); // ms
await longRunning`large-batch-job --input /data/large-file.csv`;

const resilient = $.k8s({ pod: 'api-pod' }).retry({
  maxRetries: 3,
  initialDelay: 1000,
});
await resilient`curl -f http://external-api/data`;
```

## Strumieniowanie wyjścia {#streaming-output}

`ProcessPromise` obsługuje asynchroniczną iterację po wierszach dla dowolnego długotrwałego polecenia, w tym dla Kubernetes:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const tail = pod.exec`tail -f /var/log/app.log`;

for await (const line of tail) {
  if (line.includes('ERROR')) console.error(line);
}
```

Przerwij pętlę i wywołaj `tail.kill()`, aby zatrzymać proces. Do samych logów podu (w przeciwieństwie do dowolnego polecenia strumieniującego) preferuj `pod.streamLogs()` / `pod.follow()` — zobacz [Strumieniowanie logów](./log-streaming.md).

## Obsługa błędów {#error-handling}

```typescript
import { ExecutionError } from '@xec-sh/core';

try {
  await $.k8s({ pod: 'worker-pod' })`failing-command`;
} catch (error) {
  if (error instanceof ExecutionError && error.code === 'KUBERNETES_ERROR') {
    console.log('kubectl failed:', error.message);
    console.log('stderr:', error.details?.stderr);
  }
}
```

Użyj `.nothrow()`, aby otrzymać wynik zamiast rzuconego wyjątku:

```typescript
const result = await $.k8s({ pod: 'test-pod' })`risky-operation`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed with code:', result.exitCode);
  console.log('Error:', result.stderr);
}
```

## Sprawdzanie gotowości podu {#checking-pod-readiness}

`isPodReady` i `getPodFromSelector` znajdują się na adapterze, a nie na kontekście podu — sięgnij do nich przez `$.getAdapter('kubernetes')`:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

if (await k8s.isPodReady('my-pod', 'default')) {
  await $.k8s({ pod: 'my-pod' })`echo ready`;
}
```
