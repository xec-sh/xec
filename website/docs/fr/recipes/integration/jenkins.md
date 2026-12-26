---
title: "Recette d'intégration Jenkins"
description: "Utiliser la même tâche de vérification Xec dans les pipelines Jenkins déclaratifs et scriptés."
slug: "/fr/docs/recipes/integration/jenkins"
locale: "fr"
canonicalId: "recipes/integration/jenkins"
canonicalSha256: "eea4b669745d8c40"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Recette d'intégration Jenkins {#jenkins-integration-recipe}

## Référence d'implémentation {#implementation-reference}

`apps/xec/src/commands/run.ts` implémente le point d'entrée de script ; `packages/ops/src/pipeline/index.ts` fournit les étapes et résultats partagés.

## Vue d'ensemble {#overview}

Jenkins sélectionne les agents, les identifiants et les limites des jobs. Utilisez la [tâche ci partagée](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline) pour offrir aux développeurs et à Jenkins une liste unique de vérifications. Choisissez l'un des styles de pipeline ci-dessous.

## Pipeline déclaratif {#declarative-pipeline}

### Pipeline Jenkins de base {#basic-jenkins-pipeline}

Provisionnez un agent étiqueté `node24` avec Node 24 et les outils requis. Ces exemples utilisent npm. Commitez les [paramètres de registre du projet](../../introduction/installation.md#project-installation), une dépendance `@xec-sh/cli` épinglée et le fichier de verrouillage npm.

```groovy
pipeline {
  agent { label 'node24' }
  options {
    disableConcurrentBuilds()
    timeout(time: 30, unit: 'MINUTES')
  }
  stages {
    stage('Install') { steps { sh 'npm ci' } }
    stage('Verify') { steps { sh 'npx --no-install xec run ci' } }
  }
}
```

Cet exemple utilise des étapes d'agent Unix. Utilisez l'étape Jenkins `bat` ou `powershell` sur un agent Windows. Consultez la [syntaxe de pipeline Jenkins](https://www.jenkins.io/doc/book/pipeline/syntax/) pour les directives et plugins installés.

## Pipeline avancé avec Docker {#advanced-pipeline-with-docker}

### Pipeline Docker multi-étapes {#multi-stage-docker-pipeline}

Utilisez un agent compatible Docker validé lorsque l'application construit ou déploie réellement des images. Conservez l'empreinte d'image et l'acceptation des artefacts dans le script de déploiement Xec de l'application. Exécuter Xec à l'intérieur d'un conteneur n'accorde pas automatiquement un accès sûr au démon Docker de l'hôte.

## Pipeline scripté {#scripted-pipeline}

### Génération dynamique de pipeline {#dynamic-pipeline-generation}

```groovy
node('node24') {
  checkout scm
  stage('Install') { sh 'npm ci' }
  stage('Verify') { sh 'npx --no-install xec run ci' }
}
```

Limitez les étapes sélectionnées dynamiquement aux données validées du projet. Ne construisez pas de code shell à partir du texte d'une pull request.

## Bibliothèque partagée Jenkins {#jenkins-shared-library}

### Bibliothèque de pipeline Xec {#xec-pipeline-library}

Conservez la sélection des agents et la liaison des identifiants dans la bibliothèque partagée. Appelez `npx --no-install xec run ci` depuis le projet extrait. Modifier les vérifications ne nécessite alors qu'une seule revue dans le dépôt du projet.

## Pipeline Blue Ocean {#blue-ocean-pipeline}

### Configuration visuelle de pipeline {#visual-pipeline-configuration}

Nommez les étapes Jenkins selon des frontières significatives telles que l'installation, la vérification et l'activation. Les événements de pipeline structurés de Xec décrivent les étapes à l'intérieur d'un stade. Un visualiseur modifie la présentation, pas le contrat d'exécution.

## Jenkins Configuration as Code {#jenkins-configuration-as-code}

### JCasC avec les jobs Xec {#jcasc-with-xec-jobs}

Gérez les étiquettes d'agents, les identifiants et la configuration des jobs via Jenkins Configuration as Code et les plugins de jobs installés. Xec ne fournit pas de schéma JCasC distinct. Validez la configuration par rapport aux versions exactes des plugins sur ce contrôleur.

## Gestion des identifiants {#credentials-management}

### Utilisation des identifiants Jenkins {#using-jenkins-credentials}

Dans un job protégé distinct, ne liez les identifiants que pendant l'exécution de la [commande de projet](../../commands/custom/creating-commands.md) approuvée. Cet exemple suppose une commande `activate` définie par le projet qui vérifie une version de préproduction validée. N'exécutez jamais ce job sur un extrait non fiable.

```groovy
node('node24') {
  checkout scm
  sh 'npm ci'
  withCredentials([string(credentialsId: 'staging-deploy-token', variable: 'DEPLOY_TOKEN')]) {
    sh 'npx --no-install xec activate'
  }
}
```

La commande lit `process.env.DEPLOY_TOKEN` et doit l'exclure des journaux. Les autorisations de déploiement continuent d'appartenir au fournisseur configuré.

## Suivi des performances {#performance-monitoring}

### Collecte de métriques de pipeline {#pipeline-metrics-collection}

Enregistrez la durée et le code de sortie de l'étape de vérification. Lorsque le job utilise déjà un [pipeline Ops](../../ops/pipeline.md), son résultat d'exécution inclut également `duration`, `status` et un détail par étape. Collectez ces éléments depuis l'invocation d'origine. Préservez un résultat en échec même si le téléversement des métriques réussit.

## Agents Jenkins avec Xec {#jenkins-agents-with-xec}

### Configuration d'agent Docker {#docker-agent-configuration}

Construisez l'image de l'agent à partir d'une base Node 24 validée et épinglez son empreinte dans Jenkins. Installez les dépendances du projet avec le fichier de verrouillage dans le job. Conservez les identifiants SSH, de registre et de cloud en dehors de l'image.

### Agent Kubernetes {#kubernetes-agent}

Le plugin Kubernetes de Jenkins est propriétaire du pod de l'agent. Son compte de service doit correspondre aux accès requis par le job, et ses limites de ressources doivent refléter la concurrence déclarée. Un agent Kubernetes n'est pas automatiquement une cible de déploiement.

## Configuration Xec pour Jenkins {#xec-configuration-for-jenkins}

Avant de modifier la configuration de l'agent, reproduisez le job depuis la racine du dépôt sur la même version de Node.

```bash
npm ci
npx --no-install xec inspect tasks
npx --no-install xec run ci
```

Si `ci` est manquant, vérifiez la déclaration de la tâche et le répertoire de travail.

## Caractéristiques de performance {#performance-characteristics}

### Performances du pipeline {#pipeline-performance}

Mesurez séparément l'installation des paquets, la compilation, les tests et le transfert. Réutilisez les artefacts vérifiés et les caches de téléchargement de paquets sans mettre en cache les identifiants ni d'état d'installation mutable.

### Conseils d'optimisation {#optimization-tips}

Parallélisez les jobs de vérification indépendants dans les limites de capacité de l'agent. Sérialisez les mutations sur une même installation. N'exécutez pas simultanément une matrice Jenkins et un pool interne non borné de travailleurs sur la même machine.

## Dépannage {#troubleshooting}

### Problèmes fréquents {#common-issues}

Vérifiez la version de Node de l'agent, l'installation du fichier de verrouillage, la racine du projet et la portée des identifiants du fournisseur. Si un job est interrompu, attendez le nettoyage détenu par l'opération et inspectez l'état enregistré de la cible avant de relancer un déploiement.

## Recettes connexes {#related-recipes}

- [GitHub Actions](github-actions.md)
- [GitLab CI](gitlab-ci.md)
- [Déploiement Docker](../deployment/docker-deploy.md)

## Voir aussi {#see-also}

- [API Pipeline](../../ops/pipeline.md)
- [Commande CLI Run](../../commands/built-in/run.md)
