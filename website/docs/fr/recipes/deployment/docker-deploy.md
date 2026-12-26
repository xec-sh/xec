---
title: "Déploiement de conteneurs Docker"
description: "Déployer des images de conteneurs immuables avec préparation et récupération explicites"
slug: "/fr/docs/recipes/deployment/docker-deploy"
locale: "fr"
canonicalId: "recipes/deployment/docker-deploy"
canonicalSha256: "906d0396dcf29228"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Déploiement de conteneurs Docker {#docker-container-deployment}

## Problème {#problem}

Déployer une image de conteneur exacte tout en préservant les données persistantes et en conservant une image de récupération utilisable.

## Solution {#solution}

Laissez Docker Compose gérer la déclaration des services et Xec gérer l'exécution des commandes ainsi que la validation. Utilisez un condensat (digest) d'image enregistré, un projet Compose nommé et une véritable vérification de santé applicative. Un conteneur en cours d'exécution n'est pas automatiquement sain.

## Exemple rapide {#quick-example}

```typescript
const image = process.env.APP_IMAGE;
if (!image || !/@sha256:[a-f0-9]{64}$/.test(image)) throw new Error('APP_IMAGE must be a pinned image digest');
const docker = $.env({ APP_IMAGE: image });
await docker`docker compose --project-name myapp -f compose.production.yaml pull`;
await docker`docker compose --project-name myapp -f compose.production.yaml up -d --wait --wait-timeout 120`;
await docker`npm run verify:container-release -- ${image}`;
```

Le projet fournit `verify:container-release`, qui vérifie l'identité et le comportement de l'application servie. L'[option wait de Compose](https://docs.docker.com/reference/cli/docker/compose/up/) utilise le contrat de santé déclaré du service.

## Recettes complètes de déploiement Docker {#complete-docker-deployment-recipes}

### Configuration {#configuration}

```yaml
# compose.production.yaml — the Node application exposes /health.
services:
  app:
    image: ${APP_IMAGE:?Set the accepted image digest}
    ports:
      - 127.0.0.1:3000:3000
    restart: unless-stopped
    healthcheck:
      test:
        - CMD
        - node
        - --input-type=module
        - -e
        - "const r = await fetch('http://127.0.0.1:3000/health', {signal: AbortSignal.timeout(2000)}); if (!r.ok) process.exitCode = 1"
      interval: 5s
      timeout: 3s
      retries: 12
```

Ajoutez les volumes, limites et secrets applicatifs vérifiés à la déclaration du projet. Ne placez ni mot de passe de base de données ni image mutable `latest` dans un exemple réutilisable.

### Construction Docker multi-étapes et déploiement {#multi-stage-docker-build-and-deploy}

Construisez une fois avec le Dockerfile multi-étapes de l'application, puis publiez cet artefact. Le commit source sert d'étiquette pour la découverte ; résolvez et enregistrez le digest du registre avant le déploiement.

```typescript
const repository = process.env.IMAGE_REPOSITORY;
const commit = (await $`git rev-parse HEAD`.text()).trim();
if (!repository || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Repository and full commit are required');
const image = `${repository}:${commit}`;
await $`docker build --tag ${image} .`;
await $`docker push ${image}`;
console.log(`Published ${image}; resolve its registry digest for APP_IMAGE`);
```

Le Dockerfile et le fichier de verrouillage (lockfile) sont responsables de l'installation des dépendances et des entrées de construction. Xec ne génère pas de second processus de construction applicative.

### Déploiement Blue-Green {#blue-green-deployment}

Le déploiement Blue-Green nécessite deux emplacements de service indépendants, un basculement de trafic vérifié et un drainage des connexions. Conservez ces définitions dans l'orchestrateur de l'application. Les hooks Deployer suivants coordonnent un protocole d'emplacements existant ; le nom de stratégie de Xec ne crée pas à lui seul un répartiteur de charge.

```typescript
import { Deployer } from '@xec-sh/ops';
const image = process.env.APP_IMAGE;
if (!image || !/@sha256:[a-f0-9]{64}$/.test(image)) throw new Error('Pin APP_IMAGE');
const result = await Deployer.create({
  name: 'container-slots', targets: ['myapp'], strategy: 'blue-green', timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await ctx.exec`npm run slot:prepare -- ${ctx.version}`; },
    deploy: async ctx => { await ctx.exec`npm run slot:activate -- ${ctx.version}`; },
    verify: async ctx => (await ctx.exec`npm run slot:verify -- ${ctx.version}`).ok,
    rollback: async ctx => { await ctx.exec`npm run slot:restore-reviewed`; }
  }
}).deploy(image);
if (!result.success) throw new Error(JSON.stringify(result));
```

Les scripts de paquet nommés doivent implémenter une identité d'emplacement durable, la vérification de disponibilité, le routage, le drainage et la récupération. Conservez l'emplacement précédent jusqu'à ce que la validation de l'application réussisse.

### Gestion du registre Docker {#docker-registry-management}

Authentifiez-vous à l'aide du mécanisme d'identifiants de l'exécuteur CI, puis utilisez la référence de dépôt épinglée. N'affichez pas les mots de passe et ne les intégrez pas dans une commande shell. Le retrait d'images relève d'une politique de rétention distincte ; ne purgez pas toutes les images de l'hôte et ne supprimez pas le précédent digest accepté dans le cadre du déploiement.

### Surveillance et journalisation des conteneurs {#container-monitoring-and-logging}

```typescript
await $`docker compose --project-name myapp -f compose.production.yaml ps`;
await $`docker compose --project-name myapp -f compose.production.yaml logs --tail 100 app`;
```

Utilisez la [recette de vérification de santé](../maintenance/health-checks.md) pour une disponibilité explicite et la [recette de journalisation](../maintenance/log-aggregation.md) pour l'attribution des sources.

## Exemples d'utilisation {#usage-examples}

```bash
APP_IMAGE=registry.example.com/myapp@sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef01234567 xec run scripts/deploy-container.ts
```

Enregistrez l'exemple rapide sous ce chemin et remplacez le digest d'illustration par le digest accepté du registre.

## Bonnes pratiques {#best-practices}

Gardez explicites l'identité de l'image, le nom du projet Compose et la propriété des volumes. Vérifiez la compatibilité des schémas avant de remplacer l'application. Préservez le digest précédent. `up` peut remplacer des conteneurs ; ce n'est pas intrinsèquement une opération sans interruption.

## Dépannage {#troubleshooting}

### Le conteneur ne démarre pas {#container-wont-start}

```bash
docker compose --project-name myapp -f compose.production.yaml ps
docker compose --project-name myapp -f compose.production.yaml logs --tail 100 app
```

Vérifiez le digest exact de l'image, la commande, l'environnement et la vérification de santé déclarée avant de modifier la politique de redémarrage.

### Utilisation élevée de la mémoire {#high-memory-usage}

Inspectez les métriques du conteneur cible et les limites configurées. Ne terminez pas les conteneurs d'un autre projet pour faire réussir un test.

### Problèmes réseau {#network-issues}

Vérifiez les réseaux déclarés, les publications sur boucle locale (loopback) et l'écouteur cible. Une connexion réseau Docker et une réponse de santé HTTP établissent des conditions différentes.

## Sujets connexes {#related-topics}

- [Déploiement Node.js](node-app-deploy.md)
- [Déploiement Kubernetes](k8s-deploy.md)
- [Sauvegarde et restauration](../maintenance/backup-restore.md)
