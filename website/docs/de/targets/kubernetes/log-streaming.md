---
sidebar_position: 5
title: "Log-Streaming"
description: "Kubernetes-Logs mit begrenzter Pufferung und explizitem Abschluss abrufen oder verfolgen"
slug: "/de/docs/targets/kubernetes/log-streaming"
locale: "de"
canonicalId: "targets/kubernetes/log-streaming"
canonicalSha256: "fea44fe0cdf39fbd"
---

# Log-Streaming {#log-streaming}

Pod-Handles führen `kubectl logs` mit dem Namespace, Kontext und der kubeconfig aus, die auf `$.k8s(...)` ausgewählt wurden. Ein einmaliger Abruf liefert Text zurück; das Streaming gibt ein Handle mit beobachtbarem Abschluss und abwartbarem Herunterfahren zurück.

## Statischer Abruf {#static-retrieval}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const logs = await pod.logs({ tail: 100, timestamps: true });
console.log(logs);

// Requires an actual previous container instance.
const previous = await pod.logs({ previous: true, tail: 200 });
```

`pod.logs()` folgt den Logs nicht fortlaufend. Ein Exit-Code ungleich null von kubectl lehnt mit `ExecutionError` und `code: 'KUBERNETES_ERROR'` ab.

## Echtzeit-Streaming {#real-time-streaming}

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

Der Callback erhält vollständige Zeilen einschließlich ihres ursprünglichen Zeilenumbruchs. Leere Zeilen, Leerzeichen und über native Chunks aufgespaltenes UTF-8 bleiben erhalten. Eine nicht abgeschlossene letzte Zeile wird einmalig ausgeliefert, ohne dass ein Zeilenumbruch angefügt wird. Das Trimmen oder Formatieren bleibt dem Aufrufer überlassen.

`stream.completion` wird abgeschlossen, nachdem der Kindprozess und seine Ausgabe beendet sind. Es lehnt ab bei einem fehlgeschlagenen Exit, Callback-Fehler, Abbruch, Zeitlimit oder Pufferlimit. `await stream.stop()` fordert die Beendigung an und wartet auf denselben Abschluss; wiederholte Aufrufe teilen sich das Ergebnis. Ein bewusstes Stoppen erzeugt keinen kubectl-Fehler, aber ein bereits beobachteter Fehler bleibt ein Fehler.

`follow()` aktiviert `follow: true`; seine Optionen lassen `follow` und `previous` weg:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const stream = await pod.follow(line => process.stdout.write(line), {
  tail: 20, timestamps: true,
});

// When the owning operation is finished:
await stream.stop();
```

## Zeitlimits und Abbruch {#deadlines-and-cancellation}

Follow-Streams haben standardmäßig kein Zeitlimit. `timeout` wird in Millisekunden angegeben; `0` deaktiviert es. Nicht-Follow-Streams verwenden das konfigurierte Zeitlimit des Adapters. `maxBuffer` begrenzt jede Log-Zeile und erfasstes stderr, anstatt den gesamten Stream im Speicher zu halten. Ein Limit oder Zeitlimit stoppt den eigenen kubectl-Prozess, bevor completion ablehnt.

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

Übergeben Sie beim Einbetten dieser API das `AbortSignal` der besitzenden Operation. In einem Xec-CLI-Skript stellt `getExecutionSignal()` den kooperativen Abbruch-Scope des Befehls bereit; installieren Sie keine konkurrierenden Prozess-Signalhandler.

## Container-spezifisches Streaming {#container-specific-streaming}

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

## Low-Level-Adapter-Form {#low-level-adapter-form}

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

## Mehrere Pods {#multiple-pods}

Es gibt keine integrierte Aggregation. Verwalten Sie jeden Stream selbst, hängen Sie Completion-Handler an und warten Sie auf alle Shutdowns. Der `finally`-Block deckt auch den Fall ab, dass ein späterer Stream beim Start fehlschlägt, nachdem ein früherer bereits geöffnet wurde.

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

## Best Practices {#best-practices}

- Begrenzen Sie `tail`, um den anfänglichen Verlauf vor dem Folgen einzuschränken.
- Beobachten Sie `completion`; der Erhalt eines Handles ist kein Beleg dafür, dass ein Stream dauerhaft stabil bleibt.
- Warten Sie auf `stop()`, bevor Sie die von Ihrer Operation gehaltenen Ressourcen freigeben.
- `previous: true` setzt eine tatsächlich vorhandene frühere Container-Instanz voraus; es gibt keinen Fallback.
