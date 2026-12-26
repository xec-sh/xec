---
sidebar_position: 2
sidebar_label: "Démarrage rapide"
title: "Démarrage rapide"
description: "Exécuter un script, définir une tâche, inspecter la configuration et sélectionner une cible"
slug: "/fr/docs/introduction/quick-start"
locale: "fr"
canonicalId: "introduction/quick-start"
canonicalSha256: "1afbd2f5f3c82993"
---

# Démarrage rapide {#quick-start}

Utilisez Node.js 22.18.0 ou une version ultérieure. Pour une seule commande
existante, installez Xec et passez directement à
[l'exemple de tâche](#project-configuration). Le script ci-dessous montre
comment lire un argument et traiter la sortie d'une commande.

## Installer dans votre projet {#installation}

Configurez le [registre du projet](./installation.md#project-installation) pour
npm ou pnpm 12. Les installations publiques ne nécessitent aucun jeton. Exécutez
les commandes npm dans le répertoire contenant `package.json`.

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npx xec --version
```

Commitez les paramètres du registre du projet, le manifeste et le fichier de
verrouillage (lockfile). Les exemples ci-dessous utilisent `npx xec` pour
exécuter la CLI locale. Avec pnpm, utilisez `pnpm exec xec`.

## Exécuter un script {#execute-a-script}

Créez `inspect.ts` :

```typescript
/// <reference types="@xec-sh/cli/globals" />

const label = args[0] ?? 'local';
const version = await $`node --version`.text();
console.log({ label, version });
```

```bash
npx xec run inspect.ts workstation
```

Xec fournit `$`, `args` et d'autres variables globales de script documentées. La
référence de type aide un éditeur à les comprendre ; elle ne lance pas Xec. Si
vous exécutez plutôt du code au sein d'une application existante, importez
explicitement `$` depuis `@xec-sh/core`.

Utilisez TypeScript lorsqu'un workflow nécessite l'analyse de données, des
entrées typées, des branchements ou `try`/`finally`. Un fichier chargé par Xec
s'exécute avec les privilèges du processus CLI ; il n'est pas isolé dans un
bac à sable.

## Donner un nom aux tâches répétitives {#project-configuration}

Créez `.xec/config.yaml` :

```yaml
version: "1.0"
name: first-xec-project

tasks:
  check-node:
    description: Report the local Node.js version
    command: node --version

  greet:
    description: Greet a named operator
    params:
      - name: name
        type: string
        default: engineer
    env:
      GREETING: "Hello, ${params.name}"
    command: node -e "console.log(process.env.GREETING)"

  check:
    description: Run the project checks in order
    steps:
      - name: Node version
        task: check-node
      - name: Greeting
        task: greet
```

```bash
npx xec inspect tasks
npx xec inspect tasks check --explain
npx xec run check
npx xec run greet -p name=Ada
```

`check-node`, `greet` et `check` appartiennent à ce projet. `xec run` est la
commande intégrée qui les exécute. Le message de salutation transite par une
variable d'environnement plutôt que de faire partie d'une commande shell. Xec
0.13.10 passe également les substitutions de commandes YAML prises en charge à
travers l'échappement d'arguments de Core. Gardez la configuration rédigée sous
contrôle de confiance : ses commandes littérales et ses scripts sont du code
exécutable.

## Sélectionner une cible {#working-with-different-environments}

Pour un serveur SSH existant, étendez la même configuration avec :

```yaml
targets:
  hosts:
    build:
      host: build.example.com
      user: deploy
      privateKey: ~/.ssh/deploy_key
      hostKeyChecking: strict
```

Vérifiez et enregistrez la clé d'hôte du serveur via votre procédure de
confiance SSH avant d'utiliser le mode strict. Exécutez ensuite :

```bash
npx xec inspect targets
npx xec on hosts.build "node --version"
```

Pour un conteneur Docker ou un pod Kubernetes existant, les commandes intégrées
correspondantes sont :

```bash
npx xec in containers.app "node --version"
npx xec in pods.api "node --version"
```

Ces deux dernières commandes nécessitent des définitions de cible correspondantes
et des ressources en cours d'exécution. Xec ne crée pas d'application et
n'installe pas Node sur une cible simplement parce que son nom apparaît sur la
ligne de commande.

## Gérer explicitement les résultats {#error-handling}

Dans un script Xec :

```typescript
/// <reference types="@xec-sh/cli/globals" />

const result = await $`node -e "process.exit(3)"`.nothrow();
if (!result.ok) {
  console.error(`The check exited with ${result.exitCode}`);
}
```

Les commandes rejettent normalement sur un code de sortie non nul. `.nothrow()`
vous permet d'inspecter le résultat d'une commande terminée ; les défaillances
de transport et les exécutions distantes incertaines nécessitent tout de même
leur propre gestion. Ne répétez pas une commande modifiant l'état simplement
parce que l'appelant a perdu sa réponse.

## Faire évoluer l'interface du projet {#creating-custom-commands}

Choisissez les [commandes dynamiques](../commands/custom/creating-commands.md)
lorsque les opérateurs ont besoin d'options structurées, d'une aide contextuelle
ou d'une confirmation. Conservez l'implémentation dans des fonctions
réutilisables et utilisez les [pipelines Ops](../ops/pipeline.md) lorsque les
étapes nécessitent un graphe de dépendances explicite. Aucune des deux approches
ne requiert d'autre exécuteur de shell.

`--dry-run` est spécifique à la commande sélectionnée. Dans la version 0.13.10,
les aperçus de script et de tâche n'exécutent pas le programme. Une configuration
qui nécessite des valeurs exécutables est refusée lors de l'aperçu. Un aperçu ne
peut pas prouver la connectivité, la santé du service ni le résultat final ;
voir le [contrat de `run`](../commands/built-in/run.md).

## Voir aussi {#see-also}

- [Votre première automatisation](../guides/automation/first-automation.md) exécute un test de catalogue sans surveillance.
- [Concevoir un workflow de projet](../guides/automation/workflow-design.md) ajoute une vérification Ops avec une option typée.
- [Concepts de base](./core-concepts.md) : exécution, cibles et propriété.
- [Configuration](../configuration/overview.md) : fichiers, profils et variables.
- [Tâches](../configuration/tasks/overview.md) : comportement pris en charge et limites des tâches.
- [Référence de `run`](../commands/built-in/run.md) : arguments et modes d'exécution.
