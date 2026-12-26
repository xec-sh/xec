---
sidebar_position: 4
title: "Redirection de ports"
description: "Redirection de ports Kubernetes pour un accès local aux services des pods"
slug: "/fr/docs/targets/kubernetes/port-forwarding"
locale: "fr"
canonicalId: "targets/kubernetes/port-forwarding"
canonicalSha256: "b3c91ebf4007569c"
---

# Redirection de ports {#port-forwarding}

La redirection de ports exécute `kubectl port-forward` en tant que processus
enfant et associe un port local à un port du pod. Elle cible l'espace de noms
réseau partagé du pod, et non un conteneur individuel — voir
[Pods multi-conteneurs](./multi-container.md).

## Port local fixe {#fixed-local-port}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'default' }).pod('web-app');

const forward = await pod.portForward(8080, 80); // already open when this resolves
console.log(`Access app at: http://localhost:${forward.localPort}`);

await $`curl http://localhost:8080/health`;

await forward.close();
```

## Port local dynamique {#dynamic-local-port}

Laissez `kubectl` demander un port local au système d'exploitation. La valeur
`localPort` renvoyée correspond au port d'écoute réel signalé par `kubectl`,
et non à un candidat aléatoire deviné à l'avance :

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const forward = await pod.portForwardDynamic(3000); // remote port 3000, local port assigned
console.log(`API available at: http://localhost:${forward.localPort}`);

await forward.close();
```

## État de la redirection {#forward-state}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const forward = await pod.portForward(5432, 5432);

console.log(forward.localPort, forward.remotePort, forward.isOpen); // true

await forward.close();
console.log(forward.isOpen); // false
```

Fermez toujours les redirections que vous ouvrez — chacune correspond à un
sous-processus `kubectl` actif :

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const dbForward = await pod.portForward(5432, 5432);
try {
  await $`pg_dump -h localhost -p ${dbForward.localPort} mydb > backup.sql`;
} finally {
  await dbForward.close();
}
```

## Délais, annulation et propriété {#deadlines-cancellation-and-ownership}

Les deux méthodes de pod acceptent `{ timeout, signal, maxBuffer }` comme
dernier argument. `timeout` borne l'attente de disponibilité en millisecondes
(`0` désactive ce délai limite). Le signal reste attaché une fois la
redirection prête, de sorte que l'annulation ferme également une redirection
ouverte. Le contexte et le kubeconfig de la cible du pod s'appliquent à
l'opération.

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

La promesse est rejetée si `kubectl` se termine avant de signaler sa
disponibilité, même avec un code de sortie nul. `close()` attend la terminaison
native ; la libération de l'adaptateur attend également ses redirections ouvertes
ou en cours de démarrage. Une redirection prête peut ensuite s'interrompre :
`isOpen` reflète cet état, et la connectivité au niveau applicatif doit toujours
être vérifiée.

## Redirections multiples {#multiple-forwards}

```typescript
const k8s = $.k8s({ namespace: 'production' });

const webForward = await k8s.pod('web-server').portForward(8080, 80);
const dbForward = await k8s.pod('database').portForward(5432, 5432);

await $`curl http://localhost:${webForward.localPort}/health`;
await $`pg_isready -h localhost -p ${dbForward.localPort}`;

await Promise.all([webForward.close(), dbForward.close()]);
```

## Forme adaptateur bas niveau {#low-level-adapter-form}

Sans handle de pod, la méthode `portForward` propre à l'adaptateur requiert un
appel explicite à `.open()` — contrairement à l'API du pod, elle ne s'ouvre
pas automatiquement :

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

## Gestion des erreurs {#error-handling}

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

## Bonnes pratiques {#best-practices}

- Préférez les ports dynamiques (`portForwardDynamic`) pour éviter les conflits de ports locaux.
- Attendez `close()` dans un bloc `finally` et passez le signal de l'opération propriétaire. Les scripts CLI Xec utilisent leur portée d'annulation plutôt que des gestionnaires de signaux de processus concurrents.
- `kubectl port-forward` écoute uniquement sur localhost par défaut ; les redirections ne sont pas accessibles depuis d'autres machines sans configuration supplémentaire.
- Testez la connectivité avant de vous fier à une redirection : `` await $`nc -z localhost ${forward.localPort}`.nothrow() ``.
