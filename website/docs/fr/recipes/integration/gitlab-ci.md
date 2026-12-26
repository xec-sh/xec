---
title: "Recette d'intégration GitLab CI"
description: "Réutiliser une tâche de vérification Xec verrouillée et conserver l'accès à la production dans un job GitLab séparé."
slug: "/fr/docs/recipes/integration/gitlab-ci"
locale: "fr"
canonicalId: "recipes/integration/gitlab-ci"
canonicalSha256: "d3f5575cf9148cfa"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Recette d'intégration GitLab CI {#gitlab-ci-integration-recipe}

## Référence d'implémentation {#implementation-reference}

La [commande run](../../commands/built-in/run.md) exécute la tâche du projet.
Pour des dépendances explicites entre opérations dans un job, utilisez l'[API Pipeline](../../ops/pipeline.md).

## Vue d'ensemble {#overview}

Déclarez la [tâche ci partagée](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)
dans `.xec/config.yaml`. Cet exemple utilise npm. Versionnez les
[paramètres de registre du projet](../../introduction/installation.md#project-installation),
`package.json` avec une dépendance exacte vers la CLI et `package-lock.json`. GitLab
fournit les runners, les artefacts de job, les variables protégées et la planification.

## Configuration GitLab CI de base {#basic-gitlab-ci-configuration}

### Pipeline simple avec Xec {#simple-pipeline-with-xec}

```yaml
image: node:24-bookworm-slim
stages: [verify, deploy]
variables:
  npm_config_cache: $CI_PROJECT_DIR/.npm
default:
  before_script:
    - npm ci
  cache:
    key:
      files: [package-lock.json]
    paths: [.npm/]
verify:
  stage: verify
  script:
    - npx --no-install xec run ci
```

Épinglez le condensat (*digest*) de l'image runner sélectionnée pour garantir des entrées CI immuables. Validez les modifications de workflow avec les [outils de configuration CI de GitLab](https://docs.gitlab.com/ci/yaml/).

## Configuration avancée du pipeline {#advanced-pipeline-configuration}

### Déploiement multi-environnements {#multi-environment-deployment}

L'exemple ci-dessous suppose une commande de projet protégée nommée `activate`.
Enregistrez-la uniquement lorsqu'un producteur d'artefacts peut fournir la version approuvée et son condensat. La tâche de vérification ci-dessus exécute des tests et ne crée aucune release.

```yaml
# Additional job in the pipeline above.
deploy-production:
  stage: deploy
  needs: [verify]
  environment: production
  resource_group: production
  rules:
    - if: '$CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH'
      when: manual
  script:
    - npx --no-install xec activate
  variables:
    RELEASE_COMMIT: $CI_COMMIT_SHA
    DEPLOY_TARGET: production
```

La commande doit rejeter toute preuve de release manquante et vérifier l'artefact avant l'activation. Configurez les identifiants protégés et l'environnement de déploiement avant d'activer le job. Le groupe de ressources (`resource_group`) sérialise les jobs au sein de ce projet.

## Configuration du GitLab Runner {#gitlab-runner-configuration}

### Configuration de l'exécuteur Docker {#docker-executor-setup}

Sélectionnez une image runner Node 24 maintenue disposant des outils requis par le job. Une image Node n'inclut pas automatiquement Docker, kubectl, Helm ou les CLI cloud. Fournissez-les via l'image vérifiée du runner plutôt que d'installer des outils mutables dans chaque script.

### Exécuteur Kubernetes {#kubernetes-executor}

Le runner est propriétaire de l'identité de son pod et de ses limites de ressources. Accordez au job uniquement l'accès aux espaces de noms requis par son déploiement. Ne montez pas une socket Docker hôte sans restriction ni un kubeconfig `cluster-admin` simplement pour exécuter Xec.

## Gestion des secrets {#secret-management}

### Utilisation des variables GitLab CI {#using-gitlab-ci-variables}

```typescript
// Inside the project's activation command
const commit = process.env.RELEASE_COMMIT;
const target = process.env.DEPLOY_TARGET;
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('A full release commit is required');
if (target !== 'staging' && target !== 'production') throw new Error('Select a declared deployment target');
console.log(`Prepared inputs for ${target} at ${commit}`);
```

Utilisez des variables protégées, masquées ou de type fichier pour les identifiants selon le cas ; n'imprimez pas leurs valeurs et ne videz pas l'environnement du processus.

### Intégration Vault {#vault-integration}

Utilisez l'intégration de secrets externes configurée sur le runner pour matérialiser un identifiant à portée limitée. Xec consomme le fichier ou la variable d'environnement résultant. L'échange de jetons, l'audience et la politique de confiance appartiennent à cette intégration ; un script ne doit pas inventer un chemin de lecture Vault non authentifié.

## Surveillance et notifications {#monitoring-and-notifications}

### Notifications d'état du pipeline {#pipeline-status-notifications}

Privilégiez l'intégration de notification du fournisseur. Un webhook personnalisé doit vérifier sa réponse et garder l'URL hors des journaux :

```typescript
const webhook = process.env.STATUS_WEBHOOK;
if (!webhook) throw new Error('STATUS_WEBHOOK is required');
const response = await fetch(webhook, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ project: process.env.CI_PROJECT_PATH, pipeline: process.env.CI_PIPELINE_ID, status: process.env.CI_JOB_STATUS }),
  signal: AbortSignal.timeout(5000)
});
if (!response.ok) throw new Error(`Notification failed (${response.status})`);
```

Exécutez ceci dans la phase de finalisation du fournisseur ; ne laissez pas une notification réussie masquer l'échec initial du job.

## Stratégies de mise en cache {#caching-strategies}

### Configuration efficace du cache {#efficient-caching-configuration}

Mettez en cache les téléchargements du gestionnaire de paquets à l'aide de la clé du fichier de verrouillage, comme ci-dessus. Gardez les identifiants et l'état mutable de déploiement hors du cache. Un cache restauré ne remplace ni l'installation via le fichier de verrouillage ni la vérification de l'artefact.

## Optimisation des performances {#performance-optimization}

### Exécution parallèle des jobs {#parallel-job-execution}

Utilisez des jobs GitLab pour des fragments OS/runtime ou de tests indépendants, et le `Pipeline` Xec partagé pour les étapes au sein d'un job. Évitez de multiplier les deux niveaux de concurrence au-delà de la capacité du runner.

## Fonctionnalités spécifiques à GitLab {#gitlab-specific-features}

### Pipelines de Merge Request {#merge-request-pipelines}

Exécutez la vérification sur les merge requests sans exposer les identifiants de production. Un pipeline de merge request ne constitue pas une autorisation de déployer sa source vers un environnement protégé.

### Pipelines enfants dynamiques {#dynamic-child-pipelines}

Générez la configuration enfant uniquement à partir de données vérifiées du dépôt et validez-la avec l'analyseur de GitLab. Conservez l'exécution des tâches Xec dans le point d'entrée de script explicite du job enfant ; n'évaluez pas une configuration arbitraire comme du JavaScript.

## Configuration Xec pour GitLab {#xec-configuration-for-gitlab}

Après l'installation avec `npm ci`, prévisualisez la même tâche depuis la racine du projet.

```bash
npx --no-install xec run ci --dry-run
npx --no-install xec run ci
```

Conservez la liste des vérifications dans la tâche. Le job GitLab définit quand elle s'exécute et qui peut en consommer les résultats.

## Caractéristiques de performance {#performance-characteristics}

### Performance du pipeline {#pipeline-performance}

Mesurez séparément les durées d'installation, de build, de test et de livraison. Réutilisez un artefact accepté après vérification au lieu de répéter le build lors de la publication.

### Exécution des jobs {#job-execution}

Définissez les délais limites des jobs du fournisseur et les délais d'expiration des opérations en fonction du travail mesuré. L'annulation doit attendre la fin du nettoyage des processus détenus avant qu'un autre job ne réutilise la même installation.

## Dépannage {#troubleshooting}

### Problèmes courants {#common-issues}

Une CLI manquante indique une installation incomplète du fichier de verrouillage. Un échec de résolution de cible indique une configuration de projet manquante. Un échec d'autorisation cloud relève du contrat d'identifiants du job. Diagnostiquez la couche en échec plutôt que de relancer l'ensemble du déploiement.

## Recettes associées {#related-recipes}

- [GitHub Actions](github-actions.md)
- [Jenkins](jenkins.md)
- [Déploiement Node.js](../deployment/node-app-deploy.md)

## Voir aussi {#see-also}

- [API Pipeline](../../ops/pipeline.md)
- [Configuration](../../configuration/overview.md)
