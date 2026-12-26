---
title: "Configuração do TypeScript"
description: "Configuração do TypeScript, tipos públicos e validação para scripts Xec"
slug: "/pt-br/docs/scripting/basics/typescript-setup"
locale: "pt-br"
canonicalId: "scripting/basics/typescript-setup"
canonicalSha256: "a52807b6e2a2a272"
---

# Configuração do TypeScript para Scripts Xec {#typescript-configuration-for-xec-scripts}

O Xec carrega scripts TypeScript diretamente. A transpilação torna o script executável; `tsc --noEmit` valida os tipos separadamente antes da execução.

## TypeScript sem Configuração {#zero-configuration-typescript}

```bash
xec run script.js
xec run script.ts
```

O carregador de scripts oferece suporte às extensões `.ts`, `.mts` e JavaScript. Os scripts não são um ambiente de renderização JSX.

## Definições de Tipos Integradas {#built-in-type-definitions}

Use os tipos públicos do pacote em vez de reproduzir interfaces localmente:

```typescript
import { $, type ProcessPromise, type ExecutionResult } from '@xec-sh/core';

const pending: ProcessPromise = $`node --version`;
const result: ExecutionResult = await pending;
console.log(result.stdout);
```

## Criando um Projeto TypeScript {#creating-a-typescript-project}

### Configuração Básica {#basic-setup}

Declare os pacotes importados diretamente no projeto de scripts. Uma CLI instalada globalmente não torna suas declarações TypeScript disponíveis para um projeto não relacionado.

```bash
npm init -y
npm pkg set type=module
npm config set registry=https://registry.omnitron.dev/ --location=project
npm install --save-exact @xec-sh/core@0.13.10 @xec-sh/ops@0.13.10
npm install --save-exact --save-dev @xec-sh/cli@0.13.10 typescript @types/node
```

Use resolução compatível com ESM no `tsconfig.json`:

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

Crie `xec-env.d.ts` com a importação da próxima seção e, em seguida, valide e execute:

```bash
npx tsc --noEmit
npx xec run scripts/inspect.ts
```

## Definições de Tipos para o Contexto Global {#type-definitions-for-global-context}

```typescript
import '@xec-sh/cli/globals';
```

Isso carrega as mesmas declarações verificadas contra a CLI real nos testes do Xec:

- `$`: o motor local chamável do Core.
- `$target`: o motor selecionado para `xec run`, `xec on` ou `xec in`.
- `$targetInfo`: os metadados `TargetInfo` do Loader; `name` e `type` são obrigatórios.
- `args` e `argv`: argumentos do script e contexto de invocação.
- `use` e `x`: helpers de carregamento dinâmico de módulos.
- Utilitários do Ops incluindo `fs`, `path`, `glob`, `which`, `sleep`, `retry`, `within`, `parseArgs`, `log`, `prism` e `kit`.
- O namespace de tipos `Xec` e seus tipos públicos de Core/configuração.

`__filename` e `__dirname` são injetados em tempo de execução e declarados pelos tipos do Node. `fetch` é fornecido pelo runtime. `$config`, `chalk`, `_` e `dayjs` não são globais do Xec. Importe as dependências da aplicação explicitamente. Não mantenha uma segunda lista `declare global` em paralelo às declarações do pacote.

```typescript
import '@xec-sh/cli/globals';
import type { TargetInfo } from '@xec-sh/loader';

const target: TargetInfo = $targetInfo;
console.log(target.type, target.name);
await $target`node --version`;
```

Essas declarações descrevem scripts executados pelo Xec. Importar um arquivo de declaração não injeta globais em uma execução simples com `node`.

## Padrões Avançados de Tipos {#advanced-type-patterns}

### Construtores de Comando Personalizados {#custom-command-builders}

Use o motor configurado existente em vez de introduzir outra classe construtora de comandos. Cada chamada de configuração retorna um contexto de execução:

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

const build: CallableExecutionEngine = $.cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30_000);
await build`npm run build`;
```

### Type Guards de Resultado {#result-type-guards}

O resultado real já carrega seu status. `ok` exige tanto uma saída bem-sucedida quanto nenhum sinal de término:

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

function report(result: ExecutionResult): void {
  if (result.ok) console.log(result.stdout);
  else console.error(result.exitCode, result.signal, result.cause, result.stderr);
}
report(await $`npm test`.nothrow());
```

### Wrappers Genéricos de Comando {#generic-command-wrappers}

O helper compartilhado `retry` recebe uma factory e preserva seu tipo de resultado inferido. Um `await` repetido em uma `ProcessPromise` existente não repete a execução.

```typescript
import { $ } from '@xec-sh/core';
import { retry } from '@xec-sh/ops';

const result = await retry(
  () => $`curl --fail https://api.example.com/health`,
  { maxAttempts: 3, initialDelay: 1000 },
);
console.log(result.stdout);
```

Repita apenas operações cujos efeitos repetidos sejam aceitáveis. A conclusão incerta de uma mutação remota exige reconciliação, e não uma repetição automática.

## Importação de Módulos e Pacotes NPM {#module-imports-and-npm-packages}

### Importações Dinâmicas com Tipos {#dynamic-imports-with-types}

Uma importação dinâmica normal preserva os tipos exportados pelo pacote:

```typescript
const { join } = await import('node:path');
const output = join(process.cwd(), 'dist');
console.log(output);
```

`use()` consegue resolver módulos locais ou remotos em tempo de execução. Ele não pode fabricar declarações em tempo de compilação para um pacote remoto não declarado. Instale e fixe a versão do pacote quando o script precisar de verificação estática de tipos; evite interfaces ambientes inventadas que apenas presumem a API remota.

Na versão publicada 0.13.0, um import simples (bare import) ausente falha localmente. O carregador não divulga o nome de um pacote interno para uma CDN nem busca um pacote público com esse nome. A resolução remota requer uma URL explícita ou um prefixo remoto como `npm:`. Esses módulos são escolhidos pela aplicação e não são dependências de runtime do próprio Xec.

### Integridade de Módulos Remotos {#remote-module-integrity}

Módulos obtidos remotamente são executados com os privilégios do processo. O carregador verifica os bytes remotos antes da execução e registra seus digests em seu lockfile de módulos. Essa verificação de integridade não coloca o comportamento do módulo em sandbox.

| Modo | Comportamento |
| --- | --- |
| `lockfile` | Registra um digest na primeira busca e exige que bytes posteriores correspondam. |
| `strict` | Exige uma URL/digest previamente registrados. |
| `off` | Desativa apenas as verificações de digest; a política de protocolo e host continua aplicada. Inadequado para entradas confiáveis de build ou deploy. |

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

Mantenha tanto `module-lock.json` quanto seu diretório irmão `module-lock.json.pins/` junto às entradas revisadas de release. Na versão publicada 0.13.0, o arquivo JSON é um descritor de armazenamento v2; cada arquivo no diretório fixa uma URL canônica a bytes UTF-8 exatos, incluindo um BOM inicial. Escritores concorrentes podem adicionar novos pins, mas não podem substituir um digest existente. A identidade da URL inclui a query; as URLs de diagnóstico armazenadas omitem credenciais e valores de query.

Após uma incompatibilidade, revise a origem upstream pretendida antes de alterar as entradas de confiança. Remover um pin para silenciar o erro aceitaria código novo no próximo uso. Locks antigos de código transformado e snapshots v2 mutáveis são rejeitados sem alteração; revise suas origens antes de criar explicitamente um armazenamento imutável.

A obtenção via HTTP possui um único prazo limite entre retentativas, redirecionamentos e corpos de resposta. Todo salto (hop) deve satisfazer a política de host; cabeçalhos personalizados permanecem em sua origem inicial e ignoram o cache compartilhado de respostas. Cada código-fonte é limitado a 8 MiB, incluindo respostas sem `content-length`. A preparação nativa do grafo tem como padrão 30 segundos, 128 URLs, 32 MiB de código-fonte total e quatro buscas simultâneas. Configure as opções `graph` do carregador para definir limites diferentes.

### Grafos Nativos de Módulos {#native-module-graphs}

O carregador publicado na versão 0.13.0 prepara toda dependência remota literal antes de avaliar o ponto de entrada. O ESM nativo preserva ciclos, live bindings, exportações padrão e top-level await. Uma dependência inválida falha antes dos efeitos colaterais do módulo. JavaScript simples não é empacotado nem reescrito; TypeScript/JSX utiliza o transformador compartilhado.

Grafos remotos exigem dependências ESM HTTP(S) ou builtins `node:` explícitos. Pacotes bare, CommonJS, import attributes e assets são rejeitados. Prefixos de provedor escolhem URLs; eles não convertem pacotes arbitrários em ESM suportado. Use um endpoint ESM revisado. A resolução de metadados e export-map de pacotes JSR não está implementada.

Use `ModuleLoader.prepare(specifier, { signal })` para verificar um alvo remoto sem avaliá-lo. Para uma importação dinâmica computada, prepare os possíveis alvos antes de invocar a função exportada. Um alvo não preparado falha com `MODULE_NOT_PREPARED` sem requisição de rede. O encapsulamento de erro em runtime pode preservar a mensagem sem o código personalizado.

`ModuleGraph` também é dono dos grafos de comandos locais. Ele requer `module.registerHooks` síncrono nativo (Node 22.15 ou posterior com esse recurso). Testes nativos cobrem Node 22/24 e Deno 2.9.8. Node 20 e Bun rejeitam a criação do grafo antes da busca; as APIs de script existentes mantêm o suporte de runtime declarado.

Mantenha o carregador ou grafo vivo até que seus callbacks exportados sejam concluídos e então chame `dispose()`. O descarte recusa preparação/avaliação ativa. Um `AbortSignal` cancela a preparação e drena as requisições; ele não consegue interromper código JavaScript ou top-level await já em execução. Use isolamento de processo quando a execução em si precisar de um prazo rígido.

Importações repetidas em um mesmo proprietário compartilham o mesmo namespace e efeitos colaterais. `clearCache()` limpa respostas HTTP preservando pins, arquivos chamadores e identidades de módulos ativos; ele recusa operações de módulo ativas. `cache: false` desabilita a retenção de respostas, mas preserva essa identidade nativa. O descarte não descarrega o registro ESM do runtime; use um processo novo para recarregamentos ilimitados.

O `ModuleExecutor` separado usa ESM por padrão e exige seleção explícita de CommonJS/UMD. Erros de execução nunca são repetidos em outro formato. A avaliação inline precisa de um diretório de trabalho gravável para que as importações mantenham seu significado relativo ao projeto.

### Tipos de Pacotes NPM {#npm-package-types}

Use o `fetch` da plataforma e valide dados externos em tempo de execução. Uma asserção de tipo por si só não valida JSON:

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

## Tipos de Configuração {#configuration-types}

### Acesso Tipado à Configuração {#typed-configuration-access}

Carregue a API pública de configuração explicitamente e use seu tipo real de configuração:

```typescript
import { config, type Configuration } from '@xec-sh/ops';

await config.load();
const targets = config.get<Configuration['targets']>('targets');
const production = targets?.hosts?.production;
if (production) console.log(production.host);
```

Alvos nomeados são agrupados sob `hosts`, `containers` e `pods`. Eles não são um mapa plano, e `$targetInfo.config` é apenas a configuração do alvo selecionado.

## Tratamento de Erros com Tipos {#error-handling-with-types}

### Tipos de Erro Personalizados {#custom-error-types}

Preserve a causa original ao adicionar contexto da aplicação:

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

## Integração com IDE {#ide-integration}

### Configuração do VS Code {#vs-code-setup}

Use o TypeScript instalado no projeto e o mesmo `tsconfig.json` do CI. Para o pacote padrão do TypeScript, o SDK do workspace é `node_modules/typescript/lib`. Se estiver usando um alias de compilador ou o compilador nativo, configure o SDK suportado pelo seu editor em vez de presumir que esse caminho existe.

Uma instalação local da CLI pode ser depurada sem indireção por shell-wrapper:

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

## Testando Scripts TypeScript {#testing-typescript-scripts}

### Testes Unitários {#unit-testing-with-jest}

As mesmas funções da aplicação podem ser testadas no runner escolhido. Os helpers de fixture publicados do Xec exigem o **Vitest**, portanto os exemplos aqui usam esse runner:

```typescript
import { expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

it('rejects unsafe fixture names', () => {
  expect(() => validateShellName('fixture; exit 0', 'container')).toThrow();
});
```

### Testes de Integração {#integration-testing}

Teste a API real de execução sem fabricar uma `ProcessPromise`:

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('reports a real child exit code', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
  expect(result.ok).toBe(false);
});
```

Consulte [Testando Comandos](../../commands/custom/command-testing.md) para testes de fronteira da CLI e de SSH isolado. Mantenha visíveis os motivos de testes de integração ignorados.

## Boas Práticas {#best-practices}

1. Valide os tipos antes de executar scripts com efeitos colaterais.
2. Importe tipos públicos em vez de manter cópias ou declarações `any` abrangentes.
3. Valide entradas de usuário e JSON externo antes de restringir seus tipos.
4. Aguarde operações e limpeza de recursos; preserve o cancelamento e as causas de erro.
5. Mantenha a lógica de deploy, release e retentativa nas APIs compartilhadas existentes.

## Exemplo Completo em TypeScript {#complete-typescript-example}

Use `pnpm exec xec release VERSION --prepare --dry-run` com o [comando de release do workspace](../../ops/release.md#use-the-library-in-another-workspace) para inspecionar um release. Uma extensão TypeScript útil é uma verificação específica do projeto sobre o arquivo compactado real. Suponha que o pacote de catálogo precise distribuir um schema mesmo estando ausente de `exports`.

Salve isto como `.xec/lib/verify-catalog.ts`. Este exemplo usa a lista validada de arquivos relativos ao pacote disponível no Xec 0.13.10. Fixe `@xec-sh/ops` junto com a CLI como uma dependência de desenvolvimento exata do workspace.

```typescript
import type { PrepareReleaseOptions } from '@xec-sh/ops/release';

export const verifyCatalog: NonNullable<PrepareReleaseOptions['verifyArtifact']> =
  async ({ artifact, files }) => {
    if (artifact.name === '@example/catalog' && !files.has('schema.json')) {
      throw new Error('Missing schema.json in ' + artifact.name);
    }
  };
```

Importe `verifyCatalog` de `../lib/verify-catalog.ts` no comando e defina `verifyArtifact: verifyCatalog` em `workspaceRelease`. O Xec já terá verificado o manifesto e listado o conteúdo do arquivo compactado. Os caminhos omitem o prefixo `package/`.

Teste excluindo `schema.json` da lista `files` do pacote em um workspace descartável. A preparação deve rejeitar o arquivo compactado mesmo que o arquivo de origem exista.
