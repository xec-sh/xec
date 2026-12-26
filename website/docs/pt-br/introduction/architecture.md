---
title: "Arquitetura"
description: "Arquitetura técnica e design do Xec"
slug: "/pt-br/docs/introduction/architecture"
locale: "pt-br"
canonicalId: "introduction/architecture"
canonicalSha256: "e4c6bee7c15e42bc"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/adapters/base-adapter.ts
  - apps/xec/src/main.ts
---

# Arquitetura {#architecture}

## Visão Geral do Sistema {#system-overview}

O Xec possui três pontos de entrada para o mesmo modelo de execução: a CLI para
operações diretas, scripts TypeScript e chamadas de biblioteca para controle programático,
e tarefas de projeto para fluxos de trabalho repetíveis. O Core é responsável pela execução
de comandos; o Ops é responsável pela composição de operações. A CLI adiciona análise de
argumentos, configuração e interação sem criar um motor de execução separado.

Esta página descreve a arquitetura do repositório. Versões instaladas expõem apenas
sua API publicada; uma alteração de código não lançada não fica disponível apenas porque
sua documentação foi atualizada. [Quando usar o Xec](./when-to-use.md) explica a escolha
entre os pontos de entrada e seus limites.

## Estrutura do Monorepo {#monorepo-structure}

Comandos publicados do Xec gerenciam o fluxo de trabalho do repositório; o Turborepo gerencia o grafo de build e o cache do workspace:

:::filetree{title="xec/"}
- `apps/`
  - `xec/` — Aplicação CLI (@xec-sh/cli) — camada fina (thin wrapper)
- `packages/`
  - `core/` — Motor de execução de shell (@xec-sh/core)
  - `ssh/` — Protocolo SSH, confiança e propriedade de conexões (@xec-sh/ssh)
  - `ops/` — Biblioteca de operações DevOps (@xec-sh/ops)
  - `kit/` — Componentes de TUI/CLI (@xec-sh/kit)
  - `loader/` — Carregamento de scripts e módulos (@xec-sh/loader)
  - `testing/` — Utilitários compartilhados de teste (@xec-sh/testing)
- `.xec/`
  - `commands/` — Comandos nativos do projeto e seus schemas de argumentos
  - `lib/` — Implementação compartilhada de comandos do repositório
  - `config.yaml` — Fluxos de trabalho do projeto
- `website/` — Site de documentação Lumen + Prism
- `turbo.json` — Grafo de tarefas e cache do workspace
:::
### Dependências entre Pacotes {#package-dependencies}

As setas apontam de cada pacote para os pacotes que ele importa em tempo de execução. `@xec-sh/testing` não é exibido — ele não depende de outros pacotes do Xec e é consumido pelas suítes Vitest por meio de seu peer runner obrigatório.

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

## Componentes Principais {#core-components}

### 1. Motor de Execução {#1-execution-engine}

O motor de execução (`packages/core/src/core/execution-engine.ts`) é o componente central que:

- Analisa templates de comandos
- Seleciona os adaptadores apropriados
- Gerencia o ciclo de vida da execução
- Lida com streaming e buffering
- Fornece tratamento de erros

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

### 2. Sistema de Adaptadores {#2-adapter-system}

Os adaptadores (`packages/core/src/adapters/`) fornecem implementações específicas para cada ambiente:

#### Interface do Adaptador Base {#base-adapter-interface}

```typescript
import type { LocalAdapter } from '@xec-sh/core';

// Inspect the real adapter contract rather than copying a second interface.
type ExecuteCommand = Parameters<LocalAdapter['execute']>[0];
type ExecuteResult = Awaited<ReturnType<LocalAdapter['execute']>>;
```

#### Implementações de Adaptadores {#adapter-implementations}

- **LocalAdapter**: Execução nativa de processos
- **SSHAdapter**: Execução remota via SSH
- **DockerAdapter**: Execução em contêineres via API do Docker
- **KubernetesAdapter**: Execução em pods via kubectl

### 3. Construtor de Comandos {#3-command-builder}

O motor analisa templates marcados (tagged templates), faz o escaping de seus valores interpolados e passa um `Command` para o adaptador escolhido. A sintaxe de shell em string permanece explícita; valores não são programas de shell:

```typescript
import { $ } from '@xec-sh/core';

const filename = 'report with spaces.txt';
await $`printf '%s\n' ${filename}`;
```

### 4. Gerenciamento de Conexões {#4-connection-management}

#### Pool de Conexões {#connection-pool}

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

#### Pool de Conexões SSH {#ssh-connection-pool}

Na arquitetura publicada 0.13.0, @xec-sh/ssh é o proprietário desse pool. O Core
controla a política de comandos e o mapeamento de resultados, sem um segundo registro
de conexões. Veja [conexões e falhas](../ssh/connections.md).

- Mantém conexões SSH persistentes
- Tamanho de pool e timeout de inatividade configuráveis
- Conexões inativas são descartadas; resultados remotos incertos não são reexecutados silenciosamente
- Verificações de integridade da conexão

### 5. Camada da CLI {#5-cli-layer}

A CLI (`apps/xec/src/`) fornece:

- Análise e roteamento de comandos
- Carregamento de configuração
- Execução de scripts
- Gerenciamento de tarefas
- Recursos interativos

```bash
xec run scripts/inspect.ts
xec on deploy@server.example.com 'uptime'
xec in app 'node --version'
```

## Fluxo de Dados {#data-flow}

### Fluxo de Execução de Comandos {#command-execution-flow}

Um comando viaja da CLI através do motor até o adaptador selecionado, e o resultado retorna pelo mesmo caminho:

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

### Carregamento de Configuração {#configuration-loading}

A configuração é mesclada a partir de três fontes antes do início da execução:

```mermaid
flowchart LR
    A["CLI args"] --> D["Config resolver"]
    B["Config file"] --> D
    C["Env vars"] --> D
    D --> E["Merged config"]
    E --> F["Execution context"]
```

## Processamento de Template Literals {#template-literal-processing}

### Fase de Análise (Parse) {#parse-phase}

```typescript
import { $ } from '@xec-sh/core';

const value = 'one argument; not another command';
await $`printf '%s\n' ${value}`;
```

### Fase de Compilação {#compilation-phase}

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

## Arquitetura de Erros {#error-architecture}

### Hierarquia de Erros {#error-hierarchy}

Falhas de execução usam as classes de erro exportadas em `packages/core/src/core/error.ts`. Erros de entrada e de aplicação também podem ser erros comuns do JavaScript. Use as classes reais e os campos estáveis `code`/`kind`:

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try { await $`exit 7`; }
catch (error) {
  if (error instanceof CommandError) console.error(error.exitCode);
  else if (error instanceof ExecutionError) console.error(error.code, error.kind);
  else throw error;
}
```

### Fluxo de Erros {#error-flow}

Uma execução que falha aparece como a subclasse correspondente ao que deu errado:

```mermaid
flowchart TD
    A["Command execution"] --> B{"Succeeded?"}
    B -->|"exit code 0"| C["ExecutionResult"]
    B -->|"non-zero exit"| D["CommandError"]
    B -->|"timeout"| E["TimeoutError"]
    B -->|"connection failure"| F["ConnectionError"]
```

## Otimizações de Desempenho {#performance-optimizations}

### 1. Pool de Conexões {#1-connection-pooling}

- **SSH**: Reutiliza conexões SSH entre comandos
- **Docker**: Mantém conexões de cliente Docker
- **Kubernetes**: Preserva o contexto explicitamente selecionado e o kubeconfig para cada operação

### 2. Carregamento Preguiçoso (Lazy Loading) {#2-lazy-loading}

```typescript
// A project can load a library only when the operation needs it.
const { Pipeline } = await import('@xec-sh/ops/pipeline');
const plan = Pipeline.create('inspect').step('version', { run: 'node --version' });
const result = await plan.run();
if (!result.success) throw new Error('Inspection failed');
```

### 3. Processamento de Streams {#3-stream-processing}

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`printf 'one\ntwo\n'`) {
  console.log(line);
}
```

### 4. Execução Paralela {#4-parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const results = await $.parallel.all([
  $`node --version`,
  $`git --version`,
], { maxConcurrency: 2 });
console.log(results.map(result => result.exitCode));
```

## Arquitetura de Segurança {#security-architecture}

### 1. Sanitização de Entradas {#1-input-sanitization}

```typescript
import { $ } from '@xec-sh/core';

const untrustedFilename = 'file; echo not-a-command';
await $`printf '%s\n' ${untrustedFilename}`;
// $.raw deliberately disables interpolation escaping. Use it only with trusted shell text.
```

### 2. Gerenciamento de Segredos {#2-secret-management}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const project = new ConfigurationManager();
await project.load();
const secrets = project.getSecretManager();

const apiToken = await secrets.get('API_TOKEN');
if (!apiToken) throw new Error('API_TOKEN is not configured');
// Pass it to the intended authenticated operation; do not print it.
```

### 3. Modelo de Permissões {#3-permission-model}

O Xec executa com os privilégios de seu processo local e da identidade remota configurada.
Ele não é um sandbox de sistema operacional. Use identidades de serviço restritas e
credenciais de alvo adequadas, habilitando apenas os adaptadores e operações necessários
para a sua aplicação. Escaping de comandos e redação de diagnósticos não substituem
autorização.

## Pontos de Extensão {#extension-points}

### 1. Adaptadores Personalizados {#1-custom-adapters}

As implementações de adaptadores seguem o contrato interno `BaseAdapter` e o registro
do motor. Esta é uma contribuição para o Core, não uma API pública separada de plugins.
O [guia de desenvolvimento de adaptadores](../core/execution-engine/adapters/concept.md)
descreve validação, streaming, erros e descarte. Não copie uma interface abreviada
da documentação para um mecanismo de execução separado.

### 2. Hooks de Comando {#2-command-hooks}

Use os hooks e tipos de evento declarados pelo motor para observação. Mantenha a telemetria
separada das entradas executáveis e preserve a propagação de erros e o cancelamento.
A [referência do execution-engine](../api/execution-engine.md) documenta a superfície pública.

### 3. Sistema de Plugins {#3-plugin-system}

A CLI descobre comandos de projeto em `.xec/commands`; bibliotecas fazem composição por
meio de importações e funções comuns. Não há um contrato público separado `Plugin.install(xec)`.
Veja [criando comandos](../commands/custom/creating-commands.md).

## Arquitetura de Testes {#testing-architecture}

### Testes Unitários {#unit-testing}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('retains the command exit code', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
});
```

### Testes de Integração {#integration-testing}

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

### Utilitários de Teste {#test-utilities}

`@xec-sh/testing` fornece fixtures nomeadas de SSH/Docker, um gerenciador de cluster Kind,
descoberta de binários e validação de nomes de shell. Ele requer o runner Vitest declarado;
fixtures ignoradas devem permanecer visíveis nos resultados dos testes.

## Sistema de Build {#build-system}

### Pipeline do Turborepo {#turborepo-pipeline}

O repositório usa a CLI publicada e fixada do Xec para executar tarefas de projeto a partir de
`.xec/config.yaml`. O Xec detém a política de fluxo de trabalho e lançamento; o Turbo detém
o grafo de dependências do workspace, a ordenação de build e o cache de tarefas. `pnpm build`
invoca `xec run build`, que executa `turbo run build --filter=@xec-sh/cli`. Isso seleciona
a CLI e suas builds de pré-requisito. `pnpm build:full` compila todos os workspaces.

As builds dependem das builds de suas dependências de workspace. As verificações de tipo
aguardam essas declarações públicas compiladas e depois reutilizam o cache de tarefas do Turbo.
A configuração compartilhada de TypeScript e os inicializadores do compilador são entradas
globais explícitas de cache: alterar como um pacote compila invalida os resultados em cache
afetados. Os comandos do repositório possuem uma verificação de tipos separada em `.xec/tsconfig.json`
e passam por lint junto com os códigos-fonte dos pacotes.

Cada script de pacote chama o driver publicado a partir da raiz do repositório:
`pnpm --dir ../.. run package:build packages/core`, por exemplo. O script da raiz usa
o Node para executar a CLI do Xec fixada diretamente, inclusive em um snapshot isolado de
lançamento com dependências recém-instaladas. O pipeline comum do Ops valida a configuração
do compilador, emite para um diretório irmão privado de `dist`, opcionalmente empacota o Kit
com Bun e verifica a saída antes de substituir `dist`. Ele preserva caminhos de source-map
e exclui arquivos de cache do compilador do artefato. `xec package clean` remove apenas o
`dist` gerado daquele pacote. Ambas as operações adquirem o mesmo lock por pacote usado na
preparação de lançamento.

Falhas de compilação mantêm o artefato anterior intacto. Uma instalação que falhe restaura
o anterior quando o sistema de arquivos confirma essa recuperação; uma recuperação que falhe
retém os diretórios antigo e novo e o lock de propriedade para inspeção. Essa publicação por
duas renomeações não é uma transação atômica contra quedas no sistema de arquivos: a morte do
processo entre renomeações exige a reconciliação desses caminhos exatos. Erros de limpeza
preservam a falha original em vez de mascará-la.

Um acerto de cache do Turbo é um resultado de tarefa reutilizável, não a aceitação de um
lançamento. A API de lançamento verifica separadamente a identidade do código-fonte, os bytes
do pacote compactado e os contratos de consumidor antes da publicação. Verificações nativas de
integração ainda exigem seu runtime real e fixtures externas. Elas não podem ser substituídas
por um resultado unitário previamente armazenado em cache.

### Configuração do TypeScript {#typescript-configuration}

As builds e verificações de tipo usam **TypeScript 7** por meio do alias declarado
`@typescript/native`. Seu executável `tsc` é selecionado pelos scripts de pacote e
pelo inicializador compartilhado do compilador. A importação `typescript` é vinculada
separadamente à API de Compilador JavaScript do TypeScript 6 para ferramentas que inspecionam
ASTs de código-fonte; ela não seleciona o compilador de build.

O `tsconfig.json` da raiz fornece verificação estrita e semântica de módulos NodeNext.
As configurações dos pacotes declaram seus próprios limites de origem/saída. A emissão de
JavaScript e a geração de declarações fazem parte da build do pacote; `typecheck` usa
`--noEmit`. As versões exatas instaladas vêm do lockfile congelado.

Mudar de orquestrador não torna o compilador mais rápido. Avalie a velocidade de build
de ponta a ponta com o mesmo código-fonte, compilador, máquina e estado de cache, incluindo
os casos de build sem alterações e de alteração em um único pacote. Mantenha o proprietário
do grafo/cache explícito em vez de adicionar um segundo agendador de build dentro de um
comando de projeto.

## Arquitetura de Implantação {#deployment-architecture}

### Publicação de Pacotes {#package-publishing}

O repositório registra `workspaceRelease` a partir de `@xec-sh/cli/release`.
Sua política especifica o escopo do pacote, o repositório GitHub, o registro,
o CI obrigatório e as verificações de arquivo para Core, SSH e auxiliares Linux.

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

Uma nova tentativa usa os bytes selados e o intervalo original de notas. Se restar apenas
a recuperação no GitHub, `--github-only` verifica todo o inventário do registro antes de
gravar o lançamento. Veja [Lançamentos de pacotes verificados](../ops/release.md) para
pré-requisitos, autenticação e recuperação.

### Canais de Distribuição {#distribution-channels}

O registro Omnitron serve os pacotes npm públicos, incluindo o cliente SSH.
O GitHub Releases registra a tag verificada, as notas de lançamento e o inventário
de pacotes. A receita do workspace não publica binários independentes, imagens Docker
ou fórmulas Homebrew.

## Arquitetura de documentação {#future-architecture}

### Lumen e Prism {#planned-enhancements}

O site é construído com os pacotes publicados Lumen e Prism fixados em `website/package.json`. O Lumen é responsável pela compilação de Markdown, destaque de sintaxe de código, verificação de links do corpus, indexação de busca e hidratação seletiva em React. O Prism fornece o tema compartilhado, controles e primitivas de interação acessíveis.

O Xec executa a build do site e verifica o contrato público de rotas/âncoras. Os
exemplos da página inicial vêm de um único inventário de origem, compartilhado pela
renderização no servidor, abas interativas, ações de cópia e verificação de compilação da
documentação. O comando nativo `xec docs check` compila exemplos contra as exportações públicas
compiladas do workspace; ele não os executa nem substitui por stubs de API. Testes de navegador
verificam as páginas geradas. [Contribuindo](https://github.com/xec-sh/xec/blob/main/CONTRIBUTING.md)
descreve as verificações com escopo definido e a distinção entre o driver publicado e as
declarações candidatas do workspace.

Dependências de tarefas, pipelines e orquestração de fluxos de trabalho são capacidades existentes
do [Ops](../ops/index.md); o site não implementa um motor de tarefas separado.

## Responsabilidades arquiteturais {#summary}

Mantenha cada garantia com seu respectivo proprietário. O Core preserva a semântica de identidade
de execução, resultado, stream e ciclo de vida. O Ops compõe essas capacidades em operações
com política explícita de falha e recuperação. A CLI expõe essas operações a pessoas e agentes
com validação nativa de argumentos. Documentação e testes devem exercer o mesmo caminho público;
um sucesso reportado deve descrever um resultado observado, não uma operação ignorada ou não
implementada.


## Veja também {#related-documentation}

- [Conceitos fundamentais](./core-concepts.md).
- [Motor de execução](../core/execution-engine/overview.md).
- [Desenvolvimento de adaptadores](../core/execution-engine/adapters/concept.md).
- [Desempenho e otimização](../core/execution-engine/performance/optimization.md).
