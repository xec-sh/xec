---
title: "Contexte d'exécution des scripts"
description: "Choisir où les commandes s'exécutent, lire les arguments de script et garder les effets locaux et distants explicites."
slug: "/fr/docs/scripting/basics/execution-context"
locale: "fr"
canonicalId: "scripting/basics/execution-context"
canonicalSha256: "aa7257aba154e9da"
---

# Contexte d'exécution des scripts {#script-execution-context}

Un script s'exécute dans le processus local Xec. Ses commandes peuvent s'exécuter localement ou sur l'hôte SSH, le conteneur Docker ou le pod Kubernetes sélectionné par la CLI. Cette distinction est importante : lire un fichier local et exécuter une commande sur un serveur sont des effets distincts.

## Comprendre `$target` et `$` {#understanding-target-and-}

| Moteur | Où s'exécutent ses commandes |
| --- | --- |
| `$` | La machine locale exécutant Xec |
| `$target` | La cible sélectionnée par `xec run`, `xec on` ou `xec in` |

`xec run inspect.ts`, `xec inspect.ts` et `xec -e` lient les deux moteurs à la machine locale. `xec on hosts.staging inspect.ts` lie `$target` à l'hôte SSH configuré ; `$` reste local. Sélectionner une cible distante ne déplace pas le script lui-même.

```typescript
// inspect.ts — Node must be installed on the selected target.
const local = await $`${process.execPath} --version`;
const selected = await $target`node --version`;
console.log({ local: local.stdout.trim(), target: selected.stdout.trim() });
```

Une commande distante en échec ne doit pas basculer sur `$` : cela changerait la machine qui reçoit l'opération. Gérez l'échec ou arrêtez le workflow.

## Variables de contexte globales {#global-context-variables}

Xec fournit ces valeurs lorsqu'il charge un script :

| Globale | Signification |
| --- | --- |
| `$` | Moteur d'exécution local appelable |
| `$target` | Moteur d'exécution appelable lié à la cible sélectionnée |
| `$targetInfo` | Identité et configuration de la cible |
| `args` | Arguments passés au script, sans l'exécutable ni le chemin du script |
| `argv` | Interpréteur, chemin du script, puis arguments du script |
| `__filename`, `__dirname` | Le fichier et le répertoire locaux du script |

Ces variables globales appartiennent à l'exécuteur Xec. Un simple `node inspect.ts` ne les fournit pas. Les bibliothèques destinées aux deux environnements doivent accepter un moteur en argument au lieu de dépendre de globales ambiantes.

### Informations sur la cible {#target-information}

`$targetInfo.type` vaut `local`, `ssh`, `docker` ou `kubernetes`. `name` identifie la cible sélectionnée ; `host`, `container`, `pod` et `namespace` sont des métadonnées facultatives pour le type de cible correspondant.

```typescript
import type { TargetInfo } from '@xec-sh/loader';

const target: TargetInfo = $targetInfo;
console.log(`Inspecting ${target.type}: ${target.name}`);
if (target.type === 'ssh') console.log(target.host);
```

Utilisez l'identité pour valider les préconditions d'un script. Ne journalisez pas l'objet `config` complet : il peut contenir des paramètres d'authentification.

## Fonctions utilitaires {#utility-functions}

L'exécuteur fournit également des utilitaires issus de `@xec-sh/ops`, notamment `fs`, `path`, `os`, `glob`, `which`, `sleep`, `retry`, `within`, `parseArgs`, `yaml` et `csv`. Les assistants de terminal incluent `log`, `echo`, `prism`, `kit` et `spinner`.

```typescript
const files = await glob('src/**/*.ts');
console.log(`${files.length} local source files`);
```

Les utilitaires de système de fichiers opèrent sur la machine locale, même lorsque `$target` est distant. `glob` retourne des chemins relatifs à son répertoire de travail avec des séparateurs `/` sur toutes les plateformes ; `{ absolute: true }` retourne des chemins absolus natifs. `*` correspond à l'intérieur d'un répertoire et `**` peut traverser les répertoires. Consultez la [configuration TypeScript](./typescript-setup.md#type-definitions-for-global-context) pour les déclarations globales complètes et la configuration de l'éditeur.

## Travailler avec plusieurs cibles {#working-with-multiple-targets}

Exécutez le même script sur une cible déclarée :

```bash
xec run inspect.ts
xec on hosts.staging inspect.ts
xec in containers.app inspect.ts
xec in pods.app inspect.ts
```

À l'intérieur du script, utilisez `$target` pour les commandes destinées à cette sélection. Si un script exige un type de cible particulier, rejetez toute sélection incompatible avant d'effectuer des modifications :

```typescript
if ($targetInfo.type !== 'ssh') {
  throw new Error('Select an SSH target with xec on hosts.<name> inspect.ts');
}
const version = await $target`node --version`;
console.log(version.stdout.trim());
```

Pour plusieurs cibles configurées indépendamment dans un même workflow, utilisez les [adaptateurs Core](../../core/execution-engine/adapters/concept.md) ou un [pipeline](../../ops/pipeline.md). Réutilisez leurs contrats de connexion et d'annulation plutôt que d'invoquer un autre processus CLI pour reconstruire une cible.

## Analyse des paramètres {#parameter-parsing}

Un script reçoit les `args` bruts. La fonction `parseArgs` fournie gère les options simples, les paires `--key=value` et les arguments positionnels :

```typescript
// xec inspect.ts --label=staging --verbose
const options = parseArgs(args);
console.log(options.label);   // 'staging'
console.log(options.verbose); // true
console.log(options._);       // positional arguments
```

Les valeurs restent des chaînes de caractères ou des booléens. Validez les valeurs requises avant tout effet. Lorsqu'un workflow nécessite des options typées, un texte d'aide ou de l'auto-complétion, définissez une [commande de projet](../../commands/custom/creating-commands.md) avec le schéma de commande de Xec au lieu de construire un autre analyseur d'arguments.

Les options propres à la CLI telles que `--watch` et `--dry-run` sont consommées par l'exécuteur. Placez-les après `--` pour les transmettre au script : `xec run inspect.ts -- --dry-run`. Un script recevant cet argument doit implémenter son propre comportement de simulation (`dry-run`).

## Isolation du contexte {#context-isolation}

Une invocation de la CLI dispose de son propre processus. Xec restaure les variables globales qu'il a injectées lorsque le script se termine. Il n'isole pas le script dans un bac à sable et ne suit pas les valeurs arbitraires assignées à `globalThis`.

Le mode surveillance (`--watch`) réexécute le code dans le même processus. Des assistants de portée module et un nettoyage explicite évitent de laisser fuiter de l'état, des minuteurs ou des ressources entre les exécutions. N'exécutez que des scripts et des imports auxquels vous faites confiance.

## Contexte REPL {#repl-context}

Démarrez l'exécuteur interactif avec `xec run --repl`. Il fournit les mêmes moteurs locaux et utilitaires globaux. Les commandes REPL de Node telles que `.help` et `.clear` sont des commandes à point, et non des fonctions JavaScript.

```text
> await $`node --version`
> .help
> .clear
```

## Extension personnalisée du contexte {#custom-context-extension}

Préférez une fonction normale prenant un moteur explicite en argument. Elle peut être importée, testée et utilisée localement ou à distance sans modifier les variables globales :

```typescript
import type { CallableExecutionEngine } from '@xec-sh/core';

async function nodeVersion(engine: CallableExecutionEngine): Promise<string> {
  const result = await engine`node --version`;
  return result.stdout.trim();
}

console.log(await nodeVersion($target));
```

## Variables d'environnement {#environment-variables}

Les commandes locales héritent de l'environnement du processus local. Déclarez explicitement l'environnement des commandes distantes avec `.env()` ; ne supposez pas que la cible dispose de vos variables ou outils locaux.

```typescript
const version = await $target`node --version`.env({ NODE_ENV: 'production' });
console.log(version.stdout.trim());
```

Xec lit `XEC_CONFIG` pour sélectionner un fichier de configuration, `XEC_PROFILE` pour sélectionner un profil et `XEC_DEBUG` pour la sortie de débogage. Les surcharges de configuration sont limitées aux chemins de données pris en charge tels que `XEC_VARS_APP_NAME` ; une variable d'environnement ne peut pas remplacer une commande de tâche. Consultez les [variables d'environnement](../../configuration/variables/environment.md) pour le contrat de configuration exact. Passez les secrets par l'environnement prévu ou le fournisseur de secrets, et gardez leurs valeurs hors des chaînes de commande et des journaux.

## Bonnes pratiques {#best-practices}

- Validez la cible et les arguments avant d'effectuer des modifications.
- Gardez la préparation locale sur `$` et les opérations sur la cible sélectionnée sur `$target`.
- Utilisez l'interpolation de gabarit étiqueté pour les données ; utilisez `exec` avec `args` et `shell: false` lorsqu'aucun shell n'est nécessaire.
- Préservez les échecs et l'annulation. `.nothrow()` permet d'inspecter le code de sortie d'une commande terminée ; il ne prouve pas qu'une opération distante perdue n'a eu aucun effet.
- Prenez la propriété des ressources que vous créez et attendez leur nettoyage dans `finally`.

## Exemple complet {#complete-example}

Cette inspection en lecture seule nécessite Node sur la cible sélectionnée. Un échec de la cible met fin au script ; il ne réessaie jamais la commande localement.

```typescript
// inspect.ts
if (typeof $target === 'undefined' || typeof $targetInfo === 'undefined') {
  throw new Error('Run with xec run, xec on, or xec in');
}
const options = parseArgs(args);
const label = typeof options.label === 'string' ? options.label : $targetInfo.name;
const result = await $target`node --version`;
console.log(`${label}: ${result.stdout.trim()}`);
```

```bash
xec on hosts.staging inspect.ts --label=staging
```

## Guides associés {#related-guides}

- [Scripts portables](../../introduction/portable-scripts.md)
- [Configuration TypeScript](./typescript-setup.md)
- [Commandes de projet](../../commands/custom/creating-commands.md)
- [Gestion des erreurs](../../core/execution-engine/features/error-handling.md)
