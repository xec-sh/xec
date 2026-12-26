---
title: "Рецепт интеграции с AWS"
description: "Использование AWS CLI через Xec с явной идентификацией, целями и проверкой готовности"
slug: "/ru/docs/recipes/integration/aws-integration"
locale: "ru"
canonicalId: "recipes/integration/aws-integration"
canonicalSha256: "9b0ff1596679ccc6"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Рецепт интеграции с AWS {#aws-integration-recipe}

## Ссылка на реализацию {#implementation-reference}

Xec выполняет команды AWS CLI через `packages/core/src/core/execution-engine.ts`; он не включает в себя AWS SDK и не выдаёт облачные учётные данные.

## Обзор {#overview}

Установите поддерживаемую в проекте версию AWS CLI и настройте роль или профиль с ограниченными правами. Передавайте идентификаторы ресурсов явно и проверяйте асинхронные операции уже после успеха первичного запроса. Приведённые ниже примеры — это отдельные скрипты, а не единая программа инициализации аккаунта.

## Настройка AWS CLI {#aws-cli-setup}

### Базовая конфигурация AWS {#basic-aws-configuration}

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

Используйте механизм ролей, SSO или workload identity провайдера. Не записывайте долгоживущие ключи в генерируемые файлы проекта.

## Управление EC2 {#ec2-management}

### Операции с инстансами EC2 {#ec2-instance-operations}

```typescript
const instance = process.env.EC2_INSTANCE_ID;
if (!instance || !/^i-[a-f0-9]+$/.test(instance)) throw new Error('Select EC2_INSTANCE_ID');
await $`aws ec2 describe-instances --instance-ids ${instance} --query ${'Reservations[].Instances[].{Id:InstanceId,State:State.Name}'} --output json`;
```

Проверяйте точные идентификаторы инстансов перед операцией запуска или остановки. Состояние инстанса не является проверкой работоспособности приложения. Храните создание инфраструктуры и необратимое удаление ресурсов в просматриваемой декларации инфраструктуры проекта.

## Операции с S3 {#s3-operations}

### Управление бакетами S3 {#s3-bucket-management}

```typescript
const bucket = process.env.ARTIFACT_BUCKET;
const commit = process.env.RELEASE_COMMIT;
if (!bucket || !/^[a-z0-9][a-z0-9.-]+$/.test(bucket)) throw new Error('Select ARTIFACT_BUCKET');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Select a full RELEASE_COMMIT');
await $`aws s3api head-bucket --bucket ${bucket}`;
await $`npm run verify:release-artifact -- ${commit}`;
await $`aws s3 cp dist/ ${`s3://${bucket}/releases/${commit}/`} --recursive`;
```

Шифрование, политика доступа и жизненный цикл бакета настраиваются отдельно. Загрузка префикса релиза не даёт права удалять существующие объекты или активировать этот релиз.

## Функции Lambda {#lambda-functions}

### Развёртывание Lambda {#lambda-deployment}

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

Проект проверяет среду выполнения и архитектуру zip-архива и вызывает новую версионированную публикацию до переключения обслуживающего псевдонима (alias). Сохраняйте предыдущую цель псевдонима для восстановления.

## Развёртывание в ECS/Fargate {#ecsfargate-deployment}

### Управление задачами ECS {#ecs-task-management}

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

Объявляйте дайджест образа, роль задачи и сеть в проверенном определении задачи (task definition). Один лишь стабильный запуск планировщиком не доказывает идентичность релиза приложения или совместимость данных.

## Интеграция с EKS {#eks-integration}

### Управление кластером EKS {#eks-cluster-management}

Используйте изолированный временный `kubeconfig` вместо изменения глобального текущего контекста разработчика:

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

Приведённые выше команды выполняют только чтение для инспекции кластера после локальной настройки учётных данных. Для явного переключения релиза используйте [рецепт развёртывания в Kubernetes](../deployment/k8s-deploy.md).

## CloudFormation/CDK {#cloudformationcdk}

### Управление стеками CloudFormation {#cloudformation-stack-management}

```typescript
const stack = process.env.CLOUDFORMATION_STACK;
if (!stack) throw new Error('Select CLOUDFORMATION_STACK');
await $`aws cloudformation validate-template --template-body file://infra/template.yaml`;
await $`aws cloudformation describe-stacks --stack-name ${stack} --query ${'Stacks[0].{Name:StackName,Status:StackStatus}'} --output json`;
```

Валидация проверяет синтаксис шаблона, а не безопасность предлагаемых изменений. Для внесения изменений используйте принятый в проекте процесс проверки и применения change-set. Если этим процессом владеет CDK, вызывайте зафиксированный скрипт CDK-проекта, а не генерируйте ещё одну модель инфраструктуры в Xec.

## Мониторинг с помощью CloudWatch {#monitoring-with-cloudwatch}

### Метрики и оповещения CloudWatch {#cloudwatch-metrics-and-alarms}

```typescript
const group = process.env.CLOUDWATCH_LOG_GROUP;
if (!group) throw new Error('Select CLOUDWATCH_LOG_GROUP');
const since = Date.now() - 15 * 60_000;
const count = (await $`aws logs filter-log-events --log-group-name ${group} --start-time ${since} --limit 100 --query ${'length(events)'} --output json`.json<unknown>());
console.log({ observedCount: count, since });
```

Это ограниченный по окну диагностический запрос, а не надёжный счётчик событий. Фильтры метрик, пороги срабатывания оповещений (alarms) и получателей уведомлений настраивайте в декларации мониторинга.

## Конфигурация {#configuration}

### Конфигурация Xec для AWS {#xec-configuration-for-aws}

```yaml
version: '1.0'
tasks:
  aws:identity:
    command: xec run scripts/aws-identity.ts
  aws:stage:
    command: xec run scripts/stage-artifact.ts
```

Сохраните соответствующие примеры по этим путям. Регион, профиль и ожидаемый аккаунт являются явными входными параметрами; Xec не выбирает продакшен-аккаунт неявно.

## Характеристики производительности {#performance-characteristics}

### Производительность AWS API {#aws-api-performance}

Замеряйте каждую операцию в целевом регионе. Успешный асинхронный запрос может означать лишь то, что работа принята в очередь; используйте подходящий waiter и проверку готовности приложения, прежде чем сообщать о завершении.

### Таймауты операций {#operation-timings}

Задавайте таймауты операций выше настроенного бюджета времени waiter-а провайдера. Повторная попытка чтения отличается от повтора частично принятой мутации: сначала согласуйте состояние по возвращённому идентификатору ресурса или версии.

## Лучшие практики {#best-practices}

Проверяйте аккаунт, регион и идентификатор ресурса перед внесением изменений. Предпочитайте краткоживущие учётные данные на основе ролей. Сохраняйте неизменяемые артефакты и ранее принятые ревизии. Держите обязанности по управлению инфраструктурой и развёртыванию приложений в их существующих декларациях.

## Устранение неполадок {#troubleshooting}

### Частые проблемы {#common-issues}

Проверяйте выбранный профиль, регион, идентификатор вызывающей стороны и конкретный отклонённый вызов API. Не расширяйте несвязанные права доступа, не отключайте TLS и не скрывайте сбой waiter-а. Сохраняйте идентификатор операции для диагностики.

## Связанные рецепты {#related-recipes}

- [Развёртывание статических сайтов](../deployment/static-site-deploy.md)
- [Развёртывание в Kubernetes](../deployment/k8s-deploy.md)
- [Резервное копирование и восстановление](../maintenance/backup-restore.md)

## См. также {#see-also}

- [Справочник AWS CLI](https://docs.aws.amazon.com/cli/latest/)
- [Движок выполнения](../../core/execution-engine/overview.md)
