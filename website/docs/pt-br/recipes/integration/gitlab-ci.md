---
title: "Receita de Integração com GitLab CI"
description: "Reutilize uma tarefa de verificação bloqueada do Xec e mantenha o acesso de produção em um job separado do GitLab."
slug: "/pt-br/docs/recipes/integration/gitlab-ci"
locale: "pt-br"
canonicalId: "recipes/integration/gitlab-ci"
canonicalSha256: "d3f5575cf9148cfa"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Receita de Integração com GitLab CI {#gitlab-ci-integration-recipe}

## Referência de Implementação {#implementation-reference}

O [comando run](../../commands/built-in/run.md) executa a tarefa do projeto.
Para dependências explícitas entre operações em um job, use a
[API de Pipeline](../../ops/pipeline.md).

## Visão Geral {#overview}

Declare a [tarefa compartilhada de ci](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)
em `.xec/config.yaml`. Este exemplo usa npm. Faça commit das
[configurações de registro do projeto](../../introduction/installation.md#project-installation),
do `package.json` com uma dependência exata da CLI e do `package-lock.json`. O GitLab
fornece runners, artefatos de job, variáveis protegidas e agendamento.

## Configuração Básica do GitLab CI {#basic-gitlab-ci-configuration}

### Pipeline Simples com Xec {#simple-pipeline-with-xec}

```yaml
image: node:24-bookworm-slim
stages: [verify, deploy]
variables:
  npm_config_cache: $CI_PROJECT_DIR/.npm
default:
  before_script:
    - npm ci
  cache:
    key:
      files: [package-lock.json]
    paths: [.npm/]
verify:
  stage: verify
  script:
    - npx --no-install xec run ci
```

Fixe o digest da imagem de runner selecionada para obter entradas de CI imutáveis. Valide alterações no workflow com as [ferramentas de configuração de CI do GitLab](https://docs.gitlab.com/ci/yaml/).

## Configuração Avançada de Pipeline {#advanced-pipeline-configuration}

### Implantação Multiambiente {#multi-environment-deployment}

O exemplo abaixo pressupõe um comando de projeto protegido chamado `activate`.
Registre-o apenas quando um produtor de artefatos puder fornecer a release aprovada
e seu digest. A tarefa de verificação acima executa testes e não cria nenhuma release.

```yaml
# Additional job in the pipeline above.
deploy-production:
  stage: deploy
  needs: [verify]
  environment: production
  resource_group: production
  rules:
    - if: '$CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH'
      when: manual
  script:
    - npx --no-install xec activate
  variables:
    RELEASE_COMMIT: $CI_COMMIT_SHA
    DEPLOY_TARGET: production
```

O comando deve rejeitar evidências de release ausentes e verificar o artefato
antes da ativação. Configure credenciais protegidas e o ambiente de implantação
antes de habilitar o job. O resource group serializa jobs
dentro deste projeto.

## Configuração do GitLab Runner {#gitlab-runner-configuration}

### Configuração do Executor Docker {#docker-executor-setup}

Selecione uma imagem de runner Node 24 mantida com as ferramentas exigidas pelo job. Uma imagem Node não inclui automaticamente Docker, kubectl, Helm ou CLIs de nuvem. Provisione-as por meio da imagem revisada do runner em vez de instalar ferramentas mutáveis dentro de cada script.

### Executor Kubernetes {#kubernetes-executor}

O runner detém a identidade de seu pod e seus limites de recursos. Conceda ao job apenas o acesso ao namespace exigido pela sua implantação. Não monte um socket Docker irrestrito do host nem um kubeconfig cluster-admin apenas para executar o Xec.

## Gerenciamento de Segredos {#secret-management}

### Usando Variáveis do GitLab CI {#using-gitlab-ci-variables}

```typescript
// Inside the project's activation command
const commit = process.env.RELEASE_COMMIT;
const target = process.env.DEPLOY_TARGET;
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('A full release commit is required');
if (target !== 'staging' && target !== 'production') throw new Error('Select a declared deployment target');
console.log(`Prepared inputs for ${target} at ${commit}`);
```

Use variáveis protegidas, mascaradas ou de arquivo para credenciais conforme apropriado; não imprima seus valores nem despeje o ambiente do processo.

### Integração com Vault {#vault-integration}

Use a integração configurada de segredos externos do runner para materializar uma credencial limitada. O Xec consome o arquivo ou variável de ambiente resultante. Troca de tokens, audiência e política de confiança pertencem a essa integração; um script não deve inventar um caminho de leitura não autenticado do Vault.

## Monitoramento e Notificações {#monitoring-and-notifications}

### Notificações de Status do Pipeline {#pipeline-status-notifications}

Prefira a integração de notificações do provedor. Um webhook personalizado deve verificar sua resposta e manter a URL fora dos logs:

```typescript
const webhook = process.env.STATUS_WEBHOOK;
if (!webhook) throw new Error('STATUS_WEBHOOK is required');
const response = await fetch(webhook, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ project: process.env.CI_PROJECT_PATH, pipeline: process.env.CI_PIPELINE_ID, status: process.env.CI_JOB_STATUS }),
  signal: AbortSignal.timeout(5000)
});
if (!response.ok) throw new Error(`Notification failed (${response.status})`);
```

Execute isso na fase de finalização do provedor; não deixe que uma notificação bem-sucedida substitua a falha original do job.

## Estratégias de Cache {#caching-strategies}

### Configuração Eficiente de Cache {#efficient-caching-configuration}

Faça cache dos downloads do gerenciador de pacotes usando a chave do lockfile, como mostrado acima. Mantenha credenciais e estado mutável de implantação fora do cache. Um cache restaurado não substitui a instalação pelo lockfile nem a verificação do artefato.

## Otimização de Desempenho {#performance-optimization}

### Execução Paralela de Jobs {#parallel-job-execution}

Use jobs do GitLab para shards independentes de SO/runtime ou testes, e o `Pipeline` compartilhado do Xec para etapas dentro de um job. Evite multiplicar ambos os níveis de concorrência além da capacidade do runner.

## Recursos Específicos do GitLab {#gitlab-specific-features}

### Pipelines de Merge Request {#merge-request-pipelines}

Execute a verificação em merge requests sem expor credenciais de produção. Um pipeline de merge request não constitui autorização para implantar sua origem em um ambiente protegido.

### Pipelines Filhos Dinâmicos {#dynamic-child-pipelines}

Gere configurações filhas apenas a partir de dados revisados do repositório e valide-as com o parser do GitLab. Mantenha a execução de tarefas do Xec no ponto de entrada explícito do script do job filho; não avalie configurações arbitrárias como JavaScript.

## Configuração do Xec para GitLab {#xec-configuration-for-gitlab}

Após instalar com `npm ci`, pré-visualize a mesma tarefa a partir da raiz do projeto.

```bash
npx --no-install xec run ci --dry-run
npx --no-install xec run ci
```

Mantenha a lista de verificações na tarefa. O job do GitLab define quando ele é executado e
quem pode consumir seus resultados.

## Características de Desempenho {#performance-characteristics}

### Desempenho do Pipeline {#pipeline-performance}

Meça separadamente as durações de instalação, build, teste e entrega. Reutilize um artefato aceito após a verificação em vez de repetir o build durante a publicação.

### Execução de Jobs {#job-execution}

Defina prazos de job do provedor e timeouts de operação com base no trabalho medido. O cancelamento deve aguardar a limpeza dos processos pertencentes antes que outro job reutilize a mesma instalação.

## Solução de Problemas {#troubleshooting}

### Problemas Comuns {#common-issues}

Uma CLI ausente indica uma instalação incompleta do lockfile. Uma falha de resolução de alvo indica configuração de projeto ausente. Uma falha de autorização na nuvem pertence ao contrato de credenciais do job. Diagnostique a camada com falha em vez de tentar novamente toda a implantação.

## Receitas Relacionadas {#related-recipes}

- [GitHub Actions](github-actions.md)
- [Jenkins](jenkins.md)
- [Implantação Node.js](../deployment/node-app-deploy.md)

## Veja Também {#see-also}

- [API de Pipeline](../../ops/pipeline.md)
- [Configuração](../../configuration/overview.md)
