---
sidebar_position: 1
title: "Introduction"
description: "Choisir la CLI Xec, l'API d'exécution TypeScript, les tâches ou l'orchestration pour votre flux de travail"
slug: "/fr/docs/introduction"
locale: "fr"
canonicalId: "introduction/index"
canonicalSha256: "64b1c64f01a4ff86"
---

# Xec {#universal-command-execution-for-the-modern-stack}

Xec transforme les commandes opérationnelles en flux de travail TypeScript réutilisables. Exécutez une vérification locale, inspectez plusieurs hôtes SSH, exécutez dans un conteneur ou dotez un projet de sa propre CLI. La même API d'exécution transporte la sortie, le code de retour et les erreurs à travers toutes ces cibles ; le shell, les permissions et les outils installés sur la cible restent déterminants.

## Choisir un point d'entrée {#choose-an-entry-point}

| Votre tâche | Utiliser | Pourquoi |
| --- | --- | --- |
| Exécuter une commande sur un hôte, un conteneur ou un pod | [Commandes CLI intégrées](../commands/overview.md) | Sélectionner une cible sans écrire de programme. |
| Combiner des commandes avec analyse, conditions ou nettoyage | [Scripts TypeScript](./quick-start.md) | Utiliser un flux de contrôle normal et des résultats d'exécution typés. |
| Exécuter des commandes dans une application existante | [`@xec-sh/core`](../core/execution-engine/overview.md) | Importer la bibliothèque sans adopter la CLI. |
| Donner à un dépôt des actions nommées et répétables | [Tâches YAML](../configuration/tasks/overview.md) | Conserver les commandes et leurs paramètres dans la configuration du projet. |
| Proposer des options, une aide et une interface opérateur dédiée | [Commandes de projet dynamiques](../commands/custom/creating-commands.md) | Enregistrer des commandes dans `.xec/commands/`. |
| Coordonner un graphe de dépendances, une matrice ou une publication | [Ops](./ecosystem.md) | Composer le moteur d'exécution via l'API d'orchestration dédiée. |
| Construire une application en ligne de commande | [Kit](../kit/index.md) | Réutiliser les invites, la progression, le formatage et l'interaction clavier. |

Ces couches sont composables. Une commande de projet peut appeler un pipeline Ops, dont les étapes utilisent Core. Une tâche peut invoquer un outil de build existant du paquet. Vous n'avez pas besoin d'une implémentation distincte pour le terminal, la CI et un agent IA.

## Commencer par une opération observable {#your-first-script}

Dans un projet où `@xec-sh/core` est installé, ce script ESM signale la révision Git actuelle et les modifications non validées :

```typescript
import { $ } from '@xec-sh/core';

const revision = await $`git rev-parse --short HEAD`.text();
const changes = await $`git status --short`.text();
console.log({ revision, changes });
```

Exécutez un fichier TypeScript avec `xec run inspect.ts`, ou importez Core dans une application TypeScript existante. Le [démarrage rapide](./quick-start.md) fournit la séquence complète d'installation, de fichier et de commande.

## Sélectionner où une commande s'exécute {#execution-engine}

```typescript
import { $ } from '@xec-sh/core';

const localVersion = await $`node --version`.text();
console.log(localVersion);

// Requires an existing SSH host with a configured credential and trusted key.
const host = $.ssh({ host: 'build.example.com', username: 'deploy' });
try {
  console.log(await host`node --version`.text());
} finally {
  await $.dispose();
}
```

L'exécution Docker s'effectue à l'intérieur d'un conteneur ; l'exécution Kubernetes s'effectue à l'intérieur d'un pod. Des commandes telles que `kubectl rollout` s'exécutent normalement sur la machine de l'opérateur avec ses identifiants de cluster, et non à l'intérieur d'un pod applicatif. Consultez [cibles](../configuration/targets/overview.md) pour ces frontières.

## Ce que Xec gère {#-architecture}

Xec gère la construction des commandes, les adaptateurs de cibles et les mécanismes de workflow que vous choisissez d'utiliser. Il ne déduit pas la politique de déploiement d'une application à partir de commandes shell. Une commande réussie ne prouve pas à elle seule qu'un service est prêt, qu'une sauvegarde est restaurable ou qu'un déploiement peut être annulé.

Conservez la responsabilité auprès du bon composant :

- Turbo ou un autre outil de build peut gérer le graphe de dépendances des paquets et le cache de compilation.
- Omnitron ou un gestionnaire de services peut gérer le cycle de vie des applications longue durée.
- Un système de provisionnement peut gérer l'état d'infrastructure souhaité.
- Xec peut orchestrer ces outils et rendre leurs résultats visibles via une interface de projet unique.

Pour une modification critique, définissez sa cible, l'état préalable attendu, la vérification d'acceptation et le comportement de reprise dans le flux de travail. Réconciliez un résultat distant incertain avant de répéter l'effet. Les types TypeScript et les arguments échappés aident ; ils ne remplacent pas l'autorisation ni la vérification d'état.

## Lire la documentation par objectif {#-next-steps}

- [Installation](./installation.md) et [démarrage rapide](./quick-start.md) : exécuter un premier projet.
- [Concepts fondamentaux](./core-concepts.md) : comprendre l'exécution, les cibles et les résultats.
- [Quand utiliser Xec](./when-to-use.md) : choisir la couche et les frontières appropriées.
- [Concevoir un workflow de projet](../guides/automation/workflow-design.md) : passer d'un script à une interface de projet.
- [Écosystème des paquets](./ecosystem.md) : choisir les API dont votre application a besoin.
