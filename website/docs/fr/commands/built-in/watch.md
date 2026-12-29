---
title: "watch"
description: "Surveiller des répertoires ciblés et exécuter des commandes, des tâches ou des scripts"
slug: "/fr/docs/commands/built-in/watch"
locale: "fr"
canonicalId: "commands/built-in/watch"
canonicalSha256: "6b3ef19a55d62c93"
---

# watch {#watch}

Surveillez des fichiers sur une cible locale, SSH, Docker ou Kubernetes et exécutez une action lorsque des modifications sont détectées. Utilisez un petit répertoire source plutôt qu'un dépôt complet lorsque les fichiers générés et les dépendances ne sont pas pertinents.

## Synopsis {#synopsis}

```bash
xec watch <target> [paths...] [options]
```

## Arguments {#arguments}

- `<target>` : `local`, `hosts.name`, `containers.name` ou `pods.name`.
- `[paths...]` : répertoires à surveiller ; par défaut, le répertoire courant.

## Options {#options}

| Option | Signification |
| --- | --- |
| `--command <command>` | Exécuter une commande shell sur la cible sélectionnée. |
| `--task <task>` | Exécuter une tâche Xec configurée. |
| `--script <script>` | Exécuter un script JavaScript ou TypeScript via Xec. |
| `--pattern <pattern>` | Inclure un motif de nom de base ; peut être répété. |
| `--exclude <pattern>` | Exclure des chemins ; la sémantique dépend de la cible, voir ci-dessous. |
| `-d, --debounce <ms>` | Retarder l'action après une rafale de modifications ; par défaut `300`. |
| `--initial` | Exécuter une fois une fois l'observateur prêt. |
| `--poll` | Utiliser la scrutation du système de fichiers pour une cible **locale**. |
| `--interval <ms>` | Intervalle de scrutation local ou intervalle de repli distant ; par défaut `1000`. |
| `-p, --profile <profile>` | Sélectionner un profil de configuration. |
| `-i, --interactive` | Demander interactivement la cible, les chemins et l'action. |
| `-c, --config <path>` | Sélectionner un fichier de configuration. |
| `--dry-run` | Afficher la cible, les chemins et l'action sélectionnés sans les démarrer. |
| `--quiet`, `--verbose` | Contrôler la sortie de diagnostic. |

Fournissez une seule action : `--command`, `--task` ou `--script`.

## Exemples {#examples}

```bash
xec watch local src --pattern '*.ts' --command 'pnpm test'
xec watch local src --script ./scripts/build.ts --initial
xec watch local src styles --pattern '*.ts' --pattern '*.css' --task build
xec watch local src --poll --interval 1000 --command 'pnpm build'
xec watch hosts.dev /app/src --command 'systemctl reload myapp'
xec watch containers.app /src --pattern '*.js' --command 'npm run build'
xec watch pods.frontend /app --exclude node_modules --task reload
xec watch local --interactive
```

## Syntaxe des motifs {#pattern-syntax}

`--pattern` correspond à un **nom de base**, et non à un chemin relatif complet. Utilisez des motifs simples avec `*` et `?`, par exemple `*.ts` ou `config?.json`. Répétez l'option pour plusieurs types de fichiers. L'expansion d'accolades et les motifs glob récursifs sur les chemins ne font pas partie du contrat de correspondance pris en charge.

Dans le code source actuel, tous les signes de ponctuation d'un motif de nom de fichier sont interprétés littéralement, à l'exception de `*` et `?`. Par exemple, le motif `*.ts` sélectionne `report.ts` et ignore `reports`.

Un chemin positionnel local tel que `src/**/*.ts` sélectionne la racine de surveillance `src` et fait correspondre son dernier segment de nom de base de manière récursive. Préférez une racine explicite et `--pattern '*.ts'` ; cela rend également la portée analysée plus claire.

## Motifs d'exclusion {#exclude-patterns}

Pour la surveillance locale, les exclusions sont des fragments de chemin littéraux. Utilisez `node_modules`, `.git`, `dist` ou `.test.` ; `**/*.test.*` n'est pas un motif glob d'exclusion local.

```bash
xec watch local src --exclude .test. --exclude generated --task build
```

Sur les cibles distantes, les exclusions sont transmises à `inotifywait --exclude`, dont le moteur de correspondance est une expression régulière. Le repli distant basé sur stat ne fournit pas d'événements d'exclusion par fichier.

## Types d'actions {#action-types}

Les commandes s'exécutent sur la cible sélectionnée. Les scripts utilisent le chargeur de scripts de Xec avec la cible sélectionnée et le moteur d'exécution dans leur contexte. Les tâches utilisent la définition de tâche configurée dans le projet. Une action en échec est signalée et la surveillance se poursuit.

## Anti-rebond {#debouncing}

Les modifications survenant dans l'intervalle de calme sont regroupées en une seule action planifiée. Un intervalle plus long réduit le travail lors de l'enregistrement de plusieurs fichiers :

```bash
xec watch local src --task build --debounce 1000
```

L'anti-rebond n'est pas un ordonnanceur de build : une modification ultérieure peut démarrer une action alors qu'une action précédente est encore en cours d'exécution. Les workflows qui doivent sérialiser ou coordonner des builds doivent gérer cette règle via l'[API de workflow Ops](../../ops/workflow.md).

## Scrutation vs observateurs natifs {#polling-vs-native-watchers}

La surveillance locale native utilise `fs.watch` de Node et dépend des notifications du système d'exploitation. Sélectionnez `--poll` pour un système de fichiers sur lequel ces notifications ne sont pas fiables. La scrutation analyse les racines sélectionnées à chaque intervalle et observe l'identité du fichier, sa taille et ses métadonnées de modification ; elle peut détecter les remplacements atomiques même lorsqu'un programme préserve la date de modification.

La scrutation entraîne une charge sur le système de fichiers proportionnelle aux fichiers sélectionnés. Elle n'observe pas les modifications créées puis supprimées entièrement entre deux analyses. Aucun des deux modes ne constitue un journal d'événements durable.

## Implémentation de la surveillance distante {#remote-watching-implementation}

Les cibles SSH, Docker et Kubernetes exécutent `inotifywait` via l'exécution de commandes de leur cible. Lorsque cet outil est indisponible, le shell distant se replie sur la comparaison de la date de modification maximale des fichiers. `--interval` est arrondi en secondes entières, avec un minimum d'une seconde. Les versions GNU et BSD de `stat` sont prises en charge.

Ce mode de repli signale des changements au niveau du répertoire, et non une séquence sans perte d'ajouts et de suppressions de fichiers ; une modification qui laisse inchangée la date de modification maximale peut ne pas être détectée. `--poll` sélectionne le moteur local FileWatcher et ne force pas un autre transport distant. Il n'existe aucune garantie de reconnexion automatique lorsqu'un processus ou une connexion de surveillance distante échoue.

## Gestion des erreurs {#error-handling}

L'observateur local devient prêt uniquement lorsque toutes les racines ont été admises. Des racines manquantes ou illisibles échouent avant le message de disponibilité ou l'action initiale. Une erreur ultérieure de l'observateur ou une fermeture inattendue fait échouer la commande au premier plan et libère ses ressources de surveillance. Les échecs d'action sont distincts : ils sont journalisés tandis que l'observateur continue d'observer.

## Gestion des signaux {#signal-handling}

Le premier `SIGINT` ou `SIGTERM` annule la commande et attend l'arrêt de ses actions détenues ainsi que le nettoyage de l'observateur. Xec signale le temps de nettoyage écoulé. Un second signal de terminaison force explicitement la sortie ; il peut laisser le nettoyage incomplet. Il n'existe pas de gestionnaire de rechargement de configuration sur `SIGUSR1`.

## Codes de sortie {#exit-codes}

Le code de sortie est `130` après `SIGINT` et `143` après `SIGTERM`. Une simulation à blanc réussie renvoie `0` ; les erreurs d'initialisation ou d'exécution de l'observateur utilisent les [codes de sortie CLI](../cli-reference.md#exit-codes) partagés, notamment `10` pour un chemin manquant et `11` pour un refus de permission.

## Configuration {#configuration}

Les valeurs par défaut de la commande se placent sous `commands.watch` dans `.xec/config.yaml` :

```yaml
commands:
  watch:
    debounce: 300
    poll: false
    interval: 1000
    initial: false
```

## Surveillance programmatique {#programmatic-watching}

L'observateur partagé est disponible depuis `@xec-sh/loader/watch`. Ses valeurs par défaut diffèrent de celles de la CLI : un anti-rebond de `200` ms, uniquement les extensions de script et des exclusions pour `node_modules`, `.git`, `dist`, `coverage` et `.turbo`. Définissez `extensions: []` pour observer tous les types de fichiers. `ignore` contient des fragments de chemin littéraux.

Dans le code source actuel, les observateurs natifs et les observateurs par scrutation recherchent ces fragments dans les chemins relatifs à chaque racine sélectionnée. Par exemple, si vous choisissez explicitement `dist/src` comme racine de surveillance, les filtres par défaut incluent `dist/src/index.ts` et continuent d'exclure `dist/src/dist/generated.ts`.

```typescript
import { FileWatcher } from '@xec-sh/loader/watch';

const watcher = new FileWatcher(['src', 'styles'], {
  poll: true, pollInterval: 1000, extensions: [],
});
watcher.on('change', event => console.log(event.type, event.relativePath));
watcher.on('error', error => { console.error(error); process.exitCode = 1; });
watcher.once('ready', () => console.log('All roots are watched'));
watcher.start();
// The owner later calls watcher.close().
```

Attachez les écouteurs avant `start()`. `ready` signifie que chaque racine sélectionnée est surveillée ; `error` ferme l'observateur et `close` signale cette limite de cycle de vie. Les événements contiennent un `path` absolu et un `relativePath` relatif à la racine surveillée. `persistent` vaut `true` par défaut ; utilisez `false` uniquement pour un observateur en arrière-plan qui ne doit pas maintenir le processus actif. `close()` est idempotent. Démarrer un observateur déjà démarré ne crée pas de souscription en double ; un observateur fermé ne peut pas être redémarré.

L'appelant est responsable de tout build initial. L'observateur ne synthétise pas de modification initiale de fichier et ne sérialise pas les gestionnaires d'événements asynchrones.

## Commandes associées {#related-commands}

- [run](run.md) : exécuter des scripts et des tâches.
- [on](on.md) : exécuter des commandes sur des hôtes SSH.
- [in](in.md) : exécuter des commandes dans des conteneurs ou des pods.
- [logs](logs.md) : inspecter les journaux des cibles.
