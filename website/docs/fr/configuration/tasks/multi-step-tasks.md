---
title: "Tâches multi-étapes"
description: "Composez des tâches avec un ordonnancement prévisible, un parallélisme borné, un nettoyage explicite et des résultats d'échec"
slug: "/fr/docs/configuration/tasks/multi-step-tasks"
locale: "fr"
canonicalId: "configuration/tasks/multi-step-tasks"
canonicalSha256: "deaf81ff55532efd"
---

# Tâches multi-étapes {#multi-step-tasks}

Un pipeline coordonne des commandes appartenant à une même opération. Il peut arrêter les travaux en
file d'attente après un échec et exécuter un nettoyage explicite. Il ne fournit pas de transaction
durable, de restauration automatique de service ni de livraison exactement une fois.

Le contrat d'exécution corrigé ci-dessous est disponible dans **Xec 0.13.0**. La version publiée
0.12.0 perd certaines valeurs par défaut héritées et peut ignorer `alwaysRun` après un arrêt rapide
(fail-fast) ; consultez la [frontière de version](./overview.md#version-boundary).

## Structure multi-étape de base {#basic-multi-step-structure}

```yaml
version: "1.0"
tasks:
  check:
    description: Validate this package
    timeout: 2m
    steps:
      - name: Type-check
        command: pnpm typecheck
      - name: Test
        command: pnpm test
```

Les étapes s'exécutent séquentiellement par défaut. La commande suivante ne démarre qu'après la fin
de la commande précédente. `timeout` s'applique à chaque commande, et non au pipeline total.

## Types d'étapes {#step-types}

Une étape choisit exactement l'un des champs `command`, `task` ou `script` :

```yaml
version: "1.0"
tasks:
  types:
    command: pnpm typecheck
  check:
    steps:
      - name: Reuse the type check
        task: types
      - name: Test
        command: pnpm test
      - name: Write the report
        script: .xec/scripts/report.ts
        args: [--format, json]
```

Le fichier de rapport est un script appartenant au projet. Les tâches imbriquées héritent des
paramètres, puis appliquent leurs propres valeurs par défaut pour les valeurs manquantes. L'absence
de paramètres requis, les cycles et l'imbrication au-delà de dix tâches échouent explicitement. Les
arguments de script sont des chaînes transmises via le contexte de script de Xec ; une tâche
imbriquée reçoit des paramètres, et non `args`.

## Portée d'exécution {#execution-scope}

La cible, l'environnement, le répertoire de travail et le délai d'expiration de commande de la tâche
englobante se propagent aux étapes et aux tâches imbriquées. `step.target` sélectionne une cible
différente pour cette étape ; `step.env` surcharge l'environnement de la tâche, et l'environnement de
l'appelant a la priorité la plus élevée. Une étape ne définit pas son propre `workdir` ni son propre
`timeout`. Les options héritées de l'appelant priment également sur les valeurs par défaut d'une
tâche imbriquée. Utilisez une tâche de premier niveau distincte ou un gestionnaire d'exécution
TypeScript explicite lorsqu'une portée distincte est nécessaire.

`step.targets` prend en charge la distribution bornée de commandes sur plusieurs cibles. Il ne peut
pas être combiné avec une cible unique, une étape de script ou de tâche imbriquée, ni avec des
gestionnaires de reprise sous forme d'objet. Composez des tâches distinctes par cible lorsque la
reprise dépend de la machine qui a échoué.

## Exécution conditionnelle {#conditional-execution}

```yaml
version: "1.0"
tasks:
  check:
    params:
      - name: tests
        type: boolean
        default: true
    steps:
      - command: pnpm typecheck
      - command: pnpm test
        when: '${params.tests} == true'
```

Une condition peut être un booléen, un nombre ou une chaîne d'expression ; zéro numérique vaut faux.
Une condition fausse enregistre une étape ignorée. Une expression mal formée ou une valeur non
résolue constitue une erreur, et non une étape ignorée avec succès. Les conditions utilisent
l'évaluateur d'expressions de configuration ; elles n'exécutent ni JavaScript arbitraire ni
commandes shell.

## Sortie enregistrée {#registered-output}

```yaml
version: "1.0"
tasks:
  revision:
    steps:
      - command: git rev-parse --short HEAD
        register: revision
      - command: printf 'Revision: %s\n' ${vars.revision}
```

`register` stocke stdout tronquée de ses espaces de début et de fin dans `vars` pour les étapes
séquentielles suivantes. Ce n'est ni un analyseur JSON ni un artefact persistant. Une sortie vide
peut être enregistrée. Les étapes en échec ou ignorées ne fournissent pas de nouvelle valeur. Le
texte stocké reste une donnée, même lorsqu'il contient `${cmd:...}`. Les étapes parallèles ne peuvent
pas enregistrer de sorties dépendantes.

## Échec et nettoyage {#failure-and-cleanup}

```yaml
version: "1.0"
tasks:
  check:
    failFast: true
    steps:
      - name: Run checks
        command: pnpm test
      - name: Summarize
        command: pnpm report
      - name: Release the test fixture
        command: pnpm fixture:release
        alwaysRun: true
```

Le projet doit fournir `report` et `fixture:release`. Le nettoyage doit cibler uniquement les
ressources détenues par cette opération et rester sûr lorsque l'initialisation ne s'est pas
terminée.

| Paramètre | Effet |
| --- | --- |
| `failFast: true` (par défaut) | Arrête de démarrer les étapes ordinaires après un échec non géré |
| `failFast: false` | Poursuit les étapes ordinaires tout en conservant l'échec |
| `onFailure: continue` ou `ignore` | Accepte explicitement cette étape en échec pour la poursuite du pipeline et le succès global ; l'étape reste en échec dans les résultats |
| `onFailure: abort` | Arrête les étapes ordinaires en file d'attente même lorsque fail-fast est désactivé |
| `onSuccess: abort` | Termine le travail ordinaire après cette étape réussie |
| `alwaysRun: true` | Exécute cette étape même lorsque le travail ordinaire s'est arrêté |

Une erreur d'évaluation de condition ne peut pas être acceptée comme une condition réussie par un
gestionnaire d'erreur. Un échec du nettoyage fait également échouer le pipeline. Les résultats
restent dans l'ordre du fichier source avec des indices et des motifs d'omission stables, de sorte
que des noms d'affichage en double ne modifient pas la classification des échecs.

## Nouvelle tentative et reprise {#retry-and-recovery}

Un objet `onFailure` peut spécifier `retry` et `delay` pour une **commande unique sur une seule
cible**. Seule une sortie de commande confirmée avec un code différent de zéro est relancée. Un
délai d'expiration, un transport annulé ou un résultat inconnu n'est pas relancé aveuglément.
L'auteur de la tâche doit toujours s'assurer qu'il est sûr de répéter une commande terminée en échec.

Une fois les tentatives épuisées, `onFailure.command` ou `onFailure.task` peut exécuter une action
de reprise explicite. Choisissez-en une seule. Son résultat est enregistré séparément sous
`recovery` ; même un nettoyage réussi ne transforme pas l'action initiale en échec en un succès. Si
la reprise échoue également, les deux erreurs restent disponibles.

Pour un déploiement, inspectez l'état réel de l'opération avant de décider de réessayer. Utilisez
l'[API Pipeline](../../ops/pipeline.md) ou le propriétaire de déploiement natif du système lorsque
son contrat d'état et de restauration est requis ; l'ordonnancement YAML seul ne fournit pas ce
contrat.

## Exécution parallèle {#parallel-execution}

```yaml
version: "1.0"
tasks:
  independent-checks:
    parallel: true
    maxConcurrent: 2
    steps:
      - name: Package A
        command: pnpm --filter package-a test
      - name: Package B
        command: pnpm --filter package-b test
```

N'utilisez ceci que pour des opérations indépendantes. La limite parallèle par défaut est 8.
L'arrêt rapide interrompt les étapes en file d'attente mais attend la fin de celles déjà démarrées.
Les étapes `alwaysRun` forment une phase de nettoyage ordonnée après le règlement de tout le travail
ordinaire démarré, empêchant le nettoyage d'entrer en concurrence avec un travailleur encore actif.

Les scripts exécutés dans le même processus ne peuvent pas fonctionner dans un pipeline parallèle, y
compris via une tâche imbriquée. Leurs effets sur le processus ou l'état global ne peuvent pas être
isolés par une Promise. Utilisez des étapes de commande pour des processus de programme isolés, ou
laissez un programme TypeScript gérer explicitement sa concurrence.

## Voir aussi {#see-also}

- [Contrat de tâche et frontière de version](./overview.md)
- [Tâches de commande et de script](./simple-tasks.md)
- [Paramètres et configuration](../variables/overview.md)
- [API Pipeline](../../ops/pipeline.md)
