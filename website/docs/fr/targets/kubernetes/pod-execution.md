---
sidebar_position: 2
title: "Exécution dans un pod"
description: "Exécuter des commandes à l'intérieur de pods Kubernetes avec Xec"
slug: "/fr/docs/targets/kubernetes/pod-execution"
locale: "fr"
canonicalId: "targets/kubernetes/pod-execution"
canonicalSha256: "7fe9f32da19637d7"
---

# Exécution dans un pod {#pod-execution}

L'exécution de commandes dans un pod passe par `kubectl exec`. Cette page présente les options qui façonnent cet appel : sélection du pod, TTY/stdin, shell ou mode brut, environnement et répertoire de travail, délais d'expiration et gestion des erreurs. Consultez [Vue d'ensemble de la cible Kubernetes](./overview.md) pour les bases de `$.k8s(...)` et [Pods multiconteneurs](./multi-container.md) pour cibler un conteneur spécifique.

## Exécution directe dans un pod {#direct-pod-execution}

```typescript
import { $ } from '@xec-sh/core';

const processes = await $.k8s({
  pod: 'web-server-abc123',
  namespace: 'production',
})`ps aux`.text();

console.log(processes);
```

## Utiliser une instance de pod {#using-a-pod-instance}

Pour exécuter plusieurs commandes sur le même pod, récupérez un descripteur une seule fois :

```typescript
const pod = $.k8s({ namespace: 'default' }).pod('my-app-pod');

const hostname = await pod.exec`hostname`.text();
const processes = await pod.exec`ps aux | grep node`;

console.log(`Pod: ${hostname}`);
```

## Sélection de pod par étiquette {#pod-selection-by-label}

Une valeur `pod` qui commence par `-l` est résolue vers un nom de pod correspondant avant le lancement de l'appel `exec` — l'adaptateur recherche le premier pod correspondant au sélecteur et s'y exécute, plutôt que de passer le sélecteur directement :

```typescript
await $.k8s({
  pod: '-l app=web,env=production',
  namespace: 'production',
})`systemctl status nginx`;
```

Il n'existe aucune correspondance par joker ou expression régulière sur les noms de pods — une valeur `pod` sans le préfixe `-l` est utilisée comme nom de pod littéral.

## TTY et Stdin {#tty-and-stdin}

```typescript
// Full interactive TTY (implies stdin)
await $.k8s({ pod: 'debug-pod', tty: true })`top -b -n 1`;

// Explicitly disable stdin (no -i passed to kubectl)
await $.k8s({ pod: 'worker-pod', stdin: false })`batch-process --config /app/config.json`;
```

`kubectl exec` reçoit `-i` par défaut dès lors que `stdin` ne vaut pas explicitement `false` — les commandes simples sont déjà exécutées avec stdin attaché. `tty: true` ajoute également `-t` et implique toujours `-i`, quelle que soit l'option `stdin`.

## Options kubectl personnalisées {#custom-kubectl-flags}

`execFlags` ajoute des arguments bruts à l'invocation de `kubectl exec` :

```typescript
await $.k8s({
  pod: 'my-pod',
  execFlags: ['--request-timeout=30s'],
})`long-running-command`;
```

## Exécution shell ou brute {#shell-vs-raw-execution}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
// Through a shell — interpolated values are quoted for it
await pod.exec`ps aux | grep node | wc -l`;
await pod.exec`echo $HOME`;                 // shell expands this

const userInput = 'x; rm -rf /tmp/*';
await pod.exec`echo ${userInput}`;          // safe: shell-escaped, printed literally
await pod.raw`echo ${userInput}`;           // unsafe: spliced into the command as-is
```

Les deux passent toujours par un shell dans le pod (les tubes, `&&` et les redirections fonctionnent dans les deux cas) — la seule différence est de savoir si les valeurs `${}` interpolées sont échappées au préalable. `exec` est le mode par défaut et convient en toute sécurité aux valeurs non fiables ; n'utilisez `raw` que pour des valeurs auxquelles vous faites déjà confiance ou qui doivent être interprétées comme syntaxe shell.

## Environnement et répertoire de travail {#environment-and-working-directory}

`namespace` et `container` sont définis une seule fois, lors de l'appel à `$.k8s(...)` ou du raccourci — ils ne peuvent pas être modifiés par chaînage. `env` et `cwd` le peuvent :

```typescript
const configured = $.k8s({ pod: 'my-pod' })
  .env({ DATABASE_URL: 'postgres://localhost:5432/mydb' })
  .cd('/app');

await configured`echo "DB: $DATABASE_URL" && pwd`;
```

Tous deux parviennent au pod sous forme d'un prélude shell (`cd ... && export ... && <command>`) — ils s'exécutent à l'intérieur du pod, pas sur la machine qui exécute Xec.

## Délais d'expiration et nouvelles tentatives {#timeouts-and-retries}

```typescript
const longRunning = $.k8s({ pod: 'batch-processor' }).timeout(300_000); // ms
await longRunning`large-batch-job --input /data/large-file.csv`;

const resilient = $.k8s({ pod: 'api-pod' }).retry({
  maxRetries: 3,
  initialDelay: 1000,
});
await resilient`curl -f http://external-api/data`;
```

## Sortie en flux continu {#streaming-output}

`ProcessPromise` prend en charge l'itération asynchrone ligne par ligne pour toute commande de longue durée, Kubernetes compris :

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const tail = pod.exec`tail -f /var/log/app.log`;

for await (const line of tail) {
  if (line.includes('ERROR')) console.error(line);
}
```

Sortez de la boucle et appelez `tail.kill()` pour l'arrêter. Pour les journaux de pod en particulier (par opposition à une commande quelconque produisant un flux), privilégiez `pod.streamLogs()` / `pod.follow()` — consultez [Diffusion des journaux en continu](./log-streaming.md).

## Gestion des erreurs {#error-handling}

```typescript
import { ExecutionError } from '@xec-sh/core';

try {
  await $.k8s({ pod: 'worker-pod' })`failing-command`;
} catch (error) {
  if (error instanceof ExecutionError && error.code === 'KUBERNETES_ERROR') {
    console.log('kubectl failed:', error.message);
    console.log('stderr:', error.details?.stderr);
  }
}
```

Utilisez `.nothrow()` pour obtenir un résultat plutôt qu'une exception levée :

```typescript
const result = await $.k8s({ pod: 'test-pod' })`risky-operation`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed with code:', result.exitCode);
  console.log('Error:', result.stderr);
}
```

## Vérifier l'état prêt d'un pod {#checking-pod-readiness}

`isPodReady` et `getPodFromSelector` résident sur l'adaptateur, et non sur le contexte du pod — accédez-y via `$.getAdapter('kubernetes')` :

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

if (await k8s.isPodReady('my-pod', 'default')) {
  await $.k8s({ pod: 'my-pod' })`echo ready`;
}
```
