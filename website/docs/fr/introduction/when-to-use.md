---
sidebar_position: 4
sidebar_label: "Quand utiliser Xec"
title: "Quand utiliser Xec"
description: "Choisir entre l'exécution de commandes, les scripts, les tâches de projet et l'orchestration opérationnelle"
slug: "/fr/docs/introduction/when-to-use"
locale: "fr"
canonicalId: "introduction/when-to-use"
canonicalSha256: "de015752e06da9f2"
---

# Quand utiliser Xec {#when-to-use-xec}

Choisissez Xec lorsque des commandes opérationnelles nécessitent une interface réutilisable et inspectable : outillage de développement local, diagnostics à distance, vérifications de conteneurs, livraison de versions ou une combinaison de ces usages. Commencez par la couche la plus petite qui répond à votre besoin.

## Choisir votre point d'entrée {#choose-your-entry-point}

| Besoin | Commencer ici | Limite |
| --- | --- | --- |
| Exécuter une observation à distance | [`xec on` / `xec in`](../commands/overview.md) | La cible et la commande doivent déjà avoir un sens. |
| Analyser la sortie et prendre des décisions | [Script TypeScript](./quick-start.md) | Validez les entrées et gérez explicitement le nettoyage. |
| Exécuter des commandes dans un service ou outil | [`@xec-sh/core`](../core/execution-engine/overview.md) | Aucune variable globale CLI ni configuration de tâche requise. |
| Nommer des actions de projet répétables | [Tâches YAML](../configuration/tasks/overview.md) | Exécution simple, sans planification durable ni retour arrière automatique. |
| Offrir aux humains et aux agents des options/une aide structurées | [Commandes dynamiques](../commands/custom/creating-commands.md) | Le code de la commande gère la politique et la validation. |
| Coordonner des dépendances ou des exécutions matricielles | [Pipeline](../ops/pipeline.md) / [Workflow](../ops/workflow.md) | Vérifiez le contrat de cache, d'annulation et de réessai de l'API choisie. |
| Publier des artefacts npm déjà acceptés | [Workflow de publication](../ops/release.md) | La préparation, l'acceptation et la publication restent séparées. |
| Construire une interface de terminal | [Kit](../kit/index.md) | L'interface accompagne la même API d'opération sous-jacente. |

## Automatisation locale de projet {#development-tooling}

Utilisez une CLI épinglée au projet pour fournir à chaque développeur et à la CI les mêmes commandes. Les tâches peuvent nommer une compilation ou une vérification ; TypeScript peut manipuler les chemins, analyser du JSON ou combiner des résultats. Vous n'avez pas besoin d'infrastructure distante pour en tirer parti.

Si Turbo gère déjà un graphe de paquets et un cache, laissez-le s'en charger. Une tâche Xec peut invoquer Turbo ; ajouter un second ordonnanceur de dépendances de paquets introduirait des sources de vérité concurrentes.

## Diagnostics et maintenance à distance {#system-administration}

Utilisez des cibles explicites, des comptes à moindres privilèges et une concurrence bornée. Une inspection en lecture seule constitue un premier workflow utile avant d'ajouter des mutations.

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

async function inspectServer(host: string) {
  const engine = createCallableEngine(new ExecutionEngine());
  const server = engine.ssh({ host, username: 'deploy' });
  try {
    return {
      host,
      node: await server`node --version`.text(),
      disk: await server`df -h`.text(),
    };
  } finally {
    await engine.dispose();
  }
}

console.log(await inspectServer('build.example.com'));
```

Cela suppose la présence de Node et de l'utilitaire POSIX `df` sur cet hôte. Sélectionner SSH change le lieu d'exécution ; cela ne rend pas disponibles sur la cible les chemins ou programmes locaux.

## Conteneurs et environnements de test {#container-management}

Core est utile lorsqu'un test possède un conteneur éphémère ou doit s'exécuter dans un conteneur existant. Utilisez [Testing](../guides/automation/testing.md) pour des fixtures jetables lorsque ses utilitaires conviennent. Distinguez le système de fichiers du conteneur de celui de l'hôte, et ne confondez pas les commandes applicatives avec la gestion du démon Docker.

Un déploiement d'application en production nécessite toujours un responsable du cycle de vie, des critères de disponibilité et une politique de reprise. Un `docker exec` réussi n'est qu'une observation ponctuelle.

## CI, publications et flux d'agents {#cicd-pipelines}

Exposez la même commande de projet aux personnes, à la CI et aux agents. Conservez la validation et les contrôles d'état dans l'opération elle-même, avec des entrées structurées et des résultats inspectables. Un agent ne devrait pas reconstruire une séquence non publiée de commandes shell pour effectuer une publication normale.

Un workflow de production doit distinguer la préparation de l'activation, identifier les artefacts exacts, conserver les entrées de retour arrière et réconcilier les effets distants incertains avant de réessayer. Ces garanties proviennent de l'implémentation du workflow, et non du simple encapsulage de commandes arbitraires dans une tâche nommée `deploy`.

## Quand un autre responsable est nécessaire {#when-not-to-use-xec}

- **État souhaité de l'infrastructure :** utilisez un système de provisionnement ou de configuration ; orchestrez son interface publique depuis Xec lorsque c'est utile.
- **Supervision d'applications de longue durée :** utilisez Omnitron ou le gestionnaire de services de la plateforme pour la politique de redémarrage et la gestion persistante du cycle de vie.
- **Tâches distribuées durables :** utilisez un ordonnanceur qui enregistre et récupère les tâches après une panne de processus ou de machine. L'option YAML `schedule:` ne fournit pas cela en 0.12.0.
- **Calcul temps réel strict ou en mémoire :** conservez les traitements sensibles à la latence ou gourmands en données dans leur runtime approprié. Xec peut les coordonner à la frontière du processus.
- **Une commande shell ponctuelle triviale :** elle n'a peut-être besoin d'aucun outillage supplémentaire.

Ces limites n'excluent pas Xec des scripts locaux ou du backend d'une application. L'importation de Core est indépendante du choix d'un framework d'interface utilisateur ou d'un superviseur.

## Performances et sécurité {#performance-considerations}

Mesurez séparément le démarrage, l'établissement de connexion, la durée d'exécution de la commande et le nettoyage. Réutilisez les connexions au sein de leur propriétaire, bornez la concurrence et évitez de répéter des compilations dont les entrées et sorties acceptées n'ont pas changé. Il n'existe pas de chiffre universel de latence ou de mémoire valable pour chaque hôte et chaque cible.

L'échappement des gabarits étiquetés protège la construction des arguments, pas l'autorisation. Traitez les modules de commandes de projet et le texte shell YAML comme du code. Gardez les identifiants hors des arguments et des diagnostics, vérifiez les clés d'hôte SSH et restreignez le compte cible. N'utilisez pas l'exécution de scripts ou `--dry-run` comme bac à sable de sécurité.

## Voir aussi {#see-also}

- [Concevoir un workflow de projet](../guides/automation/workflow-design.md).
- [Concepts de base](./core-concepts.md).
- [Comparaison avec d'autres outils](./comparison.md).
- [Capacités des tâches et limitations publiées](../configuration/tasks/overview.md).
