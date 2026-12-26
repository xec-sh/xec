---
title: "Migrer depuis les scripts npm"
description: "Déplacer une vérification npm vers Xec tout en préservant l'ordre des commandes, les échecs et les appelants existants."
slug: "/fr/docs/migration/from-npm-scripts"
locale: "fr"
canonicalId: "migration/from-npm-scripts"
canonicalSha256: "47547b11547d092e"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/config/task-manager.ts
  - packages/ops/src/config/task-executor.ts
---

# Migrer depuis les scripts npm vers Xec {#migrating-from-npm-scripts-to-xec}

## Vue d'ensemble {#overview}

Une boutique vérifie les prix du catalogue avant de tester le passage en caisse.
Un prix erroné doit arrêter l'exécution. Déplacez cette décision dans une seule
tâche Xec et conservez les deux règles métier dans les tests existants.

## Pourquoi migrer ? {#why-migrate-to-xec}

### Où les scripts npm deviennent difficiles à maintenir {#limitations-of-npm-scripts}

Supposons que `package.json` contienne ce script et que les deux fichiers
existent.

```json
{
  "scripts": {
    "check": "node --test test/catalog.test.mjs && node --test test/checkout.test.mjs"
  }
}
```

L'enchaînement fonctionne. Les ennuis commencent lorsque la CI le répète avec
des drapeaux différents ou qu'un autre développeur ajoute une commande de
nettoyage qui masque le code de sortie.

### Ce qu'apporte Xec {#xec-advantages}

Une tâche attribue à chaque étape un nom, un ordre et une politique d'échec. La
CI et les développeurs peuvent inspecter et exécuter cette tâche depuis la même
racine du projet.

## Choisir une stratégie de migration {#migration-strategies}

### Conserver les appelants existants {#strategy-1-gradual-migration}

[Installez la CLI localement](../introduction/installation.md#project-installation)
et commitez le fichier de verrouillage. Comparez l'ancienne et la nouvelle
commande sur des entrées qui réussissent et d'autres qui échouent. Remplacez
ensuite l'ancienne implémentation par
[l'alias de compatibilité](#compatibility-bridge).

### Changer tous les appelants en une fois {#strategy-2-full-migration}

Si le projet possède tous les appelants, mettez à jour ensemble la CI, les
instructions développeur et les tâches d'éditeur. Supprimez l'ancien script dans
le même changement.

## Déplacer les modèles courants {#common-patterns-migration}

### Une seule commande {#1-simple-commands}

Un exécutable unique tient dans le champ `command` de la tâche.
[Votre première automatisation](../guides/automation/first-automation.md)
comprend un test de catalogue complet exécutable à partir d'un projet vide.

### Commandes dans l'ordre {#2-sequential-commands}

Pour la boutique, enregistrez les deux étapes dans `.xec/config.yaml`. Par
défaut, l'exécution est séquentielle et un échec arrête les étapes ordinaires
restantes.

```yaml
version: '1.0'
tasks:
  check:
    description: Check catalog and checkout
    steps:
      - name: Catalog prices
        command: node --test test/catalog.test.mjs
      - name: Checkout rules
        command: node --test test/checkout.test.mjs
```

Utilisez la CLI installée localement. Prévisualisez l'ordre des étapes, puis
exécutez les tests.

```bash
npm exec -- xec run check --dry-run
npm exec -- xec run check
```

Rendez un prix du catalogue invalide. La seconde commande doit échouer avant le
démarrage du passage en caisse. Rétablissez le prix et confirmez que les deux
tests réussissent.

### Commandes indépendantes {#3-parallel-commands}

Pour des étapes indépendantes, définissez `parallel: true` et `maxConcurrent`
sur la tâche. Gardez les vérifications de la boutique séquentielles, car le
passage en caisse dépend de la validité des prix.

### Variables d'environnement {#4-environment-variables}

Déplacez les réglages partagés dans le `env` de la tâche. Utilisez le `env`
d'une étape pour une seule commande, par exemple `env: { NODE_ENV: test }`.
Fournissez les secrets via l'exécuteur.

### Hooks de cycle de vie {#5-prepost-hooks}

Vérifiez la présence de `precheck` et `postcheck` avant de basculer les
appelants. Une invocation directe de Xec ignore les hooks de cycle de vie de
npm. Déplacez la préparation nécessaire dans une étape antérieure. Utilisez
`alwaysRun: true` pour le nettoyage qui doit aussi s'exécuter après un échec.
Celui-ci doit tolérer une préparation incomplète.

### Commandes multiplateformes {#6-cross-platform-commands}

Utilisez le même exécutable et les mêmes arguments sur chaque exécuteur pris en
charge. Vérifiez séparément les commandes propres au shell telles que `cp` ou
`export`.

## Workflows complexes {#complex-workflows}

### Construction et déploiement {#build-and-deploy-pipeline}

Utilisez un [pipeline](../ops/pipeline.md) lorsque plusieurs vérifications
dépendent d'une même construction. Vérifiez l'artefact résultant avant le
déploiement. Pour les paquets, suivez le
[workflow de publication](../ops/release.md) afin de reprendre la publication
des archives exactes qui ont passé la vérification.

## Travailler avec des monorepos {#working-with-monorepos}

Exécutez la tâche depuis la racine de l'espace de travail. Si Turbo détermine
déjà quels paquets doivent être construits en premier, invoquez son graphe une
seule fois. Conservez cet ordre de dépendances dans `turbo.json`.

## Liste de contrôle de migration {#migration-checklist}

### 1. Enregistrer la référence de départ {#phase-1-setup}

Consignez le répertoire de travail, les outils, les entrées, les sorties et les
codes de sortie.

### 2. Vérifier une commande {#phase-2-migrate-simple-scripts}

Comparez un échec connu et un succès avec le script npm d'origine.

### 3. Vérifier l'ordonnancement {#phase-3-migrate-complex-workflows}

Faites échouer une étape précoce. Vérifiez que le travail dépendant s'arrête et
que le nettoyage s'exécute.

### 4. Vérifier chaque environnement {#phase-4-migrate-environment-specific-scripts}

Testez depuis un clone propre avec `npm ci` et la même version de Node que la CI.

### 5. Basculer les appelants {#phase-5-complete-migration}

Recherchez les appels restants à `npm run check`. Ne conservez un alias que tant
qu'un appelant en a encore besoin.

## Passerelle de compatibilité {#compatibility-bridge}

Si d'autres projets invoquent `npm run check`, remplacez le script d'origine par
cet alias après avoir migré tous les hooks.

```json
{
  "scripts": {
    "check": "xec run check"
  }
}
```

Gardez les commandes de test dans Xec. Appeler `npm run check` à l'intérieur de
la tâche Xec provoquerait une récursion.

## Aller plus loin {#advanced-features-after-migration}

### Plusieurs cibles {#1-multi-target-deployment}

Définissez des [cibles](../configuration/overview.md) nommées. Vérifiez où se
trouvent les fichiers d'entrée avant de déplacer une commande vers un autre
hôte.

### Exécution conditionnelle {#2-conditional-execution}

Utilisez `when` sur une étape pour un travail optionnel. Gardez les
vérifications obligatoires inconditionnelles.

### Invites interactives {#3-interactive-prompts}

Utilisez [Kit](../kit/index.md) pour recueillir les choix en local. Acceptez des
entrées explicites en CI, où personne ne peut répondre à une invite.

### Suivi de progression {#4-progress-tracking}

Nommez chaque étape d'après son résultat observable. Une vérification en échec
doit indiquer à l'opérateur quel test exécuter directement.

## Dépannage {#common-gotchas}

### Chemins {#1-path-differences}

Si un fichier est manquant, comparez le répertoire du paquet d'origine avec le
répertoire depuis lequel vous avez invoqué Xec.

### Shells {#2-shell-differences}

Si le placement entre guillemets modifie les arguments, utilisez
[l'API d'arguments directs](../core/execution-engine/template-literals.md#direct-arguments-without-a-shell).

### Environnement {#3-environment-variables}

Si une commande repose sur `npm_package_*` ou `npm_lifecycle_event`, fournissez
explicitement la valeur requise. Vérifiez le nom de la variable sans journaliser
son contenu.

## Obtenir de l'aide {#getting-help}

Utilisez `npm exec -- xec inspect tasks` pour vérifier la découverte et la
[référence run](../commands/built-in/run.md) pour vérifier les options.

## Résumé {#summary}

La migration est terminée lorsque les exécutions locales et CI s'accordent sur
les entrées, le résultat et les étapes ignorées après un échec. Toutes deux
utilisent la même tâche.
