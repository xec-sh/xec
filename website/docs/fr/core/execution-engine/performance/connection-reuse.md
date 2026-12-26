---
title: "Réutilisation des connexions"
description: "Éviter les handshakes SSH répétés sans partager les durées de vie des opérations"
slug: "/fr/docs/core/execution-engine/performance/connection-reuse"
locale: "fr"
canonicalId: "core/execution-engine/performance/connection-reuse"
canonicalSha256: "8c7a48b1eb5a822a"
---

# Réutilisation des connexions {#connection-reuse}

Réutilisez des connexions SSH authentifiées pour des opérations liées. Conservez séparément l'annulation, la sortie et la preuve d'achèvement de chaque commande.

## Vue d'ensemble {#overview}

La réutilisation des connexions dépend de l'adaptateur :

- **SSH** met en pool les connexions actives selon leur identité complète d'authentification et de confiance.
- **Docker** et **Kubernetes** invoquent leur CLI native pour chaque commande. Toute réutilisation de connexion au démon appartient à ces outils, et non à un pool Xec.
- L'exécution **Locale** lance un processus et n'a pas de connexion de transport à réutiliser.

La future implémentation 0.13 déplace le pooling SSH dans `@xec-sh/ssh`. Core utilise ce propriétaire unique plutôt que de maintenir son propre pool en double. Consultez [Pooling de connexions](/fr/docs/core/execution-engine/features/connection-pooling) pour connaître les limites de version, les valeurs par défaut et le comportement en cas d'échec.

## Pooling de connexions SSH {#ssh-connection-pooling}

### Réutilisation automatique {#automatic-reuse}

```typescript
import { $ } from '@xec-sh/core';

const target = {
  host: 'server.example.com', username: 'deploy',
  agent: process.env.SSH_AUTH_SOCK,
  hostKeyChecking: 'strict' as const,
};
if (!target.agent) throw new Error('Start an SSH agent and load the deployment key');

try {
  await $.ssh(target)`uptime`;
  await $.ssh(target)`df -h`;
} finally {
  await $.dispose();
}
```

Les deux contextes partagent le même moteur et la même identité de connexion effective. Créer un contexte n'établit pas la connexion ; la première commande ouvre et authentifie un transport. Un mot de passe, une clé, un agent ou une politique de confiance différent obtient une connexion distincte.

### Configuration du pool {#pool-configuration}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        maxConnections: 10,
        idleTimeout: 60_000,
        maxLifetime: 3_600_000,
        keepAliveInterval: 30_000,
      },
    },
  },
}));

try {
  // A bounded operation owns run and any target contexts derived from it.
} finally {
  await run.dispose();
}
```

La capacité inclut les authentifications en cours et les baux de tunnels longue durée. Un pool saturé refuse une nouvelle identité au lieu d'évincer une opération active. L'âge maximal et le nettoyage d'inactivité s'appliquent lorsqu'une connexion n'est plus utilisée. Les anciens réglages `multiplexing` n'implémentaient pas les sockets de contrôle OpenSSH et sont rejetés en 0.13.

### Observation du pool {#observing-the-pool}

```typescript
import { $ } from '@xec-sh/core';

$.on('ssh:pool-metrics', ({ metrics }) => {
  console.log({ active: metrics.activeConnections, idle: metrics.idleConnections,
    reused: metrics.reuseCount });
});
$.on('ssh:reconnect', ({ host, attempts }) => {
  console.log('retrying handshake', host, attempts);
});
```

`activeConnections` compte les connexions, et non les commandes. Un événement de reconnexion annonce une tentative, pas son succès. Aucun événement ne prouve qu'une mutation distante a abouti ; utilisez le résultat de la commande et réconciliez les issues inconnues.

## Docker et Kubernetes {#docker-and-kubernetes}

Chaque commande est une invocation distincte de `docker exec`/`docker run` ou `kubectl exec`. Conservez les contextes cibles pour la lisibilité et la configuration commune ; ne vous attendez pas à un transport persistant de type SSH et ne configurez pas de pool inexistant pour ces adaptateurs.

## Bonnes pratiques {#best-practices}

Réutilisez un moteur entre travaux liés, libérez-le une fois le travail terminé, et bornez la concurrence à la capacité réelle du serveur. Observez les échecs de handshake séparément de la latence des commandes. Ne mesurez pas une connexion déjà réchauffée comme une connexion à froid, et ne contournez pas la vérification d'hôte pour réduire la latence. En 0.13, chaque emprunt au pool revérifie la clé d'hôte enregistrée par rapport à la politique de confiance actuelle.

## Implémentation {#implementation}

- `packages/ssh/src/connection-pool.ts` : propriété des connexions et des écouteurs.
- `packages/core/src/adapters/ssh/index.ts` : adaptation des commandes, flux et résultats dans Core.

## Voir aussi {#see-also}

- [Pooling de connexions](/fr/docs/core/execution-engine/features/connection-pooling)
- [Optimisation des performances](/fr/docs/core/execution-engine/performance/optimization)
- [Adaptateur SSH](/fr/docs/core/execution-engine/adapters/ssh-adapter)
- [Exécution parallèle](/fr/docs/core/execution-engine/performance/parallel-execution)
