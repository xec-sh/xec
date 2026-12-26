---
title: "Vue d'ensemble du système de commandes"
description: "Choisir entre commandes intégrées, scripts, tâches ou commandes natives de projet"
slug: "/fr/docs/commands/overview"
locale: "fr"
canonicalId: "commands/overview"
canonicalSha256: "84c795c58d2bbd4b"
---

# Vue d'ensemble du système de commandes {#command-system-overview}

Xec offre à un projet une interface opérateur unique pour l'exécution locale et
à distance. Commencez par une commande intégrée pour une opération ponctuelle.
Conservez l'orchestration réutilisable en TypeScript ou dans la configuration,
et exposez une commande native lorsqu'elle nécessite ses propres arguments,
options et aide.

## Choisir une interface {#command-types}

| Besoin | Interface | Exemple |
| --- | --- | --- |
| Inspecter un hôte SSH configuré | Commande intégrée | `xec on hosts.staging node --version` |
| Réutiliser une séquence nommée | Tâche de configuration | `xec run check` |
| Effectuer un branchement sur des résultats typés ou implémenter une reprise | Script TypeScript | `xec run .xec/scripts/check.ts` |
| Proposer une opération de projet validée | Commande native de projet | `xec deploy --help`, après l'avoir définie |
| Intégrer l'exécution dans une autre application | Bibliothèque Core/Ops | Importer l'API dans cette application |

Les projets définissent `deploy`, `build`, `test` et `release`. Réutilisez
[`workspaceRelease`](../ops/release.md#use-the-library-in-another-workspace)
pour une publication pnpm avec des options natives et une gestion de la reprise.
Les outils de build existants peuvent conserver leur graphe de paquets et leur cache.

## Commandes intégrées {#1-built-in-commands}

| Commande | Rôle |
| --- | --- |
| [run](built-in/run.md) | Exécuter un script, une tâche, un programme en ligne ou un REPL |
| [on](built-in/on.md) | Exécuter sur des hôtes SSH |
| [in](built-in/in.md) | Exécuter dans un conteneur ou un pod Kubernetes |
| [copy](built-in/copy.md) | Transférer entre des chemins source et destination |
| [forward](built-in/forward.md) | Rediriger un port |
| [logs](built-in/logs.md) | Lire ou suivre les journaux d'une cible |
| [watch](built-in/watch.md) | Exécuter une action déclarée après des modifications de fichiers |
| `docker` | Piloter des ressources Docker via l'API Docker partagée |
| [config](built-in/config.md) | Inspecter et modifier la configuration |
| [inspect](built-in/inspect.md) | Inspecter les cibles, les tâches et les métadonnées du projet |
| [secrets](built-in/secrets.md) | Gérer des valeurs via un fournisseur de secrets |
| [new](built-in/new.md) | Générer la structure d'un projet, script, commande, tâche ou profil |
| [doctor](built-in/doctor.md) | Inspecter l'environnement d'exécution local |
| [completion](built-in/completion.md) | Générer l'autocomplétion du shell |

Utilisez l'installation épinglée, par exemple `pnpm exec xec`, afin que le
terminal local, la CI et les agents IA utilisent la même version. L'option
`--help` de la commande installée constitue la référence des options pour cette
version.

## Structure des commandes {#command-structure}

```bash
pnpm exec xec [global-options] <command> [command-options] [arguments]
pnpm exec xec --cwd ./project config validate
pnpm exec xec run .xec/scripts/check.ts -- --format json
```

Les options racines se placent avant la commande. `--config`, `--profile` et
`--dry-run` sont spécifiques à certaines commandes, et non des contrôles
universels à la racine. `--` sépare les arguments propres à un script des
options de Xec.

### Résolution des commandes {#command-resolution}

Une tâche peut également être invoquée par son nom (`xec check`) lorsqu'aucune
commande enregistrée ne possède ce nom. `xec run check` rend explicite
l'intention d'exécuter une tâche. Les commandes intégrées et dynamiques ont
priorité sur le raccourci de tâche. Pour exécuter un exécutable local sans
ambiguïté, utilisez `xec -- <executable> [arguments]`. La version source
actuelle préserve les arguments (`argv`) littéraux et contourne la découverte
de projet pour cette forme ; l'exécution à distance requiert une cible
explicite `on`, `in` ou de tâche.

## Commandes natives de projet {#command-development}

Placez des fichiers JavaScript ou TypeScript sous `.xec/commands/`. Exportez
`command(program)`, `setup(program)` ou une fonction d'enregistrement par défaut.
Enregistrez les arguments, options, sous-commandes et actions auprès du
programme Commander fourni. Ce schéma fournit l'analyse syntaxique et l'aide
générée ; n'ajoutez pas une commande de transfert suivie d'un second analyseur.

Le code du projet peut utiliser les variables globales de script Xec ainsi que
les API publiques Core/Ops. N'importez pas les classes de base CLI privées de Xec.
Consultez [création de commandes personnalisées](custom/creating-commands.md)
pour l'enregistrement et la découverte.

## Cibles et concurrence {#target-selection}

```bash
pnpm exec xec on "hosts.*" node --version
pnpm exec xec on "hosts.*" node --version --parallel --max-concurrent 4
pnpm exec xec copy --recursive ./assets/ hosts.staging:/srv/example/assets/
```

### Exécution parallèle {#parallel-execution}

`on` est séquentiel par défaut ; demandez un parallélisme borné pour les
opérations indépendantes. Mettez les motifs de cibles entre guillemets afin que
le shell appelant ne les développe pas. Les noms qualifiés tels que
`hosts.staging`, `containers.worker` et `pods.api` évitent toute ambiguïté. Une
commande de copie attend deux extrémités, et non une source, une cible et une
destination en tant que trois arguments distincts.

## Plans, sorties et échecs {#error-handling}

### Aperçu {#dry-run-mode}

Utilisez l'option `--dry-run` prise en charge par une commande avant d'appliquer
un effet lorsque cela est utile. Il s'agit d'un contrat d'aperçu géré par cette
commande, et non d'un bac à sable pour du code arbitraire. La version source
actuelle refuse l'évaluation de commandes au moment du chargement lors des
simulations prises en charge ; la version publiée 0.12.0 ne contient pas toutes
ces protections.

### Sortie et statut de sortie {#exit-codes}

La sortie lisible par machine est également spécifique à chaque commande. Par
exemple, `xec config --output json validate` renvoie un document de validation
unique. Un indicateur de sortie générique ne peut pas transformer la sortie
standard arbitraire d'un script en reçu structuré.

Une réponse SSH perdue ou un délai d'attente local expiré ne prouve pas qu'un
effet à distance ne s'est jamais produit. Inspectez la même opération et l'état
de sa cible avant de réessayer. Pour les échecs gérés et l'annulation, consultez
les [codes de sortie](cli-reference.md#exit-codes).

## Voir aussi {#see-also}

- [Référence CLI](./cli-reference.md)
- [Configuration](../configuration/overview.md)
- [Créer des commandes personnalisées](./custom/creating-commands.md)
- [Scripts portables](../introduction/portable-scripts.md)
