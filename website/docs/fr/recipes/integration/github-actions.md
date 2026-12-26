---
title: "Intégration GitHub Actions"
description: "Initialiser un projet Xec verrouillé sur un exécuteur GitHub et appeler la même tâche de vérification que localement."
slug: "/fr/docs/recipes/integration/github-actions"
locale: "fr"
canonicalId: "recipes/integration/github-actions"
canonicalSha256: "e07200996bef6dec"
source_files:
  - .github/actions/setup-pnpm/action.yml
  - .github/actions/setup-pnpm/setup.mjs
  - .github/workflows/test.yml
  - .xec/commands/verify.ts
  - apps/xec/src/commands/run.ts
---

# Intégration GitHub Actions {#github-actions-integration}

## Problème {#problem}

Un test ajouté à la commande locale d'un développeur peut disparaître de la CI si un workflow maintient une seconde liste de vérifications. Donnez au job un point d'entrée projet unique et conservez la configuration de l'exécuteur dans GitHub Actions.

## Solution {#solution}

Utilisez un fichier `.xec/config.yaml` versionné pour les vérifications et une dépendance de développement verrouillée sur `@xec-sh/cli`. Une pull request peut ainsi exercer le même code avec un accès en lecture seule au dépôt et sans identifiants de publication.

## Exemple rapide {#quick-example}

Commencez par la [tâche `ci`](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline). Après le checkout et une installation figée (`frozen`), invoquez-la en une seule étape.

```yaml
- name: Verify the checkout
  run: pnpm exec xec run ci
```

`ci` est le nom de la tâche du projet. Dans un dépôt disposant d'une commande de vérification typée, utilisez plutôt son interface déclarée. Par exemple, le dépôt Xec utilise `pnpm exec xec verify --ci` pour ses vérifications d'automatisation.

## Recettes GitHub Actions complètes {#complete-github-actions-recipes}

### Configuration de l'action Xec {#xec-action-setup}

L'[action setup-pnpm](https://github.com/xec-sh/xec/tree/main/.github/actions/setup-pnpm) s'exécute avec les modules natifs de Node avant que Xec ne soit installé. Elle lit la version exacte de `packageManager` dans le `package.json` du projet extrait et exige une entrée correspondante dans le premier document de `pnpm-lock.yaml`. La plateforme et l'architecture de l'exécuteur sélectionnent l'archive `@pnpm/exe.*`. L'action la télécharge de manière anonyme depuis `https://registry.omnitron.dev/`, vérifie le SHA-512 avant extraction et contrôle la version de l'exécutable.

Exécutez d'abord `actions/setup-node`. Omettez les identifiants du registre et lancez l'installation figée à l'étape **suivante** afin qu'elle voie le nouveau `PATH` et la configuration npm isolée. Pour les dépendances natives sous Linux, définissez `node-gyp: 'true'` sous `with` afin d'utiliser le shim et les en-têtes livrés avec le runtime Node sélectionné. Les autres plateformes ignorent cette option.

L'exemple utilise l'action issue d'un commit Xec relu. Vous pouvez la réutiliser sans copier de scripts dans votre dépôt. Dans Xec même, les workflows utilisent `./.github/actions/setup-pnpm` pour tester la révision extraite. Configurez l'[accès au registre](../../introduction/installation.md#project-installation) et commitez le fichier de verrouillage avant d'activer le workflow.

### Flux de travail CI/CD complet {#complete-cicd-workflow}

Enregistrez sous `.github/workflows/ci.yml` dans le projet contenant la tâche `ci`. Ce job couvre la validation. Conservez le déploiement dans un job protégé qui consomme un artefact accepté issu du commit relu.

```yaml
name: Verify project
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

permissions:
  contents: read

jobs:
  verify:
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    strategy:
      fail-fast: false
      matrix:
        node: ['22.23.4', '24.13.0']
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          persist-credentials: false
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce
        with:
          node-version: ${{ matrix.node }}
          package-manager-cache: false
      - uses: xec-sh/xec/.github/actions/setup-pnpm@e35983cf7c5ac9a5758e99f61207b5c2121bbdf6
      - name: Install dependencies
        run: pnpm install --frozen-lockfile
      - name: Verify the checkout
        run: pnpm exec xec run ci
```

L'exemple épingle les révisions des actions. Passez en revue ces épinglages ainsi que la matrice Node en parallèle des évolutions des runtimes pris en charge par le projet.

### Scripts Xec pour CI/CD {#xec-scripts-for-cicd}

Lorsqu'une tâche nécessite des options typées ou une sortie structurée, enregistrez une commande dans `.xec/commands/`. Laissez la commande gérer la validation des arguments, l'ordre des étapes, les échéances et la propagation des échecs. Inspectez son aide générée avant de l'utiliser dans un job. Une commande d'automatisation peut rapporter un plan sans l'exécuter si le projet implémente cette option.

### Tests matriciels {#matrix-testing}

Chaque job de la matrice installe le graphe verrouillé sur son propre runtime. Avec `fail-fast: false`, un échec sur une version plus ancienne de Node laisse tout de même le job de la version plus récente se terminer. Incluez le runtime et la plateforme dans les noms d'artefacts. Conservez un producteur désigné unique pour le lot de publication afin que des exécutions distinctes ne puissent pas publier d'octets concurrents.

### Flux de travail réutilisables {#reusable-workflows}

Partagez la configuration de l'exécuteur via `workflow_call` lorsque plusieurs projets utilisent le même contrat. Gardez la commande fixe et passez des entrées contraintes telles que les versions de runtime prises en charge. Évitez d'accepter du texte shell arbitraire ou de transmettre tous les secrets de l'appelant.

## Exemples d'utilisation {#usage-examples}

Avec le `pnpm` épinglé déjà disponible, reproduisez le job de matrice défaillant depuis un checkout propre sur la même version de Node.

```bash
pnpm install --frozen-lockfile
pnpm exec xec run ci --dry-run
pnpm exec xec run ci
```

L'aperçu permet d'inspecter la séquence. Seule l'invocation finale exécute les vérifications. Pour cet exemple, `pnpm exec xec run ci:unit` isole les tests.

## Bonnes pratiques {#best-practices}

Séparez la publication privilégiée des pull requests. Si la publication exige un `push` réussi sur `main`, vérifiez le workflow, l'événement, la branche, le commit et la conclusion avant le premier téléversement. L'[API de publication](../../ops/release.md) d'Ops fournit un chemin de publication partagé pour les commandes projet. Un test réussi sur une référence de fusion de PR couvre une identité source différente.

## Dépannage {#troubleshooting}

### Débogage des flux de travail {#workflow-debugging}

| Symptôme | À inspecter |
| --- | --- |
| Incohérence du verrou du gestionnaire de paquets | Le `packageManager` exact et le premier document YAML du fichier de verrouillage. |
| `pnpm` manquant | L'étape d'initialisation, son code de sortie et si l'installation démarre dans une étape ultérieure. |
| `Task 'ci' not found` | Le répertoire de checkout, `.xec/config.yaml` et le nom de la tâche. |
| Le job signale un succès après un test échoué | La gestion des erreurs d'étape, les conditions ignorées et si la commande propage le résultat d'échec. |

### Problèmes de permissions {#permission-issues}

Un échec de lecture lors de l'installation des dépendances invite à vérifier les URL de registres, la configuration de portée (`scope`) et la version demandée. Les paquets publics Xec sont disponibles sans jeton de publication. Pour une erreur de permission sur un artefact ou un déploiement, inspectez séparément le job concerné et l'environnement protégé.

## Sujets connexes {#related-topics}

- [Pipelines CI/CD](../../guides/automation/ci-cd-pipelines.md)
- [Commandes de projet](../../commands/custom/creating-commands.md)
- [Automatisation du déploiement](../../guides/automation/deployment.md)
