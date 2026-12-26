---
title: "Receita de integração com Jenkins"
description: "Use a mesma tarefa de verificação do Xec em pipelines Jenkins declarativos e baseados em script."
slug: "/pt-br/docs/recipes/integration/jenkins"
locale: "pt-br"
canonicalId: "recipes/integration/jenkins"
canonicalSha256: "eea4b669745d8c40"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Receita de integração com Jenkins {#jenkins-integration-recipe}

## Referência de implementação {#implementation-reference}

`apps/xec/src/commands/run.ts` implementa o ponto de entrada de script; `packages/ops/src/pipeline/index.ts` fornece etapas e resultados compartilhados.

## Visão geral {#overview}

O Jenkins seleciona agentes, credenciais e limites de jobs. Use a
[tarefa compartilhada de CI](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)
para oferecer aos desenvolvedores e ao Jenkins uma única lista de verificações. Escolha qualquer um dos estilos
de pipeline abaixo.

## Pipeline declarativo {#declarative-pipeline}

### Pipeline básico do Jenkins {#basic-jenkins-pipeline}

Provisione um agente com o rótulo `node24` contendo Node 24 e as ferramentas necessárias.
Estes exemplos usam npm. Faça commit das [configurações de registro do projeto](../../introduction/installation.md#project-installation),
de uma dependência fixada `@xec-sh/cli` e do arquivo de lock do npm.

```groovy
pipeline {
  agent { label 'node24' }
  options {
    disableConcurrentBuilds()
    timeout(time: 30, unit: 'MINUTES')
  }
  stages {
    stage('Install') { steps { sh 'npm ci' } }
    stage('Verify') { steps { sh 'npx --no-install xec run ci' } }
  }
}
```

Este exemplo usa etapas de agente Unix. Use a etapa `bat` ou `powershell` do Jenkins em um agente Windows. Consulte a [sintaxe de pipeline do Jenkins](https://www.jenkins.io/doc/book/pipeline/syntax/) para diretivas e plugins instalados.

## Pipeline avançado com Docker {#advanced-pipeline-with-docker}

### Pipeline Docker multiestágio {#multi-stage-docker-pipeline}

Use um agente com suporte a Docker devidamente revisado quando a aplicação realmente compilar ou implantar imagens. Mantenha o digest da imagem e a aceitação do artefato no script de implantação do Xec da aplicação. Executar o Xec dentro de um contêiner não concede automaticamente acesso seguro ao daemon Docker do host.

## Pipeline baseado em script {#scripted-pipeline}

### Geração dinâmica de pipeline {#dynamic-pipeline-generation}

```groovy
node('node24') {
  checkout scm
  stage('Install') { sh 'npm ci' }
  stage('Verify') { sh 'npx --no-install xec run ci' }
}
```

Mantenha os estágios selecionados dinamicamente restritos a dados revisados do projeto. Não construa código-fonte de shell a partir de texto de pull request.

## Biblioteca compartilhada do Jenkins {#jenkins-shared-library}

### Biblioteca de pipeline Xec {#xec-pipeline-library}

Mantenha a seleção de agentes e a vinculação de credenciais na biblioteca compartilhada. Chame
`npx --no-install xec run ci` a partir do projeto obtido no checkout. Alterar as
verificações passa a exigir apenas uma revisão no repositório do projeto.

## Pipeline Blue Ocean {#blue-ocean-pipeline}

### Configuração visual de pipeline {#visual-pipeline-configuration}

Nomeie os estágios do Jenkins de acordo com limites significativos, como instalação, verificação e ativação. Os eventos estruturados de pipeline do Xec descrevem etapas dentro de um estágio. Um visualizador altera a apresentação, não o contrato de execução.

## Jenkins Configuration as Code {#jenkins-configuration-as-code}

### JCasC com jobs do Xec {#jcasc-with-xec-jobs}

Gerencie rótulos de agentes, credenciais e configuração de jobs por meio do Jenkins Configuration as Code e dos plugins de job instalados. O Xec não fornece um esquema JCasC separado. Valide a configuração em relação às versões exatas dos plugins naquele controlador.

## Gerenciamento de credenciais {#credentials-management}

### Usando credenciais do Jenkins {#using-jenkins-credentials}

Em um job protegido separado, vincule credenciais apenas durante a execução do
[comando aprovado do projeto](../../commands/custom/creating-commands.md).
Este exemplo pressupõe um comando `activate` definido pelo projeto que verifica um
lançamento de homologação revisado. Nunca execute este job em um checkout não confiável.

```groovy
node('node24') {
  checkout scm
  sh 'npm ci'
  withCredentials([string(credentialsId: 'staging-deploy-token', variable: 'DEPLOY_TOKEN')]) {
    sh 'npx --no-install xec activate'
  }
}
```

O comando lê `process.env.DEPLOY_TOKEN` e deve mantê-lo fora dos logs. As permissões de implantação continuam pertencendo ao provedor configurado.

## Monitoramento de desempenho {#performance-monitoring}

### Coleta de métricas de pipeline {#pipeline-metrics-collection}

Registre a duração e o status de saída do estágio de verificação. Quando o job
já usa um [pipeline Ops](../../ops/pipeline.md), seu resultado de execução também
inclui `duration`, `status` e um detalhamento por etapa. Colete-os da
invocação original. Preserve um resultado de falha caso o envio de métricas seja bem-sucedido.

## Agentes Jenkins com Xec {#jenkins-agents-with-xec}

### Configuração de agente Docker {#docker-agent-configuration}

Construa a imagem do agente a partir de uma base Node 24 revisada e fixe seu digest no Jenkins. Instale as dependências do projeto com o arquivo de lock no job. Mantenha credenciais SSH, de registro e de nuvem fora da imagem.

### Agente Kubernetes {#kubernetes-agent}

O plugin Kubernetes do Jenkins é o responsável pelo pod do agente. Sua conta de serviço deve corresponder ao acesso necessário para o job, e seus limites de recursos devem refletir a concorrência declarada. Um agente Kubernetes não é automaticamente um alvo de implantação.

## Configuração do Xec para Jenkins {#xec-configuration-for-jenkins}

Antes de alterar a configuração do agente, reproduza o job a partir da raiz do
repositório na mesma versão do Node.

```bash
npm ci
npx --no-install xec inspect tasks
npx --no-install xec run ci
```

Se `ci` estiver ausente, verifique a declaração da tarefa e o diretório de trabalho.

## Características de desempenho {#performance-characteristics}

### Desempenho do pipeline {#pipeline-performance}

Meça instalação de pacotes, compilação, testes e transferência separadamente. Reutilize artefatos verificados e caches de download de pacotes sem armazenar credenciais ou estado de instalação mutável em cache.

### Dicas de otimização {#optimization-tips}

Paralelize jobs de verificação independentes dentro da capacidade do agente. Serialize mutações em uma única instalação. Não execute simultaneamente uma matriz do Jenkins e um pool interno ilimitado de workers na mesma máquina.

## Solução de problemas {#troubleshooting}

### Problemas comuns {#common-issues}

Verifique a versão do Node no agente, a instalação pelo arquivo de lock, a raiz do projeto e o escopo das credenciais do provedor. Se um job for interrompido, aguarde a limpeza própria e inspecione o estado registrado do alvo antes de reiniciar uma implantação.

## Receitas relacionadas {#related-recipes}

- [GitHub Actions](github-actions.md)
- [GitLab CI](gitlab-ci.md)
- [Implantação Docker](../deployment/docker-deploy.md)

## Veja também {#see-also}

- [API de Pipeline](../../ops/pipeline.md)
- [Comando Run da CLI](../../commands/built-in/run.md)
