---
sidebar_position: 2
title: "Construindo Pipelines de CI/CD"
description: "Execute uma mesma tarefa Xec localmente e no CI, teste seu caminho de falha e envie um artefato aprovado para implantação."
slug: "/pt-br/docs/guides/automation/ci-cd-pipelines"
locale: "pt-br"
canonicalId: "guides/automation/ci-cd-pipelines"
canonicalSha256: "1805ec7df5212c34"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
  - .xec/commands/verify.ts
  - .xec/tests/first-automation.test.js
---

# Construindo Pipelines de CI/CD {#building-cicd-pipelines}

Forneça aos colaboradores e ao runner de CI o mesmo comando,
`pnpm exec xec run ci`. Comece com uma tarefa ordenada. Adicione um comando de
projeto quando precisar de uma interface tipada, um grafo de dependências ou um
relatório legível por máquina.

## Por que Xec para CI/CD? {#why-xec-for-cicd}

Quem revisa deve conseguir reproduzir um job com falha a partir do mesmo commit
e lockfile. O repositório define o que verificar. O provedor de CI fornece o
runner, o evento, as permissões e o armazenamento de artefatos. Um sistema de
build de pacotes como o Turbo ainda pode gerenciar a ordenação e o cache do
workspace.

## Estrutura Básica de Pipeline {#basic-pipeline-structure}

### Pipeline de Build Simples {#simple-build-pipeline}

Use um projeto Node com `src/index.mjs` e `test/unit.test.mjs`. Se você acabou
de concluir a [verificação de catálogo](./first-automation.md), pode manter sua
tarefa `check` e usar `task: check` no lugar da etapa de teste unitário abaixo.
Para o exemplo conforme escrito, ambos os arquivos são necessários. Siga a
[instalação em projeto](../../introduction/installation.md#project-installation)
para fixar a CLI publicada e faça commit do lockfile. Mescle as tarefas a seguir
em `.xec/config.yaml`.

```yaml
version: '1.0'
tasks:
  ci:syntax:
    command: node --check src/index.mjs
  ci:unit:
    command: node --test test/unit.test.mjs
  ci:
    description: Check syntax before starting unit tests
    timeout: 2m
    steps:
      - name: Check source
        task: ci:syntax
      - name: Run unit tests
        task: ci:unit
```

Execute a partir da raiz do repositório. Em um checkout novo, instale primeiro as
dependências fixadas no lockfile.

```bash
pnpm install --frozen-lockfile
pnpm exec xec run ci --dry-run
pnpm exec xec run ci
```

A pré-visualização descreve as etapas configuradas sem executar os testes. Para
verificar o tratamento de falhas em uma cópia descartável, introduza um erro de
sintaxe em `src/index.mjs`. O comando deve falhar antes que o executor de testes
inicie. Corrija o erro e execute novamente. Para isolar uma suíte com falha,
use `pnpm exec xec run ci:unit`.

### Pipeline com Estágios {#pipeline-with-stages}

As etapas executam em ordem e interrompem em caso de falha não tratada por
padrão. Defina um timeout para cada tarefa filha caso seu executável precise de
um prazo específico. Defina um orçamento separado para todo o job de CI. Se o
seu projeto já possui um comando de build, chame-o uma única vez na tarefa após
as verificações. Para um workspace com um grafo de build, deixe que a
ferramenta de build resolva os pré-requisitos.

Use [tarefas de múltiplas etapas](../../configuration/tasks/multi-step-tasks.md)
para verificações ordenadas ou grupos independentes. Para dependências entre
etapas específicas, use `Pipeline` de `@xec-sh/ops/pipeline` dentro de um
comando de projeto. O [exemplo de testes](./testing.md#test-suite-manager)
demonstra como testar uma falha de dependência sem um runner de CI.

## Integração com GitHub Actions {#github-actions-integration}

### GitHub Action Baseada em Xec {#xec-powered-github-action}

A [receita de GitHub Actions](../../recipes/integration/github-actions.md#complete-cicd-workflow)
faz checkout do código-fonte, provisiona o toolchain, instala a partir do
lockfile congelado e executa `ci`. Uma alteração na suíte pertence à tarefa.

### Script de Pipeline de CI {#ci-pipeline-script}

Para um exemplo com opções, o repositório do Xec registra `verify` em
`.xec/commands/verify.ts`. Em um checkout do Xec com suas dependências
instaladas, inspecione ambos os planos.

```bash
pnpm exec xec verify --dry-run
pnpm exec xec verify --ci --dry-run
```

O plano local verifica os tipos do projeto e exercita o comando de verificação e
os exemplos introdutórios. O plano de CI acrescenta o build dos pacotes e as
fixtures de release. Execute qualquer um dos planos removendo `--dry-run`. Ambos
os comandos interrompem em caso de falha. `pnpm exec xec verify --audit` é uma
verificação online separada contra o OSV. Pré-visualize-a com
`--audit --dry-run` antes de usá-la em um job restrito. Essas opções pertencem
ao comando deste repositório. Defina seus próprios comandos em
[`.xec/commands`](../../commands/custom/creating-commands.md).

## Implantações em Múltiplos Ambientes {#multi-environment-deployments}

### Pipeline de Implantação Progressiva {#progressive-deployment-pipeline}

1. Construa o candidato uma única vez. Registre o commit de origem, o toolchain
   e o digest do artefato.
2. Teste o artefato real. Mantenha os resultados vinculados ao seu digest.
3. Exija aprovação para o alvo pretendido e a revisão anterior. Verifique o
   digest após a transferência e antes da ativação.
4. Verifique a revisão em execução e a integridade no primeiro alvo antes de
   admitir os demais.
   [Ensaie um canary com falha localmente](./deployment.md#simple-file-based-deployment).

## CI/CD Baseado em Docker {#docker-based-cicd}

### Construindo e Testando em Contêineres {#building-and-testing-in-containers}

Use uma imagem de build revisada e um workspace isolado por job. Execute a
mesma tarefa dentro da imagem. Mantenha dependências nativas separadas entre
sistemas operacionais, arquiteturas e versões de runtime. Um teste de fumaça da
imagem final deve iniciar seu ponto de entrada real e verificar a prontidão
antes que o job registre o digest da imagem.

### Pipeline de Implantação Kubernetes {#kubernetes-deployment-pipeline}

Forneça a um job protegido de implantação o digest aceito da imagem e o cluster,
o namespace e o workload exatos. Deixe que o controlador do cluster realize o
rollout. Observe a geração solicitada e as réplicas prontas antes de marcar o
job como bem-sucedido. Mantenha credenciais de implantação fora de jobs de
pull request.

## Recursos Avançados de Pipeline {#advanced-pipeline-features}

### Execução Condicional {#conditional-execution}

Em `Pipeline`, uma `condition` falsa produz uma etapa ignorada com sucesso.
Etapas posteriores ainda podem ser executadas. Um pré-requisito que falhou
normalmente ignora seus dependentes com `success: false`. Quando uma aprovação é
obrigatória, exija evidência positiva antes da ação de implantação. Uma
verificação ignorada não pode fornecê-la.

### Testes em Matriz {#matrix-testing}

Use uma matriz do provedor para provisionar diferentes versões do Node ou
sistemas operacionais. Use uma `matrix` de `Pipeline` para combinações de
entrada que possam compartilhar um runner. As variantes executam sequencialmente
dentro do seu grupo de etapas. A opção `concurrency` limita grupos simultâneos.

### Monitoramento de Pipeline {#pipeline-monitoring}

`Pipeline.run` aceita um observador `onEvent` para `step-start`, `step-output`
e `step-complete`. Mantenha saídas sensíveis fora dos logs. Um observador com
falha pode rejeitar a execução. Para os resultados retornados, verifique
`success`, `status` e as etapas individuais antes de aceitar um artefato.

## Integração com Plataformas de CI/CD {#integration-with-cicd-platforms}

### Integração com GitLab CI {#gitlab-ci-integration}

Em um job com o Node e o pnpm fixados disponíveis, use a instalação congelada e
`pnpm exec xec run ci` como os dois comandos do job. Mantenha relatórios
descartáveis no diretório de artefatos do job e restrinja quaisquer variáveis
protegidas à implantação.

### Pipeline Jenkins {#jenkins-pipeline}

Use os mesmos comandos em um workspace de agente limpo. Deixe a etapa de shell
propagar o status de saída. Se o job capturar um status numérico, falhe
explicitamente o estágio em qualquer valor diferente de zero. Colete relatórios
na fase de finalização do job.

## Boas Práticas {#best-practices}

### 1. Pipeline como Código {#1-pipeline-as-code}

Revise juntos a tarefa, os comandos do projeto e o lockfile. Faça com que o
comando de reprodução mais curto faça parte da saída do job que falhou.

### 2. Configuração de Ambiente {#2-environment-configuration}

Declare versões de runtime e requisitos de serviço. Reserve portas, diretórios
temporários e nomes de banco de dados separados para execuções simultâneas.

### 3. Gerenciamento de Segredos {#3-secrets-management}

Use leituras anônimas para dependências públicas. Forneça uma identidade de
publicação apenas para a operação protegida de envio. Trate código vindo de um
pull request como não confiável.

### 4. Gerenciamento de Artefatos {#4-artifact-management}

Preserve os bytes aceitos e seus registros de verificação entre tentativas.
Para lançamentos de pacotes, use a [API de release do Ops](../../ops/release.md)
para preparar, publicar e reconciliar o mesmo lote. Um acerto de cache por si
só não comprova aceitação.

## Solução de Problemas {#troubleshooting}

### Problemas Comuns {#common-issues}

| Sintoma | Primeira verificação |
| --- | --- |
| Tarefa ausente | Confirme a raiz do checkout e o nome da tarefa em `.xec/config.yaml`. |
| A pré-visualização passou, mas a execução falhou | Inspecione o primeiro comando real, as ferramentas instaladas e as fixtures de teste. |
| Uma verificação obrigatória foi ignorada | Examine o resultado da dependência, as condições e o status de cancelamento. |
| A ativação atingiu timeout | Leia a operação original e a revisão em execução antes de considerar uma nova tentativa. |

## Próximos Passos {#next-steps}

- [Projete um fluxo de trabalho de projeto](./workflow-design.md)
- [Automação de testes](./testing.md)
- [API de Pipeline](../../ops/pipeline.md)

## Resumo {#summary}

O mesmo comando do repositório deve reproduzir uma falha de CI localmente. A
implantação recebe a saída verificada desse comando e registra o que chegou a
cada alvo.
