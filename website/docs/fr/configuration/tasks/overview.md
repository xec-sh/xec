---
title: "Vue d'ensemble des tâches"
description: "Commandes nommées et pipelines bornés, avec des contrats explicites d'exécution et d'échec"
slug: "/fr/docs/configuration/tasks/overview"
locale: "fr"
canonicalId: "configuration/tasks/overview"
canonicalSha256: "49d6f595813e39bb"
---

# Vue d'ensemble des tâches {#tasks-overview}

Utilisez une tâche lorsqu'une opération doit disposer d'une commande de projet stable : `xec run check`, `xec run build` ou `xec run report --format json`. Une tâche nomme des outils existants et coordonne leur exécution. Elle ne remplace ni leur graphe de construction, ni leur cache, ni leurs règles de migration de schéma, ni le cycle de vie des services.

Par exemple, Xec gère ce dépôt via des commandes et tâches `.xec` ; Turbo reste propriétaire du graphe de build/test des paquets et du cache. Omnitron reste propriétaire des applications qu'il gère. Conservez cette séparation lorsque vous écrivez votre propre automatisation.

## Limite de version {#version-boundary}

La CLI **0.12.0** publiée prend en charge les tâches, mais son exécuteur comporte des défauts importants : les valeurs de commande YAML sont insérées comme texte shell brut, les tâches de script ignorent le mode simulation (`dry-run`), `fail-fast` peut ignorer `alwaysRun` et les valeurs par défaut de pipeline peuvent être perdues. N'utilisez pas cette version pour accepter des paramètres de tâche non fiables ni pour prévisualiser une opération avec effets de bord. Un programme TypeScript utilisant des tableaux d'arguments Core explicites constitue la frontière appropriée pour des entrées non fiables sur cette version.

Le contrat ci-dessous est disponible dans **Xec 0.13.0**. Mettez à niveau les installations plus anciennes avant de vous appuyer sur ces garanties de paramètres, de prévisualisation et de nettoyage.

## Structure de base d'une tâche {#basic-task-structure}

Placez les tâches dans `.xec/config.yaml` :

```yaml
version: "1.0"
tasks:
  version: node --version
  check:
    description: Check types, then run the package tests
    steps:
      - name: Types
        command: pnpm typecheck
      - name: Tests
        command: pnpm test
```

```bash
pnpm exec xec inspect tasks
pnpm exec xec run version
pnpm exec xec run check
```

Ces commandes supposent que la CLI est épinglée dans les dépendances du projet et que le paquet fournit les scripts `typecheck` et `test`. Un nom de tâche nu est également accessible via le répartiteur de la CLI ; `xec run <name>` reste sans ambiguïté lorsqu'un nom de tâche risque d'entrer en collision avec une commande intégrée ou une commande de projet.

## Types de tâches {#task-types}

Une tâche définit exactement une forme d'exécution :

| Forme | Signification |
| --- | --- |
| `command: string` | Programme shell de confiance, les valeurs configurées passant par la frontière d'échappement de Core |
| `script: path` | Fichier JavaScript/TypeScript local chargé via Xec ; la valeur est un chemin de fichier, pas du code en ligne |
| `steps: [...]` | Pipeline ordonné ou parallèle borné de commandes, tâches imbriquées et fichiers de script |

Utilisez un script TypeScript pour les branchements, le traitement de données typées, les API externes ou une opération dont l'état doit être réconcilié après une interruption. Utilisez une [commande de projet](../../commands/custom/creating-commands.md) dynamique pour une CLI dédiée avec ses propres options et son aide. Les tâches YAML sont volontairement plus restreintes que ces API.

## Paramètres et données {#parameters-and-data}

```yaml
version: "1.0"
tasks:
  greet:
    params:
      - name: name
        type: string
        default: World
    command: printf 'Hello, %s\n' ${params.name}
```

```bash
pnpm exec xec run greet --name Engineer
pnpm exec xec run greet -p name=Engineer
```

Dans l'exécuteur durci, les paramètres, valeurs d'environnement, secrets, sorties de commande et sorties d'étapes enregistrées restent des données. Une valeur contenant `${cmd:...}` n'est pas réexécutée. Seuls les modèles de variables rédigés dans la configuration peuvent référencer récursivement d'autres variables déclarées. Cela ne rend pas sûre une configuration non fiable : ses commandes littérales et ses scripts constituent du code exécutable.

Les surcharges d'environnement telles que `XEC_VARS_NAME` restent des données littérales même à travers les références de variables et les opérations de sauvegarde/rechargement. Elles ne peuvent pas introduire de définitions de tâche, de profil ou d'extension. Un fichier YAML de profil séparé est soumis au même contrôle de confiance sur la substitution de commandes que la configuration principale. Ces protections sont incluses dans la version 0.13.0.

Les tableaux s'étendent en arguments distincts et doivent apparaître en dehors de guillemets littéraux. Les valeurs scalaires usuelles entre guillemets POSIX/PowerShell sont prises en charge. Les expansions shell complexes, les documents en ligne (*here-documents*) et les positions d'interpolation échappées échouent explicitement ; déplacez cette logique dans un script et utilisez un tableau d'arguments explicite.

## Portée d'exécution {#execution-scope}

Un pipeline transmet ses propriétés `target`, `workdir`, `env` et `timeout` de commande à ses étapes et tâches imbriquées. Une cible explicite sur une étape surcharge la cible héritée ; les options de l'appelant surchargent les valeurs par défaut de la tâche. La transmission d'environnement n'inclut que la configuration explicite de la cible, de la tâche, de l'étape ou de l'appelant. Les commandes locales héritent toujours de l'environnement du processus local dans l'adaptateur local.

Une tâche de commande peut fournir des `targets` distincts pour une exécution en éventail (*fan-out*). Chaque cible est résolue avant le démarrage des commandes ; la limite de concurrence par défaut est de 8. Définissez `maxConcurrent` lorsqu'une borne de concurrence plus petite ou plus grande est adaptée. `target` et `targets` sont mutuellement exclusifs. Les cibles multiples sur les définitions de script ou de pipeline sont rejetées ; appelez plutôt des tâches explicites par cible.

Un script s'exécute localement. Les valeurs par défaut de commande héritées configurent son handle `$target` ; elles ne modifient pas `process.cwd()`, ne mutent pas `process.env`, ne déplacent pas JavaScript vers l'hôte distant et n'imposent pas de délai d'expiration à du code JavaScript arbitraire. Les étapes de script en processus, y compris les tâches de script imbriquées, ne peuvent pas s'exécuter dans un pipeline parallèle.

## Achèvement et échec {#completion-and-failure}

La CLI retourne un code différent de zéro pour une tâche en échec. L'API `TaskManager` renvoie un `TaskResult` ; les appelants doivent inspecter `success` plutôt que de supposer qu'une promesse résolue prouve le succès.

```typescript
import { ConfigurationManager, TaskManager } from '@xec-sh/ops';

const manager = new TaskManager({ configManager: new ConfigurationManager() });
const result = await manager.run('check');
if (!result.success) {
  throw result.error ?? new Error('Project checks failed');
}
```

Les résultats de pipeline conservent l'ordre et les indices source, même lorsque les noms se répètent ou que les étapes se terminent de manière concurrente. Les étapes ignorées incluent une raison. `alwaysRun` effectue le nettoyage après un échec ; dans un pipeline parallèle, il attend chaque étape déjà démarrée. Un nettoyage réussi ne transforme pas l'opération échouée en succès.

`failFast` arrête le travail en file d'attente ; il n'annule pas le travail déjà en cours d'exécution. La nouvelle tentative automatique est limitée à une commande unique ayant produit un code de sortie non nul confirmé. Un délai expiré ou une réponse perdue ne prouve pas qu'un effet ne s'est pas produit. La reprise d'opérations critiques nécessite un contrat d'état et de propriété propre à l'opération ; un pipeline de tâches générique ne fournit ni transactions durables ni restauration automatique (*rollback*).

## Prévisualisation {#preview}

Dans Xec 0.13.0, `xec run <task> --dry-run` valide la forme de la tâche et affiche les opérations déclarées sans charger de scripts, résoudre de cibles, évaluer de conditions ni exécuter de fournisseurs de valeurs exécutables. Les valeurs nécessitant l'évaluation d'une commande ou d'un fournisseur de secrets lors du chargement de la configuration provoquent un refus explicite. Elles sont inconnues, et non remplacées par des valeurs inventées.

Le succès d'une prévisualisation signifie qu'une prévisualisation s'est terminée. Ce n'est ni un reçu d'exécution ni la preuve qu'une cible est joignable. Utilisez la version 0.13.0 ou ultérieure pour ce contrat de prévisualisation.

## Limites délibérées {#deliberate-limits}

L'exécuteur de tâches n'implémente pas `hooks`, `emits`, les abonnements à des événements via `on`, `cache`, `schedule`, `template` ni `dependsOn`. Xec 0.13.0 rejette ces clés au lieu de les ignorer silencieusement, et le type public `TaskDefinition` ne les expose pas (`@xec-sh/ops/config/types`). `TaskStep.parallel` est également rejeté ; la concurrence appartient à la tâche englobante. Les gestionnaires implémentés `register`, `onSuccess` d'étape et `onSuccess`/`onError` de tâche restent disponibles. Utilisez des étapes explicites, l'API de l'opération propriétaire, un ordonnanceur externe et le cache de l'outil de build le cas échéant.

`private` masque une tâche dans le listage ordinaire. Ce n'est pas un mécanisme d'autorisation : un appelant qui connaît le nom peut toujours l'exécuter.

## Voir aussi {#see-also}

- [Tâches de commande et de script](./simple-tasks.md)
- [Exécution et reprise de pipelines](./multi-step-tasks.md)
- [Commande `run`](../../commands/built-in/run.md)
- [Choisir entre CLI, scripts, tâches ou API de bibliothèque](../../introduction/when-to-use.md)
