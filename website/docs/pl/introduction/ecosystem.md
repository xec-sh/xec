---
sidebar_position: 5
sidebar_label: "Ekosystem"
title: "Ekosystem Xec"
description: "Przegląd ekosystemu Xec — pakiety, architektura i integracje"
slug: "/pl/docs/introduction/ecosystem"
locale: "pl"
canonicalId: "introduction/ecosystem"
canonicalSha256: "cea0581970973e74"
---

# Ekosystem Xec {#the-xec-ecosystem}

Xec rozdziela wykonywanie poleceń, połączenia SSH, operacje, ładowanie skryptów, interfejs terminalowy oraz infrastrukturę testową na pakiety z jawnymi właścicielami. CLI składa te możliwości na potrzeby automatyzacji projektów. Poniższe przykłady wykorzystują wersję Xec 0.13.10. Pakiet SSH zadebiutował w wersji 0.13.0.

## Architektura {#architecture}

Pakiety tworzą warstwy: cienkie CLI na szczycie biblioteki operacji, która opiera się na silniku wykonania oraz pozostałych pakietach podstawowych. Strzałki wskazują od każdego pakietu do tego, od czego zależy; `@xec-sh/testing` stoi osobno — jest używany wyłącznie przez zestawy testowe.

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

## Pakiety {#packages}

Przed użyciem poniższych przykładów skonfiguruj [rejestr projektu dla pnpm 12](./installation.md#project-installation). Ten sam adres URL serwuje pakiety Xec oraz zależności publiczne.

### @xec-sh/core {#xec-shcore}
Silnik wykonywania poleceń powłoki. Używaj go do uruchamiania poleceń lokalnie, przez SSH, w kontenerach Docker lub w podach Kubernetes.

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

Własny klient SSH: zaufanie hostów, kryptografia, dzierżawy połączeń, kanały, SFTP i przekierowywanie portów. Core deleguje tę mechanikę właśnie do niego. Aplikacje takie jak terminale i menedżery plików mogą używać go niezależnie od wykonywania poleceń. Zobacz [przewodnik po bibliotece SSH](../ssh/overview.md) oraz [porównanie z ssh2](../ssh/comparison.md), aby poznać API SSH.

### @xec-sh/linux-fs {#xec-shlinux-fs}

```bash
pnpm add --save-exact @xec-sh/linux-fs@0.13.10
```

Ten opcjonalny pakiet publikuje zsynchronizowany zwykły plik w systemie Linux x64 oraz arm64. `renameNoReplace` przyjmuje otwarty uchwyt katalogu i dwie nazwy w tym katalogu. Istniejący cel zwraca `EEXIST`. Nieudana synchronizacja katalogu informuje, że publikacja już nastąpiła. Wywołujący mogą użyć tego rozróżnienia do uzgodnienia rekordu po przerwaniu pracy.

`describeLinuxTree` rejestruje zaufane drzewo źródłowe przed dostarczeniem. `linuxTreeVerifierPath` wskazuje niezależny statyczny weryfikator dla architektury x64 lub arm64. Odbierający administrator może zweryfikować kompletne przygotowane drzewo Linux przed uruchomieniem instalatora. Weryfikator sprawdza własność, uprawnienia, zawartość oraz wewnętrzne dowiązania symboliczne. Przechowuj weryfikator poza transferem i uwierzytelniaj go osobno.

### @xec-sh/ops {#xec-shops}
Biblioteka operacji DevOps. Używaj jej samodzielnie w dowolnym projekcie — bez wymogu posiadania CLI.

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
Komponenty TUI do budowania interfejsów CLI — monity, spinnery, tabele, kolory.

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
Ładowanie skryptów, rozwiązywanie modułów, REPL, transformacja TypeScript.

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
Narzędzia pomocnicze Vitest dla środowisk testowych Docker/SSH/Kubernetes. Vitest 5.1 jest wymaganą zależnością rówieśniczą (peer); uruchom poniższy kod w pliku `*.test.ts` za pomocą `pnpm exec vitest run`.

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
Narzędzie wiersza poleceń `xec` — cienka nakładka na `@xec-sh/ops`.

```bash
pnpm add --save-dev --save-exact @xec-sh/cli@0.13.10
pnpm exec xec run deploy.ts
pnpm exec xec on server-1 "docker-compose up -d"
pnpm exec xec in my-container "npm test"
```

## Kiedy używać którego pakietu {#when-to-use-which-package}

| Przypadek użycia | Pakiet |
|----------|---------|
| Kanały SSH, transfer plików i własność połączeń | `@xec-sh/ssh` |
| Skryptowanie powłoki w TypeScript | `@xec-sh/core` |
| Biblioteka automatyzacji DevOps | `@xec-sh/ops` |
| Budowanie narzędzi CLI | `@xec-sh/kit` |
| Ładowanie skryptów i modułów | `@xec-sh/loader` |
| Infrastruktura testowa | `@xec-sh/testing` |
| Gotowe do użycia CLI | `@xec-sh/cli` |

## Kluczowe zasady projektowe {#key-design-principles}

1. **Najpierw biblioteka** — Cała funkcjonalność znajduje się w bibliotekach (`core`, `ops`), CLI jest tylko cienką nakładką
2. **Brak uzależnienia od dostawcy** — Każdy pakiet można stosować niezależnie
3. **Bezpieczeństwo typów** — Pełny TypeScript w trybie ścisłym, bez `any` w publicznych API
4. **Międzyśrodowiskowość** — Działa na Node.js, Bun i Deno
5. **Komponowalność** — Łącz i dobieraj pakiety według potrzeb
6. **Gotowość produkcyjna** — Pulowanie połączeń, polityki ponawiania prób, kontrole kondycji, zarządzanie sekretami
