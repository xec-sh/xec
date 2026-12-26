---
sidebar_position: 3
title: "Pods multi-conteneurs"
description: "Cibler des conteneurs spécifiques dans des pods Kubernetes multi-conteneurs"
slug: "/fr/docs/targets/kubernetes/multi-container"
locale: "fr"
canonicalId: "targets/kubernetes/multi-container"
canonicalSha256: "8446113f56cce4d9"
---

# Pods multi-conteneurs {#multi-container-pods}

Un pod peut exécuter plusieurs conteneurs — un processus principal accompagné de sidecars pour la journalisation, le proxy ou les métriques. `kubectl exec` s'exécute dans exactement un conteneur par appel ; l'option `container` de Xec choisit donc lequel.

## Cibler un conteneur {#targeting-a-container}

`container` est défini à la création de la cible — via la forme objet ou le suffixe `:container` du raccourci — et non par chaînage :

```typescript
import { $ } from '@xec-sh/core';

await $.k8s({ pod: 'web-app-pod', container: 'app', namespace: 'production' })`curl -s http://localhost:8080/health`;

await $.k8s({ pod: 'web-app-pod', container: 'log-collector', namespace: 'production' })`tail -n 50 /var/log/app.log`;

// Shorthand form
await $.k8s('production/web-app-pod:log-collector')`tail -n 50 /var/log/app.log`;
```

Sans `container`, `kubectl exec` utilise le conteneur par défaut du pod (son premier conteneur).

## Découvrir les conteneurs {#discovering-containers}

Il n'y a pas de listage des conteneurs au niveau de Xec — interrogez directement `kubectl` via l'adaptateur :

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

## Exécuter une commande dans chaque conteneur {#running-a-command-in-every-container}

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

Chaque conteneur obtient son propre processus `kubectl exec` — il n'y a pas de regroupement par lots, ce qui représente donc un sous-processus par conteneur et par commande.

## Les conteneurs partagent le réseau du pod {#containers-share-the-pods-network}

Tous les conteneurs d'un pod partagent un même espace de noms réseau et donc une même adresse IP. Un conteneur qui écoute sur le port 8080 est joignable sur `localhost:8080` depuis tout autre conteneur du même pod, et la [redirection de port](./port-forwarding.md) cible le pod, et non un conteneur spécifique — il n'existe pas d'option `container` sur `portForward`. Sélectionnez le conteneur en choisissant le bon port distant, et non en nommant le conteneur.

## Ressources associées {#related}

- [Exécution dans un pod](./pod-execution.md) pour le TTY, stdin, shell/raw et la gestion des erreurs — tous s'appliquent de la même manière par conteneur.
- [Redirection de port](./port-forwarding.md)
- [Opérations sur les fichiers](./file-operations.md)
