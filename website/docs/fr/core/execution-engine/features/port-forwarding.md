---
title: "Redirection de ports"
description: "Accéder aux services distants via des redirections SSH et Kubernetes maîtrisées"
slug: "/fr/docs/core/execution-engine/features/port-forwarding"
locale: "fr"
canonicalId: "core/execution-engine/features/port-forwarding"
canonicalSha256: "1cd23a91a5313b68"
---

# Redirection de ports {#port-forwarding}

Une redirection expose un service distant via un écouteur local. Une redirection
inverse SSH expose un service local via un écouteur sur le serveur SSH.
Conservez le handle pendant toute la durée de l'opération et fermez-le dans un
bloc `finally`.

## Vue d'ensemble {#overview}

- Les tunnels locaux SSH redirigent vers un hôte et un port distants.
- Les tunnels inverses SSH redirigent un écouteur distant vers un hôte et un
  port locaux.
- Les redirections Kubernetes exposent un port de pod spécifique via `kubectl`.

Utilisez des ports attribués par le système d'exploitation lorsque l'appelant
peut consommer l'adresse retournée. L'application utilisant la redirection reste
responsable de l'authentification et de la disponibilité du service.

## Redirection de ports SSH {#ssh-port-forwarding}

### Redirection de port local {#local-port-forwarding}

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.tunnel({
  localHost: '127.0.0.1',
  remoteHost: 'api.internal',
  remotePort: 8080,
});
try {
  const response = await fetch(`http://127.0.0.1:${tunnel.localPort}/health`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await tunnel.close();
  await dispose();
}
```

Le handle retourné expose `localPort`, `localHost`, `remoteHost`, `remotePort`,
`isOpen` et `closed`. `open()` rouvre un tunnel local fermé.

### Redirection de port inverse {#reverse-port-forwarding}

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.reverseTunnel({
  remoteHost: '127.0.0.1', remotePort: 8080,
  localHost: '127.0.0.1', localPort: 3000,
});
try {
  await remote`curl --fail --silent --show-error --max-time 5 http://127.0.0.1:${tunnel.remotePort}/health`;
} finally {
  await tunnel.close();
  await dispose();
}
```

Le service local doit déjà être en cours d'exécution. L'écouteur distant utilise
par défaut l'interface de bouclage (`loopback`). Ne liez une autre adresse que
lorsque la politique d'accès du déploiement exige cette exposition.

## Redirection de ports Kubernetes {#kubernetes-port-forwarding}

L'API du pod attend que `kubectl` signale que la redirection est prête avant de
retourner le handle. Utilisez le port retourné, y compris lors de la sélection
d'un port dynamique.

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ pod: 'api-0', namespace: 'staging', context: 'staging' }).pod('api-0');
const forward = await pod.portForwardDynamic(3000, { timeout: 10_000 });
try {
  const response = await fetch(`http://127.0.0.1:${forward.localPort}/health`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await forward.close();
}
```

Pour un port local fixe, utilisez `pod.portForward(8080, 3000, options)`. La
redirection expose `localPort`, `remotePort`, `isOpen`, `open()` et `close()`.

## Redirections multiples {#multiple-forwards}

Lors de l'ouverture d'un lot, conservez les handles réussis même si une autre
ouverture échoue. Attendez tous les résultats d'ouverture avant le nettoyage afin
qu'un succès tardif soit également fermé.

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const opened = await Promise.allSettled([
  remote.tunnel({ remoteHost: 'api.internal', remotePort: 8080 }),
  remote.tunnel({ remoteHost: 'metrics.internal', remotePort: 9090 }),
]);
const handles = opened.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
try {
  const failures = opened.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
  if (failures.length) throw new AggregateError(failures, 'Forward setup failed');
  console.log(handles.map(handle => handle.localPort));
} finally {
  const closed = await Promise.allSettled(handles.map(handle => handle.close()));
  await dispose();
  const failures = closed.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
  if (failures.length) throw new AggregateError(failures, 'Forward cleanup failed');
}
```

La même règle de propriété s'applique à plusieurs redirections de pods.

## Considérations de sécurité {#security-considerations}

Liez les écouteurs à l'interface de bouclage, vérifiez les identités d'hôtes SSH
et épinglez le contexte ainsi que l'espace de noms Kubernetes. La redirection
accorde l'accès via l'autorité du compte SSH ou Kubernetes. Appliquez également
la politique d'authentification et d'autorisation propre au service de
destination.

## Cas d'utilisation {#use-cases}

### Accès aux bases de données {#database-access}

Utilisez le client de base de données via l'écouteur retourné. Cet exemple
suppose que l'authentification PostgreSQL est configurée pour `psql` via un
fichier de mots de passe ou un environnement d'identifiants approuvé.

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.tunnel({ remoteHost: 'postgres.internal', remotePort: 5432 });
try {
  await $.exec('psql', {
    args: ['--host', '127.0.0.1', '--port', String(tunnel.localPort),
      '--dbname', 'app', '--set', 'ON_ERROR_STOP=1', '--command', 'SELECT 1'],
    shell: false,
    timeout: '10s',
  });
} finally {
  await tunnel.close();
  await dispose();
}
```

### Débogage d'un pod distant {#debugging-a-remote-pod}

Exposez l'inspecteur du pod sur un port local dynamique et gardez-le ouvert
jusqu'à ce que l'opérateur ait terminé. L'application doit avoir activé son
inspecteur au préalable.

```typescript
import { $ } from '@xec-sh/core';
import { confirm } from '@xec-sh/kit';

const pod = $.k8s({ pod: 'api-0', namespace: 'staging', context: 'staging' }).pod('api-0');
const inspector = await pod.portForwardDynamic(9229, { timeout: 10_000 });
try {
  console.log(`Inspector is available at 127.0.0.1:${inspector.localPort}`);
  await confirm({ message: 'Close the inspector forward?' });
} finally {
  await inspector.close();
}
```

## Ce qui n'est pas pris en charge {#what-isnt-supported}

Ces API décrivent des redirections individuelles à destination fixe. Le proxy
SOCKS, la sélection de `Service` Kubernetes et la reconnexion automatique
nécessitent des contrats supplémentaires. La reconnexion change le transport et
peut invalider les sessions clientes actives ; les applications doivent donc
inspecter l'issue des requêtes en cours avant de reprendre leur travail.

## Gestion des erreurs {#error-handling}

Un échec d'établissement rejette l'appel d'ouverture. Après l'établissement, des
défaillances peuvent survenir via la requête cliente ou un transport fermé.
Gardez l'opération de service et le nettoyage dans une même portée attendue et
préservez leurs erreurs dans les diagnostics de l'application.

### Sélection automatique de port {#automatic-port-selection}

Omettez `localPort` côté SSH ou appelez `pod.portForwardDynamic(remotePort)`
pour laisser le système d'exploitation choisir l'écouteur. Lisez le port
effectivement retourné après la résolution de la promesse d'ouverture. Un port
fixe demandé peut échouer s'il est déjà occupé.

## Bonnes pratiques {#best-practices}

### À faire ✅ {#dos-}

- Conservez chaque handle et attendez `close()` dans `finally`.
- Vérifiez le service de destination après l'ouverture de l'écouteur.
- Utilisez les ports retournés dans la configuration du client.
- Bornez l'établissement et les requêtes clientes avec des délais explicites.
- Suivez les handles réussis lors de l'ouverture simultanée de plusieurs
  redirections.

### À éviter ❌ {#donts-}

- Un écouteur prêt ne prouve pas la bonne santé de la base de données ou de
  l'application.
- Une défaillance de transport ne prouve pas qu'une mutation en cours a été
  rejetée.
- Un échec d'ouverture par lot ne ferme pas les handles qui ont déjà réussi.

## Détails d'implémentation {#implementation-details}

Le contexte SSH utilise l'adaptateur SSH partagé. Kubernetes utilise le cycle de
vie commun des processus locaux pour `kubectl` et confirme que la redirection
est prête à partir de sa sortie. Chaque handle possède l'écouteur ou le processus
qu'il crée.

## Voir aussi {#see-also}

- [Adaptateur SSH](/fr/docs/core/execution-engine/adapters/ssh-adapter)
- [Adaptateur Kubernetes](/fr/docs/core/execution-engine/adapters/k8s-adapter)
- [Pool de connexions](/fr/docs/core/execution-engine/features/connection-pooling)
