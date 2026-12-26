---
title: "Création de commandes personnalisées"
description: "Ajouter des commandes spécifiques au projet dans .xec/commands"
slug: "/fr/docs/commands/custom/creating-commands"
locale: "fr"
canonicalId: "commands/custom/creating-commands"
canonicalSha256: "714b83351ff4258b"
---

# Création de commandes personnalisées {#creating-custom-commands}

Utilisez une commande de projet lorsqu'une opération nécessite ses propres arguments, sa validation et son aide. Placez-la dans `.xec/commands/` et invoquez-la avec `xec <name>`. Utilisez une tâche pour une séquence configurée, ou un script TypeScript pour un programme réutilisable ; une commande personnalisée ne nécessite pas de second lanceur CLI.

## Structure d'une commande {#command-structure}

Un fichier de commande exporte une fonction qui reçoit le programme [Commander](https://github.com/tj/commander.js) de la CLI et s'enregistre elle-même :

```typescript
// .xec/commands/greet.ts
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('greet [name]')
    .description('Print a greeting')
    .allowUnknownOption(false)
    .allowExcessArguments(false)
    .option('-u, --uppercase', 'Shout it')
    .action(async (name = 'World', options: { uppercase?: boolean }) => {
      const greeting = `Hello, ${name}!`;
      log.success(options.uppercase ? greeting.toUpperCase() : greeting);
    });
}
```

```bash
xec greet Alice --uppercase
# HELLO, ALICE!
```

L'export peut être nommé `command`, `setup`, ou être l'export par défaut — le chargeur accepte les trois. Le nom enregistré doit correspondre au nom de fichier découvert (ou à son nom imbriqué). TypeScript est transformé à la demande ; l'importation d'une commande ne doit qu'enregistrer son schéma. Placez les effets de bord dans son action, afin que l'aide et la découverte restent sûres. Installez `commander` en tant que dépendance de développement pour le type `Command` utilisé dans ces exemples.

Le chargeur 0.13.0 préserve le répertoire d'origine pour les imports TypeScript imbriqués, y compris les imports effectués ultérieurement par une action. Il requiert les hooks de modules synchrones de Node (Node 22.15 ou ultérieur avec cette API ; la CLI requiert Node 22.18). La version npm 0.12.0 déplace au contraire une entrée transformée vers `.xec/.tmp/`, si bien que les imports relatifs et `import.meta.url` peuvent pointer vers le mauvais emplacement. Cette correction est disponible dans la version 0.13.0.

## Ce qu'une commande peut utiliser {#what-a-command-can-use}

### Variables globales de script — sans import {#script-globals--no-imports}

Chaque variable globale accessible aux scripts `xec run` est disponible dans une commande : `$`, `kit`, `log`, `prism`, `glob`, `fs`, `retry`, `sleep`, `within`, `yaml`, et toutes les autres. Consultez [Contexte d'exécution](../../scripting/basics/execution-context.md) pour la liste complète.

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program.command('source-count')
    .description('Count project TypeScript source files')
    .allowExcessArguments(false)
    .action(async () => {
      const files = await glob(['src/**/*.ts']);
      log.info(`${files.length} TypeScript files`);
    });
}
```

### Imports typés — même dans un projet minimal {#typed-imports--even-in-a-bare-project}

Pour bénéficier d'IntelliSense et de dépendances explicites, importez les paquets de manière statique. Avec la CLI Node prise en charge, `@xec-sh/core`, `@xec-sh/ops`, `@xec-sh/kit` et `@xec-sh/loader` sont des dépendances embarquées et sont fournies à votre commande lorsque le projet ne les a pas installées. Un projet qui en a *effectivement* installé une — pour figer une version — conserve sa propre copie : la résolution standard l'emporte toujours. Installez les paquets dans le projet lorsque vous avez besoin de types dans l'éditeur ou d'une version d'exécution figée. Les autres imports tiers doivent être déclarés et installés par le projet.

```typescript
import type { Command } from 'commander';
import { $ } from '@xec-sh/core';
import type { ExecutionResult } from '@xec-sh/core';

export function command(program: Command) {
  program
    .command('status')
    .description('Show git status, typed')
    .action(async () => {
      const result: ExecutionResult = await $`git status --short`;
      log.info(`${result.lines().length} changed files`);
    });
}
```

### Cibles {#targets}

Le moteur gère l'exécution distante et sa politique de transport. Prévisualisez avant de créer le moteur ou d'exécuter une commande ; un indicateur seul ne rend pas une action sûre à prévisualiser. Cet exemple en lecture seule nécessite une empreinte de clé d'hôte vérifiée indépendamment et un agent SSH :

```typescript
import type { Command } from 'commander';
import { $ } from '@xec-sh/core';

export function command(program: Command) {
  program.command('check-host <host>')
    .description('Read uptime from a verified SSH host')
    .requiredOption('--host-key <fingerprint>', 'Verified SHA256 host fingerprint')
    .option('--username <name>', 'Remote account', 'deploy')
    .option('--dry-run', 'Print the target without connecting')
    .allowExcessArguments(false)
    .action(async (host: string, options: { hostKey: string; username: string; dryRun?: boolean }) => {
      if (options.dryRun) {
        log.info(`Would read uptime from ${options.username}@${host}`);
        return;
      }
      const remote = $.ssh({ host, username: options.username,
        expectedHostFingerprint: options.hostKey, agent: process.env.SSH_AUTH_SOCK });
      const result = await remote`uptime`.timeout(10_000);
      log.info(result.stdout.trim());
    });
}
```

Un déploiement requiert en plus le contrat d'artefact, de propriété et de reprise de l'application. Téléverser un répertoire et redémarrer un processus ne constitue pas un déploiement transactionnel. Réutilisez l'API de déploiement propriétaire plutôt que d'intégrer un protocole de publication distinct dans une action CLI.

### Configuration du projet {#project-configuration}

La configuration utilisée par le reste de la CLI est accessible en un seul import :

```typescript
import type { Command } from 'commander';
import { ConfigurationManager } from '@xec-sh/ops';

export function command(program: Command) {
  program
    .command('hosts')
    .description('List configured SSH targets')
    .action(async () => {
      const config = await new ConfigurationManager().load();
      const hosts = config.targets?.hosts ?? {};
      for (const name of Object.keys(hosts)) {
        log.info(name);
      }
    });
}
```

## Découverte {#discovery}

Xec recherche les fichiers de commande dans :

1. `.xec/commands/` et `.xec/cli/` dans le répertoire courant
2. `.xec/commands/` dans les répertoires parents, jusqu'à trois niveaux
3. Les répertoires listés dans `XEC_COMMANDS_PATH`, séparés par le délimiteur de chemin de la plateforme (`:` sur Unix, `;` sur Windows dans la source actuelle ; npm 0.12.0 sépare sur `:`)

Les fichiers portant les extensions `.js`, `.mjs`, `.ts`, `.tsx` sont enregistrés ; `.test.*`, `.spec.*` et les fichiers commençant par un point sont ignorés. Une commande dynamique portant le même nom qu'une commande intégrée la remplace.

### Commandes imbriquées {#nested-commands}

Les sous-répertoires deviennent des noms séparés par deux-points :

:::filetree{title=".xec/commands/"}
- `db/`
  - `migrate.ts` — xec db:migrate
  - `backup.ts` — xec db:backup
- `cache/`
  - `clear.ts` — xec cache:clear
:::
## Descriptions et alias sans exécution {#descriptions-and-aliases-without-execution}

`xec --help` doit afficher une ligne par commande sans exécuter chaque fichier de commande — les charger tous déclencherait une transformation TypeScript et tout ce que chaque fichier importe, juste pour afficher une phrase. Ainsi, la découverte *lit* le fichier et retient :

1. Le premier argument littéral `.description('...')`, ou une propriété littérale `description: '...'`
2. À défaut, la première ligne d'un commentaire `/** ... */` ouvrant le fichier
3. À défaut, un commentaire en ligne `// Description: ...`

Les alias fonctionnent de la même façon : les chaînes littérales `.alias('...')` et `.aliases([...])` sont prises en compte avant même le chargement du fichier, de sorte que `xec dep` trouve votre commande `deploy`. Une description ou un alias *calculé* à l'exécution reste invisible tant que la commande n'est pas effectivement invoquée — gardez-les littéraux.

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('deploy')
    .alias('dep')                       // found without executing the file
    .description('Deploy the app')      // ditto
    .action(async () => { /* ... */ });
}
```

La commande effectivement invoquée est toujours chargée intégralement, de sorte que ses propres options et son `--help` sont réels.

## Erreurs et codes de sortie {#errors-and-exit-codes}

Lever une exception depuis une action est signalé et entraîne une sortie non nulle — en CI, c'est le résultat observable. Une commande ayant échoué peut déjà avoir appliqué des modifications ; conservez sa cause et inspectez la destination avant de réessayer :

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('migrate')
    .description('Run database migrations')
    .action(async () => {
      // The normal execution error retains status, bounded output and cause.
      // Do not retry a migration until its effects have been inspected.
      await $`./bin/migrate`;
    });
}
```

## Tester les commandes {#testing-commands}

Un fichier de commande est un module ; testez-le comme tel :

Importez la fonction `command` exportée depuis votre fichier de commande réel dans une suite Vitest, puis enregistrez-la sur une nouvelle instance `Command` de Commander. Vérifiez le nom, les options et la description enregistrés, puis invoquez la véritable CLI pour valider son comportement d'exécution observable. Le [guide de test des commandes](./command-testing.md#output-capture) contient un test complet sur la CLI installée.

De bout en bout, la CLI elle-même sert de banc de test :

```bash
xec greet Alice --uppercase
xec --help | grep greet
```

## Dépannage {#troubleshooting}

```bash
# See discovery: which directories were scanned, what was found, load errors
XEC_DEBUG=1 xec --help

# A command that fails to load reports its real error here too —
# a syntax error is a syntax error, not "command not found"
XEC_DEBUG=1 xec your-command
```

Dans le chargeur 0.13.0, aucune source TypeScript déplacée n'est écrite sur disque. `import.meta.url` conserve l'URL du fichier d'origine avec un paramètre de requête privé de graphe ; utilisez `fileURLToPath(import.meta.url)` pour obtenir son chemin ou `new URL('./asset', import.meta.url)` pour des données relatives. Chaque chargement obtient un état ESM local indépendant ; les paquets nus et CommonJS conservent le cache normal de Node. La CLI conserve le graphe pendant l'action et le nettoyage, puis désenregistre ses hooks. Il s'agit de code local de confiance, pas d'un bac à sable.

Les responsables de bibliothèques peuvent utiliser `ModuleGraph` de `@xec-sh/loader` dans la version 0.13.0. Maintenez-le en vie pendant les rappels différés et libérez-le une fois qu'ils sont terminés. La libération n'annule pas les effets de bord ni n'évince le registre ESM de Node ; utilisez un nouveau processus pour des cycles illimités de surveillance/rechargement. La version npm 0.12.0 écrit encore l'entrée temporaire et la conserve lorsque `XEC_DEBUG` est activé.

## Partager des commandes {#sharing-commands}

- `XEC_COMMANDS_PATH=/path/to/shared/commands` ajoute un répertoire à la découverte
- Le `.xec/commands/` d'un répertoire parent dessert chaque projet situé en dessous — la racine d'un monorepo est l'emplacement naturel pour les commandes partagées
