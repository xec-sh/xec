---
title: "Structure des commandes"
description: "Comment les commandes intégrées de la CLI sont structurées et acheminées"
slug: "/fr/docs/commands/custom/command-structure"
locale: "fr"
canonicalId: "commands/custom/command-structure"
canonicalSha256: "3f78e4d86da98778"
source_files:
  - apps/xec/src/main.ts
  - apps/xec/src/utils/command-base.ts
  - apps/xec/src/utils/command-manifest.ts
  - apps/xec/src/utils/cli-command-manager.ts
---

# Structure des commandes {#command-structure}

Comment les commandes intégrées de la CLI sont assemblées et comment une
invocation les atteint. Il s'agit d'une documentation interne — rien ici n'est
requis pour écrire vos propres commandes ; pour cela, consultez
[Créer des commandes](./creating-commands.md).

## Disposition des sources {#source-layout}

- `apps/xec/src/main.ts` — configuration du programme et routage des invocations
- `apps/xec/src/utils/command-manifest.ts` — noms, descriptions et alias des
  commandes intégrées
- `apps/xec/src/utils/command-base.ts` — `BaseCommand`, `SubcommandBase`,
  plomberie des options
- `apps/xec/src/commands/*.ts` — un module par commande intégrée
- `apps/xec/src/utils/cli-command-manager.ts` — découverte et chargement des
  commandes dynamiques depuis `.xec/commands/`

## Le manifeste des commandes {#the-command-manifest}

`xec --help` a besoin d'un nom et d'une ligne de description par commande — pas
de leurs implémentations. Un manifeste contient les métadonnées nécessaires à
l'aide sans importer d'emblée chaque implémentation et ses dépendances. Le
module d'une commande n'est importé que lorsque cette commande est réellement
invoquée :

```typescript
// apps/xec/src/utils/command-manifest.ts
export interface CommandManifestEntry {
  name: string;         // as typed
  description: string;  // as shown in `xec --help`
  aliases: string[];    // alternative names
  module: string;       // module under ./commands/ that registers it
}

export const COMMAND_MANIFEST: readonly CommandManifestEntry[] = [
  { name: 'config', description: 'Manage Xec configuration', aliases: ['conf', 'cfg'], module: 'config' },
  { name: 'copy',   description: 'Copy files between targets', aliases: ['cp'], module: 'copy' },
  // Other built-in commands are declared by the same manifest.
];
```

Toute dérive entre le manifeste et les modules réels est détectée par
`apps/xec/test/command-manifest.test.ts`, qui charge chaque module et échoue
si les deux divergent.

Au démarrage, `registerBuiltInCommands()` (dans `main.ts`) importe l'unique
module auquel fait référence le mot de commande résolu (`findCommand()` résout
les noms et les alias — `xec cfg` charge le module `config`). Chaque autre
commande est enregistrée sous forme de stub contenant uniquement le nom, la
description et les alias issus du manifeste. L'analyseur racine distingue les
valeurs d'options du mot de commande : `xec --cwd /x config get` sélectionne
`config`, et non `/x`. Si un stub ainsi décrit est invoqué, son action
enregistre le schéma natif réel et analyse l'invocation.

Les commandes dynamiques reçoivent le même traitement : leur nom, leur
description et les chaînes littérales de `.alias()` sont extraits du texte
source sans importer le fichier, et le module n'est importé qu'à l'invocation.
C'est pourquoi la description et les alias d'une commande dynamique
apparaissent dans `--help` sans que le fichier ne s'exécute jamais.

## BaseCommand {#basecommand}

Chaque commande intégrée est une classe héritant de `BaseCommand`
(`apps/xec/src/utils/command-base.ts`). Le constructeur prend une configuration
déclarative ; `create()` la transforme en une `Command` Commander :

```typescript
import type { Command } from 'commander';

export interface CommandConfig {
  name: string;
  description: string;
  aliases?: string[];
  arguments?: string;              // commander argument spec, e.g. '[fileOrTask]'
  options?: Array<{
    flags: string;
    description: string;
    defaultValue?: any;
  }>;
  examples?: Array<{ command: string; description: string }>;
  validateOptions?: (options: any) => void;
}

export abstract class BaseCommand {
  constructor(protected config: CommandConfig) { /* ... */ }
  abstract create(): Command; // Implemented by the internal CLI base class
  abstract execute(args: any[]): Promise<void>;
}
```

`create()` ajoute trois options à chaque commande — `-o, --output <format>`
(`text|json|yaml|csv`), `-c, --config <path>` et `--dry-run` — en plus des
arguments, alias et options personnalisées déclarés. Les formes courtes `-v` et
`-q` appartiennent à la racine ; les formes longues `--verbose` et `--quiet`
sont également enregistrées sur la commande. Un drapeau déclaré ne prouve pas
que chaque commande prend en charge chaque format de sortie ou chaque aperçu :
l'action propriétaire valide ces combinaisons avant tout effet. Les exemples
déclarés sont ajoutés à la sortie de `--help`.

### De argv à execute() {#from-argv-to-execute}

Le gestionnaire d'action installé par `create()` dépaquette la signature d'appel
`(...positionals, options, command)` de Commander, fusionne les options de la
commande avec `verbose`/`quiet` du programme racine, conserve la provenance des
options Commander, exécute le hook `validateOptions` s'il est déclaré,
configure le formateur de sortie, et appelle finalement :

`this.execute([...positionalArgs, this.options])`. Il s'agit d'une signature
d'appel interne, et non d'un script autonome.

Ainsi, à l'intérieur de `execute()`, l'objet des options fusionnées est le
**dernier** élément et les arguments positionnels le précèdent — le modèle que
suit chaque commande :

```typescript
// A standalone illustration of the argument shape, not a public RunCommand class.
function readArguments(args: unknown[]) {
  const fileOrTask = args[0];
  const options = args[args.length - 1];
  return { fileOrTask, options };
}
```

Toute exception levée depuis `execute()` est interceptée par le gestionnaire
d'action et transmise à `handleError()` de `@xec-sh/ops`, qui affiche l'erreur
enrichie et quitte avec le code issu de sa table de correspondance
`getExitCode()` — le tableau figure dans la
[référence CLI](../cli-reference.md#exit-codes).

### Enregistrement {#registration}

Un module de commande exporte par défaut une fonction qui l'enregistre :

La fonction d'enregistrement intégrée instancie la classe de commande et passe
`cmd.create()` à `program.addCommand(...)`. Les commandes de projet utilisent
l'enregistrement public `command(program)` présenté dans
[Créer des commandes](./creating-commands.md) et n'importent pas les classes
internes `RunCommand` ou `BaseCommand`.

### Assistants sensibles à la configuration {#configuration-aware-helpers}

`BaseCommand` embarque les mécanismes dont une commande a besoin pour
fonctionner avec la configuration du projet ; tout est initialisé à la demande
par `initializeConfig()` :

- `initializeConfig(options)` — construit un `ConfigurationManager` (respectant
  `--config` et le profil), un `TargetResolver` et un `TaskManager`.
- `getCommandDefaults()` — les valeurs par défaut propres à la commande issues
  de la section `commands.<name>` de la configuration ; `applyDefaults()` ne
  les fusionne qu'après validation par rapport au schéma natif réel. Les
  valeurs explicites l'emportent sur les valeurs configurées, et la configuration
  remplace les valeurs par défaut de l'analyseur. Seules les commandes
  déclarant la prise en charge des valeurs par défaut de configuration y
  participent.
- `resolveTarget(spec)` / `findTargets(pattern)` — recherche de cibles
  configurées (`hosts.web-1`, `containers.*`).
- `createTargetEngine(target)` — associe une cible résolue à un moteur
  d'exécution : `local` renvoie le `$` global, `ssh`/`docker`/`kubernetes`
  renvoient `$.ssh(...)`, `$.docker(...)`, `$.k8s(...)` construits à partir de la
  configuration de la cible (y compris la politique de clé d'hôte SSH et le
  `env` propre à la cible).

### Assistants de sortie et d'interaction {#output-and-interaction-helpers}

L'expérience utilisateur uniforme provient de la classe de base plutôt que de
chaque commande : `output()`/`table()` passent par `OutputFormatter` et
respectent `-o text|json|yaml|csv` ; `startSpinner()`/`stopSpinner()` et
`log()` tiennent compte du mode silencieux ; les actions interactives utilisent
`@xec-sh/kit` et doivent gérer l'annulation explicitement ;
`isDryRun()`/`isVerbose()`/`isQuiet()` lisent les options fusionnées.

### SubcommandBase {#subcommandbase}

Les commandes qui regroupent des sous-commandes (`docker` en est une) héritent
de `SubcommandBase`, implémentent `setupSubcommands(command)` et héritent d'un
`execute()` qui affiche l'aide lorsqu'aucune sous-commande n'est fournie.

`ConfigAwareCommand` est un alias de rétrocompatibilité pour `BaseCommand` —
certains modules l'importent encore sous ce nom.

## Routage des invocations {#invocation-routing}

`run()` dans `main.ts` achemine les sources actuelles dans cet ordre. La
frontière explicite d'`argv` local et la portée corrigée des options sont plus
récentes que npm 0.12.0 :

1. Un `--version`/`-V` isolé affiche la version et quitte — sans chargement de
   commande ni lecture de configuration.
2. Résout les options racine et applique `--cwd`. Un `-- <executable> [args]`
   explicite exécute `argv` localement sans charger les commandes du projet, la
   configuration ni les cibles.
3. Découvre la commande native sélectionnée. Les options racine `-e` / `--eval`
   et `--repl` passent par la commande `run` ; les mêmes écritures après un mot
   de commande appartiennent à cette commande ou à ce script.
4. Un mot de commande qui est un chemin de script s'exécute via le moteur
   d'exécution de scripts.
5. Un nom de tâche configurée qui n'appartient pas à une commande s'exécute via
   `TaskManager`, avec la même grammaire de paramètres nommés que
   `xec run <task>`.
6. Les autres noms d'exécutables s'exécutent localement avec leur `argv`
   littéral. Il n'existe pas de formes directes préfixées par une cible ; `on`,
   `in` et les définitions de tâches gèrent la sélection de cible. Une faute de
   frappe probable d'une commande intégrée absente du `PATH` reçoit une
   suggestion et quitte avec le code `127`.
7. La distribution native de Commander gère les commandes intégrées et de
   projet par nom ou par alias. L'absence d'arguments affiche l'aide ; des
   options ou arguments invalides produisent des erreurs d'analyse.

## Sujets connexes {#related-topics}

- [Créer des commandes](./creating-commands.md) — écrire des commandes
  dynamiques dans `.xec/commands/`
- [Tests des commandes](./command-testing.md) — stratégies de test
- [Référence CLI](../cli-reference.md) — drapeaux, variables d'environnement,
  codes de sortie
