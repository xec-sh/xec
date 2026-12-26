---
sidebar_position: 2
sidebar_label: "Qu'est-ce que Xec ?"
title: "Qu'est-ce que Xec ?"
description: "Une boîte à outils TypeScript pour l'exécution de commandes, les CLI de projet et les workflows opérationnels"
slug: "/fr/docs/introduction/what-is-xec"
locale: "fr"
canonicalId: "introduction/what-is-xec"
canonicalSha256: "a8a1ccc1dfe7f6da"
---

# Qu'est-ce que Xec ? {#what-is-xec}

Xec est une boîte à outils TypeScript dédiée à tout ce qui entoure une application : scripts, commandes de projet, interfaces terminal, orchestration et livraisons. Sa bibliothèque Core exécute des commandes en local, via SSH, dans des conteneurs Docker et dans des pods Kubernetes à travers une API unique.

## Le problème qu'il résout {#the-problem-xec-solves}

Un workflow opérationnel commence souvent par quelques commandes. Avec le temps, il accumule des paramètres, de multiples cibles, l'analyse des sorties, des vérifications et de la reprise sur erreur. Maintenir séparément des fragments shell, des clients SSH et des scripts CI rend le comportement difficile à relire et à réutiliser.

Xec permet à ce workflow de vivre dans du code ordinaire et lui donne une interface publique de projet. La même fonction peut servir à une action en ligne de commande et à un appelant automatisé, avec une cible et un résultat explicites plutôt qu'une procédure réservée à un agent.

## Utilisez ce dont le projet a besoin {#the-xec-solution}

| Couche | Responsabilité |
| --- | --- |
| Bibliothèque Core | Construire et exécuter des commandes ; exposer les sorties et les échecs. |
| Scripts CLI | Exécuter de l'automatisation TypeScript sans étape de compilation de script séparée. |
| Configuration / tâches | Nommer des environnements et des actions de projet répétables. |
| Commandes dynamiques | Présenter les arguments, l'aide et les décisions de l'opérateur. |
| Ops | Composer des pipelines, des workflows et des opérations de déploiement et de livraison. |
| Kit | Fournir une interface terminal cohérente. |

Un dépôt strictement local peut tirer parti de l'interface de tâches de Xec et des scripts TypeScript. Disposer de plusieurs cibles distantes n'est pas un prérequis. Inversement, une application peut utiliser Core sans adopter la configuration ni la CLI de Xec.

## Ce que garantit l'API partagée — et ce qu'elle ne garantit pas {#core-concepts}

Les modèles de commande balisés échappent les valeurs interpolées pour le shell sélectionné. Les résultats d'exécution exposent le code de sortie et la sortie capturée. Les adaptateurs de cible maintiennent l'exécution locale, SSH, Docker et Kubernetes derrière une interface commune.

La cible continue néanmoins de déterminer les outils disponibles, la syntaxe du shell, les chemins et les droits d'accès. Le typage n'autorise pas les modifications d'infrastructure. Un code de sortie seul ne prouve pas la disponibilité d'une application ni sa capacité de reprise. Les chaînes shell chargées depuis YAML constituent du texte exécutable de confiance, et non l'API de gabarits balisés.

## Où se placent les autres outils {#when-should-you-use-xec}

Utilisez Xec pour orchestrer les outils qui détiennent déjà l'état : un outil de build de paquets pour le graphe de compilation, un système de provisionnement pour l'infrastructure souhaitée, et un gestionnaire de services tel qu'Omnitron pour les processus longue durée. Le lanceur de tâches de Xec n'est ni un ordonnanceur distribué durable ni un superviseur d'applications.

Le [guide des cas d'usage](./when-to-use.md) explique quelle couche convient à chaque scénario. Le [démarrage rapide](./quick-start.md) commence par un script local et une configuration complète de tâches, sans supposer d'infrastructure de production.

## Voir aussi {#see-also}

- [Démarrage rapide](./quick-start.md).
- [Concepts fondamentaux](./core-concepts.md).
- [Écosystème des paquets](./ecosystem.md).
- [Concevoir un workflow de projet](../guides/automation/workflow-design.md).
