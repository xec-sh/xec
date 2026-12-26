---
sidebar_position: 5
sidebar_label: "Ecossistema"
title: "O Ecossistema Xec"
description: "Visão geral do ecossistema Xec — pacotes, arquitetura e integrações"
slug: "/pt-br/docs/introduction/ecosystem"
locale: "pt-br"
canonicalId: "introduction/ecosystem"
canonicalSha256: "cea0581970973e74"
---

# O Ecossistema Xec {#the-xec-ecosystem}

O Xec separa execução de comandos, conexões SSH, operações, carregamento de
scripts, interface de terminal e infraestrutura de testes em pacotes com
responsáveis explícitos. A CLI compõe essas capacidades para automação de
projetos. Estes exemplos usam o Xec 0.13.10. O pacote SSH foi lançado pela
primeira vez na versão 0.13.0.

## Arquitetura {#architecture}

Os pacotes formam camadas: uma CLI enxuta sobre a biblioteca de operações, que se apoia no motor de execução e nos demais pacotes fundamentais. As setas apontam de cada pacote para aquilo de que ele depende; `@xec-sh/testing` fica isolado — é usado apenas por suítes de testes.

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

## Pacotes {#packages}

Configure o [registro de projeto para o pnpm 12](./installation.md#project-installation)
antes de usar estes exemplos. A mesma URL serve o Xec e as dependências públicas.

### @xec-sh/core {#xec-shcore}
O motor de execução shell. Use-o para executar comandos localmente, via SSH, em contêineres Docker ou em pods Kubernetes.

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

O cliente SSH próprio: confiança de host, criptografia, concessões de conexão,
canais, SFTP e encaminhamento. O Core delega essa mecânica a ele. Aplicações
como terminais e gerenciadores de arquivos podem usá-lo de forma independente da
execução de comandos. Consulte [o guia da biblioteca SSH](../ssh/overview.md) e a
[comparação com o ssh2](../ssh/comparison.md) para ver a API SSH.

### @xec-sh/linux-fs {#xec-shlinux-fs}

```bash
pnpm add --save-exact @xec-sh/linux-fs@0.13.10
```

Este pacote opcional publica um arquivo regular sincronizado em Linux x64 e arm64. `renameNoReplace` recebe um identificador de diretório aberto e dois nomes nesse diretório. Um destino já existente retorna `EEXIST`. Uma falha na sincronização do diretório informa que a publicação já ocorreu. Chamadores podem usar essa distinção para reconciliar um registro após uma interrupção.

`describeLinuxTree` registra uma árvore de origem confiável antes da entrega. `linuxTreeVerifierPath` localiza o verificador estático independente para x64 ou arm64. Um administrador receptor pode verificar uma árvore Linux completa preparada antes de executar um instalador. O verificador confere propriedade, permissões, conteúdo e links simbólicos internos. Mantenha o verificador fora da transferência e autentique-o separadamente.

### @xec-sh/ops {#xec-shops}
A biblioteca de operações DevOps. Use-a de forma autônoma em qualquer projeto — sem necessidade de CLI.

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
Componentes TUI para construir interfaces de CLI — prompts, spinners, tabelas, cores.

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
Carregamento de scripts, resolução de módulos, REPL, transformação de TypeScript.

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
Utilitários Vitest para ambientes de teste Docker/SSH/Kubernetes. Vitest 5.1 é uma
dependência peer obrigatória; execute o código a seguir em um arquivo `*.test.ts` com `pnpm exec vitest run`.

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
A ferramenta de linha de comando `xec` — uma camada fina sobre `@xec-sh/ops`.

```bash
pnpm add --save-dev --save-exact @xec-sh/cli@0.13.10
pnpm exec xec run deploy.ts
pnpm exec xec on server-1 "docker-compose up -d"
pnpm exec xec in my-container "npm test"
```

## Quando Usar Cada Pacote {#when-to-use-which-package}

| Caso de Uso | Pacote |
|----------|---------|
| Canais SSH, transferência de arquivos e posse de conexões | `@xec-sh/ssh` |
| Scripts shell em TypeScript | `@xec-sh/core` |
| Biblioteca de automação DevOps | `@xec-sh/ops` |
| Construção de ferramentas CLI | `@xec-sh/kit` |
| Carregamento de scripts/módulos | `@xec-sh/loader` |
| Infraestrutura de testes | `@xec-sh/testing` |
| CLI pronta para uso | `@xec-sh/cli` |

## Princípios Fundamentais de Design {#key-design-principles}

1. **Biblioteca em primeiro lugar** — Toda funcionalidade está nas bibliotecas (`core`, `ops`), a CLI é apenas uma camada fina
2. **Sem aprisionamento tecnológico (vendor lock-in)** — Use qualquer pacote de forma independente
3. **Segurança de tipos** — TypeScript completo em modo estrito, sem `any` nas APIs públicas
4. **Multiplataforma entre runtimes** — Funciona em Node.js, Bun e Deno
5. **Componível** — Combine e utilize pacotes conforme a necessidade
6. **Pronto para produção** — Pooling de conexões, políticas de retentativa, health checks e gerenciamento de segredos
