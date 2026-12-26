---
title: "config"
description: "Inspecter et modifier la configuration du projet, les cibles, les variables et les tâches"
slug: "/fr/docs/commands/built-in/config"
locale: "fr"
canonicalId: "commands/built-in/config"
canonicalSha256: "213c8db2cf57f69c"
---

# config {#config}

`xec config` modifie la configuration du projet via le même chargeur, le même schéma et les mêmes définitions de cibles que ceux utilisés lors de l'exécution. Les modifications préservent les commentaires ainsi que les paramètres non concernés dans le fichier du projet.

```bash
xec config [command]
xec conf [command]
xec cfg [command]
```

## Lire la configuration {#read-configuration}

```bash
xec config list
xec config list --path targets
xec config list --output json
xec config get targets.hosts.staging.host
xec config view --defaults
```

`list` lit la configuration résolue. `--path` sélectionne un sous-arbre imbriqué. `--json` est également accepté par `list`. `get` sélectionne une valeur unique avec la notation par points. `view --defaults` distingue les valeurs par défaut héritées dans l'affichage lisible par l'utilisateur.

## Modifier les valeurs {#edit-values}

```bash
xec config set name example
xec config set vars.REGION eu-west-1
xec config set targets.hosts.staging.port 2222 --json
xec config set vars.FEATURES '["search","reports"]' --json
xec config unset vars.OLD_REGION
```

Les valeurs restent des chaînes de caractères, sauf si `--json` analyse une valeur JSON. `set` et `unset` acceptent `--dry-run` pour afficher la modification proposée tout en préservant le fichier. Une modification met à jour le document du projet et conserve la configuration héritée dans sa source d'origine.

```bash
xec config set vars.REGION eu-central-1 --dry-run
xec config --dry-run unset vars.OLD_REGION
```

## Édition interactive {#interactive-editing}

Exécutez `xec config` dans un terminal pour parcourir les cibles, variables, tâches, valeurs par défaut et paramètres personnalisés. L'éditeur interactif utilise les invites de Kit. L'annulation interrompt l'édition en cours avant qu'elle ne soit enregistrée.

Les commandes interactives nécessitent à la fois une entrée et une sortie de terminal. Les environnements d'intégration continue (CI), les entrées redirigées, `--quiet` et les modes de sortie machine requièrent des arguments explicites pour les opérations qui les prennent en charge.

## Cibles {#targets}

```bash
xec config targets list
xec config targets add
xec config targets edit hosts.staging
xec config targets delete hosts.staging
xec config targets delete hosts.staging --force
```

`add` demande un hôte SSH, un conteneur Docker ou un pod Kubernetes ainsi que ses paramètres de connexion. `edit` ouvre la définition nommée. Un identifiant qualifié sélectionne son entrée exacte, comme `hosts.staging` ou `containers.worker`. Un nom simple est accepté lorsqu'il identifie une unique définition.

`delete` demande confirmation. `--force` confirme explicitement la suppression de la définition nommée pour l'automatisation. `add`, `edit` et `delete` prennent en charge `--dry-run`.

## Variables {#variables}

```bash
xec config vars list
xec config vars set REGION eu-west-1
xec config vars set EMPTY ''
xec config vars set REGION
xec config vars delete REGION --force
xec config vars import .env.local
xec config vars export .env.export
```

Fournir une valeur à `vars set` écrit directement cette valeur, y compris une chaîne vide. L'omettre ouvre une invite. Les noms de variables utilisent des lettres majuscules, des chiffres et des traits de soulignement, en commençant par une lettre ou un trait de soulignement.

`import` lit les affectations depuis le fichier `.env` nommé. `export` écrit les variables actuelles dans le fichier nommé. Les références `$secret:` stockées sont émises sous forme de commentaires renvoyant le lecteur vers `xec secrets get`.

`vars delete` demande confirmation dans un terminal sauf si `--force` est présent. `set`, `delete` et `import` acceptent `--dry-run`.

## Tâches {#tasks}

```bash
xec config tasks list
xec config tasks view build
xec config tasks create
xec config tasks validate
xec config tasks delete build --force
```

`view` affiche la tâche nommée. `create` ouvre un éditeur interactif de définition. `validate` vérifie les formes de tâches prises en charge par l'exécuteur. `delete` confirme la tâche exacte nommée, avec `--force` pour l'automatisation. `create` et `delete` acceptent `--dry-run`.

## Valeurs par défaut {#defaults}

```bash
xec config defaults view
xec config defaults ssh
xec config defaults docker
xec config defaults k8s
xec config defaults commands
```

Les quatre éditeurs écrivent les valeurs par défaut des cibles ou des commandes une fois l'ensemble du flux d'invites réussi. Chacun accepte `--dry-run`. Les fichiers ordinaires peuvent conserver les valeurs par défaut implicites. Utilisez `config set` pour effectuer une modification explicite sans interaction.

Les sources actuelles dérivent l'éditeur des valeurs par défaut des commandes à partir des options et sous-commandes natives enregistrées. Elles n'annoncent plus de schémas inexistants `exec`, `sync` ou uniquement d'alias `cp`. Les clés inconnues et les contrôles propres à l'invocation sont refusés. Cette évolution est plus récente que la version publiée 0.12.0.

## Validation et diagnostic {#validation-and-doctor}

```bash
xec config validate
xec config doctor --dry-run
xec config doctor
xec config doctor --defaults
```

`validate` charge la configuration et signale les problèmes de schéma, de cibles et de définitions de tâches. Les erreurs de validation produisent un code de sortie d'échec. `validate --output json` renvoie un document unique contenant `valid`, `errors` et `warnings`. `doctor --output json` inclut ses modifications et le résultat de validation dans un même document.

`doctor` normalise la version de la configuration et propose les métadonnées de projet manquantes. Dans les sources actuelles, il valide le candidat complet proposé avant d'écrire tout correctif ; des options de commande natives invalides bloquent également l'écriture. `--dry-run` valide et prévisualise ce candidat sans l'enregistrer. `--defaults` ajoute la base commune (`version: '1.0'` et la cible locale), et non un second inventaire de chaque valeur par défaut de la CLI ou des adaptateurs.

Ces corrections liées à la validation et aux valeurs par défaut sont plus récentes que la version npm 0.12.0. Sur cette version, vérifiez les modifications proposées et lancez une validation explicite après édition. Les métadonnées sont facultatives, et une cible Kubernetes peut légitimement sélectionner des pods par étiquette sans nom de pod explicite.

## Confiance de configuration {#configuration-trust}

Une configuration contenant une substitution de commande peut exécuter du code lors du chargement. L'approbation est associée au contenu du fichier examiné.

```bash
xec config trust
xec config trust --list
xec config trust --revoke
```

`trust` recherche le fichier `.xec/config.yaml` ou `.xec/config.yml` le plus proche sans charger ses commandes, puis demande l'approbation. `--list` affiche les approbations existantes. `--revoke` retire l'approbation pour la configuration du projet sélectionnée.

## Guides associés {#related-guides}

- [Fichiers de configuration](../../configuration/config-file.md)
- [Validation de la configuration](../../configuration/advanced/validation.md)
- [Inspect](./inspect.md)
- [Secrets](./secrets.md)
