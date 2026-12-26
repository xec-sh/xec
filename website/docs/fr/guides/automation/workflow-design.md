---
title: "Concevoir un workflow de projet"
description: "Choisir une tâche ou une commande, vérifier un site généré avec Ops et réutiliser le graphe de build du workspace."
slug: "/fr/docs/guides/automation/workflow-design"
locale: "fr"
canonicalId: "guides/automation/workflow-design"
canonicalSha256: "3848dddc093ddd44"
source_files:
  - packages/ops/src/site.ts
  - .xec/commands/docs.ts
  - .xec/tests/first-automation.test.js
---

# Concevoir un workflow de projet {#design-a-project-workflow}

Commencez par le résultat dont le développeur a besoin. Pour la
[vérification du catalogue](./first-automation.md), un test et une tâche
suffisent. Lorsqu'un dépôt évolue en workspace, conservez `xec run check` comme
point d'entrée et laissez les outils du workspace décider quels paquets tester.

## Choisir un point d'entrée {#choose-an-entry-point}

| Ce dont le projet a besoin | Où le placer |
| --- | --- |
| Une commande nommée avec un délai d'expiration | Une tâche dans [`.xec/config.yaml`](../../configuration/overview.md) |
| Un processus enfant dans une application ou un test existant | [`@xec-sh/core`](../../core/execution-engine/overview.md) |
| Du TypeScript qui calcule l'action suivante à partir d'un résultat | Un script exécuté avec [`xec run`](../../commands/built-in/run.md) |
| Des options et une aide propres au projet | Une [commande personnalisée](../../commands/custom/creating-commands.md) dans `.xec/commands/` |
| Plusieurs opérations avec des dépendances explicites | Un [pipeline](../../ops/pipeline.md) ou un [workflow](../../ops/workflow.md) |
| Des saisies dans le terminal et des affichages de progression | [`@xec-sh/kit`](../../kit/index.md) |
| La publication de paquets et la reprise sur erreur | Le [workflow de publication](../../ops/release.md) |

Choisissez un seul point d'entrée pour chaque tâche. Si une tâche peut appeler
l'outil directement, un script qui se contente de relayer les arguments ajoute un
endroit supplémentaire à maintenir.

## Donner une commande projet à une opération existante {#give-an-existing-operation-a-project-command}

Supposons que la boutique publie un guide produit. Les éditeurs prévisualisent un
build local, et la CI vérifie un autre répertoire de sortie. Le projet fournit
son domaine, ses fichiers requis et ses sections documentées. Le
[vérificateur de site Ops](../../ops/index.md#modules) partagé sait déjà comment
analyser le HTML et suivre les liens locaux.

Une fois le [registre du projet](../../introduction/installation.md#project-installation)
configuré, ajoutez `@xec-sh/ops@0.13.10` comme dépendance de développement exacte.
Maintenez `@xec-sh/cli` à la même version. Déclarez `commander` pour l'import de
type si vous vérifiez les types des commandes du projet. Enregistrez ceci sous
`.xec/commands/check-site.ts`.

```typescript
import type { Command } from 'commander';
import { verifyStaticSite } from '@xec-sh/ops/site';

export function command(program: Command) {
  program
    .command('check-site')
    .description('Verify links and sections in the published guide')
    .requiredOption('--output <directory>', 'Directory containing the generated HTML')
    .allowExcessArguments(false)
    .action(({ output }: { output: string }) => {
      const { routes, anchors, links } = verifyStaticSite({
        output,
        origin: 'https://shop.example',
        baseline: [{ route: '/', anchors: ['prices'] }],
        requiredFiles: ['/guide.css'],
      });
      console.log(JSON.stringify({ pages: routes.length, anchors, links }));
    });
}
```

Pour un rapide essai, créez un fichier `preview/guide.css` vide et enregistrez
ceci sous `preview/index.html`.

```html
<!doctype html>
<link rel="stylesheet" href="/guide.css">
<h1 id="prices">Prices</h1>
<a href="#prices">Price guide</a>
```

```bash
pnpm exec xec check-site --help
pnpm exec xec check-site --output preview
```

Attendez-vous à `{"pages":1,"anchors":1,"links":2}`. Remplacez simplement le
lien par `#missing`. La commande doit échouer et identifier cette référence.
Rétablissez le lien, puis faites pointer `--output` vers le véritable build. La
référence de base compte les sections préservées. La vérification des liens
couvre chaque page générée, y compris les nouvelles pages. Les URL absolues sur
une origine différente sont ignorées. Conservez l'origine et les routes requises
dans la commande afin que la même politique s'applique en CI.

L'enregistrement d'une commande ne doit avoir aucun effet au-delà de la
déclaration de son interface. Lisez les entrées et effectuez les vérifications à
l'intérieur de l'action. De cette façon, `--help` fonctionne sur un clone tout
neuf. Si un job nécessite plusieurs vérifications fixes, appelez la commande
depuis une [tâche](./ci-cd-pipelines.md#simple-build-pipeline) avec
`command: xec check-site --output build` après l'étape de build.

## Séparer l'exécution de la destination {#separate-execution-from-destination}

La CLI exécute un script TypeScript localement. La cible sélectionne l'endroit où
une commande Xec s'exécute. Une lecture de fichier locale utilise toujours le
système de fichiers de l'hôte exécutant la CLI.

| Destination | Vérifier avant l'exécution |
| --- | --- |
| Local | Répertoire de travail, permissions et exécutables disponibles |
| SSH | Identité de l'hôte, identifiants et chemin vers les entrées distantes |
| Docker | Accès au démon, contenu de l'image et fichiers montés |
| Kubernetes | Contexte, espace de noms, pod, conteneur et permissions |

Par exemple, un test dans un conteneur nécessite une copie ou un montage du même
catalogue que celui utilisé par la vérification locale. Comparez la révision des
entrées avant d'investiguer des résultats de test divergents.

## Laisser le graphe de build là où est sa place {#keep-the-build-graph-where-it-belongs}

Supposons que la boutique utilise déjà Turbo. Son fichier `turbo.json` définit
`build` et `test`, y compris les tests qui nécessitent des dépendances compilées.
Remplacez la tâche mono-projet dans `.xec/config.yaml` par cette tâche de
workspace.

```yaml
version: '1.0'
tasks:
  check:
    description: Build and test the workspace
    command: pnpm exec turbo run build test
```

Installez d'abord depuis le fichier de verrouillage (lockfile). Les développeurs
et la CI exécutent ensuite `pnpm exec xec run check`. Turbo planifie le travail
des paquets et réutilise les sorties en fonction des entrées déclarées. Gardez
les scripts de paquet tels que `test` centrés sur le paquet individuel. Appeler
la vérification racine depuis le test d'un paquet relancerait le graphe.

## Matrices et caches ont des rôles différents {#matrices-and-caches-have-different-jobs}

Une matrice nomme les combinaisons à tester. Une ligne étiquetée `node: 24`
nécessite un exécuteur ou une image qui fournit effectivement Node 24. Demandez à
la CI de sélectionner chaque environnement d'exécution et d'enregistrer
`node --version` avec le résultat.

Un cache de build restaure des artefacts. Incluez les entrées qui modifient la
sortie, comme la version du compilateur. Un résultat de processus mis en cache à
lui seul ne peut pas restaurer un répertoire `dist/` manquant.

## Concevoir l'échec avant le déploiement {#design-failure-before-deployment}

1. Faites échouer un test et vérifiez que le déploiement ne démarre jamais.
2. Fixez une limite aux tâches concurrentes. Attendez que les jobs démarrés se
   terminent ou s'arrêtent avant de nettoyer leur répertoire partagé.
3. Si une commande distante expire, inspectez la destination. L'opération a
   peut-être abouti après la fermeture de la connexion.
4. Faites correspondre l'artefact déployé à la révision relue avant de réessayer
   ou d'effectuer un retour arrière. Si vous ne pouvez pas déterminer quelle
   révision est active, arrêtez-vous et signalez le résultat incertain.
