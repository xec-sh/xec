---
title: "new"
description: "Créer des modèles de départ exécutables pour les projets, scripts, commandes, tâches et profils"
slug: "/fr/docs/commands/built-in/new"
locale: "fr"
canonicalId: "commands/built-in/new"
canonicalSha256: "ef1ee28157377344"
---

# new {#new}

`new` génère une base de départ concise que vous contrôlez et relisez. Cette
commande ne déploie pas d'application et n'enregistre pas de moteur d'extension.

:::note Échafaudage Xec 0.13.0
Les exemples utilisent Xec 0.13.10. La version 0.12.0 comporte d'anciens modèles
de projet, de tâche et de profil, un générateur d'extensions inopérant et des
options qui n'implémentent pas le comportement annoncé. Le code source actuel
corrige ces modèles de départ, rejette les aperçus non pris en charge et supprime
`--from` ainsi que l'option inopérante `new --profile`. Utilisez une
configuration explicite et relue sur la version 0.12.0.
:::

## Synopsis {#synopsis}

```bash
pnpm exec xec new [type] [name] [options]
pnpm exec xec n [type] [name] [options]
pnpm exec xec init [type] [name] [options]
```

## Arguments {#arguments}

Les types pris en charge sont `project`, `script`, `command`, `task` et `profile`.
Dans un terminal interactif, les choix omis sont demandés à l'utilisateur. Dans
un tube (pipe) ou en CI, fournissez explicitement le type et le nom ;
`new project` peut initialiser le répertoire courant.

## Options {#options}

| Option | Portée |
| --- | --- |
| `-d, --desc <text>` | Description de l'artefact |
| `-f, --force` | Remplace explicitement l'artefact existant nommé |
| `-m, --minimal` | Projet sans le script d'exemple ni la documentation |
| `--skip-git` | Ne pas initialiser Git pour un projet |
| `--advanced` | Script/commande étendu ou tâche multi-étapes/profil à cible locale |
| `--js` | Génère du JavaScript au lieu de TypeScript pour un script ou une commande |
| `-c, --config <path>` | Fichier explicite modifié par `new task` ou `new profile` |

Il n'existe aucune opération de téléchargement de modèle ni d'activation de
profil. Le code source actuel refuse `--dry-run` et les formats `--output` non
textuels avant d'écrire quoi que ce soit : il ne peut pas produire un aperçu
fidèle d'échafaudage général ni un reçu structuré. Générez dans un répertoire
isolé pour inspecter un modèle de départ avant de l'adopter.

## Initialiser un projet {#project-creation}

Avant `pnpm add`, configurez le [registre pnpm 12](../../introduction/installation.md#project-installation)
dans le projet généré.

```bash
pnpm exec xec new project automation --skip-git --desc 'Project operations'
cd automation
pnpm add -D -E @xec-sh/cli@0.13.10
pnpm exec xec run check
```

Dans un projet Node existant, la commande utilise le répertoire du projet courant
et ses métadonnées. Vérifiez le répertoire détecté ; passer un nom ne force pas
la création d'un projet imbriqué lorsque `package.json` est déjà présent.
`--force` autorise le remplacement de la configuration Xec de ce projet.

L'échafaudage standard inclut une tâche exécutable `hello` et une séquence
`check` qui inspecte Node et appelle `hello`. Le mode minimal conserve uniquement
la petite configuration. La commande n'installe pas les dépendances à votre
place.

:::filetree{title="Projet standard"}
- `.xec/`
  - `config.yaml` — Définitions de tâches exécutables
  - `.gitignore` — Exclusions générées pour les artefacts locaux
  - `scripts/`
    - `example.ts` — Exemple de script local
  - `commands/` — Commandes natives du projet
- `package.json` — Métadonnées et types de commandes du nouveau projet
- `README.md` — Mode d'emploi ; le contenu existant de README est préservé
:::

### Initialisation Git {#git-integration}

Dans un terminal interactif, l'initialisation Git est proposée sauf si
`--skip-git` est fourni. L'échafaudage non interactif n'initialise pas Git. Le
code source actuel exécute `git init` uniquement après confirmation ; il n'indexe
pas l'arbre de travail et ne crée pas de commit. Relisez le contenu généré et
commitez-le vous-même.

## Scripts {#script-creation}

```bash
pnpm exec xec new script inspect-runtime --desc 'Inspect the local runtime'
pnpm exec xec run .xec/scripts/inspect-runtime.ts
pnpm exec xec new script inspect-target --advanced --js
pnpm exec xec run .xec/scripts/inspect-target.js -- --dry-run
```

### Fichiers de script {#file-permissions}

Les scripts sont écrits sous `.xec/scripts/` et marqués comme exécutables. Le
modèle de base effectue des observations locales. Le modèle avancé analyse ses
propres arguments `--env`, `--dry-run` et `--verbose`. L'environnement de
développement sélectionne la cible locale ; la préproduction et la production
exigent la cible SSH configurée correspondante et ne basculent jamais vers une
exécution locale. La nouvelle tentative couvre uniquement la vérification
d'exécution idempotente.

Dans le code source actuel, son aperçu interdit l'évaluation de commandes de
configuration et n'exécute pas la vérification de l'environnement d'exécution. Il
s'agit toujours d'un programme ordinaire que vous devez relire avant d'y ajouter
des effets ou d'autres mécanismes de nouvelle tentative.

## Commandes natives {#command-creation}

```bash
pnpm exec xec new command inspect-app
pnpm exec xec inspect-app --help
pnpm exec xec new command inventory --advanced --js
pnpm exec xec inventory list
```

Les commandes sont écrites sous `.xec/commands/` et enregistrées via Commander.
L'exemple avancé illustre les sous-commandes et la confirmation explicite. Ses
exemples d'actions de création/suppression sont des démonstrations ; ils ne
persistent pas d'inventaire. Remplacez-les par la véritable opération
propriétaire avant de présenter la commande comme une API applicative.

Aucun manifeste d'extension, aucune classe de base CLI privée ni aucun second
analyseur de redirection n'est requis. Voir [Développement de commandes natives](../custom/creating-commands.md).

## Tâches et profils {#task-creation}

```bash
pnpm exec xec new task inspect --advanced --desc 'Check runtime and print a message'
pnpm exec xec run inspect --message 'Reviewed input'
pnpm exec xec new profile staging --advanced
XEC_PROFILE=staging pnpm exec xec run inspect
```

Les tâches et les profils sont ajoutés au fichier du projet, ou au fichier
explicitement sélectionné avec `--config`. Les entrées nommées existantes
nécessitent `--force` pour être remplacées. La configuration générée est validée
avant d'être enregistrée, et les descriptions restent des données YAML littérales
même lorsqu'elles contiennent de la ponctuation ou des sauts de ligne.

La tâche avancée comporte un paramètre chaîne déclaré, une table de variables
d'environnement de tâche et deux étapes de commande locale. Elle n'invente pas de
planification, de hooks d'événements, de déploiement automatique ni de retour
arrière (rollback).

### Profils {#profile-creation}

Le profil avancé ajoute `NODE_ENV` pour la cible locale ; il ne fait référence à
aucun profil de base ni serveur distant inexistant. Le dernier exemple utilise
la syntaxe POSIX d'affectation d'environnement.

## Extensions non prises en charge {#extension-creation}

`new extension` échoue désormais avant de créer des fichiers, car Xec ne possède
pas de chargeur d'extensions. Une ancienne clé de configuration `extensions` est
également rejetée avant l'initialisation des fournisseurs ou la substitution de
commandes. Utilisez plutôt des commandes natives, des tâches explicites ou des
paquets importés normalement.

## Validation et échecs {#validation}

Les noms ne peuvent pas contenir de séparateurs de chemin. Les noms de projet
utilisent des lettres, des chiffres, des tirets et des tirets bas ; les noms de
script autorisent en plus les points ; les noms de commande, tâche et profil
autorisent en plus les deux-points. Le répertoire courant est un cas explicite
d'initialisation de projet, et non un échappement arbitraire de chemin.

### Échecs {#error-handling}

Aucune invite n'est supposée acceptée dans un processus non interactif. Les
entrées invalides, les fonctionnalités non prises en charge et les écrasements
refusés produisent un statut d'échec. Voir le
[contrat partagé des codes de sortie](../cli-reference.md#exit-codes) ; des codes
numériques spécifiques à un artefact ne sont pas garantis.

## Voir aussi {#see-also}

- [Run](./run.md)
- [Édition de la configuration](./config.md)
- [Développement de commandes natives](../custom/creating-commands.md)
- [Installation](../../introduction/installation.md)
