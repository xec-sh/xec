---
sidebar_position: 2
title: "Construire des pipelines CI/CD"
description: "Exécuter une même tâche Xec localement et en CI, tester son chemin d'échec et transmettre un artefact accepté au déploiement."
slug: "/fr/docs/guides/automation/ci-cd-pipelines"
locale: "fr"
canonicalId: "guides/automation/ci-cd-pipelines"
canonicalSha256: "1805ec7df5212c34"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
  - .xec/commands/verify.ts
  - .xec/tests/first-automation.test.js
---

# Construire des pipelines CI/CD {#building-cicd-pipelines}

Donnez aux contributeurs et à l'exécuteur CI la même commande,
`pnpm exec xec run ci`. Commencez par une tâche ordonnée. Ajoutez une commande de
projet lorsque vous avez besoin d'une interface typée, d'un graphe de dépendances
ou d'un rapport lisible par machine.

## Pourquoi Xec pour le CI/CD ? {#why-xec-for-cicd}

Un relecteur doit pouvoir reproduire un job en échec à partir du même commit et
du même fichier de verrouillage. Le dépôt définit ce qu'il faut vérifier. Le
fournisseur CI fournit l'exécuteur, l'événement, les permissions et le stockage
d'artefacts. Un système de build de paquets tel que Turbo peut continuer à
gérer l'ordonnancement et le cache de l'espace de travail.

## Structure de pipeline de base {#basic-pipeline-structure}

### Pipeline de build simple {#simple-build-pipeline}

Utilisez un projet Node contenant `src/index.mjs` et `test/unit.test.mjs`. Si
vous venez de terminer la [vérification du catalogue](./first-automation.md),
vous pouvez conserver sa tâche `check` et utiliser `task: check` à la place de
l'étape de test unitaire ci-dessous. Pour l'exemple tel qu'il est écrit, les
deux fichiers sont requis. Suivez
[l'installation projet](../../introduction/installation.md#project-installation)
pour épingler la CLI publiée et commiter le fichier de verrouillage. Fusionnez
les tâches suivantes dans `.xec/config.yaml`.

```yaml
version: '1.0'
tasks:
  ci:syntax:
    command: node --check src/index.mjs
  ci:unit:
    command: node --test test/unit.test.mjs
  ci:
    description: Check syntax before starting unit tests
    timeout: 2m
    steps:
      - name: Check source
        task: ci:syntax
      - name: Run unit tests
        task: ci:unit
```

Exécutez depuis la racine du dépôt. Sur un clone neuf, installez d'abord les
dépendances verrouillées.

```bash
pnpm install --frozen-lockfile
pnpm exec xec run ci --dry-run
pnpm exec xec run ci
```

L'aperçu décrit les étapes configurées sans exécuter les tests. Pour vérifier la
gestion des échecs dans une copie jetable, introduisez une erreur de syntaxe
dans `src/index.mjs`. La commande doit échouer avant le démarrage de
l'exécuteur de tests. Corrigez l'erreur et relancez. Pour isoler une suite en
échec, utilisez `pnpm exec xec run ci:unit`.

### Pipeline avec étapes {#pipeline-with-stages}

Les étapes s'exécutent dans l'ordre et s'arrêtent par défaut sur un échec non
géré. Donnez un délai d'expiration à chaque tâche enfant si son exécutable a
besoin d'une échéance spécifique. Fixez un budget distinct pour l'ensemble du
job CI. Si votre projet dispose déjà d'une commande de build, appelez-la une
fois dans la tâche après les vérifications. Pour un espace de travail doté d'un
graphe de build, laissez son outil de build résoudre les prérequis.

Utilisez les [tâches multi-étapes](../../configuration/tasks/multi-step-tasks.md)
pour des vérifications ordonnées ou des groupes indépendants. Pour des
dépendances entre des étapes particulières, utilisez `Pipeline` de
`@xec-sh/ops/pipeline` dans une commande de projet.
[L'exemple de test](./testing.md#test-suite-manager) montre comment tester un
échec de dépendance sans exécuteur CI.

## Intégration GitHub Actions {#github-actions-integration}

### Action GitHub propulsée par Xec {#xec-powered-github-action}

La [recette GitHub Actions](../../recipes/integration/github-actions.md#complete-cicd-workflow)
récupère les sources, provisionne la chaîne d'outils, installe à partir du
fichier de verrouillage figé et exécute `ci`. Toute modification de la suite
appartient à la tâche.

### Script de pipeline CI {#ci-pipeline-script}

Pour un exemple avec options, le dépôt Xec enregistre `verify` dans
`.xec/commands/verify.ts`. Dans un clone de Xec dont les dépendances sont
installées, inspectez les deux plans.

```bash
pnpm exec xec verify --dry-run
pnpm exec xec verify --ci --dry-run
```

Le plan local vérifie les types du projet et exerce la commande de vérification
ainsi que les exemples d'introduction. Le plan CI ajoute la construction des
paquets et les fixtures de publication. Exécutez l'un ou l'autre plan en
retirant `--dry-run`. Les deux commandes s'arrêtent en cas d'échec.
`pnpm exec xec verify --audit` est une vérification en ligne distincte auprès
d'OSV. Prévisualisez-la avec `--audit --dry-run` avant de l'utiliser dans un
job restreint. Ces options appartiennent à la commande de ce dépôt. Définissez
vos propres commandes sous
[`.xec/commands`](../../commands/custom/creating-commands.md).

## Déploiements multi-environnements {#multi-environment-deployments}

### Pipeline de déploiement progressif {#progressive-deployment-pipeline}

1. Construisez le candidat une seule fois. Enregistrez le commit source, la
   chaîne d'outils et le condensat (digest) de l'artefact.
2. Testez l'artefact réel. Conservez les résultats avec son condensat.
3. Exigez une approbation pour la cible prévue et la révision précédente.
   Vérifiez le condensat après transfert et avant activation.
4. Vérifiez la révision servie et la santé sur la première cible avant
   d'admettre les suivantes.
   [Répétez localement un canary en échec](./deployment.md#simple-file-based-deployment).

## CI/CD basé sur Docker {#docker-based-cicd}

### Construire et tester dans des conteneurs {#building-and-testing-in-containers}

Utilisez une image de build approuvée et un espace de travail isolé par job.
Exécutez la même tâche à l'intérieur de l'image. Séparez les dépendances natives
selon le système d'exploitation, l'architecture et les versions d'exécution. Un
test de fumée de l'image finale doit démarrer son véritable point d'entrée et
vérifier sa disponibilité avant que le job n'enregistre le condensat de l'image.

### Pipeline de déploiement Kubernetes {#kubernetes-deployment-pipeline}

Fournissez à un job de déploiement protégé le condensat d'image accepté ainsi que
le cluster, l'espace de noms et la charge de travail exacts. Laissez le
contrôleur du cluster effectuer le déploiement. Observez la génération demandée
et les réplicas prêts avant de marquer le job comme réussi. Gardez les
identifiants de déploiement hors des jobs de pull request.

## Fonctionnalités avancées de pipeline {#advanced-pipeline-features}

### Exécution conditionnelle {#conditional-execution}

Dans `Pipeline`, une `condition` fausse produit une étape ignorée marquée comme
réussie. Les étapes en aval peuvent tout de même s'exécuter. Un prérequis en
échec ignore normalement ses dépendants avec `success: false`. Lorsqu'une
approbation est obligatoire, exigez une preuve positive avant l'action de
déploiement. Une vérification ignorée ne peut pas la fournir.

### Tests matriciels {#matrix-testing}

Utilisez une matrice du fournisseur pour provisionner différentes versions de
Node ou différents systèmes d'exploitation. Utilisez une `matrix` de `Pipeline`
pour les combinaisons d'entrées pouvant partager un exécuteur. Les variantes
s'exécutent séquentiellement au sein de leur groupe d'étapes. L'option
`concurrency` limite les groupes simultanés.

### Supervision du pipeline {#pipeline-monitoring}

`Pipeline.run` accepte un observateur `onEvent` pour `step-start`,
`step-output` et `step-complete`. Gardez les sorties sensibles hors des
journaux. Un observateur en échec peut rejeter l'exécution. Pour les résultats
retournés, vérifiez `success`, `status` et chaque étape individuelle avant
d'accepter un artefact.

## Intégration avec les plateformes CI/CD {#integration-with-cicd-platforms}

### Intégration GitLab CI {#gitlab-ci-integration}

Dans un job disposant des versions épinglées de Node et pnpm, utilisez
l'installation figée et `pnpm exec xec run ci` comme les deux commandes du job.
Conservez les rapports jetables dans le répertoire d'artefacts du job et
limitez toute variable protégée au déploiement.

### Pipeline Jenkins {#jenkins-pipeline}

Utilisez les mêmes commandes dans un espace de travail d'agent propre. Laissez
l'étape shell propager le code de sortie. Si le job capture un statut numérique,
faites échouer explicitement l'étape sur toute valeur non nulle. Collectez les
rapports dans la phase de finalisation du job.

## Bonnes pratiques {#best-practices}

### 1. Pipeline en tant que code {#1-pipeline-as-code}

Relisez ensemble la tâche, les commandes du projet et le fichier de verrouillage.
Faites figurer la commande de reproduction la plus courte dans la sortie du job
en échec.

### 2. Configuration de l'environnement {#2-environment-configuration}

Déclarez les versions d'exécution et les exigences de service. Réservez des
ports, des répertoires temporaires et des noms de base de données distincts pour
les exécutions concurrentes.

### 3. Gestion des secrets {#3-secrets-management}

Utilisez des lectures anonymes pour les dépendances publiques. Ne fournissez
une identité de publication qu'à l'opération de téléversement protégée. Traitez
le code issu d'une pull request comme non fiable.

### 4. Gestion des artefacts {#4-artifact-management}

Conservez les octets acceptés et leurs enregistrements de vérification à travers
les tentatives. Pour les publications de paquets, utilisez
[l'API release d'Ops](../../ops/release.md) afin de préparer, publier et
réconcilier le même lot. Un succès de cache seul ne saurait établir
l'acceptation.

## Dépannage {#troubleshooting}

### Problèmes courants {#common-issues}

| Symptôme | Première vérification |
| --- | --- |
| Tâche manquante | Confirmez la racine du clone et le nom de la tâche dans `.xec/config.yaml`. |
| L'aperçu a réussi mais l'exécution a échoué | Inspectez la première commande réelle, les outils installés et les fixtures de test. |
| Une vérification requise a été ignorée | Examinez le résultat de la dépendance, les conditions et le statut d'annulation. |
| L'activation a expiré | Lisez l'opération d'origine et la révision servie avant d'envisager une nouvelle tentative. |

## Étapes suivantes {#next-steps}

- [Concevoir un workflow de projet](./workflow-design.md)
- [Automatisation des tests](./testing.md)
- [API Pipeline](../../ops/pipeline.md)

## Résumé {#summary}

La même commande du dépôt doit reproduire localement un échec CI. Le déploiement
reprend la sortie vérifiée de cette commande et enregistre ce qui a atteint
chaque cible.
