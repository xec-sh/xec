---
title: "inspect"
description: "Inspecter les tâches, cibles, variables, scripts, commandes et l'environnement d'exécution local"
slug: "/fr/docs/commands/built-in/inspect"
locale: "fr"
canonicalId: "commands/built-in/inspect"
canonicalSha256: "a87b764d2b2a0d3b"
---

# inspect {#inspect}

`xec inspect` lit les définitions du projet via les gestionnaires de configuration et de tâches habituels. Elle affiche les ressources sélectionnées, les valeurs résolues et les plans d'exécution.

```bash
xec inspect [type] [name] [options]
xec i [type] [name] [options]
```

## Types de ressources {#resource-types}

| Type | Contenu | Nom optionnel |
| --- | --- | --- |
| `tasks` | Définitions de tâches et métadonnées | Nom de la tâche |
| `targets` | Hôtes, conteneurs, pods et cibles locales configurés | Nom de cible qualifié ou nu |
| `vars` | Variables de configuration | Nom de la variable |
| `scripts` | Fichiers sous `.xec/scripts` | Nom du script |
| `commands` | Commandes intégrées et personnalisées découvertes | Nom de la commande |
| `system` | Observations de l'environnement et du runtime local | Catégorie système |
| `cache` | Statistiques du cache de modules | `stats` ou `clear` |
| `all` | Ressources du projet et observations système | Filtre de nom de ressource |

Exécuter `xec inspect` sans arguments ouvre un menu Kit. Cela nécessite un terminal interactif. L'annulation ferme l'inspection en cours. Pour les tubes (pipes) et l'intégration continue (CI), sélectionnez explicitement un type de ressource.

## Tâches et plans d'exécution {#tasks-and-execution-plans}

```bash
xec inspect tasks
xec inspect tasks deploy --explain
xec inspect tasks deploy --explain --output json
xec inspect tasks deploy --resolve
```

`--explain` demande au gestionnaire de tâches le plan d'exécution de la tâche nommée et l'inclut dans les métadonnées du résultat. `--resolve` inclut les valeurs interpolées ou une erreur de résolution à côté de la définition d'origine.

## Cibles {#targets}

```bash
xec inspect targets
xec inspect targets hosts.staging
xec inspect targets hosts.staging --validate
```

Un identifiant qualifié sélectionne sa portée configurée. Un nom nu peut afficher des entrées provenant de plusieurs groupes de cibles. Pour la cible nommée, `--validate` résout sa définition et signale toute erreur de résolution. Utilisez une commande d'exécution ou de santé pour vérifier la connectivité distante.

## Variables {#variables}

```bash
xec inspect vars
xec inspect vars REGION
xec inspect vars --resolve --output json
```

Les résultats des variables incluent la valeur stockée, son type et si elle contient une interpolation. `--resolve` ajoute la valeur résolue ou son erreur aux métadonnées.

## Scripts et commandes {#scripts-and-commands}

```bash
xec inspect scripts
xec inspect commands
xec inspect commands deploy
```

L'inspection des scripts signale les chemins et les métadonnées depuis `.xec/scripts`. L'inspection des commandes utilise la découverte de commandes de la CLI et signale à la fois les définitions intégrées et personnalisées, y compris les erreurs de découverte.

## Système local {#local-system}

```bash
xec inspect system
xec inspect system runtime --output json
xec inspect system hardware --explain
xec inspect system tools
```

Les catégories système sont `runtime`, `os`, `hardware`, `environment`, `network`, `tools` et `project`. Les versions des outils proviennent de leurs véritables commandes locales de version. Les outils manquants sont signalés comme indisponibles. Le même chemin d'inspection s'exécute selon les paramètres d'environnement de développement, de test et de production.

`--explain` affiche des informations système détaillées en mode texte. La sortie machine conserve le résultat structuré.

## Cache de modules {#module-cache}

```bash
xec inspect cache
xec inspect cache stats --output json
xec inspect cache clear
```

`stats` indique les entrées en mémoire, les entrées sur le système de fichiers, la taille et le répertoire de cache. `clear` supprime explicitement les modules en cache via le chargeur de modules.

## Filtrage et sortie {#filtering-and-output}

```bash
xec inspect targets --filter 'staging|worker'
xec inspect tasks --format tree
xec inspect tasks --output json
xec inspect vars --output yaml
xec inspect targets --output csv
```

`--filter` applique une expression régulière JavaScript insensible à la casse à chaque nom de ressource et à ses données. `--format` sélectionne `table`, `tree`, `json` ou `yaml`. L'indicateur partagé `--output` sélectionne `text`, `json`, `yaml` ou `csv` pour l'automatisation. Les sorties JSON et YAML contiennent les enregistrements complets des ressources, métadonnées comprises.

| Option | Effet |
| --- | --- |
| `-c, --config <path>` | Charger le fichier de configuration spécifié |
| `-p, --profile <name>` | Sélectionner un profil de configuration |
| `-f, --filter <pattern>` | Filtrer les noms et les données |
| `-r, --resolve` | Inclure les résultats d'interpolation |
| `-e, --explain` | Inclure le plan d'une tâche nommée ou une vue système détaillée |
| `--validate` | Valider les définitions des cibles nommées |
| `-v, --verbose` | Inclure des diagnostics textuels supplémentaires |

## Guides connexes {#related-guides}

- [Config](./config.md)
- [Configuration des tâches](../../configuration/tasks/overview.md)
- [Commandes personnalisées](../custom/creating-commands.md)
