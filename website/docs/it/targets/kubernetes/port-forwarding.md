---
sidebar_position: 4
title: "Port Forwarding"
description: "Port forwarding Kubernetes per l'accesso locale ai servizi dei pod"
slug: "/it/docs/targets/kubernetes/port-forwarding"
locale: "it"
canonicalId: "targets/kubernetes/port-forwarding"
canonicalSha256: "b3c91ebf4007569c"
---

# Port Forwarding {#port-forwarding}

Il port forwarding esegue `kubectl port-forward` come processo figlio e associa una porta locale a una porta di un pod. Si rivolge allo spazio di rete condiviso del pod, non a un singolo container — consulta [Pod multi-container](./multi-container.md).

## Porta locale fissa {#fixed-local-port}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'default' }).pod('web-app');

const forward = await pod.portForward(8080, 80); // already open when this resolves
console.log(`Access app at: http://localhost:${forward.localPort}`);

await $`curl http://localhost:8080/health`;

await forward.close();
```

## Porta locale dinamica {#dynamic-local-port}

Lascia che kubectl richieda una porta locale al sistema operativo. Il valore `localPort` restituito corrisponde al listener effettivo segnalato da kubectl, non a un candidato casuale ipotizzato in anticipo:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const forward = await pod.portForwardDynamic(3000); // remote port 3000, local port assigned
console.log(`API available at: http://localhost:${forward.localPort}`);

await forward.close();
```

## Stato del forward {#forward-state}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const forward = await pod.portForward(5432, 5432);

console.log(forward.localPort, forward.remotePort, forward.isOpen); // true

await forward.close();
console.log(forward.isOpen); // false
```

Chiudi sempre i forward che apri — ognuno è un sottoprocesso `kubectl` attivo:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const dbForward = await pod.portForward(5432, 5432);
try {
  await $`pg_dump -h localhost -p ${dbForward.localPort} mydb > backup.sql`;
} finally {
  await dbForward.close();
}
```

## Scadenze, annullamento e proprietà {#deadlines-cancellation-and-ownership}

Entrambi i metodi del pod accettano `{ timeout, signal, maxBuffer }` come ultimo
argomento. `timeout` limita la prontezza in millisecondi (`0` disabilita tale
scadenza). Il segnale rimane associato dopo che il forward è pronto, quindi
l'annullamento chiude anche un forward aperto. Il contesto e il kubeconfig del
target del pod si applicano all'operazione.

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

La promise viene rifiutata se kubectl termina prima di segnalare la prontezza,
anche con codice di uscita zero. `close()` attende la terminazione nativa;
anche lo smaltimento dell'adapter attende i propri forward aperti o in fase di
avvio. Un forward pronto può arrestarsi in seguito: `isOpen` riflette tale
stato e la connettività a livello applicativo va comunque verificata.

## Forward multipli {#multiple-forwards}

```typescript
const k8s = $.k8s({ namespace: 'production' });

const webForward = await k8s.pod('web-server').portForward(8080, 80);
const dbForward = await k8s.pod('database').portForward(5432, 5432);

await $`curl http://localhost:${webForward.localPort}/health`;
await $`pg_isready -h localhost -p ${dbForward.localPort}`;

await Promise.all([webForward.close(), dbForward.close()]);
```

## Forma a basso livello dell'adapter {#low-level-adapter-form}

Senza un handle del pod, il metodo `portForward` dell'adapter richiede una chiamata esplicita a `.open()` — a differenza dell'API del pod, non si apre automaticamente:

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

## Gestione degli errori {#error-handling}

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

## Best practice {#best-practices}

- Preferisci le porte dinamiche (`portForwardDynamic`) per evitare conflitti di porte locali.
- Attendi `close()` in un blocco `finally` e passa il segnale dell'operazione proprietaria. Gli script CLI di Xec utilizzano il proprio ambito di annullamento invece di handler di segnale di processo concorrenti.
- Per impostazione predefinita, `kubectl port-forward` si associa solo a localhost; i forward non sono raggiungibili da altre macchine senza ulteriore configurazione.
- Verifica la connettività prima di fare affidamento su un forward: `` await $`nc -z localhost ${forward.localPort}`.nothrow() ``.
