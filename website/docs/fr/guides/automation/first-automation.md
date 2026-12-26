---
sidebar_position: 1
title: "Votre première automatisation Xec"
description: "Transformez une règle de prix du catalogue en une vérification reproductible pour les développeurs et l'intégration continue."
slug: "/fr/docs/guides/automation/first-automation"
locale: "fr"
canonicalId: "guides/automation/first-automation"
canonicalSha256: "3113e423af4c163b"
source_files:
  - .xec/tests/first-automation.test.js
  - apps/xec/src/commands/run.ts
---

# Votre première automatisation Xec {#your-first-xec-automation}

Une boutique importe des prix en centimes. Une valeur de `12.50` signifierait douze centimes et demi ; l'équipe souhaite donc la détecter avant de publier le catalogue. Donnez aux développeurs et à l'intégration continue (CI) une seule commande, `xec run check`, qui échoue sur des données invalides.

## Prérequis {#prerequisites}

Partez d'un projet avec Node.js 22.18 ou ultérieur, pnpm et la [CLI installée localement](../../introduction/installation.md#project-installation). Exécutez les exemples depuis le répertoire contenant `package.json`. Vérifiez que `pnpm exec xec --version` affiche la version que vous avez épinglée.

Créez deux répertoires, `test` et `.xec`. Les trois fichiers ci-dessous constituent la vérification complète. Node exécute les assertions et Xec fournit à l'équipe une tâche nommée unique. Il n'y a aucune compilation ni aucun service à démarrer.

## Écrire le test du catalogue {#your-first-script}

### 1. Créer un petit catalogue {#1-create-a-simple-script}

Enregistrez cette liste sous `catalog.json`. Un article gratuit est valide.

```json
[
  { "sku": "mug", "priceCents": 1250 },
  { "sku": "sample", "priceCents": 0 }
]
```

### 2. Faire échouer la vérification sur les données invalides {#2-add-error-handling}

Créez `test/catalog.test.mjs`. Placez la règle tarifaire dans le test afin qu'il puisse expliquer exactement quel produit a échoué.

```javascript
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('catalog prices are whole, non-negative cents', async () => {
  const items = JSON.parse(await readFile('catalog.json', 'utf8'));
  assert.ok(Array.isArray(items) && items.length > 0, 'Empty catalog');
  for (const { sku, priceCents } of items) {
    assert.ok(Number.isSafeInteger(priceCents) && priceCents >= 0, `Invalid price for ${sku}`);
  }
});
```

### 3. Décider où placer l'interaction {#3-make-it-interactive}

Le même fichier doit réussir ou échouer de manière identique dans un terminal et en CI. Gardez le test non interactif. Si un éditeur a besoin d'aide pour choisir un catalogue, placez ce choix dans une [invite Kit](../../kit/index.md) distincte avant de lancer la vérification.

## Utiliser les fichiers de configuration {#using-configuration-files}

### Créer `.xec/config.yaml` {#create-xecconfigyaml}

Donnez à la vérification un nom et un délai maximal. Xec exécute le test directement.

```yaml
version: '1.0'
tasks:
  check:
    description: Validate catalog prices
    timeout: 30s
    command: node --test test/catalog.test.mjs
```

### Exécuter la tâche configurée {#use-configuration-in-scripts}

Exécutez `pnpm exec xec inspect tasks` et repérez `check`. Prévisualisez la tâche, puis exécutez-la.

```bash
pnpm exec xec run check --dry-run
pnpm exec xec run check
```

La première commande affiche le plan. La seconde exécute le test et se termine avec succès pour le catalogue d'exemple. Remplacez `priceCents` du mug de `1250` à `12.50` et exécutez à nouveau la seconde commande. Attendez-vous à un code de sortie non nul. Exécutez `node --test test/catalog.test.mjs` pour voir directement l'assertion. Rétablissez `1250` et répétez la vérification.

## Automatisation multi-environnements {#multi-environment-automation}

### Exécution locale et distante {#local-and-remote-execution}

Pour la CI, extrayez la même révision et exécutez `pnpm install --frozen-lockfile`. Utilisez `pnpm exec xec run check` à l'étape de vérification de la [recette GitHub Actions](../../recipes/integration/github-actions.md#complete-cicd-workflow). La recette utilise `ci` pour une suite plus large ; remplacez-le donc par le nom de tâche de ce projet.

Si le catalogue réside sur un autre hôte, décidez quelle copie valider. Un `readFile` local lit la copie locale même lorsqu'un script exécute aussi des [commandes SSH](../../targets/ssh/overview.md).

### Automatisation en conteneur Docker {#docker-container-automation}

Pour un test en conteneur, fournissez Node, le test et le catalogue dans la même arborescence de répertoire de travail. Exécutez la vérification dans cet environnement. Passer uniquement un nom de conteneur ne copie pas les fichiers et n'installe pas les outils.

## Exécution parallèle {#parallel-execution}

Une seconde vérification indépendante du catalogue peut coexister dans la même suite de tests. Conservez la publication après la réussite de toutes les vérifications requises. Pour des commandes distinctes ayant des prérequis différents, utilisez un [pipeline](../../ops/pipeline.md).

## Bonnes pratiques {#best-practices}

### 1. Préserver l'échec {#1-always-handle-errors}

Une assertion non interceptée fait déjà échouer l'exécuteur. Ne l'interceptez que pour ajouter du contexte utile, puis propagez l'erreur.

### 2. Limiter l'environnement {#2-use-environment-variables-safely}

Le test lit des données d'exemple publiques. Il n'a besoin d'aucun jeton de registre ou de déploiement.

### 3. Donner un retour d'avancement {#3-provide-progress-feedback}

Nommez chaque test d'après la règle qu'il applique. Incluez l'identifiant du produit dans les échecs afin qu'un éditeur puisse corriger la bonne ligne.

### 4. Rendre les réexécutions sûres {#4-make-scripts-idempotent}

La vérification laisse l'entrée inchangée. Exécutez-la deux fois sur le même fichier avant de l'ajouter à la CI.

## Modèles courants {#common-patterns}

### Nettoyage à la sortie {#cleanup-on-exit}

Si un test ultérieur crée une copie temporaire, enregistrez le nettoyage auprès de l'exécuteur de tests dès que la copie existe. Supprimez uniquement la copie que ce test possède.

### Exécution conditionnelle {#conditional-execution}

Décidez si un catalogue manquant constitue une erreur. Ici il est requis, donc un échec de lecture arrête la vérification.

### Modèles avec variables {#template-with-variables}

Gardez le nom de fichier fixe tant qu'il n'y a pas un second catalogue. Lorsque vous ajoutez un [paramètre de tâche](../../commands/built-in/run.md#task-parameters), validez le catalogue sélectionné par rapport à un ensemble autorisé.

## Dépannage {#troubleshooting}

### Commande introuvable {#command-not-found}

Vérifiez `node --version` et `pnpm exec xec --version`. Utilisez `pnpm exec xec inspect tasks` pour confirmer que Xec a bien trouvé `check`.

### Permission refusée {#permission-denied}

L'exécuteur a besoin d'un accès en lecture aux deux fichiers. Vérifiez leurs propriétaires et le répertoire de travail avant de modifier les permissions.

### Débogage des scripts {#debugging-scripts}

Exécutez le test Node directement depuis la racine du projet. S'il réussit à cet endroit, comparez l'aperçu de la tâche avec la commande que vous venez d'exécuter.

## Résumé {#summary}

Le test porte une règle métier unique. La tâche lui donne un nom stable et un délai maximal. La CI exécute la même vérification sur la révision qu'elle prévoit de livrer.

## Prochaines étapes {#next-steps}

- [Ajouter une commande de projet typée utilisant une vérification Ops existante](./workflow-design.md)
- [Exécuter plusieurs vérifications dans l'ordre](./ci-cd-pipelines.md#simple-build-pipeline)
- [Migrer un script npm existant](../../migration/from-npm-scripts.md)
- [Vérifier une publication de paquet](../../ops/release.md)
