---
sidebar_position: 3
sidebar_label: "Philosophie"
title: "Philosophie et principes de conception"
description: "Décider de ce qui relève d'un test, d'une tâche ou d'une commande et comment gérer les échecs d'exécution."
slug: "/fr/docs/introduction/philosophy"
locale: "fr"
canonicalId: "introduction/philosophy"
canonicalSha256: "37defeb11d789f73"
---

# Philosophie et principes de conception {#philosophy--design-principles}

Une boutique accepte les échantillons gratuits mais rejette les fractions de centime. Où cette règle doit-elle vivre ? Placez-la dans le test du catalogue. Donnez au test un nom stable grâce à une tâche Xec. Les développeurs et l'intégration continue peuvent désormais exécuter `xec run check` sans réimplémenter la règle.

## Philosophie fondamentale {#core-philosophy}

### Écrire une fois, exécuter partout {#write-once-execute-anywhere}

Xec offre aux commandes locales, SSH, Docker et Kubernetes une API d'exécution commune. Une cible détermine toujours quels programmes, fichiers et permissions sont disponibles. Pour reproduire un résultat, transportez les mêmes entrées et outils vers chaque destination.

## Principes de conception {#design-principles}

### 1. Commencer petit {#1-simplicity-without-sacrifice}

Une tâche nommée avec une seule instruction `command` suffit pour exécuter un test. Introduisez TypeScript lorsque l'action suivante dépend du résultat.

### 2. Séparer les données des commandes {#2-safety-by-default}

Utilisez un tableau d'arguments pour les valeurs telles que les noms de fichiers. Vérifiez quels fichiers l'appelant est autorisé à sélectionner avant de les transmettre à un programme.

### 3. Composer les outils existants {#3-composability}

Laissez l'exécuteur de tests rapporter les assertions et l'outil de compilation ordonner les paquets. Xec coordonne les opérations qui traversent ces frontières.

### 4. Rendre les exécutions reproductibles {#4-predictable-behavior}

Validez ensemble la tâche, le test et le fichier de verrouillage dans votre dépôt. Documentez le répertoire de travail et l'environnement d'exécution requis.

### 5. Rendre l'étape suivante claire {#5-developer-ergonomics}

Nommez la règle en échec et l'élément concerné. « Prix invalide pour mug » indique immédiatement au responsable du catalogue où regarder.

### 6. Ajouter des capacités selon les besoins {#6-progressive-enhancement}

Ajoutez un paramètre de tâche lorsque la boutique acquiert un second catalogue. Ajoutez une [commande personnalisée](../commands/custom/creating-commands.md) lorsque les appelants ont besoin de leurs propres options et d'une aide dédiée.

### 7. S'arrêter sur les échecs critiques {#7-fail-fast-fail-clearly}

Une vérification du catalogue en échec doit empêcher la publication. Un rapport facultatif peut suivre une politique différente. Rendez ce choix visible au point d'appel.

### 8. Nettoyer les ressources détenues {#8-resource-management}

Enregistrez le nettoyage dès que vous acquérez une ressource. Fermez un moteur dont vous êtes propriétaire une fois ses commandes terminées. Laissez un moteur partagé à son propriétaire.

### 9. Réutiliser l'interface publique {#9-extensibility}

Utilisez [Kit](../kit/index.md) pour un sélecteur dans le terminal et [Ops](../ops/pipeline.md) pour les étapes dépendantes. Gardez les choix propres au projet dans le projet.

### 10. Mesurer avant d'ajouter de la concurrence {#10-performance-consciousness}

Chronométrez les vérifications individuelles. N'exécutez des vérifications indépendantes en parallèle que lorsqu'elles disposent d'assez de mémoire et de chemins de sortie distincts.

## L'approche Xec {#the-xec-way}

### Choisir l'exécutable {#think-in-commands-not-apis}

La [première automatisation](../guides/automation/first-automation.md) utilise une tâche. Lorsqu'une application Node existante doit exécuter ce même test, elle peut appeler Core directement. Cet exemple autonome s'exécute depuis la racine du projet avec `@xec-sh/core` installé.

```typescript
import { $ } from '@xec-sh/core';

try {
  const result = await $.execute({
    command: process.execPath,
    args: ['--test', 'test/catalog.test.mjs'],
    shell: false,
  });
  process.stdout.write(result.stdout);
} finally {
  await $.dispose();
}
```

### Composer une opération à la fois {#compose-dont-complicate}

L'exemple utilise l'exécutable Node courant et le même fichier de test. La règle métier ne possède qu'une seule implémentation.

### Connaître les comportements par défaut {#trust-the-defaults}

Un code de sortie non nul rejette la commande par défaut. Laissez ce rejet se propager lorsque l'appelant exige la réussite.

### Gérer les sorties attendues {#handle-errors-explicitly}

Si un outil documente un statut non nul comme une réponse attendue, utilisez `.nothrow()` et inspectez le résultat. Traitez les autres échecs séparément. Consultez la [gestion des erreurs](../core/execution-engine/features/error-handling.md).

### Vérifier les types et le comportement {#leverage-type-safety}

TypeScript peut vérifier les options que vous passez à Core. Exécutez la commande face à un échec connu pour tester la politique que vous avez construite autour.

## Erreurs courantes {#anti-patterns-to-avoid}

### Confier le même travail à deux outils {#dont-fight-the-abstraction}

Si l'intégration continue répète les commandes d'une tâche, un correctif local peut laisser la CI en retard. Faites en sorte que la CI invoque directement la tâche.

### Perdre un échec {#dont-ignore-errors}

Un bloc `catch` qui journalise et retourne normalement peut laisser une publication se poursuivre après une vérification échouée. Préservez l'échec lorsque vous ajoutez du contexte.

### Démarrer le nettoyage trop tôt {#dont-assume-synchronous-behavior}

Une promesse rejetée peut laisser d'autres tâches en cours d'exécution. Attendez que chaque écrivain ait terminé avant de supprimer son espace de travail.

### Faire confiance à des entrées arbitraires {#dont-bypass-security-features}

Un programme peut traiter un nom de fichier commençant par `-` comme une option même lorsqu'aucun shell ne s'exécute. Validez les entrées et utilisez un marqueur de fin d'options lorsque l'exécutable en prend un en charge.

## Conclusion {#conclusion}

Commencez par une [vérification fonctionnelle](../guides/automation/first-automation.md). Utilisez le [guide de conception de workflows](../guides/automation/workflow-design.md) pour décider quand ajouter une cible, un graphe de compilation ou une étape de déploiement.
