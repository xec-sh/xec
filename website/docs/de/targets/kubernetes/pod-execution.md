---
sidebar_position: 2
title: "Pod-Ausführung"
description: "Ausführen von Befehlen in Kubernetes-Pods mit Xec"
slug: "/de/docs/targets/kubernetes/pod-execution"
locale: "de"
canonicalId: "targets/kubernetes/pod-execution"
canonicalSha256: "7fe9f32da19637d7"
---

# Pod-Ausführung {#pod-execution}

Die Befehlsausführung in einem Pod läuft über `kubectl exec`. Diese Seite behandelt die Optionen, die diesen Aufruf steuern: Pod-Auswahl, TTY/stdin, Shell vs. Raw, Umgebung und Arbeitsverzeichnis, Timeouts sowie Fehlerbehandlung. Siehe [Kubernetes-Ziel-Übersicht](./overview.md) für die Grundlagen von `$.k8s(...)` und [Multi-Container-Pods](./multi-container.md) für die gezielte Auswahl eines bestimmten Containers.

## Direkte Pod-Ausführung {#direct-pod-execution}

```typescript
import { $ } from '@xec-sh/core';

const processes = await $.k8s({
  pod: 'web-server-abc123',
  namespace: 'production',
})`ps aux`.text();

console.log(processes);
```

## Eine Pod-Instanz verwenden {#using-a-pod-instance}

Für mehrere Befehle gegen denselben Pod holen Sie sich einmalig ein Handle:

```typescript
const pod = $.k8s({ namespace: 'default' }).pod('my-app-pod');

const hostname = await pod.exec`hostname`.text();
const processes = await pod.exec`ps aux | grep node`;

console.log(`Pod: ${hostname}`);
```

## Pod-Auswahl per Label {#pod-selection-by-label}

Ein `pod`-Wert, der mit `-l` beginnt, wird vor dem Ausführen des `exec`-Aufrufs zu einem passenden Pod-Namen aufgelöst — der Adapter sucht nach dem ersten Pod, auf den der Selektor zutrifft, und führt `exec` in diesem Pod aus, nicht auf dem Selektor selbst:

```typescript
await $.k8s({
  pod: '-l app=web,env=production',
  namespace: 'production',
})`systemctl status nginx`;
```

Es gibt keinen Glob- oder Regex-Abgleich für Pod-Namen — ein `pod`-Wert ohne das Präfix `-l` wird als wörtlicher Pod-Name verwendet.

## TTY und Stdin {#tty-and-stdin}

```typescript
// Full interactive TTY (implies stdin)
await $.k8s({ pod: 'debug-pod', tty: true })`top -b -n 1`;

// Explicitly disable stdin (no -i passed to kubectl)
await $.k8s({ pod: 'worker-pod', stdin: false })`batch-process --config /app/config.json`;
```

`kubectl exec` erhält standardmäßig `-i`, wann immer `stdin` nicht explizit `false` ist — normale Befehle laufen bereits mit angehängtem stdin. `tty: true` fügt zusätzlich `-t` hinzu und impliziert unabhängig von der Option `stdin` immer `-i`.

## Benutzerdefinierte kubectl-Flags {#custom-kubectl-flags}

`execFlags` hängt rohe Argumente an den `kubectl exec`-Aufruf an:

```typescript
await $.k8s({
  pod: 'my-pod',
  execFlags: ['--request-timeout=30s'],
})`long-running-command`;
```

## Shell- vs. Raw-Ausführung {#shell-vs-raw-execution}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
// Through a shell — interpolated values are quoted for it
await pod.exec`ps aux | grep node | wc -l`;
await pod.exec`echo $HOME`;                 // shell expands this

const userInput = 'x; rm -rf /tmp/*';
await pod.exec`echo ${userInput}`;          // safe: shell-escaped, printed literally
await pod.raw`echo ${userInput}`;           // unsafe: spliced into the command as-is
```

Beide laufen weiterhin über eine Shell im Pod (Pipes, `&&` und Umleitungen funktionieren bei beiden) — der Unterschied besteht nur darin, ob interpolierte `${}`-Werte vorher maskiert werden. `exec` ist der Standard und für nicht vertrauenswürdige Werte sicher; verwenden Sie `raw` nur für Werte, denen Sie bereits vertrauen oder die ausdrücklich als Shell-Syntax gedacht sind.

## Umgebung und Arbeitsverzeichnis {#environment-and-working-directory}

`namespace` und `container` werden einmalig bei `$.k8s(...)` oder der Kurzschreibweise festgelegt — sie lassen sich nicht durch Verkettung ändern. Bei `env` und `cwd` ist das möglich:

```typescript
const configured = $.k8s({ pod: 'my-pod' })
  .env({ DATABASE_URL: 'postgres://localhost:5432/mydb' })
  .cd('/app');

await configured`echo "DB: $DATABASE_URL" && pwd`;
```

Beide erreichen den Pod als Shell-Vorspann (`cd ... && export ... && <command>`) — sie laufen innerhalb des Pods, nicht auf dem Rechner, der Xec ausführt.

## Timeouts und Wiederholungen {#timeouts-and-retries}

```typescript
const longRunning = $.k8s({ pod: 'batch-processor' }).timeout(300_000); // ms
await longRunning`large-batch-job --input /data/large-file.csv`;

const resilient = $.k8s({ pod: 'api-pod' }).retry({
  maxRetries: 3,
  initialDelay: 1000,
});
await resilient`curl -f http://external-api/data`;
```

## Ausgabe streamen {#streaming-output}

`ProcessPromise` unterstützt asynchrone Zeileniteration für jeden langlaufenden Befehl, einschließlich Kubernetes:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const tail = pod.exec`tail -f /var/log/app.log`;

for await (const line of tail) {
  if (line.includes('ERROR')) console.error(line);
}
```

Brechen Sie aus der Schleife aus und rufen Sie `tail.kill()` auf, um den Vorgang zu beenden. Speziell für Pod-Logs (im Gegensatz zu einem beliebigen Streaming-Befehl) sollten Sie `pod.streamLogs()` / `pod.follow()` bevorzugen — siehe [Log-Streaming](./log-streaming.md).

## Fehlerbehandlung {#error-handling}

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

Verwenden Sie `.nothrow()`, um statt eines geworfenen Fehlers ein Ergebnis zu erhalten:

```typescript
const result = await $.k8s({ pod: 'test-pod' })`risky-operation`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed with code:', result.exitCode);
  console.log('Error:', result.stderr);
}
```

## Pod-Bereitschaft prüfen {#checking-pod-readiness}

`isPodReady` und `getPodFromSelector` befinden sich auf dem Adapter, nicht auf dem Pod-Kontext — greifen Sie über `$.getAdapter('kubernetes')` darauf zu:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

if (await k8s.isPodReady('my-pod', 'default')) {
  await $.k8s({ pod: 'my-pod' })`echo ready`;
}
```
