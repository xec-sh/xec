---
title: "Рецепт інтеграції з AWS"
description: "Використання AWS CLI через Xec із явною ідентичністю, цілями та прийманням результатів"
slug: "/uk/docs/recipes/integration/aws-integration"
locale: "uk"
canonicalId: "recipes/integration/aws-integration"
canonicalSha256: "9b0ff1596679ccc6"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Рецепт інтеграції з AWS {#aws-integration-recipe}

## Посилання на реалізацію {#implementation-reference}

Xec виконує команди AWS CLI через `packages/core/src/core/execution-engine.ts`; він не містить вбудованого AWS SDK і не створює хмарні облікові дані.

## Огляд {#overview}

Встановіть підтримувану проєктом версію AWS CLI та налаштуйте обмежену роль або профіль. Передавайте ідентифікатори ресурсів явно та перевіряйте асинхронні операції після того, як початковий запит завершився успішно. Наведені нижче приклади є окремими скриптами, а не єдиною програмою для підготовки облікового запису.

## Налаштування AWS CLI {#aws-cli-setup}

### Базова конфігурація AWS {#basic-aws-configuration}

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

Використовуйте процес ролей, SSO або ідентифікації робочого навантаження (workload identity) провайдера. Не записуйте довготривалі ключі до згенерованих файлів проєкту.

## Керування EC2 {#ec2-management}

### Операції з інстансами EC2 {#ec2-instance-operations}

```typescript
const instance = process.env.EC2_INSTANCE_ID;
if (!instance || !/^i-[a-f0-9]+$/.test(instance)) throw new Error('Select EC2_INSTANCE_ID');
await $`aws ec2 describe-instances --instance-ids ${instance} --query ${'Reservations[].Instances[].{Id:InstanceId,State:State.Name}'} --output json`;
```

Перевіряйте точні інстанси перед операцією запуску або зупинки. Стан інстанса не є перевіркою працездатності застосунку. Зберігайте підготовку інфраструктури та її незворотне виведення з експлуатації в перевіреній декларації інфраструктури проєкту.

## Операції з S3 {#s3-operations}

### Керування бакетами S3 {#s3-bucket-management}

```typescript
const bucket = process.env.ARTIFACT_BUCKET;
const commit = process.env.RELEASE_COMMIT;
if (!bucket || !/^[a-z0-9][a-z0-9.-]+$/.test(bucket)) throw new Error('Select ARTIFACT_BUCKET');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Select a full RELEASE_COMMIT');
await $`aws s3api head-bucket --bucket ${bucket}`;
await $`npm run verify:release-artifact -- ${commit}`;
await $`aws s3 cp dist/ ${`s3://${bucket}/releases/${commit}/`} --recursive`;
```

Шифрування бакета, політика доступу та життєвий цикл налаштовуються окремо. Завантаження префікса релізу не надає права видаляти наявні об'єкти або активувати цей реліз.

## Функції Lambda {#lambda-functions}

### Розгортання Lambda {#lambda-deployment}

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

Проєкт перевіряє середовище виконання та архітектуру zip-архіву й викликає нову кваліфіковану версію перед переміщенням робочого псевдоніма (alias). Зберігайте попередню ціль псевдоніма для відновлення.

## Розгортання ECS/Fargate {#ecsfargate-deployment}

### Керування завданнями ECS {#ecs-task-management}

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

Оголошуйте дайджест образу, роль завдання та мережу в перевіреному визначенні завдання (task definition). Саме лише стабільне планування запуску не доводить ідентичність релізу застосунку чи сумісність даних.

## Інтеграція з EKS {#eks-integration}

### Керування кластерами EKS {#eks-cluster-management}

Використовуйте приватний тимчасовий kubeconfig замість зміни глобального поточного контексту розробника:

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

Наведені вище команди виконують інспектування кластера лише для читання після локального налаштування облікових даних. Для явного переходу між релізами використовуйте [рецепт розгортання в Kubernetes](../deployment/k8s-deploy.md).

## CloudFormation/CDK {#cloudformationcdk}

### Керування стеками CloudFormation {#cloudformation-stack-management}

```typescript
const stack = process.env.CLOUDFORMATION_STACK;
if (!stack) throw new Error('Select CLOUDFORMATION_STACK');
await $`aws cloudformation validate-template --template-body file://infra/template.yaml`;
await $`aws cloudformation describe-stacks --stack-name ${stack} --query ${'Stacks[0].{Name:StackName,Status:StackStatus}'} --output json`;
```

Валідація перевіряє синтаксис шаблону, а не безпечність запропонованих змін. Для мутацій використовуйте прийнятий у проєкті процес перегляду та виконання наборів змін (change-set). Якщо цим шляхом керує CDK, викликайте зафіксований скрипт проєкту CDK, а не створюйте ще одну модель інфраструктури в Xec.

## Моніторинг за допомогою CloudWatch {#monitoring-with-cloudwatch}

### Метрики та сповіщення CloudWatch {#cloudwatch-metrics-and-alarms}

```typescript
const group = process.env.CLOUDWATCH_LOG_GROUP;
if (!group) throw new Error('Select CLOUDWATCH_LOG_GROUP');
const since = Date.now() - 15 * 60_000;
const count = (await $`aws logs filter-log-events --log-group-name ${group} --start-time ${since} --limit 100 --query ${'length(events)'} --output json`.json<unknown>());
console.log({ observedCount: count, since });
```

Це обмежений діагностичний запит, а не постійний лічильник подій. Налаштовуйте фільтри метрик, пороги сповіщень і призначення повідомлень у декларації моніторингу.

## Конфігурація {#configuration}

### Конфігурація Xec для AWS {#xec-configuration-for-aws}

```yaml
version: '1.0'
tasks:
  aws:identity:
    command: xec run scripts/aws-identity.ts
  aws:stage:
    command: xec run scripts/stage-artifact.ts
```

Збережіть відповідні приклади за цими шляхами. Регіон, профіль та очікуваний обліковий запис є явними вхідними даними; Xec не обирає продакшн-акаунт мовчки.

## Характеристики продуктивності {#performance-characteristics}

### Продуктивність AWS API {#aws-api-performance}

Вимірюйте кожну операцію в цільовому регіоні. Успішний асинхронний запит може означати лише те, що роботу прийнято в чергу; перед тим як звітувати про завершення, скористайтеся відповідним засобом очікування (waiter) і виконайте приймальну перевірку застосунку.

### Часові параметри операцій {#operation-timings}

Задавайте тайм-аути операцій вищими за налаштований бюджет засобу очікування провайдера. Повторна спроба читання відрізняється від повторної спроби частково прийнятої мутації; спершу узгодьте повернутий нею ідентифікатор ресурсу або версії.

## Найкращі практики {#best-practices}

Перевіряйте обліковий запис, регіон та ідентифікатор ресурсу перед мутацією. Надавайте перевагу короткочасним обліковим даним на основі ролей. Зберігайте незмінні артефакти та раніше прийняті ревізії. Тримайте відповідальність за інфраструктуру та розгортання застосунку в їхніх наявних деклараціях.

## Усунення несправностей {#troubleshooting}

### Поширені проблеми {#common-issues}

Перевірте вибраний профіль, регіон, ідентичність абонента (caller identity) і точну відхилену операцію API. Не розширюйте непов'язані дозволи, не вимикайте TLS і не приховуйте збій засобу очікування. Зберігайте ідентифікатор операції для діагностики.

## Пов'язані рецепти {#related-recipes}

- [Розгортання статичного сайту](../deployment/static-site-deploy.md)
- [Розгортання в Kubernetes](../deployment/k8s-deploy.md)
- [Резервне копіювання та відновлення](../maintenance/backup-restore.md)

## Див. також {#see-also}

- [Довідник AWS CLI](https://docs.aws.amazon.com/cli/latest/)
- [Рушій виконання](../../core/execution-engine/overview.md)
