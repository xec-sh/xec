---
title: "Testes de Comandos"
description: "Verifique comandos dinâmicos com Vitest, APIs públicas do Xec e a CLI real"
slug: "/pt-br/docs/commands/custom/command-testing"
locale: "pt-br"
canonicalId: "commands/custom/command-testing"
canonicalSha256: "2109ad49e2d9b2d1"
source_files:
  - apps/xec/test/globals-parity.test.ts
  - packages/testing/src/index.ts
  - packages/testing/src/helpers/ssh-test-helpers.ts
---

# Testes de Comandos {#command-testing}

Teste a lógica da aplicação com o Vitest e, em seguida, invoque a CLI instalada para verificar a descoberta,
a análise de argumentos, a saída e o código de saída. `@xec-sh/testing` fornece fixtures descartáveis de SSH
e Kubernetes e detecção de binários. Ele não exporta mocks de comando,
`createTestConfig`, `captureOutput` nem um executor de testes substituto.

## Referência de Implementação {#implementation-reference}

As exportações públicas estão em `packages/testing/src/index.ts`. O próprio arquivo
`apps/xec/test/globals-parity.test.ts` da CLI demonstra como testar o ponto de entrada compilado.
As aplicações devem testar seu contrato público de `.xec/commands` sem importar
classes de comando privadas da CLI.

## Arquitetura de Testes {#testing-architecture}

### Estrutura dos Testes {#test-structure}

Configure o [registro do projeto](../../introduction/installation.md#project-installation)
e instale o pacote auxiliar junto com o executor Vitest obrigatório.

```bash
npm install --save-exact --save-dev @xec-sh/testing@0.13.10 vitest@^5.1.0
npx vitest run
```

O executor exige Node `^22.12.0 || ^24.0.0 || >=26.0.0`; executar a CLI do Xec também
exige Node 22.18 ou mais recente. Coloque os exemplos em arquivos `*.test.ts` comuns.

```typescript
import { describe, expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

describe('fixture names', () => {
  it('rejects shell syntax in a container name', () => {
    expect(() => validateShellName('fixture; exit 0', 'container')).toThrow();
  });
});
```

## Testes Unitários {#unit-testing}

### Testando a Lógica de Comandos {#testing-command-logic}

Mantenha as regras de parsing e de negócio em funções da aplicação. Teste o resultado
observável ou o erro; evite copiar a implementação para dentro da asserção.

### Fazendo Mock de Dependências {#mocking-dependencies}

Injete uma dependência da aplicação quando for necessário isolamento. Faça mock do contrato
invocável real em vez de inventar métodos em `$` ou um target falso do Xec.

```typescript
import { expect, it, vi } from 'vitest';

async function readiness(read: () => Promise<string>) {
  return (await read()).trim() === 'ready';
}

it('reports an unavailable service', async () => {
  const read = vi.fn(async () => 'starting');
  expect(await readiness(read)).toBe(false);
  expect(read).toHaveBeenCalledOnce();
});
```

## Testes de Integração {#integration-testing}

### Testando com Execução Real {#testing-with-real-execution}

`describeSSH` seleciona o fixture nomeado, inicia-o quando necessário e registra
os hooks de ciclo de vida do Vitest. O exemplo abaixo é um teste de integração: ele exige
Docker e usa o fixture `alpine-apk` do pacote auxiliar.

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH command', () => {
  it('preserves the remote command result', async () => {
    const target = $.ssh(getSSHConfig('alpine-apk'));
    const result = await target`printf fixture-ready`;
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe('fixture-ready');
  });
}, { containers: ['alpine-apk'], skipIfNoDocker: true });
```

### Testando com Docker {#testing-with-docker}

`dockerManager` gerencia os fixtures nomeados de contêineres SSH do pacote; ele não é um
construtor genérico `DockerTestContainer`. Para contêineres da aplicação, invoque a
API Docker comum do Xec e controle os recursos exatos criados pelo seu teste.

Uma suíte desabilitada ou um Docker indisponível podem fazer `describeSSH` pular o teste. Inspecione
a contagem de testes pulados do executor: um teste de integração pulado não é evidência de um
transporte funcional. `SKIP_SSH_DOCKER_TESTS=true` desabilita explicitamente esses fixtures.
Eles são mantidos para reutilização por padrão; `STOP_CONTAINERS_AFTER_TESTS=true` solicita
a limpeza dos fixtures iniciados por esse gerenciador.

## Utilitários de Teste {#test-utilities}

### Auxiliares de Configuração {#configuration-helpers}

Use o tipo público `Configuration` para fixtures de aplicação. Escreva um arquivo privado
`.xec/config.yaml` ao exercitar a CLI real e defina o diretório de trabalho para
esse projeto privado. Não aponte a limpeza de fixtures para o projeto ativo de um desenvolvedor.

```typescript
import type { Configuration } from '@xec-sh/ops';

const fixture: Configuration = {
  version: '1.0',
  tasks: { inspect: { command: 'printf fixture-ready' } },
};
```

### Targets Simulados {#mock-targets}

Prefira o adaptador de mock público do Core para testes de política de execução e targets isolados reais
para comportamento de transporte. Um mock não pode comprovar verificação de chave de host SSH,
cancelamento remoto ou preservação de arquivos reais.

### Captura de Saída {#output-capture}

Capture stdout/stderr de um processo filho na fronteira da CLI. Este exemplo resolve
a CLI instalada no projeto de teste e executa apenas uma expressão local:

```typescript
import { expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { dirname, join } from 'node:path';

it('exposes the default local target through the real CLI', async () => {
  const require = createRequire(import.meta.url);
  const cli = join(dirname(require.resolve('@xec-sh/cli/package.json')), 'bin/xec');
  const result = await promisify(execFile)(process.execPath, [
    cli, 'run', '-e', 'console.log($targetInfo.type)',
  ]);
  expect(result.stdout.trim()).toBe('local');
  expect(result.stderr).toBe('');
});
```

## Testes de Erros {#error-testing}

### Testando Condições de Erro {#testing-error-conditions}

Valide tanto a rejeição quanto seu motivo. Para falhas que retornam intencionalmente
um `ExecutionResult`, inspecione `exitCode`, `stderr` e `cause`. `.nothrow()` não
significa que o comando teve sucesso.

### Verificação de Código de Saída {#exit-code-verification}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('retains a failed command status', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
  expect(result.ok).toBe(false);
});
```

## Testes de Flags {#flag-testing}

### Testando Flags de Comando {#testing-command-flags}

Exercite o comando público com argumentos aceitos, ausentes e inválidos. Verifique
se `--help` descreve as opções registradas. Para `--dry-run`, comprove que o
efeito colateral pretendido pela aplicação não aconteceu; apenas imprimir um plano não é
prova de um dry run.

## Testes de Desempenho {#performance-testing}

### Testando o Desempenho de Comandos {#testing-command-performance}

Meça execuções repetidas com `performance.now()` em um benchmark isolado.
Evite limites rígidos de tempo real (wall-clock) em uma suíte de testes unitários executada em paralelo.

### Testando o Uso de Memória {#memory-usage-testing}

Monitore a memória ao longo de uma carga de trabalho sustentada e aguarde a limpeza antes de comparar
recursos retidos. Uma única diferença em `process.memoryUsage()` não prova um vazamento.

## Cobertura de Testes {#test-coverage}

### Requisitos de Cobertura {#coverage-requirements}

Cubra sucesso, entrada rejeitada, falha de comando e cancelamento. Testes de transporte
também precisam de seleção exata de target, conclusão de streams e limpeza dos recursos próprios.

### Relatórios de Cobertura {#coverage-reports}

```bash
npm install --save-dev @vitest/coverage-v8
npx vitest run --coverage
```

### Configuração de Cobertura {#coverage-configuration}

Use uma versão do provedor de cobertura compatível com o Vitest instalado. Mantenha a cobertura
unitária separada das evidências para o comportamento real de SSH, Docker ou Kubernetes.

## Boas Práticas {#best-practices}

### Organização dos Testes {#test-organization}

Mantenha os fixtures privados para cada execução de teste e garanta que todos os donos de processos aguardem o término.
Teste o caminho público padrão pelo menos uma vez em vez de chamar apenas código interno.

### Dados de Teste {#test-data}

Use credenciais sintéticas e fixtures pequenos. Nunca reutilize bancos de dados de produção,
segredos ou nomes de contêineres em um teste de limpeza.

### Testes Assíncronos {#async-testing}

Aguarde todas as operações e promises de limpeza. Anexe o tratamento de rejeição a streams
e processos de longa duração imediatamente, e não após o término de uma operação não relacionada.

## Padrões Comuns de Teste {#common-testing-patterns}

### Testes Parametrizados {#parameterized-tests}

```typescript
import { expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

it.each(['fixture-one', 'fixture_two'])('accepts fixture %s', name => {
  expect(() => validateShellName(name, 'container')).not.toThrow();
});
```

### Testes de Snapshot {#snapshot-testing}

Gere snapshots de planos estáveis visíveis ao usuário ou de textos de ajuda. Exclua IDs aleatórios, timestamps e
segredos; faça asserções diretas sobre campos importantes de status e target.

### Padrões de Spy e Mock {#spy-and-mock-patterns}

Restaure spies do Vitest após cada teste. Use mocks para verificar sua fronteira de integração
e mantenha um teste real de CLI ou transporte para o comportamento por trás dela.

## Solução de Problemas {#troubleshooting}

### Problemas Comuns {#common-issues}

- `describe` ou `it` indefinidos: importe-os de `vitest` no arquivo de teste.
- Fixture ausente: inspecione a disponibilidade do Docker e o motivo do skip no executor.
- Suíte travada: inspecione streams, processos filhos e promises de limpeza que não foram aguardados.
- `@xec-sh/testing` importado fora de um executor: execute o arquivo com o Vitest.

### Estratégias de Depuração {#debug-strategies}

```bash
npx vitest run test/command.test.ts --reporter=verbose
```

## Tópicos Relacionados {#related-topics}

- [Criando Comandos](./creating-commands.md)
- [Estrutura de Comandos](./command-structure.md)
- [Referência da CLI](../cli-reference.md)
