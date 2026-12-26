---
title: "run"
description: "Exécuter une tâche du projet, un programme JavaScript ou TypeScript local, ou une évaluation interactive"
slug: "/fr/docs/commands/built-in/run"
locale: "fr"
canonicalId: "commands/built-in/run"
canonicalSha256: "de555a7a4f405345"
source_files:
  - apps/xec/src/commands/run.ts
  - apps/xec/src/utils/task-params.ts
  - packages/ops/src/config/task-manager.ts
  - packages/ops/src/config/task-executor.ts
  - packages/ops/src/adapters/loader-adapter.ts
---

# run {#run}

`xec run` sélectionne une tâche nommée ou charge un fichier JavaScript/TypeScript local. Utilisez une [commande de projet](../custom/creating-commands.md) lorsqu'une opération nécessite ses propres options, son aide et une interface CLI réutilisable.

## Synopsis {#synopsis}

```bash
xec run [fileOrTask] [args...] [options]
xec r [fileOrTask] [args...] [options]
xec run -e 'console.log("hello")'
xec run --repl
```

Utilisez `pnpm exec xec` pour une CLI épinglée au projet courant. `run` s'exécute sous le runtime qui a démarré Xec ; il ne sélectionne pas Node, Bun ou Deno via un indicateur de runtime par commande.

## Choisir un fichier ou une tâche {#choosing-a-file-or-task}

Un nom contenant `.`, `/` ou `\` est traité comme un chemin de fichier. Sinon, Xec recherche une tâche configurée, puis un fichier existant sans extension. Utilisez `./script` pour sélectionner explicitement un fichier. Les fichiers JavaScript et TypeScript passent par le chargeur de scripts ; il ne s'agit pas d'un exécuteur générique de shebang ni de binaires arbitraires.

```bash
pnpm exec xec run .xec/scripts/report.ts
pnpm exec xec run check
```

Un champ `script:` dans la configuration d'une tâche est également un chemin de fichier, et non du code source en ligne.

## Options {#options}

| Option | Comportement |
| --- | --- |
| `-e, --eval <code>` | Évaluer du JavaScript local avec le contexte de script de Xec |
| `--typescript` | Activer la transformation TypeScript pour l'évaluation en ligne / REPL ; les fichiers `.ts` sont gérés par le chargeur |
| `--repl` | Démarrer l'évaluateur interactif |
| `--watch` | Surveiller un fichier de script et le relancer dans un nouveau processus à chaque modification |
| `-p, --param <key=value>` | Paramètre de tâche nommé ; répéter pour plusieurs paramètres |
| `-c, --config <path>` | Sélectionner un fichier de configuration de tâches explicite au lieu de la découverte de fichiers du projet |
| `--dry-run` | `main` durci : prévisualiser sans charger ni évaluer de programmes ni de valeurs de configuration exécutables |
| `--verbose`, `--quiet` | Contrôler les diagnostics de la commande |

Le mode surveillance (`--watch`) s'applique à l'exécution de fichiers, pas aux tâches nommées ni à `--eval`. Il relance le programme ; il ne fournit ni possession d'application, ni contrôles d'intégrité, ni retour arrière. Utilisez le propriétaire d'exécution de l'application lorsque ces garanties comptent.

Les indicateurs génériques de format de sortie ne convertissent pas la sortie `console.log` d'un script arbitraire en JSON structuré. Un programme destiné à l'automatisation doit émettre son propre résultat stable lisible par machine et utiliser un code de sortie non nul ou une erreur levée pour signaler un échec.

## Arguments de script {#script-arguments}

```bash
pnpm exec xec run .xec/scripts/report.ts -- --format json --limit 20
```

Le séparateur `--` empêche les indicateurs propres au script d'être consommés par Xec. Le script reçoit les chaînes restantes via `args` et son contexte de script ; Xec n'infère pas de schéma d'arguments d'application.

```typescript
// .xec/scripts/report.ts — run through xec, which supplies args.
console.log(JSON.stringify({ arguments: args }));
```

Les scripts s'exécutent localement même lorsqu'ils sélectionnent une cible de commande SSH/conteneur/pod. Seules les commandes invoquées via cette cible s'exécutent là-bas. Les opérations arbitraires sur le système de fichiers et HTTP restent dans le processus JavaScript local.

## Paramètres de tâche {#task-parameters}

```bash
pnpm exec xec run report --format json --limit 20
pnpm exec xec run report -p format=json -p limit=20
pnpm exec xec run report -p 'tags=["api","worker"]'
```

Les valeurs reconnaissent les booléens, les nombres et le JSON valide. Le guillemettage du shell s'applique toujours ; les chaînes JSON nécessitent des guillemets doubles à l'intérieur de l'argument entre guillemets pour le shell. Les noms contenant des points restent des clés littérales plutôt que de créer des objets imbriqués. Les paires `-p` explicites ont priorité sur les paramètres analysés à partir des jetons de fin de tâche. Les arguments de tâche non nommés sont rejetés.

La définition des paramètres de la tâche contrôle les valeurs requises, les valeurs par défaut, les types et les bornes. Un paramètre transmis n'autorise pas à traiter son contenu comme du code shell. Consultez [paramètres de tâche](../../configuration/tasks/simple-tasks.md#parameters).

## Périmètre d'aperçu et de version {#preview-and-release-boundary}

La version publiée **0.12.0** ne respecte pas `--dry-run` pour l'exécution de scripts ou `--eval` et présente une interpolation brute non sécurisée des commandes YAML. N'utilisez pas le `--dry-run` de cette version comme garantie d'absence d'effet et ne transmettez pas d'entrées non fiables à ses commandes YAML.

Dans **Xec 0.13.0**, `--dry-run` ne charge pas de scripts, n'évalue pas de code en ligne, ne démarre pas le REPL, ne résout pas les cibles de tâches, n'exécute pas de conditions et n'initialise pas les fournisseurs de secrets. Si la configuration nécessite `${cmd:...}` ou une valeur d'un fournisseur de secrets, l'aperçu échoue avec un motif explicite de valeur inconnue, même lorsque cette configuration était auparavant fiable. Les aperçus de tâches affichent les opérations rédigées avec des valeurs non évaluées. Ils ne constituent ni des reçus d'exécution, ni des vérifications de disponibilité des cibles, ni un retour arrière simulé.

```bash
pnpm exec xec run check --dry-run
pnpm exec xec run .xec/scripts/report.ts --dry-run
```

Confirmez que la version contenant ces correctifs est installée avant de vous appuyer sur ce nouveau comportement.

## Erreurs et résultats {#errors-and-results}

Une tâche en échec fait échouer la CLI. Le code de sortie non nul d'une commande terminée est préservé. Une annulation ou un accusé de réception perdu peut laisser un résultat inconnu ; inspectez l'opération sous-jacente avant de réessayer un effet de bord.

Les appelants en bibliothèque utilisent `TaskManager.run()` et inspectent `TaskResult.success`. L'échec d'une tâche peut être renvoyé sous forme de résultat plutôt que rejeté comme une Promise. Un script qui intercepte un échec et se termine normalement a déclaré un succès à son appelant.

`run` est implémenté par `RunCommand`, `TaskManager`, `TaskExecutor` et l'adaptateur partagé `ScriptLoader`. La configuration et les tâches résident dans `@xec-sh/ops` ; il n'existe ni `ScriptRunner` distinct ni moteur de configuration dupliqué propre à la CLI.

## Voir aussi {#see-also}

- [Tâches](../../configuration/tasks/overview.md)
- [CLI, scripts et API de bibliothèque](../../introduction/when-to-use.md)
- [Commandes de projet](../custom/creating-commands.md)
- [Référence des commandes](../cli-reference.md)
