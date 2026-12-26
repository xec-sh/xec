---
title: "Concepts fondamentaux"
description: "Comprendre les commandes, les cibles, les résultats et les frontières d'orchestration"
slug: "/fr/docs/introduction/core-concepts"
locale: "fr"
canonicalId: "introduction/core-concepts"
canonicalSha256: "ddb9962158af8204"
---

# Concepts fondamentaux {#core-concepts}

Quatre concepts relient les couches de Xec : un contexte d'exécution choisit une
cible, une commande décrit le travail, un résultat décrit son issue observée et
un workflow décide de la suite des opérations.

## Contextes d'exécution et commandes {#execution-engine}

`$` issu de `@xec-sh/core` est le contexte d'exécution par défaut. L'appeler
comme gabarit étiqueté (tagged template) retourne une `ProcessPromise` ;
l'attendre avec `await` exécute la commande et produit un résultat d'exécution.

```typescript
import { $ } from '@xec-sh/core';

const file = 'report with spaces.txt';
const pending = $`git status --short -- ${file}`.timeout(5_000);
const result = await pending;
console.log(result.stdout, result.exitCode);
```

Les valeurs interpolées sont échappées pour le shell sélectionné. Gardez la
commande littérale fiable. L'échappement ne peut ni autoriser une opération, ni
valider un chemin, ni empêcher une valeur de devenir une option du programme
cible ; utilisez le délimiteur `--` du programme lorsque cela est approprié.

Les méthodes telles que `.cd()`, `.env()` et `.timeout()` configurent
l'exécution. Elles n'installent pas d'outils et ne copient pas de fichiers sur
une machine distante.

## Cibles et adaptateurs {#targets}

Un adaptateur implémente l'exécution pour un environnement :

| Cible | Où la commande s'exécute | Prérequis |
| --- | --- | --- |
| Local | L'hôte de la CLI/application | Exécutable et permissions locales adaptées |
| SSH | Un hôte distant | Connexion, identifiants et vérification de clé d'hôte |
| Docker | À l'intérieur d'un conteneur existant ou éphémère explicitement demandé | Démon/CLI Docker et conteneur ou image |
| Kubernetes | À l'intérieur d'un pod | `kubectl`, contexte de cluster et permissions du pod |

```typescript
import { $ } from '@xec-sh/core';

const server = $.ssh({ host: 'build.example.com', username: 'deploy' });
try {
  console.log(await server`node --version`.text());
} finally {
  await $.dispose();
}
```

SSH utilise `username` dans l'API programmatique. Les définitions d'hôtes YAML
utilisent `user`. Un nom de conteneur Docker n'est pas un hôte Docker, et un nom
de pod Kubernetes n'est pas un contexte de cluster. Les commandes et les chemins
du système de fichiers appartiennent à la cible sélectionnée.

## Configuration du projet {#configuration-system}

La configuration attribue aux cibles et aux tâches des noms de projet stables :

```yaml
version: "1.0"
name: example

targets:
  hosts:
    build:
      host: build.example.com
      user: deploy
      hostKeyChecking: strict

tasks:
  runtime-version:
    description: Inspect Node.js on the build host
    target: hosts.build
    command: node --version

profiles:
  staging:
    targets:
      hosts:
        build:
          host: staging-build.example.com
```

Exécutez `xec run runtime-version`, ou sélectionnez le profil avec
`XEC_PROFILE=staging xec run runtime-version` dans un shell POSIX. Les profils
fusionnent la configuration ; ils ne constituent pas des périmètres de
permissions distincts.

Les valeurs d'exécution par défaut appartiennent à `targets.defaults`, et non à
une clé racine `defaults`. Consultez la
[référence de configuration](../configuration/config-file.md) pour la priorité et
la [référence des tâches](../configuration/tasks/overview.md) pour les limites
publiées de l'exécuteur.

## Résultats et erreurs {#error-handling}

Une commande réussie fournit `stdout`, `stderr`, `exitCode` et `ok`. Les
commandes rejettent normalement en cas d'échec. Pour inspecter un code de
sortie non nul attendu :

```typescript
import { $ } from '@xec-sh/core';

const result = await $`node -e "process.exit(3)"`.nothrow();
console.log({ ok: result.ok, exitCode: result.exitCode });
```

`.text()` renvoie `stdout` rogné ; `.json()` analyse `stdout` en tant que JSON.
Utilisez le résultat complet lorsque les espaces ou une sortie `stderr` distincte
importent.

Un délai local expiré ou une connexion réseau fermée n'établit pas si un effet
distant s'est achevé. Traitez cette incertitude séparément d'un échec de
commande connu. Réessayer une observation en lecture seule et réessayer une
migration de base de données relèvent de politiques différentes.

L'API des tâches signale également une valeur de succès explicite :

```typescript
import { tasks } from '@xec-sh/ops';

const result = await tasks.run('check');
if (!result.success) {
  throw result.error ?? new Error('Project check failed');
}
```

Ici, `check` doit être défini par le projet. Attendre `tasks.run()` seul
n'affirme pas la réussite : les échecs d'exécution peuvent être retournés dans
le résultat.

## Séquences, flux et concurrence {#parallel-execution}

Des expressions `await` distinctes établissent l'ordre :

```typescript
import { $ } from '@xec-sh/core';

await $`npm run build`;
await $`npm test`;
```

Un tube (pipe) connecte une sortie à l'entrée d'une autre commande ; ce n'est
pas une arête de dépendance pour des commandes de build sans lien entre elles.
Utilisez une concurrence bornée pour les travaux indépendants :

```typescript
import { $ } from '@xec-sh/core';

const results = await $.parallel.all([
  $`node --version`,
  $`git --version`,
], { maxConcurrency: 2 });
console.log(results.map(result => result.stdout.trim()));
```

Pour le streaming, les limites de sortie et la contre-pression, consultez le
[guide du moteur d'exécution](../core/execution-engine/overview.md). Diffuser la
sortie en flux continu n'implique pas que toute limite de mise en mémoire tampon
soit désactivée.

## Propriété des ressources {#connection-pooling}

Réutilisez un moteur configuré pendant l'opération qu'il possède. Fermez ses
connexions et ressources dans `finally` lorsque l'opération se termine. Ne
libérez pas un moteur partagé depuis un assistant pendant que d'autres appelants
l'utilisent encore.

L'annulation doit dérouler le propre nettoyage de l'opération. Préservez un
échec ou une issue inconnue lorsque le nettoyage ne peut pas être confirmé ; un
client annulé ne prouve pas qu'une commande distante s'est arrêtée.

## Choisir la couche de workflow {#architecture-overview}

- **Core** intègre l'exécution de commandes dans une application existante.
- **Scripts** expriment le flux de données, la validation et le nettoyage avec
  TypeScript.
- **Tâches YAML** nomment des commandes de projet simples et des étapes
  ordonnées ou parallèles.
- **Commandes dynamiques** exposent une CLI de projet avec arguments, options
  et aide.
- **Pipelines/workflows/releases Ops** possèdent leurs contrats d'orchestration
  respectifs.
- **Kit** fournit l'interface terminal partagée.

Les variables globales injectées par la CLI sont des commodités pour les scripts
exécutés par Xec. Ce ne sont pas des globales ambiantes dans un programme qui se
contente d'importer Core. L'interpolation des tâches YAML est également distincte
de l'échappement des arguments dans les gabarits étiquetés.

## Voir aussi {#see-also}

- [Architecture](./architecture.md) : implémentation et responsabilités des
  paquets.
- [Quand utiliser Xec](./when-to-use.md) : choisir un point d'entrée.
- [Scripts portables](./portable-scripts.md) : frontières d'exécution et de
  shell.
- [Tâches](../configuration/tasks/overview.md) : comportement pris en charge
  dans la version 0.13.0.
