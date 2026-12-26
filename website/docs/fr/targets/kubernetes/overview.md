---
sidebar_position: 1
title: "Vue d'ensemble de la cible Kubernetes"
description: "Exécution de commandes dans des pods Kubernetes via kubectl exec, avec ciblage de pod/espace de noms/conteneur et contexte multi-clusters"
slug: "/fr/docs/targets/kubernetes/overview"
locale: "fr"
canonicalId: "targets/kubernetes/overview"
canonicalSha256: "7c3f7ed6c488b883"
---

# Vue d'ensemble de la cible Kubernetes {#kubernetes-target-overview}

## Vue d'ensemble {#overview}

Les cibles Kubernetes exécutent des commandes à l'intérieur des pods en invoquant `kubectl exec`. Xec ne communique pas directement avec l'API Kubernetes — il pilote le binaire `kubectl` exactement comme vous le feriez depuis un terminal. L'adaptateur réside dans `packages/core/src/adapters/kubernetes/`.

## Prérequis {#prerequisites}

```bash
kubectl version --client
kubectl cluster-info
kubectl config current-context
```

L'adaptateur recherche `kubectl` dans les emplacements d'installation courants (Homebrew, Docker Desktop, chemins Linux standards) et se rabat sinon sur `kubectl` dans `PATH`. Définissez `kubectlPath` explicitement si le vôtre se trouve ailleurs.

## Exécution de base {#basic-execution}

```typescript
import { $ } from '@xec-sh/core';

// Shorthand: [namespace/]pod[:container]
await $.k8s('api-pod')`ls -la /app`;
await $.k8s('prod/api-7d9f')`hostname`;
await $.k8s('prod/api-7d9f:sidecar')`ps aux`;

// Object form — the only form that accepts every option
await $.k8s({ pod: 'api-pod', namespace: 'production', container: 'app' })`npm test`;
```

`$.k8s(target)` accepte exactement un seul argument, soit la chaîne raccourcie soit un objet d'options — les deux ne peuvent pas être combinés. Il n'y a pas de `.container(...)` à chaîner ensuite ; définissez-le dès l'appel initial ou via le suffixe `:container` du raccourci.

## Chaînage {#chaining}

`$.k8s(...)` retourne un contexte que vous pouvez affiner avant d'exécuter quoi que ce soit :

```typescript
const app = $.k8s({ pod: 'api-pod' })
  .cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30000)                              // milliseconds; duration strings such as '30s' also work
  .retry({ maxRetries: 3, initialDelay: 1000 });

await app`npm test`;
```

Chaque appel retourne un nouveau contexte plutôt que de modifier le contexte courant, ce qui permet de le composer comme les autres adaptateurs. `.env(...)` fusionne avec ce qui était déjà défini ; les autres méthodes remplacent.

## L'API Pod {#the-pod-api}

`.pod(name)` retourne un handle lié à un pod, dans l'espace de noms déjà défini sur le contexte, offrant plus que le simple exec :

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');

await pod.exec`hostname`;                // through a shell, interpolated values quoted
await pod.raw`echo "no escaping here"`;  // values interpolated literally

await pod.logs({ tail: 100 });
await pod.portForward(8080, 80);
await pod.copyTo('./config.json', '/app/config.json');
```

`pod.exec` et `pod.raw` retournent tous deux le même `ProcessPromise` que n'importe quelle commande Xec — `.nothrow()`, `.timeout()`, l'itération de lignes par `for await` et `.pipe()` fonctionnent tous. Consultez [Exécution dans un pod](./pod-execution.md) et [Pods multi-conteneurs](./multi-container.md) pour la sélection de conteneur, ainsi que [Streaming des journaux](./log-streaming.md), [Redirection de ports](./port-forwarding.md) et [Opérations sur les fichiers](./file-operations.md) pour chaque capacité en détail.

## Cluster et contexte {#cluster-and-context}

Chaque appel peut désigner son propre cluster :

```typescript
await $.k8s({ pod: 'api', context: 'production-cluster', kubeconfig: '/etc/kubernetes/production.yaml' })`whoami`;
```

Sans `context`, une cible s'exécute sur le cluster actuellement pointé par `kubectl config current-context` sur la machine qui exécute le script — définissez-le explicitement pour tout ce qui doit atteindre un cluster spécifique indépendamment de l'état local de kubectl de l'opérateur.

Pour définir des valeurs par défaut pour chaque appel `$.k8s(...)` au lieu de les répéter, configurez l'adaptateur une fois au préalable :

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

Les valeurs spécifiques transmises à un appel `$.k8s(...)` individuel remplacent ces valeurs par défaut.

## Accès bas niveau à l'adaptateur {#low-level-adapter-access}

Pour ce que l'API pod ne couvre pas — vérifier la disponibilité d'un pod, résoudre un sélecteur de label, exécuter un `kubectl` arbitraire — accédez directement à l'adaptateur :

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

`new KubernetesAdapter(config)` construit une instance autonome en dehors du moteur, acceptant la même structure de configuration que `configure()` ci-dessus. Elle n'est pas gérée par `$`, donc appelez son propre `.dispose()` lorsque vous avez terminé avec elle.

## Gestion des erreurs {#error-handling}

`executeKubectl` retourne `{ stdout, stderr, exitCode }` par défaut pour une sortie ordinaire non nulle. Passez `throwOnNonZeroExit: true` pour la rejeter. Un échec de lancement de processus, une limite de sortie, une échéance ou une annulation rejette toujours ; il n'est jamais converti en un résultat vide réussi. Les échéances et l'annulation attendent le nettoyage du processus possédé.

Une sortie kubectl rejetée utilise `ExecutionError` avec `code: 'KUBERNETES_ERROR'` — stdout/stderr se trouvent sur `.details`, et non directement sur l'erreur :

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

## Ressources liées {#related}

- [Exécution dans un pod](./pod-execution.md)
- [Pods multi-conteneurs](./multi-container.md)
- [Redirection de ports](./port-forwarding.md)
- [Streaming des journaux](./log-streaming.md)
- [Opérations sur les fichiers](./file-operations.md)
- [Cibles Kubernetes dans `.xec/config.yaml`](../../configuration/targets/kubernetes-targets.md)
- [`xec in` — Exécution en pod depuis la CLI](../../commands/built-in/in.md)
