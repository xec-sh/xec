---
sidebar_position: 5
title: "Streaming des journaux"
description: "Récupérer ou suivre des journaux Kubernetes avec mise en mémoire tampon bornée et achèvement explicite"
slug: "/fr/docs/targets/kubernetes/log-streaming"
locale: "fr"
canonicalId: "targets/kubernetes/log-streaming"
canonicalSha256: "fea44fe0cdf39fbd"
---

# Streaming des journaux {#log-streaming}

Les handles de pod exécutent `kubectl logs` avec l'espace de noms, le contexte et le kubeconfig sélectionnés sur `$.k8s(...)`. Une récupération ponctuelle retourne du texte ; le streaming expose un handle doté d'un achèvement observable et d'un arrêt asynchrone attendu.

## Récupération statique {#static-retrieval}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const logs = await pod.logs({ tail: 100, timestamps: true });
console.log(logs);

// Requires an actual previous container instance.
const previous = await pod.logs({ previous: true, tail: 200 });
```

`pod.logs()` ne suit pas le flux en continu. Un code de sortie non nul de kubectl rejette avec `ExecutionError` et `code: 'KUBERNETES_ERROR'`.

## Streaming en temps réel {#real-time-streaming}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const stream = await pod.streamLogs(
  line => process.stdout.write(line),
  { follow: true, tail: 10, maxBuffer: 1024 * 1024 }
);

try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

Le callback reçoit des lignes complètes, y compris leur saut de ligne d'origine. Les lignes vides, les espaces blancs et les séquences UTF-8 scindées entre blocs natifs sont préservés. Une dernière ligne sans terminateur est délivrée une fois sans ajout de saut de ligne. Le rognage ou le formatage relève du choix de l'appelant.

`stream.completion` se règle une fois le processus enfant et sa sortie terminés. Il rejette en cas de sortie en échec, d'erreur du callback, d'annulation, d'échéance ou de dépassement de limite de tampon. `await stream.stop()` demande l'arrêt et attend ce même achèvement ; des appels répétés partagent le résultat. Un arrêt volontaire ne fabrique pas d'erreur kubectl, mais un échec déjà observé reste un échec.

`follow()` active `follow: true` ; ses options omettent `follow` et `previous` :

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const stream = await pod.follow(line => process.stdout.write(line), {
  tail: 20, timestamps: true,
});

// When the owning operation is finished:
await stream.stop();
```

## Échéances et annulation {#deadlines-and-cancellation}

Les flux en suivi n'ont pas d'échéance par défaut. `timeout` est exprimé en millisecondes ; `0` le désactive. Les flux sans suivi utilisent l'échéance configurée sur l'adaptateur. `maxBuffer` borne chaque ligne de journal et la sortie stderr capturée plutôt que de conserver l'intégralité du flux. Un dépassement de limite ou d'échéance arrête le processus kubectl possédé avant que la promesse d'achèvement ne rejette.

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const cancellation = new AbortController();
const stream = await pod.follow(line => process.stdout.write(line), {
  signal: cancellation.signal,
  timeout: 60_000,
  maxBuffer: 1024 * 1024,
});

try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

Passez l'`AbortSignal` de l'opération propriétaire lorsque vous intégrez cette API. Dans un script CLI Xec, `getExecutionSignal()` expose la portée d'annulation coopérative de la commande ; n'installez pas de gestionnaires de signaux de processus concurrents.

## Streaming spécifique à un conteneur {#container-specific-streaming}

```typescript
const multiPod = $.k8s({ namespace: 'production' }).pod('multi-container-pod');
const stream = await multiPod.follow(line => process.stdout.write(line), {
  container: 'nginx', tail: 50,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

## Forme bas niveau de l'adaptateur {#low-level-adapter-form}

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;
const stream = await k8s.streamLogs('web-server-pod', line => process.stdout.write(line), {
  namespace: 'production', context: 'production-cluster',
  follow: true, timestamps: true,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

## Plusieurs pods {#multiple-pods}

Il n'existe pas d'agrégation intégrée. Prenez en charge chaque flux, attachez des gestionnaires d'achèvement et attendez l'arrêt de tous. Le bloc `finally` couvre également le cas où un flux ultérieur échoue à démarrer après l'ouverture d'un précédent.

```typescript
import type { K8sLogStream } from '@xec-sh/core';

async function streamAll(pods: string[], namespace: string, signal: AbortSignal) {
  const streams: K8sLogStream[] = [];
  try {
    for (const name of pods) {
      streams.push(await $.k8s({ namespace }).pod(name).follow(
        line => process.stdout.write(`[${name}] ${line}`), { signal, tail: 50 },
      ));
    }
    await Promise.all(streams.map(stream => stream.completion));
  } finally {
    await Promise.allSettled(streams.map(stream => stream.stop()));
  }
}
```

## Bonnes pratiques {#best-practices}

- Bornez `tail` pour limiter l'historique initial fourni avant le suivi.
- Observez `completion` ; recevoir un handle ne prouve pas qu'un flux reste sain.
- Attendez la résolution de `stop()` avant de libérer les ressources appartenant à votre opération.
- `previous: true` nécessite une véritable instance précédente du conteneur ; il n'y a pas de solution de repli.
