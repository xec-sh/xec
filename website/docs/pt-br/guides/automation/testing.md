---
sidebar_position: 4
title: "Automação de Testes"
description: "Execute testes focados por meio de tarefas do Xec e verifique se pré-requisitos com falha bloqueiam ações posteriores."
slug: "/pt-br/docs/guides/automation/testing"
locale: "pt-br"
canonicalId: "guides/automation/testing"
canonicalSha256: "99284f8027e99fdd"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
  - website/tests/cli-examples.test.js
---

# Automação de Testes {#test-automation}

Um comando de teste útil permite reproduzir uma falha localmente e informa ao CI
quando parar. Teste também a própria automação. Em particular, uma verificação
que falhou deve impedir a execução da ação dependente.

## Visão geral {#overview}

Escolha a menor interface que atenda à suíte.

| Necessidade | Responsável |
| --- | --- |
| Asserções, fixtures, snapshots e relatórios de teste | O executor de testes existente |
| Um comando nomeado ou verificações ordenadas | Uma tarefa em `.xec/config.yaml` |
| Opções, um plano legível por máquina ou um grafo de dependências | Um comando de projeto em `.xec/commands/` usando Ops |
| Versões de runtime, contêineres de serviço e retenção de relatórios | O provedor de CI |

## Automação de testes unitários {#unit-testing-automation}

### Executor de testes básico {#basic-test-runner}

O [exemplo de CI](./ci-cd-pipelines.md#simple-build-pipeline) define
`ci:unit` e a tarefa `ci` que a contém. Em um projeto com a CLI publicada
instalada, execute primeiro a menor suíte que falha e depois exercite o caminho completo.

```bash
pnpm exec xec run ci:unit
pnpm exec xec run ci
```

Se um pacote já define seu próprio comando de teste unitário, aponte a tarefa para
esse comando. Mantenha a configuração do executor de testes e a seleção de arquivos em um único lugar.

### Gerenciador de suítes de teste {#test-suite-manager}

Para um grafo de dependências, teste o resultado observável de uma falha. Com
`@xec-sh/ops` nas dependências de desenvolvimento do projeto, salve este arquivo como
`.xec/tests/gate.test.mjs`. Ele inicia um processo Node real que encerra com
código 7 e verifica que a função dependente nunca é executada.

```javascript
import assert from 'node:assert/strict';
import test from 'node:test';
import { Pipeline } from '@xec-sh/ops/pipeline';

test('a failed check blocks acceptance', async () => {
  let accepted = false;
  const result = await Pipeline.create('candidate')
    .step('check', {
      run: { command: process.execPath, args: ['-e', 'process.exitCode = 7'], shell: false },
      timeout: 10_000,
    })
    .step('accept', {
      dependsOn: ['check'],
      run: async () => { accepted = true; },
    })
    .run();

  assert.equal(result.status, 'failed');
  assert.equal(result.steps.find(step => step.name === 'check')?.exitCode, 7);
  assert.equal(result.steps.find(step => step.name === 'accept')?.skipped, true);
  assert.equal(accepted, false);
});
```

Adicione uma tarefa ao mapeamento `tasks` existente em `.xec/config.yaml`.

```yaml
version: '1.0'
tasks:
  test:automation:
    command: node --test .xec/tests/gate.test.mjs
    timeout: 1m
```

```bash
pnpm exec xec run test:automation
```

O teste passa quando o pipeline interno falha da maneira esperada. Remova
`dependsOn` em uma cópia descartável e confirme que o teste detecta o erro.
Restaure-o antes de adicionar `- task: test:automation` às etapas de `ci`.
Para verificações de produção, propague o resultado de falha do pipeline para o chamador.
A [API de Pipeline](../../ops/pipeline.md) também documenta cancelamento e observadores.

## Testes de integração {#integration-testing}

### Testes de API {#api-testing}

Inicie uma instância descartável em uma porta exclusiva. Aguarde a identidade
esperada do serviço e a prontidão com um prazo limite. Exercite uma requisição pública,
verifique sua resposta e confirme qualquer efeito persistido por meio de uma segunda requisição.
Uma porta aceitando conexões prova apenas que algo está escutando.

### Testes de banco de dados {#database-testing}

Dê a cada worker um banco de dados ou schema próprio. Execute as migrações reais e
exercite uma transação pelo mesmo driver usado pela aplicação.
Para uma escrita com nova tentativa, verifique a contagem final de linhas e os valores.
Registre um banco de dados ausente como um requisito não atendido quando o job prometer cobertura de integração.

## Testes ponta a ponta {#end-to-end-testing}

### Testes de navegador com Playwright {#browser-testing-with-playwright}

Compile uma única vez, verifique as rotas geradas e sirva essa mesma saída para o
navegador. Teste uma URL direta, recarregamento, navegação no cliente e foco por teclado.
Inclua uma verificação antes da hidratação caso o produto prometa conteúdo renderizado no servidor.

A tarefa `docs:build` do repositório do Xec executa o Lumen e a verificação de rotas.
Seu fluxo de trabalho do site então executa os exemplos documentados da CLI e a suíte de
navegador. O job de navegador provisiona o Chromium explicitamente. Guarde um trace em caso de
falha e remova credenciais e dados pessoais antes de compartilhá-lo.

### Testes em dispositivos móveis {#mobile-testing}

Teste em viewport pequeno com entrada por toque e navegação por teclado. Inclua
abrir um menu, mudar de rota e retornar à página anterior. Acompanhe a cobertura
em dispositivos físicos separadamente da emulação em navegador.

## Testes de desempenho {#performance-testing}

### Testes de carga {#load-testing}

Mantenha o artefato, a máquina, o conjunto de dados e a composição de requisições fixos.
Meça uma linha de base, aqueça o serviço e execute a mesma carga de trabalho no candidato.
Separe amostras frias e quentes. Relate juntos as contagens de amostras, a taxa de erros,
a vazão e os percentis de latência.

### Testes de estresse {#stress-testing}

Use um ambiente isolado e defina uma condição de parada antes de aumentar a
concorrência. Verifique como o serviço se recupera quando o tráfego volta ao normal.
Capture o uso de recursos e as requisições incompletas para que uma vazão menor não
pareça uma melhora na latência.

## Testes de segurança {#security-testing}

### Varredura de vulnerabilidades {#vulnerability-scanning}

Execute a auditoria de dependências do projeto contra o grafo travado no lockfile.
Mantenha o relatório de auditoria vinculado ao resumo criptográfico (*digest*) do lockfile.
Trate dados de avisos indisponíveis como uma verificação incompleta. Um teste de acesso negado
deve verificar se o registro protegido permaneceu inalterado, além de conferir a resposta.

## Gerenciamento de dados de teste {#test-data-management}

### Gerador de dados de teste {#test-data-generator}

Mantenha dados sintéticos em fixtures do executor de testes. Registre a semente (*seed*) e
o identificador do worker em cada falha. Se um teste precisar que o tempo avance, injete um
relógio ou use os controles de tempo do executor. Mantenha relógios reais para testes de prazo limite e cancelamento.

## Testes contínuos {#continuous-testing}

### Testes em modo observação {#watch-mode-testing}

Exponha uma tarefa local separada para o comando de modo observação (*watch mode*) do executor de testes.
O CI precisa de uma invocação finita com prazo limite. Um processo em modo observação que imprimiu
um resultado aprovado ainda detém recursos até ser encerrado.

### Análise de impacto de testes {#test-impact-analysis}

Use o grafo de dependências da ferramenta de workspace para pacotes afetados. Inclua
dependentes de interfaces públicas alteradas. Uma mudança em lockfile, configuração compartilhada
ou automação pode afetar vários pacotes, portanto execute a suíte mais ampla quando o conjunto
afetado for incerto.

## Relatórios de teste {#test-reporting}

### Relator abrangente de testes {#comprehensive-test-reporter}

Mantenha o relatório do executor de testes para detalhes das asserções e use o resultado do
pipeline para explicar quais estágios foram executados.

| Campo | Interpretação |
| --- | --- |
| `status` | Geral: `success`, `failed` ou `cancelled`. |
| `steps[].skipped` | Inspecione a condição ou o pré-requisito que falhou. Um salto não fornece evidência de teste aprovado. |
| `steps[].continued` | Uma etapa com falha teve permissão para continuar. Revise-a antes de aceitar o resultado. |
| `steps[].outputTruncated` | A saída retida é parcial. Preserve um relatório adequado do executor. |

## Boas práticas {#best-practices}

### 1. Isolamento de testes {#1-test-isolation}

Crie recursos por execução e registre a limpeza assim que a propriedade for conhecida.
Feche os clientes antes de parar seus serviços. Exponha falhas de limpeza junto com
a falha original do teste.

### 2. Gerenciamento de testes intermitentes {#2-flaky-test-management}

Guarde a primeira falha, sua semente e as entradas exatas. Repita uma verificação de prontidão
somente leitura dentro do seu prazo limite. Para uma escrita com resposta perdida,
reconcilie a operação original antes de emitir outra requisição.

### 3. Paralelização de testes {#3-test-parallelization}

Orce os workers entre as camadas. Dois jobs de CI executando três suítes com quatro
workers cada podem usar 24 workers. Defina limites onde o trabalho é agendado e
meça conexões de banco de dados, memória e contenção de disco.

## Solução de problemas {#troubleshooting}

### Problemas comuns {#common-issues}

| Sintoma | Diagnóstico |
| --- | --- |
| Uma ação dependente executou após falha | Verifique os nomes em `dependsOn` e qualquer configuração `continueOnError`. |
| A tarefa trava após testes aprovados | Verifique o modo observação, sockets abertos e hooks de encerramento. |
| Uma função com tempo limite continua rodando | Passe `ctx.signal` para a operação aguardada e espere a limpeza. Etapas de função exigem cooperação. |
| O navegador passa usando saída antiga | Verifique o diretório servido e a revisão gerada pela etapa de build. |

## Próximos passos {#next-steps}

- [Testar comandos de projeto](../../commands/custom/command-testing.md)
- [Integração com GitHub Actions](../../recipes/integration/github-actions.md)
- [Ensaiar uma falha de implantação](./deployment.md#simple-file-based-deployment)

## Resumo {#summary}

Um relatório de teste útil identifica a asserção que falhou, o trabalho que foi
pulado e os recursos que ainda exigem limpeza. Exercite esse caminho de relatório
antes de confiar nele para bloquear ou liberar uma implantação.
