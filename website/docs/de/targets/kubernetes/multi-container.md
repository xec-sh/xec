---
sidebar_position: 3
title: "Multi-Container-Pods"
description: "Bestimmte Container in Kubernetes-Pods mit mehreren Containern ansprechen"
slug: "/de/docs/targets/kubernetes/multi-container"
locale: "de"
canonicalId: "targets/kubernetes/multi-container"
canonicalSha256: "8446113f56cce4d9"
---

# Multi-Container-Pods {#multi-container-pods}

In einem Pod können mehrere Container laufen — ein Hauptprozess neben Sidecars für Logging, Proxying oder Metriken. `kubectl exec` läuft pro Aufruf in genau einem Container, daher wählt die `container`-Option von Xec aus, in welchem.

## Einen Container ansprechen {#targeting-a-container}

`container` wird beim Erstellen des Targets festgelegt — über die Objektform oder das `:container`-Suffix der Kurzschreibweise — und nicht durch Verkettung:

```typescript
import { $ } from '@xec-sh/core';

await $.k8s({ pod: 'web-app-pod', container: 'app', namespace: 'production' })`curl -s http://localhost:8080/health`;

await $.k8s({ pod: 'web-app-pod', container: 'log-collector', namespace: 'production' })`tail -n 50 /var/log/app.log`;

// Shorthand form
await $.k8s('production/web-app-pod:log-collector')`tail -n 50 /var/log/app.log`;
```

Ohne `container` verwendet `kubectl exec` den Standard des Pods (seinen ersten Container).

## Container ermitteln {#discovering-containers}

Es gibt keine Container-Auflistung auf Xec-Ebene — fragen Sie `kubectl` direkt über den Adapter ab:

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

## Einen Befehl in jedem Container ausführen {#running-a-command-in-every-container}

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

Jeder Container erhält seinen eigenen `kubectl exec`-Prozess — es gibt kein Batching, sodass dies ein Subprozess pro Container und Befehl ist.

## Container teilen sich das Netzwerk des Pods {#containers-share-the-pods-network}

Alle Container in einem Pod teilen sich denselben Netzwerk-Namespace und damit dieselbe IP-Adresse. Ein Container, der auf Port 8080 lauscht, ist von jedem anderen Container im selben Pod unter `localhost:8080` erreichbar, und die [Portweiterleitung](./port-forwarding.md) zielt auf den Pod und nicht auf einen bestimmten Container — es gibt keine `container`-Option bei `portForward`. Wählen Sie den Container über den passenden entfernten Port aus, nicht über den Containernamen.

## Verwandte Themen {#related}

- [Pod-Ausführung](./pod-execution.md) für TTY, stdin, Shell/Raw und Fehlerbehandlung — alles gilt pro Container auf dieselbe Weise.
- [Portweiterleitung](./port-forwarding.md)
- [Dateioperationen](./file-operations.md)
