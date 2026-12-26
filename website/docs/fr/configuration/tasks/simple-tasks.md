---
sidebar_label: "Tâches simples"
title: "Tâches de commande et de script"
description: "Configurer une commande ou un script avec des paramètres, des cibles et des valeurs par défaut d'exécution explicites"
slug: "/fr/docs/configuration/tasks/simple-tasks"
locale: "fr"
canonicalId: "configuration/tasks/simple-tasks"
canonicalSha256: "158e017b0ada8b91"
---

# Tâches simples {#simple-tasks}

Une tâche simple désigne une commande shell ou un fichier de script. Commencez par une commande lorsque l'outil fournit déjà le comportement souhaité ; utilisez un script lorsque l'opération nécessite des données typées, des branchements ou une reprise explicite.

Les correctifs de sécurité et d'héritage décrits ici sont disponibles dans **Xec 0.13.0**. Lisez la section sur [la limite de la version publiée 0.12.0](./overview.md#version-boundary) avant d'utiliser des paramètres ou le mode simulation (`dry-run`) sur une version installée.

## Tâches de commande {#command-tasks}

```yaml
version: "1.0"
tasks:
  version: node --version
  types:
    description: Type-check the current project
    command: pnpm typecheck
```

```bash
pnpm exec xec run types
```

`command` est du code source shell de confiance. Les opérateurs tels que les tubes et les redirections appartiennent à ce code source ; un paramètre contenant `|`, `;` ou `$()` n'acquiert pas la même autorité dans l'exécuteur durci. Pour des arguments de programme arbitraires, les scripts peuvent utiliser l'API `shell: false` de Core.

## Propriétés des tâches {#task-properties}

| Propriété | Contrat |
| --- | --- |
| `description` | Texte d'aide affiché lors de l'inspection de la tâche |
| `command` ou `script` | Exactement une forme exécutable |
| `target` | Une référence de cible configurée ou résoluble |
| `targets` | Références de cibles distinctes pour une tâche de commande uniquement |
| `maxConcurrent` | Entier positif limitant le déploiement parallèle des commandes ; 8 par défaut |
| `workdir` | Répertoire de travail des commandes sur leur cible d'exécution |
| `env` | Environnement explicite transmis à cette cible |
| `timeout` | Délai par commande en millisecondes ou chaîne `ms`/`s`/`m`/`h` ; zéro désactive l'échéance |
| `params` | Définitions et validation des paramètres nommés |
| `private` | Masque la tâche dans le listage normal ; ne restreint pas l'exécution |

Le délai d'expiration par défaut d'une commande est de 60 secondes, sauf si un appelant, une tâche, une cible ou une valeur par défaut de l'exécuteur en fournit un autre. Une chaîne numérique sans unité représente des millisecondes dans une définition de tâche ; des unités explicites facilitent la relecture de la configuration.

## Spécification de cible {#target-specification}

```yaml
version: "1.0"
targets:
  hosts:
    staging:
      host: staging.example.net
      user: deploy
tasks:
  status:
    target: hosts.staging
    workdir: /srv/project
    timeout: 10s
    command: git status --short
```

La référence sélectionne l'endroit où la commande s'exécute. Elle ne copie pas le dépôt local sur cette machine, n'installe pas les dépendances et n'accorde pas d'accès. SSH utilise la politique de clés d'hôte et d'authentification déclarée.

Pour plusieurs machines, `targets` est une liste de références explicites, et non une chaîne avec jokers :

```yaml
version: "1.0"
tasks:
  versions:
    targets: [hosts.staging, hosts.test]
    maxConcurrent: 2
    command: node --version
```

Les deux hôtes référencés doivent exister dans la configuration du projet. Toutes les cibles sont résolues avant le démarrage de l'exécution. Les opérations démarrées sont attendues même si l'une d'elles échoue ; une exécution parallèle partielle est signalée comme un échec. Utilisez des tâches distinctes pour une reprise par cible.

## Variables d'environnement {#environment-variables}

```yaml
version: "1.0"
tasks:
  check:
    command: node --version
    env:
      NODE_ENV: test
    workdir: .
    timeout: 30s
```

L'ordre de priorité est la cible, la tâche, l'étape, puis l'environnement explicite de l'appelant. Le `process.env` local est disponible pour la résolution `${env.NAME}`, mais n'est pas copié automatiquement vers un hôte SSH, un conteneur ou un pod. Fournissez uniquement les valeurs dont l'opération distante a besoin. Les identifiants ne doivent pas apparaître dans les arguments de commande ni dans les exemples.

## Paramètres {#parameters}

```yaml
version: "1.0"
tasks:
  report:
    params:
      - name: format
        type: enum
        values: [text, json]
        default: text
      - name: limit
        type: number
        min: 1
        max: 100
        default: 20
    command: node tools/report.js --format ${params.format} --limit ${params.limit}
```

`tools/report.js` est le programme de rapport du projet ; Xec ne le fournit pas.

```bash
pnpm exec xec run report --format json --limit 10
pnpm exec xec run report -p format=json -p limit=10
```

La validation prend en charge `string`, `number`, `boolean`, `array` et `enum`, avec des motifs de chaîne, des bornes numériques, des bornes sur les éléments et le nombre d'éléments de tableau, des paramètres obligatoires et des valeurs par défaut. Les paramètres de tâche sont nommés. Les noms CLI contenant des points sont des clés littérales, et non un constructeur d'objet ; passez une valeur JSON lorsque le programme a besoin d'une entrée structurée.

## Tâches de script {#script-tasks}

Une valeur `script` pointe vers un fichier. Elle ne contient pas de JavaScript en ligne :

```yaml
version: "1.0"
tasks:
  report:
    description: Collect a project report
    script: .xec/scripts/report.ts
```

Le fichier s'exécute dans le processus Xec local via le chargeur de scripts. Dans un script de tâche, `$target` fournit la cible sélectionnée et les valeurs par défaut de la commande. Le simple `$` reste le moteur Core normal. Les appels JavaScript au système de fichiers et les requêtes HTTP s'exécutent toujours localement.

`workdir`, `env` et `timeout` configurent les commandes passées via `$target` ; ce ne sont ni des mutations à l'échelle du processus ni un délai d'expiration pour le propre CPU, les temporisateurs ou les appels réseau du script. Placez un programme nécessitant une échéance de processus stricte derrière une tâche de commande.

## Gestion des erreurs {#error-handling}

Une sortie de commande non nulle fait échouer la tâche et conserve son code de sortie. `onError.command` au niveau de la tâche peut exécuter une commande de nettoyage explicite ; `onError.emit` émet un événement local de l'exécuteur pour les abonnés à l'API. Il ne s'agit pas d'un courtier d'événements externe. Les mêmes champs sous `onSuccess` s'exécutent après un succès dans la branche `main` durcie.

L'échec d'origine reste visible. Si son gestionnaire d'erreur échoue également, les deux causes sont conservées. Les erreurs de configuration ne déclenchent pas les gestionnaires d'erreur. N'utilisez pas une commande de nettoyage générique comme preuve qu'un déploiement partiellement terminé a été annulé.

## Voir aussi {#see-also}

- [Contrat de tâche et limite de version](./overview.md)
- [Tâches multi-étapes](./multi-step-tasks.md)
- [Interpolation de configuration](../variables/overview.md)
- [Gabarits littéraux Core](../../core/execution-engine/template-literals.md)
