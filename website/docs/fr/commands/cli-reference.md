---
title: "Référence CLI"
description: "Syntaxe des commandes installées, portée des options, environnement et contrats d'échec"
slug: "/fr/docs/commands/cli-reference"
locale: "fr"
canonicalId: "commands/cli-reference"
canonicalSha256: "a5f00d64443b2d45"
---

# Référence CLI {#cli-reference}

Utilisez la CLI épinglée par le projet, par exemple `pnpm exec xec`. Les exemples ci-dessous supposent cette installation. Les noms et alias des commandes intégrées sont déclarés dans `apps/xec/src/utils/command-manifest.ts` ; chaque commande possède son propre schéma d'options natif.

## Synopsis {#synopsis}

```bash
xec [root-options] <command> [command-options] [arguments]
xec [root-options] run <script-file> -- [script-arguments]
xec [root-options] run <task-name> [task-parameters]
xec [root-options] -- <executable> [arguments]
```

Un raccourci de tâche (`xec check`) n'est disponible que lorsqu'aucune commande enregistrée ne possède ce nom. `deploy`, `build` et `test` sont des définitions propres au projet, et non des workflows intégrés. Vérifiez leur aide ou la définition de tâche dans le projet avant de les utiliser.

## Options globales {#global-options}

| Option | Signification |
| --- | --- |
| `-h, --help` | Afficher l'aide de la racine ou de la commande sélectionnée |
| `-V, --version` | Afficher la version installée de la CLI |
| `--cwd <path>` | Définir le répertoire de travail avant la découverte et l'exécution |
| `-v, --verbose` | Activer les diagnostics détaillés |
| `-q, --quiet` | Supprimer la présentation non essentielle de Xec |
| `--no-color` | Désactiver la coloration de l'affichage |
| `-e, --eval <code>` | Évaluer du code dans l'environnement d'exécution de script Xec |
| `--repl` | Ouvrir l'environnement d'exécution de script interactif |

### Portée des options {#output-control}

Placez les options racines avant le mot-clé de la commande. Les drapeaux courts peuvent avoir une signification différente au sein d'une commande : `-v` à la racine signifie verbeux ; `logs -v` signifie inverser son filtre. Le mode silencieux ne peut pas supprimer les sorties arbitraires émises par le code du projet.

```bash
xec --version
xec --cwd ./project config validate
xec -e 'console.log(process.version)'
xec -- node --version
```

Pour une exécution locale explicite, `xec -- <executable> [arguments]` préserve chaque argument comme donnée brute. Les espaces, guillemets, signes dollar et opérateurs shell ne sont pas réinterprétés. Demandez explicitement un shell lorsque c'est l'opération souhaitée, par exemple `xec -- sh -c 'printf "%s\\n" hello | wc -l'` sur POSIX. Les sources actuelles contournent la découverte des commandes et de la configuration du projet pour cette forme et ne devinent jamais un hôte, un conteneur ou un pod. Utilisez `on` ou `in` pour l'exécution distante. Ces corrections d'arguments et de découverte sont plus récentes que la version npm 0.12.0.

## Options de commande {#command-options}

Utilisez `xec <command> --help` et l'aide des sous-commandes pour consulter le schéma installé. `--config`, `--profile`, `--dry-run` et `--output` ne sont pas des drapeaux racines. Leur prise en charge et leur portée appartiennent à l'opération sélectionnée.

```bash
xec config --config .xec/preview.yaml validate
xec config --output json validate
xec on hosts.staging node --version --timeout 30s
xec copy --recursive ./assets/ hosts.staging:/srv/example/assets/
```

### Concurrence {#parallel-execution}

`copy` prend exactement deux points de terminaison et ne dispose pas d'option `--timeout`. `on` est séquentiel sauf si `--parallel` est fourni ; sa limite de concurrence est de 10 par défaut. `copy` utilise une limite de 4 lorsque la copie parallèle est demandée. Les limites décrivent le travail simultané, et non une promesse d'accélération linéaire.

### Scripts {#2-script-file-execution}

```bash
xec run .xec/scripts/report.ts -- --format json
xec run hello --message 'Hello from a task'
xec run hello -p message=Hello
```

### Paramètres de tâche {#3-task-execution}

Les exemples de tâches nécessitent une tâche déclarée `hello` avec un paramètre `message`. Les arguments de script inconnus sont transmis ; les paramètres de tâche doivent être nommés et sont validés par rapport à la définition de la tâche. Un paramètre de tâche nommé `profile` n'est pas un sélecteur de profil. Sélectionnez la configuration de la tâche avec `XEC_PROFILE`.

Un fichier `.ts`, `.js` ou `.mjs` peut également être invoqué directement. Le script s'exécute localement avec `args`, `argv`, `$` et les utilitaires de script documentés. Son moteur d'exécution détermine où les commandes shell s'exécutent. La transformation TypeScript utilise le chargeur de Xec ; un amorçage distinct via `tsx` ou `ts-node` est inutile.

### Commandes dynamiques {#5-dynamic-commands}

Le projet possède ses commandes dans `.xec/commands/`. Leur fonction d'enregistrement exportée reçoit le programme Commander natif. Placez la validation et l'aide dans ce schéma, et appelez les API publiques Core/Ops dans l'action. Une commande dynamique est du code applicatif de confiance et peut produire des effets dès le chargement du module ; `--help` ou un drapeau personnalisé `--dry-run` ne constitue pas un bac à sable général.

## Priorité de configuration {#configuration-precedence}

Les couches de configuration, de la priorité la plus basse à la plus haute, sont : base intégrée, fichier global, fichier du projet, fichier `XEC_CONFIG` supplémentaire, valeurs `XEC_*`, profil actif. Les options explicites de commande sont ensuite appliquées par la commande CLI propriétaire. Les paramètres de tâche forment un espace de noms d'invocation distinct.

### Valeurs par défaut de la CLI et des commandes {#1-command-line-options}

Les sources actuelles résolvent les valeurs par défaut des commandes à partir du schéma réel de cette commande : les valeurs explicites en CLI l'emportent sur la configuration, qui l'emporte sur les valeurs par défaut de l'analyseur. Elles conservent explicitement `false`, `0` et les chaînes vides, et rejettent les clés inconnues. Ces corrections ne sont pas présentes dans la version npm 0.12.0 ; passez explicitement les valeurs critiques sur cette version. Consultez les [champs de configuration](../configuration/config-file.md#commands-section).

## Variables d'environnement {#environment-variables}

| Variable | Signification |
| --- | --- |
| `XEC_HOME_DIR` | Répertoire de configuration global à la place de `~/.xec` |
| `XEC_CONFIG` | Fichier de configuration supplémentaire, prioritaire sur le fichier du projet |
| `XEC_PROFILE` | Profil de configuration actif |
| `XEC_COMMANDS_PATH` | Répertoires supplémentaires de commandes dynamiques |
| `XEC_DEBUG` | Diagnostics supplémentaires dans le sous-système concerné |
| `XEC_NO_INTERACTIVE` | Désactiver les invites de génération ; les exécutions hors terminal ne peuvent pas non plus afficher d'invites |
| `NO_COLOR`, `FORCE_COLOR=0` | Contrôles standard de couleur |

Les surcharges de chemin passent en minuscules et remplacent chaque trait de soulignement par un point : `XEC_VARS_APP_NAME=web` signifie `vars.app.name = 'web'`. Les valeurs restent des chaînes de caractères. Il n'existe pas de contrôles d'exécution universels nommés `XEC_TIMEOUT`, `XEC_PARALLEL`, `XEC_SHELL` ou `XEC_VERBOSE`. Utilisez les options réelles de la commande ou les paramètres de cible/tâche.

```bash
XEC_PROFILE=staging xec run check
XEC_VARS_APP_NAME=example xec config get vars.app.name
XEC_CONFIG=.xec/override.yaml xec config validate
```

Ces affectations utilisent la syntaxe shell POSIX. Sous Windows, définissez les variables d'environnement du processus selon la syntaxe du shell appelant ; Xec ne réécrit pas le shell hôte.

## Aperçu et sortie structurée {#preview-and-machine-output}

Une simulation à blanc prise en charge doit identifier ce qui est connu sans exécuter l'effet. Les sources actuelles refusent la substitution de commande dans la configuration pendant une simulation ; les aperçus de script/eval n'évaluent pas le programme et ne peuvent donc pas énumérer ses effets. `new` refuse explicitement les aperçus non pris en charge au lieu d'écrire des fichiers derrière un drapeau `--dry-run`. Ces protections sont plus récentes que la version npm 0.12.0.

N'utilisez la sortie structurée que lorsque la commande définit un résultat structuré. `xec config --output json validate` renvoie `valid`, `errors` et `warnings`. N'analysez pas du texte coloré comme un reçu de déploiement et ne supposez pas qu'un drapeau de sortie générique sérialise tout ce qu'un script du projet affiche.

### Publication d'espace de travail {#workspace-release}

Après avoir [enregistré la commande](../ops/release.md#use-the-library-in-another-workspace), exécutez `pnpm exec xec release --help`. Sélectionnez une seule opération par invocation.

| Opération | Effet avec confirmation |
| --- | --- |
| `--list-packages` | Afficher l'inventaire public dans l'ordre des dépendances. Aucune version ni confirmation requise. |
| `--prepare` | Commiter les versions, compiler, vérifier les archives et créer le tag local. Ajoutez `--offline` pour les dépendances en cache. |
| `--push` | Pousser atomiquement la branche configurée et le tag exact. |
| `--ship` ou `--resume` | Exiger la CI de poussée configurée, réconcilier les envois vers le registre et vérifier GitHub. Ajoutez `--managed-registry` uniquement pour une publication Omnitron. |
| `--github-only` | Vérifier tous les envois existants et récupérer GitHub. Seule cette opération accepte `--workspace <path>`. |

Fournissez une version exacte sans `v` initial. Utilisez `--dry-run` pour obtenir un plan local et `--yes` pour exécuter l'opération sélectionnée. Le plan n'interroge pas les services distants. Conservez la même [base de notes](../ops/release.md#changelog-and-release-notes) entre les tentatives de publication et de reprise.

## Codes de sortie {#exit-codes}

Le gestionnaire d'erreurs partagé associe les erreurs reconnues comme suit. Les erreurs natives de l'analyseur, les erreurs levées simples et les codes de sortie explicites du projet peuvent avoir une autre provenance ; le code `1` seul ne classe pas le résultat distant d'une opération.

| Code | Signification |
| --- | --- |
| 0 | Commande terminée avec succès |
| 1 | Échec générique ou non classifié |
| 2 | `ValidationError` |
| 3 | `ConfigurationError` |
| 4 | `ModuleError` |
| 5 | `TaskError` |
| 6 | `RecipeError` |
| 7 | `NetworkError` |
| 8 | `FileSystemError` |
| 9 | `TimeoutError` |
| 10 | `ENOENT` |
| 11 | `EACCES` |
| 12 / 13 | `ENOTDIR` / `EISDIR` |
| 130 / 143 | Annulation par `SIGINT` / `SIGTERM` |

Une commande enfant terminée conserve son code de sortie non nul, y compris en mode silencieux. Pour une commande directe réussie, stdout et stderr conservent leur flux et leurs espaces blancs ; le mode silencieux supprime les deux flux capturés. Les commandes en échec utilisent stderr pour les diagnostics. Les sources actuelles incluent un aperçu expurgé de chaque flux capturé, borné à 16 Kio, et signalent explicitement la troncature. Les erreurs JSON/YAML conservent `exitCode`, `signal`, `stdout`, `stderr` et `outputTruncated` lorsqu'ils sont disponibles ; le mode débogage n'ajoute pas de texte autour de ce document. Les causes de commandes imbriquées utilisent le même aperçu. Cela corrige l'absence de sortie/statut dans npm 0.12.0. La limite s'applique à l'affichage des diagnostics, et non au contrat de capture des résultats de Core.

### Annulation {#cancellation}

Les sources actuelles interrompent la portée d'exécution propriétaire dès le premier signal de terminaison et attendent son nettoyage. Les délais propres à l'opération restent applicables. Un second signal force la sortie et signale un nettoyage incomplet. Ce chemin d'annulation coordonnée est plus récent que la version publiée 0.12.0.

Préférez retourner ou lever une erreur depuis un script plutôt qu'appeler `process.exit()`, qui contourne le nettoyage attendu. Une annulation locale ou une perte de transport ne prouve pas qu'une mutation distante a été annulée. Réconciliez l'état de la cible avant de réessayer.

## Dépannage {#debugging-and-troubleshooting}

```bash
xec --version
xec <command> --help
xec config validate
xec inspect tasks
XEC_DEBUG=true xec <command> --help
```

Remplacez `<command>` par la commande que vous diagnostiquez. Comparez la version installée et son aide avec le fichier de verrouillage du projet. Ne supprimez pas un cache partagé et ne redémarrez pas de services uniquement pour diagnostiquer l'analyse des commandes.

### Mesure des performances {#performance-profiling}

Pour un rapport de latence, consignez la commande, la version installée, le moteur d'exécution, la plateforme, l'état du cache à froid/à chaud et des mesures répétées. Il n'existe aucune garantie universelle en millisecondes ou en mémoire pour les poignées de main SSH, la compilation des modules ou la découverte du projet.

## Voir aussi {#see-also}

- [Choisir une interface de commande](./overview.md)
- [Fichiers de configuration](../configuration/config-file.md)
- [Run](./built-in/run.md)
- [Commandes personnalisées](./custom/creating-commands.md)
- [Scripts portables](../introduction/portable-scripts.md)
