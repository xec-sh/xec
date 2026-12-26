---
title: "Receita de Integração com AWS"
description: "Use a AWS CLI através do Xec com identidade, alvos e aceitação explícitos"
slug: "/pt-br/docs/recipes/integration/aws-integration"
locale: "pt-br"
canonicalId: "recipes/integration/aws-integration"
canonicalSha256: "9b0ff1596679ccc6"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Receita de Integração com AWS {#aws-integration-recipe}

## Referência de Implementação {#implementation-reference}

O Xec executa comandos da AWS CLI através de `packages/core/src/core/execution-engine.ts`; ele não inclui um AWS SDK empacotado nem provisiona credenciais de nuvem.

## Visão Geral {#overview}

Instale a AWS CLI suportada pelo projeto e configure uma role/perfil limitado. Passe as identidades dos recursos explicitamente e verifique operações assíncronas após o sucesso da solicitação inicial. Os exemplos abaixo são scripts separados, não um único programa de provisionamento de conta.

## Configuração da AWS CLI {#aws-cli-setup}

### Configuração Básica da AWS {#basic-aws-configuration}

```typescript
const profile = process.env.AWS_PROFILE;
const region = process.env.AWS_REGION;
if (!profile || !region) throw new Error('Select AWS_PROFILE and AWS_REGION');
const aws = $.env({ AWS_PROFILE: profile, AWS_REGION: region, AWS_PAGER: '' });
await aws`aws --version`;
const account = (await aws`aws sts get-caller-identity --query Account --output text`.text()).trim();
if (account !== process.env.EXPECTED_AWS_ACCOUNT) throw new Error('AWS account does not match the reviewed target');
console.log(`Authenticated target account ${account} in ${region}`);
```

Use o fluxo de role/SSO/workload-identity do provedor. Não grave chaves de longa duração em arquivos gerados do projeto.

## Gerenciamento de EC2 {#ec2-management}

### Operações em Instâncias EC2 {#ec2-instance-operations}

```typescript
const instance = process.env.EC2_INSTANCE_ID;
if (!instance || !/^i-[a-f0-9]+$/.test(instance)) throw new Error('Select EC2_INSTANCE_ID');
await $`aws ec2 describe-instances --instance-ids ${instance} --query ${'Reservations[].Instances[].{Id:InstanceId,State:State.Name}'} --output json`;
```

Inspecione as instâncias exatas antes de uma operação de iniciar/parar. O estado de uma instância não é uma verificação de saúde da aplicação. Mantenha o provisionamento e a desativação irreversível na declaração de infraestrutura revisada do projeto.

## Operações no S3 {#s3-operations}

### Gerenciamento de Buckets S3 {#s3-bucket-management}

```typescript
const bucket = process.env.ARTIFACT_BUCKET;
const commit = process.env.RELEASE_COMMIT;
if (!bucket || !/^[a-z0-9][a-z0-9.-]+$/.test(bucket)) throw new Error('Select ARTIFACT_BUCKET');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Select a full RELEASE_COMMIT');
await $`aws s3api head-bucket --bucket ${bucket}`;
await $`npm run verify:release-artifact -- ${commit}`;
await $`aws s3 cp dist/ ${`s3://${bucket}/releases/${commit}/`} --recursive`;
```

A criptografia, a política de acesso e o ciclo de vida do bucket são provisionados separadamente. Enviar um prefixo de release não autoriza a exclusão de objetos existentes nem a ativação dessa release.

## Funções Lambda {#lambda-functions}

### Implantação no Lambda {#lambda-deployment}

```typescript
const name = process.env.LAMBDA_FUNCTION;
if (!name) throw new Error('Select LAMBDA_FUNCTION');
await $`npm run verify:lambda-artifact`;
const version = (await $`aws lambda update-function-code --function-name ${name} --zip-file fileb://dist/function.zip --publish --query Version --output text`.text()).trim();
if (!/^\d+$/.test(version)) throw new Error('Lambda did not return a published version');
await $`aws lambda wait function-updated-v2 --function-name ${name}`.timeout(360_000);
await $`npm run verify:lambda-version -- ${name} ${version}`;
console.log(`Accepted Lambda version ${version}; alias promotion remains separate`);
```

O projeto verifica o runtime/arquitetura do zip e invoca a nova versão qualificada antes de mover um alias de atendimento. Preserve o destino anterior do alias para recuperação.

## Implantação ECS/Fargate {#ecsfargate-deployment}

### Gerenciamento de Tarefas ECS {#ecs-task-management}

```typescript
const cluster = process.env.ECS_CLUSTER;
const service = process.env.ECS_SERVICE;
const taskDefinition = process.env.ECS_TASK_DEFINITION;
if (!cluster || !service || !taskDefinition || !/:task-definition\/.+:\d+$/.test(taskDefinition)) {
  throw new Error('Select cluster, service and an exact task-definition ARN revision');
}
await $`aws ecs update-service --cluster ${cluster} --service ${service} --task-definition ${taskDefinition}`;
await $`aws ecs wait services-stable --cluster ${cluster} --services ${service}`.timeout(660_000);
const observed = (await $`aws ecs describe-services --cluster ${cluster} --services ${service} --query ${'services[0].taskDefinition'} --output text`.text()).trim();
if (observed !== taskDefinition) throw new Error('Serving task definition differs from the requested revision');
await $`npm run verify:ecs-service -- ${cluster} ${service} ${taskDefinition}`;
```

Declare o digest da imagem, a task role e a rede na definição de tarefa revisada. O agendamento estável por si só não comprova a identidade de release da aplicação nem a compatibilidade de dados.

## Integração com EKS {#eks-integration}

### Gerenciamento de Clusters EKS {#eks-cluster-management}

Use um kubeconfig temporário privado em vez de alterar o contexto atual global do desenvolvedor:

```typescript
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
const cluster = process.env.EKS_CLUSTER;
if (!cluster) throw new Error('Select EKS_CLUSTER');
const directory = await mkdtemp(path.join(os.tmpdir(), 'xec-eks-'));
const kubeconfig = path.join(directory, 'config');
try {
  await $`aws eks update-kubeconfig --name ${cluster} --kubeconfig ${kubeconfig} --alias xec-selected`;
  await $`kubectl --kubeconfig ${kubeconfig} --context xec-selected --namespace default get pods`;
} finally {
  await rm(directory, { recursive: true, force: true });
}
```

Os comandos acima são inspeções somente leitura do cluster após a configuração local de credenciais. Use a [receita de implantação no Kubernetes](../deployment/k8s-deploy.md) para uma transição explícita de release.

## CloudFormation/CDK {#cloudformationcdk}

### Gerenciamento de Stacks CloudFormation {#cloudformation-stack-management}

```typescript
const stack = process.env.CLOUDFORMATION_STACK;
if (!stack) throw new Error('Select CLOUDFORMATION_STACK');
await $`aws cloudformation validate-template --template-body file://infra/template.yaml`;
await $`aws cloudformation describe-stacks --stack-name ${stack} --query ${'Stacks[0].{Name:StackName,Status:StackStatus}'} --output json`;
```

A validação verifica a sintaxe do template, não a segurança das alterações propostas. Use o caminho de revisão e execução de change-set do projeto para mutações. Se o CDK for dono desse caminho, invoque o script travado do projeto CDK em vez de gerar outro modelo de infraestrutura no Xec.

## Monitoramento com CloudWatch {#monitoring-with-cloudwatch}

### Métricas e Alarmes do CloudWatch {#cloudwatch-metrics-and-alarms}

```typescript
const group = process.env.CLOUDWATCH_LOG_GROUP;
if (!group) throw new Error('Select CLOUDWATCH_LOG_GROUP');
const since = Date.now() - 15 * 60_000;
const count = (await $`aws logs filter-log-events --log-group-name ${group} --start-time ${since} --limit 100 --query ${'length(events)'} --output json`.json<unknown>());
console.log({ observedCount: count, since });
```

Esta é uma consulta diagnóstica limitada, não um contador durável de eventos. Configure filtros de métrica, limites de alarme e destinos de notificação na declaração de monitoramento.

## Configuração {#configuration}

### Configuração do Xec para AWS {#xec-configuration-for-aws}

```yaml
version: '1.0'
tasks:
  aws:identity:
    command: xec run scripts/aws-identity.ts
  aws:stage:
    command: xec run scripts/stage-artifact.ts
```

Salve os exemplos correspondentes nesses caminhos. Região, perfil e conta esperada são entradas explícitas; o Xec não seleciona silenciosamente uma conta de produção.

## Características de Desempenho {#performance-characteristics}

### Desempenho da API da AWS {#aws-api-performance}

Meça cada operação na região de destino. Uma solicitação assíncrona bem-sucedida pode apenas ter aceitado o trabalho; use o waiter apropriado e a aceitação da aplicação antes de relatar a conclusão.

### Tempos de Operação {#operation-timings}

Defina timeouts de operação acima do orçamento configurado para o waiter do provedor. Tentar novamente uma leitura é diferente de tentar novamente uma mutação parcialmente aceita; reconcilie primeiro o identificador de recurso/versão retornado.

## Melhores Práticas {#best-practices}

Valide conta, região e identidade do recurso antes da mutação. Prefira credenciais de curta duração baseadas em roles. Preserve artefatos imutáveis e revisões aceitas anteriormente. Mantenha as responsabilidades de infraestrutura e implantação de aplicações em suas declarações existentes.

## Solução de Problemas {#troubleshooting}

### Problemas Comuns {#common-issues}

Verifique o perfil selecionado, a região, a identidade do chamador e a API exata negada. Não amplie permissões não relacionadas, não desabilite o TLS nem oculte um waiter que falhou. Preserve o identificador da operação para diagnóstico.

## Receitas Relacionadas {#related-recipes}

- [Implantação de Site Estático](../deployment/static-site-deploy.md)
- [Implantação no Kubernetes](../deployment/k8s-deploy.md)
- [Backup e Restauração](../maintenance/backup-restore.md)

## Veja Também {#see-also}

- [Referência da AWS CLI](https://docs.aws.amazon.com/cli/latest/)
- [Motor de Execução](../../core/execution-engine/overview.md)
