---
title: "Déploiement d'applications Node.js"
description: "Déployer des services Node.js avec des contrats explicites de version et d'acceptation"
slug: "/fr/docs/recipes/deployment/node-app-deploy"
locale: "fr"
canonicalId: "recipes/deployment/node-app-deploy"
canonicalSha256: "e0c36e193119b77b"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Déploiement d'applications Node.js {#nodejs-application-deployment}

## Problème {#problem}

Une mise à jour des sources, l'installation des dépendances, le basculement du processus et une application en bonne santé sont des états distincts. Le déploiement doit préserver cette distinction et fournir un chemin de récupération connu.

## Solution {#solution}

Utilisez le `Deployer` partagé pour coordonner les cibles. L'application reste propriétaire de l'installation de sa version, du gestionnaire de processus, de la compatibilité de la base de données et de l'enregistrement durable de la version précédente. Xec coordonne les hooks et rapporte le résultat de chaque cible ; il ne déduit pas ce protocole à partir d'un `git pull` ou d'un nom de processus.

## Exemple rapide {#quick-example}

La cible contient déjà les scripts de paquet validés `deploy:release` et `verify:release`. Passez un identifiant de version immuable plutôt que `latest`.

```typescript
const version = args[0];
if (!version || !/^[a-f0-9]{40}$/.test(version)) throw new Error('Pass a full release commit');
const server = $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app');
await server`npm run deploy:release -- ${version}`;
await server`npm run verify:release -- ${version}`;
```

Ces deux scripts de paquet doivent réellement installer/activer et vérifier cette version. Xec ne fournit pas de commandes portant ces noms propres à l'application.

## Recette complète de déploiement {#complete-deployment-recipe}

### Configuration {#configuration}

```yaml
version: '1.0'
targets:
  hosts:
    staging:
      type: ssh
      host: staging.example.com
      user: deploy
      hostKeyChecking: strict
    production:
      type: ssh
      host: production.example.com
      user: deploy
      hostKeyChecking: strict
tasks:
  deploy:
    description: Deploy and verify a prepared release
    params:
      - name: commit
        required: true
    command: xec run scripts/deploy.ts ${params.commit}
```

Provisionnez la clé d'hôte attendue et les identifiants avant l'exécution. Le point d'entrée de déploiement de l'application doit sérialiser les mises à jour concurrentes sur une même installation.

### Script de déploiement {#deployment-script}

```typescript
// scripts/deploy.ts
import { ConfigurationManager, TargetResolver, createTargetEngine, Deployer } from '@xec-sh/ops';
const version = args[0] ?? process.env.RELEASE_COMMIT;
const environment = process.env.DEPLOY_TARGET ?? 'staging';
if (environment !== 'staging' && environment !== 'production') throw new Error('Select staging or production');
if (!version || !/^[a-f0-9]{40}$/.test(version)) throw new Error('Pass a full release commit');
const config = new ConfigurationManager();
await config.load();
const target = await new TargetResolver(config.getConfig()).resolve(`hosts.${environment}`);
const server = (await createTargetEngine(target)).cd('/srv/app');
const result = await Deployer.create({
  name: 'node-service',
  targets: [target.id],
  strategy: 'rolling',
  maxConcurrent: 1,
  abortOnFirstFailure: true,
  timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await server`npm run deploy:prepare -- ${ctx.version}`.signal(ctx.signal); },
    deploy: async ctx => { await server`npm run deploy:activate -- ${ctx.version}`.signal(ctx.signal); },
    verify: async ctx => (await server`npm run verify:release -- ${ctx.version}`.signal(ctx.signal).nothrow()).ok,
    rollback: async ctx => { await server`npm run deploy:restore-reviewed`.signal(ctx.signal); }
  }
}).deploy(version);
console.log(result);
if (!result.success) throw new Error('Deployment failed; inspect target and rollback results');
```

`deploy:prepare` vérifie l'archive, la compatibilité et la version de récupération disponible sans basculer les processus. `deploy:activate` bascule l'installation. `verify:release` vérifie à la fois l'identité et le comportement. `deploy:restore-reviewed` restaure l'état durable précédemment accepté et le vérifie ; il doit rester sûr si la préparation a échoué avant l'activation. Définissez ces scripts dans le projet cible. Le résultat en mémoire de `Deployer` ne constitue pas un registre durable de versions.

### Vérifications pré-déploiement {#pre-deployment-checks}

Avant la première mutation, vérifiez l'identité de la cible, l'espace disque disponible, l'empreinte exacte de l'artefact, la compatibilité du schéma et l'artefact de récupération. Exécutez les vérifications déclarées du projet :

```typescript
const server = $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app');
await server`node --version`;
await server`npm run deploy:preflight`;
```

Ne réinstallez pas les dépendances de production dans le répertoire actif en guise de sonde préalable.

### Validation post-déploiement {#post-deployment-validation}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const expected = args[0];
if (!expected) throw new Error('Pass the expected release identity');
await HealthChecker.create().http('https://staging.example.com/health', { status: 200, timeout: 3000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 1000 });
await $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app')
  `npm run verify:release -- ${expected}`;
```

Un code HTTP 200 seul ne permet pas de distinguer la nouvelle version de l'ancien processus qui sert encore le trafic.

## Déploiement sans interruption de service {#zero-downtime-deployment}

La disponibilité dépend du contrat de disponibilité (readiness) de l'application, de la capacité de réserve, du drainage des connexions et de transitions d'état compatibles. Une stratégie progressive (`rolling`) ne contrôle que l'ordre des cibles ; elle ne peut pas transformer un processus unique ou une migration incompatible en une mise à jour sans interruption. Testez la transition réelle et la récupération avant d'offrir cette garantie.

## Déploiement basé sur Docker {#docker-based-deployment}

Utilisez la [recette de déploiement Docker](docker-deploy.md) pour une image immuable et un projet Compose explicite. Évitez de construire sur chaque hôte de production ou de réétiqueter une image inconnue comme version précédente.

## Exemples d'utilisation {#usage-examples}

```bash
xec run scripts/deploy.ts 0123456789abcdef0123456789abcdef01234567
```

L'identifiant d'exemple doit être remplacé par une véritable version préparée et disponible sur la cible.

## Bonnes pratiques {#best-practices}

Séparez la préparation, l'activation et l'acceptation. Conservez l'artefact précédent et la politique de récupération des données. Utilisez un verrou par installation, des opérations bornées et des vérifications explicites d'identité applicative. Ne relancez pas une mutation partiellement achevée tant que son résultat n'est pas connu.

## Modèles courants {#common-patterns}

### Configuration spécifique à l'environnement {#environment-specific-configuration}

Résolvez la configuration déclarée plutôt que d'interpréter le nom de l'environnement comme un nom d'hôte :

```typescript
import { ConfigurationManager, TargetResolver, createTargetEngine } from '@xec-sh/ops';
const environment = args[0];
if (environment !== 'staging' && environment !== 'production') throw new Error('Select staging or production');
const config = new ConfigurationManager();
await config.load();
const target = await new TargetResolver(config.getConfig()).resolve(`hosts.${environment}`);
const engine = await createTargetEngine(target);
await engine`hostname`;
```

Une cible de production manquante échoue ; elle ne sélectionne jamais silencieusement la machine locale.

### Déploiement parallèle {#parallel-deployment}

Pour des installations indépendantes, configurez `Deployer` avec `strategy: 'rolling'` et une limite `maxConcurrent` vérifiée. Les hooks doivent résoudre `ctx.target` vers le moteur de cette installation. Évitez un second `Promise.all` non borné autour d'un déploiement déjà géré.

### Déploiement séquentiel avec validation {#sequential-deployment-with-validation}

Utilisez `maxConcurrent: 1` et `abortOnFirstFailure: true`. La cible suivante ne démarre qu'une fois les hooks et la vérification de la cible précédente terminés ; une cible en échec et les cibles ignorées restent visibles dans le résultat.

## Dépannage {#troubleshooting}

### Échec du déploiement {#deployment-fails}

Inspectez le résultat et la cible nommée avant de réessayer :

```typescript
await $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app')`npm run deploy:status`;
```

La commande `deploy:status` de l'application doit identifier la version sélectionnée et toute transition incomplète.

### Procédure de retour arrière (rollback) {#rollback-procedure}

Utilisez la version de récupération enregistrée et son artefact vérifié, pas une révision Git devinée. Le hook de retour arrière dispose de sa propre portée de récupération bornée et son échec est signalé séparément. Restaurer le code n'annule pas les modifications de base de données ; les migrations de données incompatibles nécessitent leur propre plan de récupération.

## Sujets connexes {#related-topics}

- [Déploiement Docker](docker-deploy.md)
- [Vérifications de santé](../maintenance/health-checks.md)
- [Sauvegarde et restauration](../maintenance/backup-restore.md)
- [API de déploiement](../../ops/deploy.md)
