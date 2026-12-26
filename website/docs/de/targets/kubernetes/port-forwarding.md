---
sidebar_position: 4
title: "Port-Weiterleitung"
description: "Kubernetes-Port-Weiterleitung für den lokalen Zugriff auf Pod-Dienste"
slug: "/de/docs/targets/kubernetes/port-forwarding"
locale: "de"
canonicalId: "targets/kubernetes/port-forwarding"
canonicalSha256: "b3c91ebf4007569c"
---

# Port-Weiterleitung {#port-forwarding}

Die Port-Weiterleitung startet `kubectl port-forward` als Kindprozess und bindet einen lokalen Port an einen Pod-Port. Sie zielt auf den gemeinsamen Netzwerk-Namespace des Pods und nicht auf einen einzelnen Container — siehe [Multi-Container-Pods](./multi-container.md).

## Fester lokaler Port {#fixed-local-port}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'default' }).pod('web-app');

const forward = await pod.portForward(8080, 80); // already open when this resolves
console.log(`Access app at: http://localhost:${forward.localPort}`);

await $`curl http://localhost:8080/health`;

await forward.close();
```

## Dynamischer lokaler Port {#dynamic-local-port}

Lassen Sie kubectl einen lokalen Port vom Betriebssystem anfordern. Der zurückgegebene `localPort` ist der
tatsächliche Listener, den kubectl gemeldet hat, kein im Voraus geratener zufälliger Kandidat:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const forward = await pod.portForwardDynamic(3000); // remote port 3000, local port assigned
console.log(`API available at: http://localhost:${forward.localPort}`);

await forward.close();
```

## Zustand der Weiterleitung {#forward-state}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const forward = await pod.portForward(5432, 5432);

console.log(forward.localPort, forward.remotePort, forward.isOpen); // true

await forward.close();
console.log(forward.isOpen); // false
```

Schließen Sie geöffnete Weiterleitungen immer — jede einzelne ist ein aktiver `kubectl`-Unterprozess:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const dbForward = await pod.portForward(5432, 5432);
try {
  await $`pg_dump -h localhost -p ${dbForward.localPort} mydb > backup.sql`;
} finally {
  await dbForward.close();
}
```

## Fristen, Abbruch und Eigentümerschaft {#deadlines-cancellation-and-ownership}

Beide Pod-Methoden akzeptieren `{ timeout, signal, maxBuffer }` als letztes Argument.
`timeout` begrenzt die Bereitschaftszeit in Millisekunden (`0` deaktiviert diese Frist). Das
Signal bleibt auch nach Erreichen der Bereitschaft angehängt, sodass ein Abbruch auch eine offene
Weiterleitung schließt. Kontext und kubeconfig vom Ziel des Pods gelten für die Operation.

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

Das Promise wird abgelehnt, wenn kubectl beendet wird, bevor Bereitschaft gemeldet wurde, selbst bei Exit-Code
null. `close()` wartet auf die native Beendigung; das Verwerfen des Adapters wartet ebenfalls
auf seine offenen oder startenden Weiterleitungen. Eine bereite Weiterleitung kann später stoppen: `isOpen`
spiegelt diesen Zustand wider, und die Konnektivität auf Anwendungsebene muss weiterhin geprüft werden.

## Mehrere Weiterleitungen {#multiple-forwards}

```typescript
const k8s = $.k8s({ namespace: 'production' });

const webForward = await k8s.pod('web-server').portForward(8080, 80);
const dbForward = await k8s.pod('database').portForward(5432, 5432);

await $`curl http://localhost:${webForward.localPort}/health`;
await $`pg_isready -h localhost -p ${dbForward.localPort}`;

await Promise.all([webForward.close(), dbForward.close()]);
```

## Low-Level-Adapterform {#low-level-adapter-form}

Ohne Pod-Handle erfordert `portForward` direkt auf dem Adapter ein explizites `.open()` — anders als die Pod-API öffnet es nicht automatisch:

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

## Fehlerbehandlung {#error-handling}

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

## Best Practices {#best-practices}

- Bevorzugen Sie dynamische Ports (`portForwardDynamic`), um lokale Portkonflikte zu vermeiden.
- Warten Sie auf `close()` in einem `finally`-Block und übergeben Sie das Signal der besitzenden Operation. Xec-CLI-Skripte verwenden deren Abbruchbereich statt konkurrierender Prozess-Signal-Handler.
- `kubectl port-forward` bindet standardmäßig nur an localhost; Weiterleitungen sind ohne zusätzliche Einrichtung nicht von anderen Rechnern aus erreichbar.
- Prüfen Sie die Konnektivität, bevor Sie sich auf eine Weiterleitung verlassen: `` await $`nc -z localhost ${forward.localPort}`.nothrow() ``.
