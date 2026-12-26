---
sidebar_position: 5
sidebar_label: "Écosystème"
title: "L'écosystème Xec"
description: "Vue d'ensemble de l'écosystème Xec : paquets, architecture et intégrations"
slug: "/fr/docs/introduction/ecosystem"
locale: "fr"
canonicalId: "introduction/ecosystem"
canonicalSha256: "cea0581970973e74"
---

# L'écosystème Xec {#the-xec-ecosystem}

Xec sépare l'exécution de commandes, les connexions SSH, les opérations, le chargement de scripts,
l'interface terminal et l'infrastructure de test en paquets dotés de propriétaires explicites. La
CLI compose ces capacités pour l'automatisation de projet. Ces exemples utilisent
Xec 0.13.10. Le paquet SSH a été publié pour la première fois en 0.13.0.

## Architecture {#architecture}

Les paquets forment des couches : une CLI légère au-dessus de la bibliothèque d'opérations, qui s'appuie sur le moteur d'exécution et les autres paquets de base. Les flèches partent de chaque paquet vers ceux dont il dépend ; `@xec-sh/testing` reste isolé — il est utilisé uniquement par les suites de tests.

```mermaid
flowchart TD
    subgraph FOUNDATION["Foundation packages"]
        CORE["@xec-sh/core<br/>Shell execution engine"]
        LOADER["@xec-sh/loader<br/>Script loading, modules"]
        KIT["@xec-sh/kit<br/>TUI/CLI components"]
        TESTING["@xec-sh/testing<br/>Test utilities"]
    end
    CLI["@xec-sh/cli<br/>Thin CLI wrapper"] --> OPS["@xec-sh/ops<br/>DevOps operations library"]
    CORE --> SSH["@xec-sh/ssh<br/>Connections and channels"]
    OPS --> CORE
    OPS --> LOADER
    OPS --> KIT
    LOADER --> KIT
```

## Paquets {#packages}

Configurez le [registre du projet pour pnpm 12](./installation.md#project-installation)
avant d'utiliser ces exemples. La même URL sert Xec et les dépendances publiques.

### @xec-sh/core {#xec-shcore}
Le moteur d'exécution shell. Utilisez-le pour exécuter des commandes localement, via SSH, dans des conteneurs Docker ou sur des pods Kubernetes.

```bash
pnpm add --save-exact @xec-sh/core@0.13.10
```

```typescript
import { $, configure } from '@xec-sh/core';

// Local execution
const result = await $`echo "Hello, world!"`;

// SSH
const $ssh = $.ssh({ host: 'server.example.com', username: 'deploy' });
await $ssh`docker-compose up -d`;

// Docker
const $docker = $.docker({ container: 'my-app' });
await $docker`npm run build`;

// Kubernetes
const $k8s = $.k8s({ pod: 'api-server', namespace: 'production' });
await $k8s`cat /var/log/app.log`;

// Utilities
import { echo, sleep, glob, kill, parseDuration } from '@xec-sh/core';
await sleep('5s');
echo`Build complete!`;
const files = await glob('src/**/*.ts');
```

### @xec-sh/ssh {#xec-shssh}

```bash
pnpm add --save-exact @xec-sh/ssh@0.13.10
```

Le client SSH propriétaire : confiance des hôtes, cryptographie, baux de connexion, canaux,
SFTP et redirections. Core lui délègue ces mécanismes. Des applications telles que
des terminaux et des gestionnaires de fichiers peuvent l'utiliser indépendamment de l'exécution de commandes.
Consultez [le guide de la bibliothèque SSH](../ssh/overview.md) et la
[comparaison avec ssh2](../ssh/comparison.md) pour l'API SSH.

### @xec-sh/linux-fs {#xec-shlinux-fs}

```bash
pnpm add --save-exact @xec-sh/linux-fs@0.13.10
```

Ce paquet facultatif publie un fichier régulier synchronisé sur Linux x64 et arm64. `renameNoReplace` prend un descripteur de répertoire ouvert et deux noms dans ce répertoire. Une destination existante renvoie `EEXIST`. Une synchronisation de répertoire échouée signale que la publication a déjà eu lieu. Les appelants peuvent utiliser cette distinction pour réconcilier un enregistrement après une interruption.

`describeLinuxTree` enregistre une arborescence source fiable avant sa livraison. `linuxTreeVerifierPath` localise le vérificateur statique indépendant pour x64 ou arm64. Un administrateur destinataire peut vérifier une arborescence Linux complète préparée avant d'exécuter un installeur. Le vérificateur contrôle la propriété, les permissions, le contenu et les liens symboliques internes. Conservez le vérificateur hors du transfert et authentifiez-le séparément.

### @xec-sh/ops {#xec-shops}
La bibliothèque d'opérations DevOps. Utilisez-la de manière autonome dans n'importe quel projet — aucune CLI requise.

```bash
pnpm add --save-exact @xec-sh/ops@0.13.10
```

```typescript
import { Deployer, HealthChecker, Pipeline, Workflow, Discovery } from '@xec-sh/ops';

// Deploy with health checks
const deployer = Deployer.create({
  name: 'api',
  targets: ['web-1', 'web-2'],
  strategy: 'rolling',
  hooks: {
    deploy: async (ctx) => { await ctx.exec`docker pull myapp:${ctx.version}`; },
    verify: async (ctx) => ctx.healthCheck(),
  },
});
await deployer.deploy('v1.2.3');

// CI/CD Pipeline
const result = await Pipeline.create('ci')
  .step('test', { run: 'pnpm test', matrix: { node: ['22', '24'] } })
  .step('build', { run: 'pnpm build', dependsOn: ['test'] })
  .step('deploy', { run: 'pnpm deploy', dependsOn: ['build'], condition: ctx => ctx.branch === 'main' })
  .run({ branch: 'main' });

// Health checks
const report = await HealthChecker.create()
  .http('https://api.example.com/health')
  .tcp('db.example.com', 5432)
  .command('docker ps', { contains: 'my-service' })
  .run();

// Infrastructure discovery
const targets = await Discovery.create()
  .docker({ label: 'env=prod' })
  .kubernetes({ namespace: 'production' })
  .scan();

// Configuration management
import { ConfigurationManager } from '@xec-sh/ops';
const config = new ConfigurationManager({
  projectRoot: '/my/project',
  configDirName: '.myapp',       // Custom config dir
  envPrefix: 'MYAPP_',           // Custom env prefix
});
```

### @xec-sh/kit {#xec-shkit}
Composants TUI pour construire des interfaces CLI — invites, indicateurs de chargement, tableaux, couleurs.

```bash
pnpm add --save-exact @xec-sh/kit@0.13.10
```

```typescript
import { text, select, confirm, spinner, prism, table, date } from '@xec-sh/kit';

const name = await text({ message: 'Project name?' });
const framework = await select({
  message: 'Framework?',
  options: [
    { value: 'next', label: 'Next.js' },
    { value: 'nuxt', label: 'Nuxt' },
  ],
});
const s = spinner();
s.start('Installing...');
// ...
s.stop('Done!');
```

### @xec-sh/loader {#xec-shloader}
Chargement de scripts, résolution de modules, REPL, transformation TypeScript.

```bash
pnpm add --save-exact @xec-sh/loader@0.13.10
```

```typescript
import { ScriptExecutor, ModuleLoader, startREPL, FileWatcher, PluginManager } from '@xec-sh/loader';

// Execute TypeScript scripts
const executor = new ScriptExecutor();
await executor.executeScript('./deploy.ts');

// Watch mode
const watcher = new FileWatcher('./src', { extensions: ['.ts'] });
watcher.on('change', (event) => console.log(`Changed: ${event.relativePath}`));
watcher.start();

// Plugin system
const plugins = new PluginManager();
plugins.register({
  name: 'alias',
  resolveSpecifier: (spec) => spec.startsWith('@/') ? spec.replace('@/', './src/') : undefined,
});
```

### @xec-sh/testing {#xec-shtesting}
Assistants Vitest pour les environnements de test Docker/SSH/Kubernetes. Vitest 5.1 est une
dépendance paire requise ; exécutez ce qui suit dans un fichier `*.test.ts` avec `pnpm exec vitest run`.

```bash
pnpm add --save-exact -D @xec-sh/testing@0.13.10 vitest@^5.1.0
```

```typescript
import { it } from 'vitest';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH Tests', () => {
  it('should execute on remote', async () => {
    const config = getSSHConfig('ubuntu-apt');
    // ...
  });
});
```

### @xec-sh/cli {#xec-shcli}
L'outil en ligne de commande xec — une enveloppe légère au-dessus de `@xec-sh/ops`.

```bash
pnpm add --save-dev --save-exact @xec-sh/cli@0.13.10
pnpm exec xec run deploy.ts
pnpm exec xec on server-1 "docker-compose up -d"
pnpm exec xec in my-container "npm test"
```

## Quand utiliser quel paquet {#when-to-use-which-package}

| Cas d'utilisation | Paquet |
|----------|---------|
| Canaux SSH, transfert de fichiers et propriété des connexions | `@xec-sh/ssh` |
| Scripting shell en TypeScript | `@xec-sh/core` |
| Bibliothèque d'automatisation DevOps | `@xec-sh/ops` |
| Création d'outils CLI | `@xec-sh/kit` |
| Chargement de scripts et de modules | `@xec-sh/loader` |
| Infrastructure de test | `@xec-sh/testing` |
| CLI prête à l'emploi | `@xec-sh/cli` |

## Principes de conception clés {#key-design-principles}

1. **Priorité aux bibliothèques** — Toutes les fonctionnalités résident dans les bibliothèques (`core`, `ops`), la CLI n'est qu'une enveloppe légère
2. **Aucun verrouillage fournisseur** — Utilisez n'importe quel paquet indépendamment
3. **Sûreté de typage** — TypeScript complet en mode strict, aucun `any` dans les API publiques
4. **Multi-runtime** — Fonctionne sur Node.js, Bun, Deno
5. **Composable** — Combinez les paquets selon vos besoins
6. **Prêt pour la production** — Pool de connexions, politiques de réessai, contrôles de santé, gestion des secrets
