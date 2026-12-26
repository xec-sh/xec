---
sidebar_position: 2
title: "Orchestration de conteneurs"
description: "Gérer les services Docker et les charges de travail Kubernetes avec Xec"
slug: "/fr/docs/guides/infrastructure/container-orchestration"
locale: "fr"
canonicalId: "guides/infrastructure/container-orchestration"
canonicalSha256: "8d6935488d524f93"
---

# Orchestration de conteneurs {#container-orchestration}

## Problème {#problem}

Un déploiement de conteneurs associe sélection d'artefact, cycle de vie des
services et disponibilité de l'application. Xec fournit des API partagées de
commande et de service Docker afin que les scripts puissent garder ces
opérations explicites et vérifier leurs résultats.

## Prérequis {#prerequisites}

- Xec CLI et ses paquets publics
- Un démon Docker en cours d'exécution pour les exemples Docker
- `kubectl` et un `kubeconfig` autorisé pour les exemples Kubernetes
- Des images applicatives, des manifestes et des vérifications de santé correspondant aux exemples

## Solution {#solution}

### Étape 1 : Gestion des conteneurs Docker {#step-1-docker-container-management}

Déclarez le candidat à l'aide de l'API fluide publique. Donnez-lui un nom
distinct et une vérification d'état de santé applicative avant de le démarrer.
Cet exemple suppose que l'image sert du HTTP sur le port 3000 et inclut
Node.js avec la prise en charge de `fetch`.

```typescript
import { $ } from '@xec-sh/core';

const candidate = $.docker().ephemeral('registry.example.com/myapp:1.2.3')
  .name('myapp-candidate')
  .autoRemove(false)
  .ports(['127.0.0.1:8081:3000'])
  .env({ NODE_ENV: 'production' })
  .command(['node', 'dist/index.js'])
  .healthcheck(
    'node -e "fetch(\'http://127.0.0.1:3000/health\').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"',
    { interval: '5s', timeout: '3s', retries: 3 }
  );

await candidate.start();
await candidate.waitForReady(60_000);
const status = await candidate.status();
if (!status.running || status.healthy !== true) throw new Error('Candidate is not ready');
console.log(status.containers);
```

Conservez le service actif jusqu'à ce que le candidat passe la vérification de
disponibilité et que le basculement de trafic déclaré réussisse. Utilisez
`$.docker().container(name)` pour inspecter ou contrôler un service existant
via la même interface de cycle de vie.

### Étape 2 : Workflows Docker Compose {#step-2-docker-compose-workflows}

Un fichier Compose est responsable de ses dépendances de service, de ses volumes
et de ses vérifications de santé. Sélectionnez un nom de projet cohérent pour
la construction, le démarrage, l'exécution de commandes et les journaux.

```typescript
import { $, retry } from '@xec-sh/core';

const compose = $.docker().compose('compose.yaml').withProject('myproject');
await compose.build();
await compose.up();
await retry(() => compose.exec('database', 'pg_isready -U postgres'), {
  maxRetries: 15,
  initialDelay: 1000,
  maxDelay: 1000,
  isRetryable: result => result.exitCode === 1 || result.exitCode === 2,
});
await compose.exec('app', 'npm run migrate');
await compose.exec('app', 'curl --fail --silent --show-error --max-time 5 http://localhost:3000/health');
console.log(await compose.ps());
```

La commande de disponibilité teste le service lui-même. Un nom apparaissant
dans `compose ps` ne prouve ni la disponibilité ni la version déployée de
l'application. Pour un déploiement bleu-vert, attribuez à chaque côté son propre
projet Compose, vérifiez le candidat et basculez le trafic via le routeur
configuré de l'application.

### Étape 3 : Déploiements Kubernetes {#step-3-kubernetes-deployments}

Exécutez les opérations de cluster via le moteur de commande partagé avec un
contexte et un espace de noms explicites. `$.k8s()` fournit l'exécution dans les
pods, le transfert de fichiers, les journaux et la redirection de ports.

```typescript
import { $ } from '@xec-sh/core';

const cluster = ['--context', 'staging', '--namespace', 'myapp'];
await $.exec('kubectl', {
  args: [...cluster, 'apply', '-f', 'k8s/staging/'],
  shell: false,
  timeout: '2m',
});
await $.exec('kubectl', {
  args: [...cluster, 'rollout', 'status', 'deployment/myapp', '--timeout=120s'],
  shell: false,
  timeout: '130s',
});
const pods = await $.exec('kubectl', {
  args: [...cluster, 'get', 'pods', '-l', 'app=myapp', '-o', 'json'],
  shell: false,
}).json<{ items: { metadata: { name: string } }[] }>();
if (pods.items.length === 0) throw new Error('Deployment has no matching pods');
for (const pod of pods.items) {
  const target = $.k8s({ pod: pod.metadata.name, namespace: 'myapp', context: 'staging' });
  await target`node --version`;
}
```

Les sondes de disponibilité et de vitalité appartiennent au manifeste versionné.
Un déploiement doit également réussir les contrôles d'acceptation de
l'application avant le retrait de la version précédente.

### Étape 4 : Orchestration hybride {#step-4-hybrid-orchestration}

Une sonde partagée peut opérer sur des cibles Docker locales et Kubernetes.
Conservez l'identité de la cible dans le résultat afin que l'opérateur puisse
localiser une charge de travail défaillante.

```typescript
import { $, parallel } from '@xec-sh/core';

const targets = [
  { name: 'local/myapp', exec: $.docker('myapp') },
  { name: 'staging/myapp-0', exec: $.k8s({ pod: 'myapp-0', namespace: 'myapp', context: 'staging' }) },
];
const result = await parallel(
  targets.map(target => target.exec`curl --fail --silent --show-error --max-time 5 http://localhost:3000/health`.nothrow()),
  { maxConcurrent: 2 }
);
for (const [index, observation] of result.results.entries()) {
  console.log(targets[index]?.name, observation instanceof Error ? observation.message : observation.exitCode);
}
if (result.failed.length) throw new AggregateError(result.failed, 'Workload checks failed');
```

Utilisez les tâches Xec pour le graphe de construction environnant et des hooks
de déploiement pour l'activation et le retour arrière propres à l'application.
[Tâches](../../configuration/tasks/overview.md),
[Opérations de déploiement](../../ops/deploy.md)

### Étape 5 : Gestion des registres de conteneurs {#step-5-container-registry-management}

Transmettez un identifiant de registre à portée limitée via l'entrée standard.
Vérifiez l'image avant de la publier et conservez son empreinte (digest) dans
l'enregistrement de publication.

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const registry = 'registry.example.com';
const image = `${registry}/myapp:1.2.3`;
const secrets = new SecretManager({ type: 'env' });
const token = await secrets.getRequired('registry-token');
if (!registerSecret(token)) throw new Error('Registry token is too short to register');
await $.exec('docker', {
  args: ['login', registry, '--username', 'automation', '--password-stdin'],
  shell: false,
  stdin: token,
});
await $.docker().build('.', image).execute();
await $`trivy image --exit-code 1 --severity CRITICAL ${image}`;
await $.docker().run`push ${image}`;
console.log(await $.docker().run`image inspect ${image} --format '{{json .RepoDigests}}'`.text());
```

Configurez la rétention du registre en fonction des références actives et de
retour arrière. Le retrait d'images est une opération distincte de la
publication d'une nouvelle image.

## Bonnes pratiques {#best-practices}

- Épinglez les versions d'images et enregistrez les empreintes (digests) du registre.
- Déclarez des limites de ressources et des vérifications de disponibilité avec chaque charge de travail.
- Liez les ports de test locaux à l'interface de bouclage (loopback) lorsqu'un accès externe est inutile.
- Gardez le contexte et l'espace de noms Kubernetes explicites.
- Préservez la version précédente jusqu'à ce que l'acceptation soit terminée.
- Inspectez les échecs de commande et les résultats partiels avant de retenter des mutations.

## Pièges courants {#common-pitfalls}

Un état `unhealthy` contient le texte `healthy`. Comparez les valeurs d'état
structurées de manière exacte ou utilisez `status()` et `waitForReady()` du
service fluide. Séparez la disponibilité de l'application de la simple existence
du processus.

## Dépannage {#troubleshooting}

### Problème : Le conteneur ne démarre pas {#issue-container-fails-to-start}

```typescript
import { $ } from '@xec-sh/core';

const container = $.docker().container('myapp-candidate');
console.log(await container.logs({ tail: 50 }));
console.log(await container.status());
```

### Problème : Pod bloqué en état Pending {#issue-pod-stuck-in-pending}

```bash
kubectl --context staging -n myapp describe pod myapp-0
kubectl --context staging -n myapp get events --sort-by=.lastTimestamp
kubectl --context staging -n myapp get pvc
```

### Problème : Erreurs de récupération d'image {#issue-image-pull-errors}

```typescript
import { $ } from '@xec-sh/core';

const image = 'registry.example.com/myapp:1.2.3';
await $.docker().pull(image);
await $`kubectl --context staging -n myapp describe pod myapp-0`;
```

Inspectez les événements du pod et la référence du secret `imagePullSecret`
configurée. Maintenez le contenu des identifiants hors des sorties de
diagnostic.

### Problème : Échec de la découverte de services {#issue-service-discovery-failing}

```bash
kubectl --context staging -n myapp get services
kubectl --context staging -n myapp get endpointslices
kubectl --context staging -n myapp get networkpolicies
```

## Guides associés {#related-guides}

- [Gestion des serveurs](./server-management.md)
- [Travailler entre environnements](./multi-environment.md)
- [Gestion des erreurs](../advanced/error-handling.md)
