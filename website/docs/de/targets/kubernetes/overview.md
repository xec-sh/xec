---
sidebar_position: 1
title: "Kubernetes-Target-Übersicht"
description: "Befehlsausführung in Kubernetes-Pods über kubectl exec, mit Pod-/Namespace-/Container-Targeting und Multi-Cluster-Kontext"
slug: "/de/docs/targets/kubernetes/overview"
locale: "de"
canonicalId: "targets/kubernetes/overview"
canonicalSha256: "7c3f7ed6c488b883"
---

# Kubernetes-Target-Übersicht {#kubernetes-target-overview}

## Übersicht {#overview}

Kubernetes-Targets führen Befehle in Pods aus, indem sie `kubectl exec` aufrufen. Xec spricht nicht direkt mit der Kubernetes-API — es steuert das `kubectl`-Binary genauso, wie Sie es aus dem Terminal tun würden. Der Adapter liegt unter `packages/core/src/adapters/kubernetes/`.

## Voraussetzungen {#prerequisites}

```bash
kubectl version --client
kubectl cluster-info
kubectl config current-context
```

Der Adapter sucht an gängigen Installationsorten nach `kubectl` (Homebrew, Docker Desktop, Standard-Linux-Pfade) und greift andernfalls auf `kubectl` im `PATH` zurück. Setzen Sie `kubectlPath` explizit, falls sich Ihres an einem anderen Ort befindet.

## Grundlegende Ausführung {#basic-execution}

```typescript
import { $ } from '@xec-sh/core';

// Shorthand: [namespace/]pod[:container]
await $.k8s('api-pod')`ls -la /app`;
await $.k8s('prod/api-7d9f')`hostname`;
await $.k8s('prod/api-7d9f:sidecar')`ps aux`;

// Object form — the only form that accepts every option
await $.k8s({ pod: 'api-pod', namespace: 'production', container: 'app' })`npm test`;
```

`$.k8s(target)` nimmt genau ein Argument entgegen, entweder den Kurzschreibweisen-String oder ein Optionsobjekt — beides lässt sich nicht kombinieren. Es gibt kein nachträglich verkettbares `.container(...)`; legen Sie es beim initialen Aufruf oder über das `:container`-Suffix der Kurzschreibweise fest.

## Verkettung {#chaining}

`$.k8s(...)` gibt einen Kontext zurück, den Sie vor der Ausführung weiter verfeinern können:

```typescript
const app = $.k8s({ pod: 'api-pod' })
  .cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30000)                              // milliseconds; duration strings such as '30s' also work
  .retry({ maxRetries: 3, initialDelay: 1000 });

await app`npm test`;
```

Jeder Aufruf gibt einen neuen Kontext zurück, statt den aktuellen zu verändern, sodass er sich wie die anderen Adapter zusammensetzen lässt. `.env(...)` führt eine Zusammenführung mit bereits gesetzten Werten durch; alle übrigen Methoden ersetzen den bisherigen Wert.

## Die Pod-API {#the-pod-api}

`.pod(name)` gibt ein Handle zurück, das an einen einzelnen Pod im bereits auf dem Kontext gesetzten Namespace gebunden ist und mehr bietet als reines exec:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');

await pod.exec`hostname`;                // through a shell, interpolated values quoted
await pod.raw`echo "no escaping here"`;  // values interpolated literally

await pod.logs({ tail: 100 });
await pod.portForward(8080, 80);
await pod.copyTo('./config.json', '/app/config.json');
```

`pod.exec` und `pod.raw` geben beide dasselbe `ProcessPromise` zurück wie jeder andere Xec-Befehl auch — `.nothrow()`, `.timeout()`, `for await`-Zeileniteration und `.pipe()` funktionieren alle. Siehe [Pod-Ausführung](./pod-execution.md) und [Multi-Container-Pods](./multi-container.md) für die Container-Auswahl, sowie [Log-Streaming](./log-streaming.md), [Portweiterleitung](./port-forwarding.md) und [Dateioperationen](./file-operations.md) für die jeweilige Funktion im Detail.

## Cluster und Kontext {#cluster-and-context}

Jeder Aufruf kann seinen eigenen Cluster benennen:

```typescript
await $.k8s({ pod: 'api', context: 'production-cluster', kubeconfig: '/etc/kubernetes/production.yaml' })`whoami`;
```

Ohne `context` läuft ein Target gegen den jeweils aktuell eingestellten `kubectl config current-context` auf dem ausführenden Rechner — setzen Sie ihn explizit für alles, was unabhängig vom lokalen kubectl-Zustand auf einem bestimmten Cluster landen muss.

Um Standardwerte für jeden `$.k8s(...)`-Aufruf festzulegen, statt sie zu wiederholen, konfigurieren Sie den Adapter einmal vorab:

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

Werte pro Target, die an einen einzelnen `$.k8s(...)`-Aufruf übergeben werden, überschreiben diese Standardwerte.

## Zugriff auf den Low-Level-Adapter {#low-level-adapter-access}

Für Aufgaben, die die Pod-API nicht abdeckt — etwa Pod-Bereitschaft prüfen, einen Label-Selektor auflösen oder beliebiges `kubectl` ausführen — greifen Sie direkt auf den Adapter zu:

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

`new KubernetesAdapter(config)` erstellt eine eigenständige Instanz außerhalb der Engine mit derselben Konfigurationsstruktur wie `configure()` oben. Sie wird nicht von `$` verwaltet; rufen Sie daher nach der Verwendung ihr eigenes `.dispose()` auf.

## Fehlerbehandlung {#error-handling}

`executeKubectl` gibt bei einem gewöhnlichen Exit-Code ungleich null standardmäßig `{ stdout, stderr, exitCode }` zurück. Übergeben Sie `throwOnNonZeroExit: true`, um in diesem Fall abzulehnen. Ein Startfehler, ein Ausgabelimit, ein Timeout oder ein Abbruch lehnt weiterhin ab und wird niemals in ein erfolgreiches leeres Ergebnis umgewandelt. Timeouts und Abbrüche warten auf die Bereinigung der eigenen Prozesse.

Ein abgelehnter kubectl-Exit verwendet `ExecutionError` mit `code: 'KUBERNETES_ERROR'` — stdout/stderr stehen auf `.details`, nicht direkt auf dem Fehlerobjekt:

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

## Verwandte Themen {#related}

- [Pod-Ausführung](./pod-execution.md)
- [Multi-Container-Pods](./multi-container.md)
- [Portweiterleitung](./port-forwarding.md)
- [Log-Streaming](./log-streaming.md)
- [Dateioperationen](./file-operations.md)
- [Kubernetes-Targets in `.xec/config.yaml`](../../configuration/targets/kubernetes-targets.md)
- [`xec in` — CLI-Pod-Ausführung](../../commands/built-in/in.md)
