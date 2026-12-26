---
sidebar_label: "Concept"
title: "Concept d'adaptateur"
description: "Exécution, cycle de vie et résultats partagés entre les environnements Xec"
slug: "/fr/docs/core/execution-engine/adapters/concept"
locale: "fr"
canonicalId: "core/execution-engine/adapters/concept"
canonicalSha256: "087d05bf81a3238c"
---

# Concept d'adaptateur {#adapter-concept}

Un adaptateur connecte le moteur d'exécution à un environnement. Les commandes conservent un contrat commun de résultat, d'annulation et de diagnostic, tandis que chaque adaptateur gère le transport et le cycle de vie du processus requis par sa cible.

## Architecture du système d'adaptateurs {#adapter-system-architecture}

```mermaid
flowchart TD
    Engine["ExecutionEngine"] --> Base["Shared adapter contract"]
    Base --> Local["Local processes"]
    Base --> SSH["SSH sessions"]
    Base --> Docker["Docker workloads"]
    Base --> Kubernetes["Kubernetes workloads"]
```

## Classe d'adaptateur de base {#base-adapter-class}

`BaseAdapter` est l'implémentation interne partagée par les adaptateurs concrets. Elle fusionne les valeurs par défaut des commandes, crée les résultats, masque les diagnostics et assure la gestion des flux. Le paquet public exporte le moteur ainsi que les classes d'adaptateurs concrets. Configurez le moteur pour l'exécution normale des commandes.

### Configuration de l'adaptateur {#adapter-configuration}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  defaultTimeout: '30s',
  defaultCwd: process.cwd(),
  maxBuffer: 4 * 1024 * 1024,
});
const run = createCallableEngine(engine);
try {
  console.log(await run`node --version`.text());
} finally {
  await engine.dispose();
}
```

## Cycle de vie d'exécution {#execution-lifecycle}

### 1. Sélection de l'adaptateur {#1-adapter-selection}

Sélectionnez l'environnement avec son API cible ou les options d'adaptateur typées de la commande. Une commande `$` ordinaire utilise l'adaptateur local.

```typescript
import { $ } from '@xec-sh/core';

await $.ssh({ host: 'server', username: 'deploy' })`uname -s`;
await $.with({
  adapter: 'docker',
  adapterOptions: { type: 'docker', container: 'app' },
})`uname -s`;
await $`node --version`;
```

### 2. Préparation de la commande {#2-command-preparation}

Les valeurs par commande remplacent les valeurs par défaut. Les méthodes de configuration retournent une cible dotée des paramètres demandés tout en conservant les ressources partagées de l'adaptateur.

```typescript
import { $ } from '@xec-sh/core';

const build = $.cd(process.cwd()).env({ NODE_ENV: 'production' }).timeout('5m');
await build`npm run build`;
```

### 3. Exécution {#3-execution}

Le moteur invoque l'adaptateur sélectionné avec la commande, les arguments et les options d'exécution. Pour un exécutable local, `shell: false` préserve les arguments comme des valeurs distinctes.

```typescript
import { $ } from '@xec-sh/core';

const result = await $.exec(process.execPath, {
  args: ['--version'],
  shell: false,
  timeout: '5s',
});
console.log(result.text());
```

### 4. Traitement du résultat {#4-result-processing}

Toute commande terminée retourne un `ExecutionResult`. Sa propriété `ok` tient compte à la fois du code de sortie et du signal d'arrêt.

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

function summarize(result: ExecutionResult) {
  return { ok: result.ok, exitCode: result.exitCode, signal: result.signal, duration: result.duration };
}
console.log(summarize(await $`node --version`));
```

## Types d'adaptateurs {#adapter-types}

### LocalAdapter {#localadapter}

L'adaptateur local gère le processus du système d'exploitation et ses flux standard.

```typescript
import { $ } from '@xec-sh/core';
await $.local()`node --version`;
```

### SSHAdapter {#sshadapter}

Les cibles SSH prennent en charge la réutilisation des connexions, les identités d'hôtes vérifiées, les transferts et les tunnels. Une application doit lier les identifiants et la politique de vérification d'hôte à sa cible configurée.

```typescript
import { $ } from '@xec-sh/core';
const remote = $.ssh({ host: 'server.example.com', username: 'deploy', hostKeyChecking: 'strict' });
await remote`uname -s`;
```

### DockerAdapter {#dockeradapter}

Une cible de conteneur exécute des commandes à l'intérieur d'un conteneur existant. L'API Docker fluide expose également des opérations de cycle de vie de service et de construction d'images.

```typescript
import { $ } from '@xec-sh/core';
await $.docker('app')`node --version`;
console.log(await $.docker().container('app').status());
```

### KubernetesAdapter {#kubernetesadapter}

Épinglez le contexte du cluster et l'espace de noms en même temps que le pod. Les opérations de pod partagent cette cible entre les commandes, les journaux, les copies de fichiers et la redirection de ports.

```typescript
import { $ } from '@xec-sh/core';
const target = $.k8s({ pod: 'app-0', namespace: 'staging', context: 'staging' });
await target`node --version`;
console.log(await target.pod('app-0').logs({ tail: 20 }));
```

### Docker distant (via composition SSH) {#remote-docker-via-ssh-composition}

Exécutez des commandes Docker sur l'hôte distant via sa cible SSH.

```typescript
import { $ } from '@xec-sh/core';
const remote = $.ssh('deploy@server.example.com');
await remote`docker exec app node --version`;
```

## Capacités communes des adaptateurs {#common-adapter-capabilities}

### Traitement de flux {#stream-processing}

Attachez les rappels de sortie avant de démarrer la commande. La promesse reste utilisable avec `await` et préserve le résultat final d'exécution.

```typescript
import { $ } from '@xec-sh/core';
await $`npm run build`.stdout(chunk => { process.stdout.write(chunk); });
```

### Masquage des données sensibles {#sensitive-data-masking}

Enregistrez les identifiants susceptibles d'apparaître dans une sortie non étiquetée. La frontière partagée utilise les valeurs enregistrées et les motifs d'identifiants reconnus dans les diagnostics.

```typescript
import { registerSecret } from '@xec-sh/core';
const secret = process.env.SERVICE_TOKEN;
if (!secret || !registerSecret(secret)) throw new Error('A valid SERVICE_TOKEN is required');
```

### Gestion des délais d'expiration {#timeout-handling}

L'adaptateur gère l'échéance de la commande, l'annulation et le signalement de la terminaison.

```typescript
import { $, ExecutionError } from '@xec-sh/core';
try {
  await $`npm test`.timeout('5m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### Événements d'adaptateur {#adapter-events}

Abonnez-vous aux événements typés sur le moteur.

```typescript
import { $ } from '@xec-sh/core';
$.on('command:complete', event => {
  console.log(event.adapter, event.exitCode, event.duration);
});
$.on('ssh:disconnect', event => {
  console.error(event.host, event.reason);
});
await $`node --version`;
```

## Créer votre propre adaptateur {#creating-your-own-adapter}

La méthode publique `registerAdapter` accepte le contrat d'adaptateur du moteur. `BaseAdapter` reste actuellement interne ; les implémentations tierces ont donc besoin d'un contrat d'extension public avant de pouvoir hériter de son comportement protégé. Pour une cible disposant d'un client en ligne de commande, utilisez le chemin d'exécution local ou SSH existant. Les nouveaux adaptateurs intégrés au paquet doivent préserver l'annulation, l'exactitude des résultats de commande, le masquage des identifiants et le nettoyage des ressources détenues via l'implémentation commune.

## Gestion des ressources {#resource-management}

### Pools de connexions {#connection-pools}

Un seul adaptateur SSH possède son pool. Les commandes ciblant des paramètres compatibles d'hôte, de compte et d'identifiants réutilisent ce pool. Configurez ses limites lors de la création du moteur.

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const engine = new ExecutionEngine({
  adapters: { ssh: { connectionPool: {
    enabled: true, maxConnections: 10, idleTimeout: 60_000, keepAlive: true,
  } } },
});
try {
  console.log((await engine.execute({ command: 'node', args: ['--version'], shell: false })).text());
} finally {
  await engine.dispose();
}
```

### Initialisation paresseuse {#lazy-initialization}

La création d'un contexte cible décrit la destination d'une opération. Sa connexion est acquise lorsqu'une commande ou une opération cible démarre. Attendez la fin de toutes les tâches, puis libérez le moteur propriétaire afin que ses ressources de transport puissent se fermer.

## Gestion des erreurs {#error-handling}

### Types d'erreurs {#error-types}

Utilisez les classes d'erreurs exportées et `ExecutionError.kind` dans les décisions de récupération. Une opération distante peut avoir un résultat inconnu lorsqu'une connexion est perdue après le début de l'exécution.

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';
try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) console.error(error.exitCode, error.stderr);
  else if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### Stratégies de gestion {#handling-strategies}

Les commandes de vérification d'état en lecture seule peuvent utiliser l'API partagée de nouvelle tentative bornée. Vérifiez le résultat durable d'une opération modifiant l'état avant de décider d'une autre tentative.

```typescript
import { $, retry } from '@xec-sh/core';
await retry(() => $`curl --fail --silent --show-error --max-time 5 http://localhost:8080/health`, {
  maxRetries: 3,
  isRetryable: result => [7, 22, 28].includes(result.exitCode),
});
```

## Performance {#performance}

### Métriques d'adaptateur {#adapter-metrics}

Collectez les mesures de commande à partir des événements du moteur et les mesures de pool à partir de l'événement de métriques SSH.

```typescript
import { $ } from '@xec-sh/core';
let completed = 0;
let totalDuration = 0;
$.on('command:complete', event => {
  completed++;
  totalDuration += event.duration;
  console.log({ completed, meanDuration: totalDuration / completed });
});
$.on('ssh:pool-metrics', event => { console.log(event.metrics); });
await $`node --version`;
```

### Optimisations {#optimizations}

Réutilisez le moteur, bornez le parallélisme aux ressources disponibles et maintenez la sortie dans les limites du tampon déclaré. Ne mettez en cache que les observations dont la réutilisation est valide au regard des exigences d'état et de fraîcheur de l'application.

## Conclusion {#conclusion}

Le contrat d'exécution commun permet aux applications de sélectionner leur environnement tout en conservant des résultats typés, la maîtrise du cycle de vie et les diagnostics. Composez les opérations à travers ce contrat et conservez la logique de récupération spécifique à l'application à sa frontière.
