---
title: "Architecture"
description: "Architecture technique et conception de Xec"
slug: "/fr/docs/introduction/architecture"
locale: "fr"
canonicalId: "introduction/architecture"
canonicalSha256: "e4c6bee7c15e42bc"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/adapters/base-adapter.ts
  - apps/xec/src/main.ts
---

# Architecture {#architecture}

## Vue d'ensemble du système {#system-overview}

Xec dispose de trois points d'entrée pour le même modèle d'exécution : la CLI pour les
opérations directes, les scripts TypeScript et appels de bibliothèque pour le contrôle programmatique,
et les tâches de projet pour les workflows répétables. Core gère l'exécution des commandes ; Ops gère la
composition des opérations. La CLI ajoute l'analyse des arguments, la configuration et l'interaction
sans créer un moteur d'exécution distinct.

Cette page décrit l'architecture du dépôt. Les versions installées n'exposent que
leur API publiée ; une modification non publiée dans les sources n'est pas disponible du simple fait
que sa documentation a changé. [Quand utiliser Xec](./when-to-use.md) explique le
choix entre les points d'entrée et leurs frontières.

## Structure du monorepo {#monorepo-structure}

Les commandes Xec publiées gèrent le workflow du dépôt ; Turborepo gère le graphe de build et le cache de l'espace de travail :

:::filetree{title="xec/"}
- `apps/`
  - `xec/` — Application CLI (@xec-sh/cli) — enveloppe légère
- `packages/`
  - `core/` — Moteur d'exécution shell (@xec-sh/core)
  - `ssh/` — Protocole SSH, confiance et gestion des connexions (@xec-sh/ssh)
  - `ops/` — Bibliothèque d'opérations DevOps (@xec-sh/ops)
  - `kit/` — Composants TUI/CLI (@xec-sh/kit)
  - `loader/` — Chargement de scripts et modules (@xec-sh/loader)
  - `testing/` — Utilitaires de test partagés (@xec-sh/testing)
- `.xec/`
  - `commands/` — Commandes natives du projet et leurs schémas d'arguments
  - `lib/` — Implémentation partagée des commandes du dépôt
  - `config.yaml` — Workflows du projet
- `website/` — Site de documentation Lumen + Prism
- `turbo.json` — Graphe de tâches et cache de l'espace de travail
:::
### Dépendances entre paquets {#package-dependencies}

Les flèches pointent de chaque paquet vers les paquets qu'il importe à l'exécution. `@xec-sh/testing` n'est pas représenté — il ne dépend pas d'autres paquets Xec et est consommé par les suites Vitest via son exécuteur pair requis.

```mermaid
flowchart TD
    CLI["@xec-sh/cli"] --> OPS["@xec-sh/ops"]
    CLI --> CORE["@xec-sh/core"]
    CLI --> KIT["@xec-sh/kit"]
    CLI --> LOADER["@xec-sh/loader"]
    CORE --> SSH["@xec-sh/ssh"]
    OPS --> CORE
    OPS --> KIT
    OPS --> LOADER
    LOADER --> KIT
```

## Composants principaux {#core-components}

### 1. Moteur d'exécution {#1-execution-engine}

Le moteur d'exécution (`packages/core/src/core/execution-engine.ts`) est le composant central qui :

- Analyse les gabarits de commandes
- Sélectionne les adaptateurs appropriés
- Gère le cycle de vie de l'exécution
- Gère la diffusion en flux et la mise en tampon
- Fournit la gestion des erreurs

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  const result = await engine.execute({ command: 'printf ready' });
  console.log(result.stdout);
} finally {
  await engine.dispose();
}
```

### 2. Système d'adaptateurs {#2-adapter-system}

Les adaptateurs (`packages/core/src/adapters/`) fournissent des implémentations spécifiques à chaque environnement :

#### Interface de base des adaptateurs {#base-adapter-interface}

```typescript
import type { LocalAdapter } from '@xec-sh/core';

// Inspect the real adapter contract rather than copying a second interface.
type ExecuteCommand = Parameters<LocalAdapter['execute']>[0];
type ExecuteResult = Awaited<ReturnType<LocalAdapter['execute']>>;
```

#### Implémentations d'adaptateurs {#adapter-implementations}

- **LocalAdapter** : Exécution de processus natifs
- **SSHAdapter** : Exécution distante via SSH
- **DockerAdapter** : Exécution dans des conteneurs via l'API Docker
- **KubernetesAdapter** : Exécution dans des pods via `kubectl`

### 3. Générateur de commandes {#3-command-builder}

Le moteur analyse les gabarits étiquetés, échappe leurs valeurs interpolées et transmet un objet `Command` à l'adaptateur choisi. La syntaxe shell textuelle reste explicite ; les valeurs ne sont pas des programmes shell :

```typescript
import { $ } from '@xec-sh/core';

const filename = 'report with spaces.txt';
await $`printf '%s\n' ${filename}`;
```

### 4. Gestion des connexions {#4-connection-management}

#### Pool de connexions {#connection-pool}

```typescript
import { $ } from '@xec-sh/core';

const target = $.ssh('deploy@server.example.com');
try {
  await target`uptime`;
  await target`df -h`;
} finally {
  await $.dispose();
}
```

#### Pool de connexions SSH {#ssh-connection-pool}

Dans l'architecture publiée en 0.13.0, `@xec-sh/ssh` possède ce pool. Core gère la
politique de commande et le mappage des résultats, sans second registre de connexions. Voir
[connexions et défaillances](../ssh/connections.md).

- Maintient des connexions SSH persistantes
- Taille de pool et délai d'inactivité configurables
- Les connexions mortes sont écartées ; les résultats distants incertains ne sont pas rejoués silencieusement
- Contrôles d'intégrité des connexions

### 5. Couche CLI {#5-cli-layer}

La CLI (`apps/xec/src/`) fournit :

- Analyse et routage des commandes
- Chargement de la configuration
- Exécution de scripts
- Gestion des tâches
- Fonctionnalités interactives

```bash
xec run scripts/inspect.ts
xec on deploy@server.example.com 'uptime'
xec in app 'node --version'
```

## Flux de données {#data-flow}

### Flux d'exécution des commandes {#command-execution-flow}

Une commande passe de la CLI à travers le moteur jusqu'à l'adaptateur sélectionné, et le résultat revient par le même chemin :

```mermaid
sequenceDiagram
    participant User
    participant CLI
    participant Engine
    participant Adapter
    participant Target
    
    User->>CLI: xec command
    CLI->>Engine: execute(command)
    Engine->>Adapter: select & prepare
    Adapter->>Target: execute
    Target-->>Adapter: output/result
    Adapter-->>Engine: process result
    Engine-->>CLI: return result
    CLI-->>User: display output
```

### Chargement de la configuration {#configuration-loading}

La configuration est fusionnée à partir de trois sources avant le début de l'exécution :

```mermaid
flowchart LR
    A["CLI args"] --> D["Config resolver"]
    B["Config file"] --> D
    C["Env vars"] --> D
    D --> E["Merged config"]
    E --> F["Execution context"]
```

## Traitement des littéraux de gabarit {#template-literal-processing}

### Phase d'analyse {#parse-phase}

```typescript
import { $ } from '@xec-sh/core';

const value = 'one argument; not another command';
await $`printf '%s\n' ${value}`;
```

### Phase de compilation {#compilation-phase}

```typescript
import { ExecutionEngine, type Command } from '@xec-sh/core';

const command: Command = {
  command: process.execPath,
  args: ['-e', 'console.log("ready")'],
  shell: false,
};
const engine = new ExecutionEngine();
try { console.log((await engine.execute(command)).stdout); }
finally { await engine.dispose(); }
```

## Architecture des erreurs {#error-architecture}

### Hiérarchie des erreurs {#error-hierarchy}

Les échecs d'exécution utilisent les classes d'erreurs exportées dans `packages/core/src/core/error.ts`. Les erreurs d'entrée et applicatives peuvent également être des erreurs JavaScript ordinaires. Utilisez les vraies classes et les champs stables `code`/`kind` :

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try { await $`exit 7`; }
catch (error) {
  if (error instanceof CommandError) console.error(error.exitCode);
  else if (error instanceof ExecutionError) console.error(error.code, error.kind);
  else throw error;
}
```

### Flux des erreurs {#error-flow}

Une exécution échouée remonte sous la forme de la sous-classe correspondant à ce qui a échoué :

```mermaid
flowchart TD
    A["Command execution"] --> B{"Succeeded?"}
    B -->|"exit code 0"| C["ExecutionResult"]
    B -->|"non-zero exit"| D["CommandError"]
    B -->|"timeout"| E["TimeoutError"]
    B -->|"connection failure"| F["ConnectionError"]
```

## Optimisations des performances {#performance-optimizations}

### 1. Mise en pool des connexions {#1-connection-pooling}

- **SSH** : Réutiliser les connexions SSH entre les commandes
- **Docker** : Maintenir les connexions client Docker
- **Kubernetes** : Préserver le contexte et le kubeconfig explicitement sélectionnés pour chaque opération

### 2. Chargement paresseux {#2-lazy-loading}

```typescript
// A project can load a library only when the operation needs it.
const { Pipeline } = await import('@xec-sh/ops/pipeline');
const plan = Pipeline.create('inspect').step('version', { run: 'node --version' });
const result = await plan.run();
if (!result.success) throw new Error('Inspection failed');
```

### 3. Traitement par flux {#3-stream-processing}

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`printf 'one\ntwo\n'`) {
  console.log(line);
}
```

### 4. Exécution parallèle {#4-parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const results = await $.parallel.all([
  $`node --version`,
  $`git --version`,
], { maxConcurrency: 2 });
console.log(results.map(result => result.exitCode));
```

## Architecture de sécurité {#security-architecture}

### 1. Assainissement des entrées {#1-input-sanitization}

```typescript
import { $ } from '@xec-sh/core';

const untrustedFilename = 'file; echo not-a-command';
await $`printf '%s\n' ${untrustedFilename}`;
// $.raw deliberately disables interpolation escaping. Use it only with trusted shell text.
```

### 2. Gestion des secrets {#2-secret-management}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const project = new ConfigurationManager();
await project.load();
const secrets = project.getSecretManager();

const apiToken = await secrets.get('API_TOKEN');
if (!apiToken) throw new Error('API_TOKEN is not configured');
// Pass it to the intended authenticated operation; do not print it.
```

### 3. Modèle de permissions {#3-permission-model}

Xec s'exécute avec les privilèges de son processus local et de l'identité distante configurée.
Ce n'est pas un bac à sable du système d'exploitation. Utilisez des identités de service restreintes et des
identifiants ciblés, et n'activez que les adaptateurs et opérations dont votre application a besoin.
L'échappement des commandes et le masquage des diagnostics ne remplacent pas l'autorisation.

## Points d'extension {#extension-points}

### 1. Adaptateurs personnalisés {#1-custom-adapters}

Les implémentations d'adaptateurs suivent le contrat interne `BaseAdapter` et le
registre du moteur. Il s'agit d'une contribution à Core, et non d'une API publique distincte pour des plugins. Le [guide de développement d'adaptateurs](../core/execution-engine/adapters/concept.md)
décrit la validation, la diffusion en flux, les erreurs et la libération des ressources. Ne copiez pas une interface
abrégée issue de la documentation dans un mécanisme d'exécution distinct.

### 2. Hooks de commande {#2-command-hooks}

Utilisez les hooks déclarés et les types d'événements du moteur pour l'observation. Gardez la télémétrie
séparée des entrées exécutables et préservez la propagation des erreurs et l'annulation.
La [référence de execution-engine](../api/execution-engine.md) documente la surface publique.

### 3. Système de plugins {#3-plugin-system}

La CLI découvre les commandes de projet dans `.xec/commands` ; les bibliothèques se composent via
des imports et des fonctions ordinaires. Il n'existe pas de contrat public distinct `Plugin.install(xec)`.
Voir [créer des commandes](../commands/custom/creating-commands.md).

## Architecture de test {#testing-architecture}

### Tests unitaires {#unit-testing}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('retains the command exit code', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
});
```

### Tests d'intégration {#integration-testing}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH output', () => {
  it('preserves output from the fixture', async () => {
    const target = $.ssh(getSSHConfig('alpine-apk'));
    expect(await target`printf ready`.text()).toBe('ready');
  });
}, { containers: ['alpine-apk'], skipIfNoDocker: true });
```

### Utilitaires de test {#test-utilities}

`@xec-sh/testing` fournit des fixtures SSH/Docker nommées, un gestionnaire de cluster Kind,
la découverte de binaires et la validation des noms de shell. Il nécessite l'exécuteur Vitest déclaré ;
les tests ignorés faute de fixture doivent rester visibles dans les résultats de test.

## Système de build {#build-system}

### Pipeline Turborepo {#turborepo-pipeline}

Le dépôt utilise la CLI Xec publiée et épinglée pour exécuter les tâches du projet depuis
`.xec/config.yaml`. Xec gère le workflow et la politique de publication ; Turbo gère le
graphe de dépendances de l'espace de travail, l'ordre de build et le cache de tâches. `pnpm build` appelle
`xec run build`, qui exécute `turbo run build --filter=@xec-sh/cli`. Cela sélectionne
la CLI et ses builds prérequis. `pnpm build:full` compile tous les espaces de travail.

Les builds dépendent des builds de leurs dépendances d'espace de travail. Les vérifications de types attendent ces
déclarations publiques compilées, puis réutilisent le cache de tâches de Turbo. La configuration TypeScript
partagée et les lanceurs de compilateur sont des entrées globales explicites du cache : modifier
la façon dont un paquet compile invalide les résultats en cache affectés. Les commandes du dépôt
disposent d'une vérification de types distincte dans `.xec/tsconfig.json` et sont analysées par le linter avec
les sources des paquets.

Chaque script de paquet appelle le pilote publié depuis la racine du dépôt :
`pnpm --dir ../.. run package:build packages/core`, par exemple. Le script racine
utilise Node pour exécuter directement la CLI Xec épinglée, y compris dans un instantané de publication
isolé avec des dépendances fraîchement installées. Le pipeline Ops commun
valide la configuration du compilateur, émet vers un répertoire frère privé
de `dist`, empaquette optionnellement Kit avec Bun, et vérifie la sortie avant de remplacer
`dist`. Il préserve les chemins des source maps et exclut les fichiers de cache du compilateur de
l'artefact. `xec package clean` ne supprime que le `dist` généré par ce paquet.
Les deux opérations acquièrent le même verrou par paquet que la préparation de publication.

Les échecs de compilation laissent l'artefact précédent intact. Une installation échouée
le restaure lorsque le système de fichiers confirme cette récupération ; une récupération échouée conserve
l'ancien et le nouveau répertoires ainsi que le verrou de propriété pour inspection. Cette publication
à deux renommages n'est pas une transaction atomique face aux pannes du système de fichiers : un arrêt du processus entre
les renommages nécessite une réconciliation de ces chemins exacts. Les erreurs de nettoyage préservent
l'échec initial au lieu de le masquer.

Un succès dans le cache Turbo est un résultat de tâche réutilisable, pas une acceptation de publication. L'API
de publication vérifie séparément l'identité des sources, les octets de l'archive et les contrats des consommateurs
avant la publication. Les vérifications d'intégration natives nécessitent toujours leur environnement d'exécution réel
et des fixtures externes. Elles ne peuvent pas être remplacées par un résultat unitaire précédemment mis en cache.

### Configuration TypeScript {#typescript-configuration}

Les builds et les vérifications de types utilisent **TypeScript 7** via l'alias déclaré
`@typescript/native`. Son exécutable `tsc` est sélectionné par les scripts de paquets
et le lanceur de compilateur partagé. L'import `typescript` est lié séparément
à l'API du compilateur JavaScript TypeScript 6 pour les outils qui inspectent les AST source ;
il ne sélectionne pas le compilateur de build.

Le fichier `tsconfig.json` racine fournit une vérification stricte et la sémantique de modules NodeNext.
Les configurations de paquets déclarent leurs propres limites source/sortie. L'émission JavaScript
et la génération des déclarations font partie du build du paquet ; `typecheck`
utilise `--noEmit`. Les versions exactes installées proviennent du fichier de verrouillage figé.

Changer d'orchestrateur ne rend pas le compilateur plus rapide. Évaluez la vitesse
de build de bout en bout avec les mêmes sources, compilateur, machine et état du cache, y compris
les cas de build inchangé et de modification d'un seul paquet. Gardez le propriétaire du graphe/cache
explicite au lieu d'ajouter un second ordonnanceur de build dans une commande de projet.

## Architecture de déploiement {#deployment-architecture}

### Publication de paquets {#package-publishing}

Le dépôt enregistre `workspaceRelease` depuis `@xec-sh/cli/release`.
Sa politique spécifie la portée des paquets, le dépôt GitHub, le registre,
les vérifications CI et d'archive requises pour Core, SSH et les assistants Linux.

```mermaid
flowchart LR
    A["--prepare"] --> B["Checked archives, SHA-512 inventory and local tag"]
    B --> C["--push"]
    C --> D["main and tag on origin"]
    D --> E["Required push CI passes on that commit"]
    E --> F["--ship --managed-registry"]
    F --> G["Registry archives verified"]
    G --> H["GitHub release verified"]
```

Une nouvelle tentative utilise les octets scellés et la plage de notes d'origine. S'il ne reste
que la récupération GitHub, `--github-only` vérifie l'inventaire complet du registre
avant d'écrire la publication. Voir [Publications de paquets vérifiées](../ops/release.md)
pour les prérequis, l'authentification et la récupération.

### Canaux de distribution {#distribution-channels}

Le registre Omnitron sert les paquets npm publics, y compris le client
SSH. GitHub Releases enregistre l'étiquette vérifiée, les notes de version et l'inventaire
des paquets. La recette d'espace de travail ne publie aucun binaire autonome, image Docker
ou formule Homebrew.

## Architecture de la documentation {#future-architecture}

### Lumen et Prism {#planned-enhancements}

Le site web est construit avec les paquets publiés Lumen et Prism épinglés dans `website/package.json`. Lumen gère la compilation Markdown, la coloration syntaxique, la vérification des liens du corpus, l'indexation de recherche et l'hydratation React sélective. Prism fournit le thème partagé, les contrôles et les primitives d'interaction accessibles.

Xec exécute le build du site et vérifie le contrat public des routes et ancres. Les
exemples de la page d'accueil proviennent d'un inventaire source unique, partagé par le rendu serveur,
les onglets interactifs, les actions de copie et la vérification de compilation de la documentation. La commande
native `xec docs check` compile les exemples par rapport aux exports publics compilés de l'espace de travail ;
elle ne les exécute pas et ne substitue pas de bouchons d'API. Les tests navigateur vérifient
les pages générées. [Contribuer](https://github.com/xec-sh/xec/blob/main/CONTRIBUTING.md)
décrit les vérifications ciblées et la distinction entre le pilote publié
et les déclarations candidates de l'espace de travail.

Les dépendances de tâches, les pipelines et l'orchestration de workflows sont des capacités existantes de [Ops](../ops/index.md) ; le site web n'implémente pas un moteur de tâches distinct.

## Responsabilités architecturales {#summary}

Conservez chaque garantie auprès de son propriétaire. Core préserve la sémantique d'identité d'exécution,
de résultat, de flux et de cycle de vie. Ops compose ces capacités en opérations
avec une politique explicite d'échec et de récupération. La CLI expose ces opérations aux
humains et aux agents avec une validation native des arguments. La documentation et les tests doivent
exercer le même chemin public ; un succès signalé doit décrire un résultat
observé, et non une opération ignorée ou non implémentée.


## Voir aussi {#related-documentation}

- [Concepts fondamentaux](./core-concepts.md).
- [Moteur d'exécution](../core/execution-engine/overview.md).
- [Développement d'adaptateurs](../core/execution-engine/adapters/concept.md).
- [Performance et optimisation](../core/execution-engine/performance/optimization.md).
