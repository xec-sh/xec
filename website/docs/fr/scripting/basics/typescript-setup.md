---
title: "Configuration TypeScript"
description: "Configuration TypeScript, types publics et validation pour les scripts Xec"
slug: "/fr/docs/scripting/basics/typescript-setup"
locale: "fr"
canonicalId: "scripting/basics/typescript-setup"
canonicalSha256: "a52807b6e2a2a272"
---

# Configuration TypeScript pour les scripts Xec {#typescript-configuration-for-xec-scripts}

Xec charge directement les scripts TypeScript. La transpilation rend le script
exécutable ; `tsc --noEmit` valide séparément les types avant l'exécution.

## TypeScript sans configuration {#zero-configuration-typescript}

```bash
xec run script.js
xec run script.ts
```

Le chargeur de scripts prend en charge les extensions `.ts`, `.mts` et
JavaScript. Les scripts ne constituent pas un environnement de rendu JSX.

## Définitions de types intégrées {#built-in-type-definitions}

Utilisez les types publics du paquet au lieu de reproduire des interfaces
localement :

```typescript
import { $, type ProcessPromise, type ExecutionResult } from '@xec-sh/core';

const pending: ProcessPromise = $`node --version`;
const result: ExecutionResult = await pending;
console.log(result.stdout);
```

## Créer un projet TypeScript {#creating-a-typescript-project}

### Configuration de base {#basic-setup}

Déclarez les paquets importés directement dans le projet de script. Une CLI
installée globalement ne met pas ses déclarations TypeScript à la disposition
d'un projet tiers.

```bash
npm init -y
npm pkg set type=module
npm config set registry=https://registry.omnitron.dev/ --location=project
npm install --save-exact @xec-sh/core@0.13.10 @xec-sh/ops@0.13.10
npm install --save-exact --save-dev @xec-sh/cli@0.13.10 typescript @types/node
```

Utilisez une résolution compatible ESM dans `tsconfig.json` :

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "types": ["node"]
  },
  "include": ["scripts/**/*.ts", "xec-env.d.ts"],
  "exclude": ["node_modules", "dist"]
}
```

Créez `xec-env.d.ts` avec l'importation de la section suivante, puis validez
et exécutez :

```bash
npx tsc --noEmit
npx xec run scripts/inspect.ts
```

## Définitions de types pour le contexte global {#type-definitions-for-global-context}

```typescript
import '@xec-sh/cli/globals';
```

Cela charge les mêmes déclarations que celles vérifiées face à la vraie CLI
dans les tests de Xec :

- `$` : le moteur Core appelable local.
- `$target` : le moteur sélectionné pour `xec run`, `xec on` ou `xec in`.
- `$targetInfo` : les métadonnées `TargetInfo` du chargeur ; `name` et `type` sont requis.
- `args` et `argv` : les arguments du script et le contexte d'invocation.
- `use` et `x` : les utilitaires de chargement dynamique de modules.
- Les utilitaires Ops, dont `fs`, `path`, `glob`, `which`, `sleep`, `retry`,
  `within`, `parseArgs`, `log`, `prism` et `kit`.
- L'espace de noms de types `Xec` ainsi que ses types publics Core et de configuration.

`__filename` et `__dirname` sont injectés à l'exécution et déclarés par les
types de Node. `fetch` est fourni par l'environnement d'exécution. `$config`,
`chalk`, `_` et `dayjs` ne sont pas des globales Xec. Importez explicitement les
dépendances applicatives. Ne maintenez pas une seconde liste `declare global`
parallèlement aux déclarations du paquet.

```typescript
import '@xec-sh/cli/globals';
import type { TargetInfo } from '@xec-sh/loader';

const target: TargetInfo = $targetInfo;
console.log(target.type, target.name);
await $target`node --version`;
```

Ces déclarations décrivent les scripts exécutés par Xec. Importer un fichier de
déclaration n'injecte pas de globales lors d'une exécution `node` standard.

## Modèles de typage avancés {#advanced-type-patterns}

### Constructeurs de commandes personnalisés {#custom-command-builders}

Utilisez le moteur configuré existant plutôt que d'introduire une autre classe
de constructeur de commandes. Chaque appel de configuration renvoie un contexte
d'exécution :

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

const build: CallableExecutionEngine = $.cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30_000);
await build`npm run build`;
```

### Gardes de type de résultat {#result-type-guards}

Le résultat réel porte déjà son statut. `ok` exige à la fois un code de sortie
nul et l'absence de signal de terminaison :

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

function report(result: ExecutionResult): void {
  if (result.ok) console.log(result.stdout);
  else console.error(result.exitCode, result.signal, result.cause, result.stderr);
}
report(await $`npm test`.nothrow());
```

### Enveloppes génériques de commande {#generic-command-wrappers}

L'utilitaire partagé `retry` accepte une fabrique et conserve son type de
résultat inféré. Un second `await` sur une `ProcessPromise` existante ne répète
pas l'exécution.

```typescript
import { $ } from '@xec-sh/core';
import { retry } from '@xec-sh/ops';

const result = await retry(
  () => $`curl --fail https://api.example.com/health`,
  { maxAttempts: 3, initialDelay: 1000 },
);
console.log(result.stdout);
```

Ne réessayez que les opérations dont les effets répétés sont acceptables. Une
complétion inconnue d'une mutation distante exige une réconciliation, pas une
relance automatique.

## Importations de modules et paquets NPM {#module-imports-and-npm-packages}

### Importations dynamiques typées {#dynamic-imports-with-types}

Une importation dynamique normale conserve les types exportés du paquet :

```typescript
const { join } = await import('node:path');
const output = join(process.cwd(), 'dist');
console.log(output);
```

`use()` peut résoudre des modules locaux ou distants à l'exécution. Il ne peut
pas fabriquer de déclarations de compilation pour un paquet distant non déclaré.
Installez et épinglez le paquet lorsque le script a besoin d'une vérification
statique des types ; évitez d'inventer des interfaces ambiantes qui se contentent
de supposer l'API distante.

Dans les sources publiées en 0.13.0, un import nu manquant échoue localement.
Le chargeur ne divulgue pas un nom de paquet interne à un CDN et ne va pas
chercher un paquet public portant ce nom. La résolution distante exige une URL
explicite ou un préfixe distant tel que `npm:`. Ces modules sont choisis par
l'application et ne font pas partie des dépendances d'exécution propres à Xec.

### Intégrité des modules distants {#remote-module-integrity}

Les modules récupérés s'exécutent avec les privilèges du processus. Le chargeur
vérifie les octets distants avant exécution et enregistre leurs empreintes dans
son fichier de verrouillage de modules. Ce contrôle d'intégrité n'isole pas le
comportement du module dans un bac à sable.

| Mode | Comportement |
| --- | --- |
| `lockfile` | Enregistre une empreinte lors du premier téléchargement et exige que les octets suivants correspondent. |
| `strict` | Exige une URL et une empreinte préalablement enregistrées. |
| `off` | Désactive uniquement la vérification d'empreinte ; la politique de protocole et d'hôte continue de s'appliquer. Inadapté aux entrées de build ou de déploiement de confiance. |

```typescript
import { ModuleLoader } from '@xec-sh/loader';

const options: ConstructorParameters<typeof ModuleLoader>[0] = {
  cacheDir: '.xec/module-cache',
  integrity: {
    mode: 'strict',
    allowedHosts: ['esm.sh'],
    lockfilePath: './module-lock.json',
  },
};
const loader = new ModuleLoader(options);
```

Conservez `module-lock.json` et son répertoire frère `module-lock.json.pins/`
avec les entrées de livraison examinées. Dans la version 0.13.0 publiée, le
fichier JSON est un descripteur de magasin v2 ; chaque fichier du répertoire
épingle une URL canonique vers des octets UTF-8 exacts, y compris un BOM initial.
Des rédacteurs concurrents peuvent ajouter des épinglages distincts, mais ne
peuvent pas remplacer une empreinte existante. L'identité de l'URL inclut la
chaîne de requête ; les URL de diagnostic stockées omettent les identifiants
et les valeurs de requête.

Après une divergence, examinez la source en amont visée avant de modifier les
entrées de confiance. Supprimer un épinglage pour faire taire l'erreur
accepterait du nouveau code lors de la prochaine utilisation. Les anciens
verrous de code source transformé et les instantanés v2 mutables sont rejetés
tels quels ; examinez leurs sources avant de créer explicitement un magasin
immuable.

La récupération HTTP dispose d'un seul délai global couvrant les tentatives,
les redirections et les corps de réponse. Chaque saut doit satisfaire à la
politique d'hôte ; les en-têtes personnalisés restent sur leur origine initiale
et contournent le cache de réponses partagé. Chaque source est limitée à 8 Mio,
y compris pour les réponses sans longueur de contenu. La préparation native de
graphe utilise par défaut 30 secondes, 128 URL, 32 Mio de source au total et
quatre récupérations simultanées. Configurez les options `graph` du chargeur
pour définir d'autres limites.

### Graphes de modules natifs {#native-module-graphs}

Le chargeur publié en 0.13.0 prépare chaque dépendance distante littérale avant
d'évaluer le point d'entrée. L'ESM natif préserve les cycles, les liaisons
dynamiques (live bindings), les exports par défaut et le `await` de premier
niveau. Une dépendance défectueuse échoue avant tout effet de bord de module.
Le JavaScript simple n'est ni empaqueté ni réécrit ; TypeScript/JSX utilise le
transformateur partagé.

Les graphes distants exigent des dépendances ESM HTTP(S) ou des modules
intégrés explicites `node:`. Les paquets nus, CommonJS, les attributs
d'importation et les ressources statiques sont rejetés. Les préfixes de
fournisseur sélectionnent des URL ; ils ne convertissent pas n'importe quel
paquet en ESM pris en charge. Utilisez un point de terminaison ESM vérifié. La
résolution des métadonnées et des export-maps de paquets JSR n'est pas
implémentée.

Utilisez `ModuleLoader.prepare(specifier, { signal })` pour vérifier une cible
distante sans l'évaluer. Pour une importation dynamique calculée, préparez les
cibles possibles avant d'invoquer la fonction exportée. Une cible non préparée
échoue avec `MODULE_NOT_PREPARED` sans requête réseau. L'enrobage des erreurs à
l'exécution peut conserver le message sans le code personnalisé.

`ModuleGraph` gère également les graphes de commandes locaux. Il nécessite le
mécanisme natif synchrone `module.registerHooks` (Node 22.15 ou ultérieur avec
cette capacité). Les tests natifs couvrent Node 22/24 et Deno 2.9.8. Node 20 et
Bun rejettent la création de graphe avant toute récupération ; les API de script
existantes conservent leur prise en charge d'exécution déclarée.

Gardez le chargeur ou le graphe actif jusqu'à ce que ses rappels exportés se
terminent, puis appelez `dispose()`. La libération refuse toute préparation ou
évaluation en cours. Un `AbortSignal` annule la préparation et draine les
requêtes ; il ne peut pas interrompre du JavaScript ou un `await` de premier
niveau déjà en cours d'exécution. Utilisez l'isolation par processus lorsque
l'exécution elle-même nécessite une échéance stricte.

Des importations répétées sur un même propriétaire partagent le même espace de
noms et les mêmes effets de bord. `clearCache()` vide les réponses HTTP tout en
préservant les épinglages, les fichiers appelants et les identités de modules
actives ; elle refuse les opérations de module en cours. `cache: false`
désactive la rétention des réponses tout en préservant cette identité native.
La libération ne décharge pas le registre ESM du moteur d'exécution ; utilisez un
processus neuf pour des rechargements illimités.

Le `ModuleExecutor` distinct utilise ESM par défaut et exige une sélection
explicite CommonJS/UMD. Les erreurs d'exécution ne sont jamais réessayées dans
un autre format. L'évaluation en ligne nécessite un répertoire de travail
accessible en écriture afin que les importations conservent leur sens relatif
au projet.

### Types de paquets NPM {#npm-package-types}

Utilisez le `fetch` de la plateforme et validez les données externes à
l'exécution. Une assertion de type seule ne valide pas du JSON :

```typescript
interface ApiResponse { id: number; name: string }

function isApiResponse(value: unknown): value is ApiResponse {
  if (typeof value !== 'object' || value === null) return false;
  return 'id' in value && typeof value.id === 'number'
    && 'name' in value && typeof value.name === 'string';
}

async function fetchData(): Promise<ApiResponse> {
  const response = await fetch('https://api.example.com/data');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const value: unknown = await response.json();
  if (!isApiResponse(value)) throw new Error('Invalid API response');
  return value;
}
```

## Types de configuration {#configuration-types}

### Accès typé à la configuration {#typed-configuration-access}

Chargez explicitement l'API publique de configuration et utilisez son véritable
type de configuration :

```typescript
import { config, type Configuration } from '@xec-sh/ops';

await config.load();
const targets = config.get<Configuration['targets']>('targets');
const production = targets?.hosts?.production;
if (production) console.log(production.host);
```

Les cibles nommées sont regroupées sous `hosts`, `containers` et `pods`. Elles
ne forment pas une table plate, et `$targetInfo.config` ne représente que la
configuration de la cible sélectionnée.

## Gestion des erreurs avec les types {#error-handling-with-types}

### Types d'erreurs personnalisés {#custom-error-types}

Préservez la cause d'origine lors de l'ajout de contexte applicatif :

```typescript
import { $, CommandError } from '@xec-sh/core';

class DeploymentError extends Error {
  constructor(readonly stage: string, cause: unknown) {
    super(`Deployment failed during ${stage}`, { cause });
    this.name = 'DeploymentError';
  }
}

async function build(): Promise<void> {
  try { await $`npm run build`; }
  catch (error) { throw new DeploymentError('build', error); }
}

try { await build(); }
catch (error) {
  if (error instanceof DeploymentError && error.cause instanceof CommandError) {
    console.error(error.stage, error.cause.exitCode);
  }
  throw error;
}
```

## Intégration IDE {#ide-integration}

### Configuration de VS Code {#vs-code-setup}

Utilisez la version de TypeScript installée dans le projet et le même
`tsconfig.json` que la CI. Pour le paquet TypeScript standard, le SDK de
l'espace de travail est `node_modules/typescript/lib`. Si vous utilisez un alias
de compilateur ou le compilateur natif, configurez le SDK pris en charge par
votre éditeur plutôt que de supposer que ce chemin existe.

Une installation locale de la CLI peut être déboguée sans passer par une
enveloppe shell intermédiaire :

```json
{
  "version": "0.2.0",
  "configurations": [{
    "type": "node",
    "request": "launch",
    "name": "Debug Xec Script",
    "program": "${workspaceFolder}/node_modules/@xec-sh/cli/bin/xec",
    "args": ["run", "${file}"],
    "skipFiles": ["<node_internals>/**"],
    "console": "integratedTerminal"
  }]
}
```

## Tester les scripts TypeScript {#testing-typescript-scripts}

### Tests unitaires {#unit-testing-with-jest}

Les mêmes fonctions applicatives peuvent être testées dans le lanceur de votre
choix. Les utilitaires de fixtures publiés par Xec requièrent **Vitest**, les
exemples présentés ici utilisent donc ce lanceur :

```typescript
import { expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

it('rejects unsafe fixture names', () => {
  expect(() => validateShellName('fixture; exit 0', 'container')).toThrow();
});
```

### Tests d'intégration {#integration-testing}

Testez la véritable API d'exécution sans fabriquer de `ProcessPromise` factice :

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('reports a real child exit code', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
  expect(result.ok).toBe(false);
});
```

Consultez [Tests de commandes](../../commands/custom/command-testing.md) pour les
tests aux limites de la CLI et les tests SSH isolés. Gardez visibles les
raisons d'omission des tests d'intégration.

## Bonnes pratiques {#best-practices}

1. Validez les types avant d'exécuter des scripts produisant des effets de bord.
2. Importez les types publics au lieu de maintenir des copies ou de larges déclarations `any`.
3. Validez les entrées utilisateur et le JSON externe avant d'en restreindre les types.
4. Attendez la fin des opérations et le nettoyage des ressources ; préservez l'annulation et les causes d'erreur.
5. Conservez la logique de déploiement, de publication et de nouvelle tentative dans les API partagées existantes.

## Exemple TypeScript complet {#complete-typescript-example}

Utilisez `pnpm exec xec release VERSION --prepare --dry-run` avec la
[commande de publication d'espace de travail](../../ops/release.md#use-the-library-in-another-workspace)
pour inspecter une publication. Une extension TypeScript utile consiste en une
vérification propre au projet sur l'archive réelle. Supposons que le paquet du
catalogue doive livrer un schéma bien qu'il soit absent de `exports`.

Enregistrez ceci sous `.xec/lib/verify-catalog.ts`. Cet exemple utilise la
liste validée des fichiers relatifs au paquet disponible dans Xec 0.13.10.
Épinglez `@xec-sh/ops` aux côtés de la CLI comme dépendance de développement
exacte de l'espace de travail.

```typescript
import type { PrepareReleaseOptions } from '@xec-sh/ops/release';

export const verifyCatalog: NonNullable<PrepareReleaseOptions['verifyArtifact']> =
  async ({ artifact, files }) => {
    if (artifact.name === '@example/catalog' && !files.has('schema.json')) {
      throw new Error('Missing schema.json in ' + artifact.name);
    }
  };
```

Importez `verifyCatalog` depuis `../lib/verify-catalog.ts` dans la commande et
définissez `verifyArtifact: verifyCatalog` dans `workspaceRelease`. Xec a déjà
vérifié le manifeste et listé le contenu de l'archive. Les chemins omettent le
préfixe `package/`.

Testez en excluant `schema.json` de la liste `files` du paquet dans un espace
de travail jetable. La préparation doit rejeter l'archive même si le fichier
source existe.
