---
sidebar_position: 5
sidebar_label: "Ecosistema"
title: "L'ecosistema Xec"
description: "Panoramica dell'ecosistema Xec — pacchetti, architettura e integrazioni"
slug: "/it/docs/introduction/ecosystem"
locale: "it"
canonicalId: "introduction/ecosystem"
canonicalSha256: "cea0581970973e74"
---

# L'ecosistema Xec {#the-xec-ecosystem}

Xec separa l'esecuzione dei comandi, le connessioni SSH, le operazioni, il
caricamento degli script, la UI da terminale e l'infrastruttura di test in
pacchetti con responsabili espliciti. La CLI compone tali funzionalità per
l'automazione dei progetti. Questi esempi usano Xec 0.13.10. Il pacchetto SSH è
stato distribuito per la prima volta nella 0.13.0.

## Architettura {#architecture}

I pacchetti formano dei livelli: una CLI leggera sopra la libreria delle operazioni, che poggia sul motore di esecuzione e sugli altri pacchetti fondamentali. Le frecce puntano da ciascun pacchetto a ciò da cui dipende; `@xec-sh/testing` è autonomo — viene usato esclusivamente dalle suite di test.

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

## Pacchetti {#packages}

Configura il [registro di progetto per pnpm 12](./installation.md#project-installation)
prima di usare questi esempi. Lo stesso URL serve Xec e le dipendenze pubbliche.

### @xec-sh/core {#xec-shcore}
Il motore di esecuzione shell. Usalo per eseguire comandi localmente, tramite SSH, nei container Docker o nei pod Kubernetes.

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

Il client SSH proprietario: trust degli host, crittografia, lease delle
connessioni, canali, SFTP e forwarding. Core delega questi meccanismi a esso.
Applicazioni come terminali e file manager possono usarlo indipendentemente
dall'esecuzione dei comandi. Consulta [la guida alla libreria SSH](../ssh/overview.md) e
[il confronto con ssh2](../ssh/comparison.md) per l'API SSH.

### @xec-sh/linux-fs {#xec-shlinux-fs}

```bash
pnpm add --save-exact @xec-sh/linux-fs@0.13.10
```

Questo pacchetto opzionale pubblica un file regolare sincronizzato su Linux x64 e arm64. `renameNoReplace` accetta un handle di directory aperto e due nomi in quella directory. Una destinazione già esistente restituisce `EEXIST`. Un sync di directory fallito segnala che la pubblicazione è già avvenuta. I chiamanti possono sfruttare questa distinzione per riconciliare un record dopo un'interruzione.

`describeLinuxTree` registra un albero sorgente attendibile prima della consegna. `linuxTreeVerifierPath` individua il verificatore statico indipendente per x64 o arm64. Un amministratore ricevente può verificare un intero albero Linux preparato in staging prima di eseguire un installer. Il verificatore controlla proprietà, permessi, contenuto e collegamenti simbolici interni. Mantieni il verificatore al di fuori del trasferimento e autenticalo separatamente.

### @xec-sh/ops {#xec-shops}
La libreria per operazioni DevOps. Usala in autonomia in qualsiasi progetto — senza bisogno della CLI.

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
Componenti TUI per costruire interfacce CLI — prompt, spinner, tabelle, colori.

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
Caricamento di script, risoluzione di moduli, REPL, trasformazione TypeScript.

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
Helper Vitest per ambienti di test Docker/SSH/Kubernetes. Vitest 5.1 è una
dipendenza peer richiesta; esegui quanto segue in un file `*.test.ts` con `pnpm exec vitest run`.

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
Lo strumento a riga di comando `xec` — un wrapper leggero sopra `@xec-sh/ops`.

```bash
pnpm add --save-dev --save-exact @xec-sh/cli@0.13.10
pnpm exec xec run deploy.ts
pnpm exec xec on server-1 "docker-compose up -d"
pnpm exec xec in my-container "npm test"
```

## Quando usare quale pacchetto {#when-to-use-which-package}

| Caso d'uso | Pacchetto |
|----------|---------|
| Canali SSH, trasferimento file e titolarità delle connessioni | `@xec-sh/ssh` |
| Scripting shell in TypeScript | `@xec-sh/core` |
| Libreria di automazione DevOps | `@xec-sh/ops` |
| Creazione di strumenti CLI | `@xec-sh/kit` |
| Caricamento di script e moduli | `@xec-sh/loader` |
| Infrastruttura di test | `@xec-sh/testing` |
| CLI pronta all'uso | `@xec-sh/cli` |

## Principi chiave di progettazione {#key-design-principles}

1. **Library-first** — Tutte le funzionalità risiedono nelle librerie (`core`, `ops`), la CLI è solo un wrapper leggero
2. **Zero vendor lock-in** — Usa qualsiasi pacchetto in modo indipendente
3. **Type-safe** — TypeScript completo in modalità strict, nessun `any` nelle API pubbliche
4. **Cross-runtime** — Funziona su Node.js, Bun, Deno
5. **Componibile** — Combina i pacchetti in base alle esigenze
6. **Pronto per la produzione** — Connection pooling, policy di retry, controlli di integrità, gestione dei segreti
