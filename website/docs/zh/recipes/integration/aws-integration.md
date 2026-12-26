---
title: "AWS 集成方案"
description: "通过 Xec 使用具备显式身份、目标与验收机制的 AWS CLI"
slug: "/zh/docs/recipes/integration/aws-integration"
locale: "zh"
canonicalId: "recipes/integration/aws-integration"
canonicalSha256: "9b0ff1596679ccc6"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# AWS 集成方案 {#aws-integration-recipe}

## 实现参考 {#implementation-reference}

Xec 通过 `packages/core/src/core/execution-engine.ts` 执行 AWS CLI 命令；它既不捆绑 AWS SDK，也不负责下发云凭据。

## 概述 {#overview}

安装项目受支持的 AWS CLI，并配置受限的角色或配置文件（profile）。显式传入资源标识，并在初始请求成功后验证异步操作。以下示例是各自独立的脚本，而非单个账号的统一置备程序。

## AWS CLI 设置 {#aws-cli-setup}

### 基础 AWS 配置 {#basic-aws-configuration}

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

请使用服务商的角色、SSO 或工作负载身份（workload identity）流程。切勿将长期密钥写入生成的项目文件中。

## EC2 管理 {#ec2-management}

### EC2 实例操作 {#ec2-instance-operations}

```typescript
const instance = process.env.EC2_INSTANCE_ID;
if (!instance || !/^i-[a-f0-9]+$/.test(instance)) throw new Error('Select EC2_INSTANCE_ID');
await $`aws ec2 describe-instances --instance-ids ${instance} --query ${'Reservations[].Instances[].{Id:InstanceId,State:State.Name}'} --output json`;
```

在执行启动或停止操作前检查确切的实例。实例状态并不代表应用健康检查。请将置备和不可逆的销毁保留在项目经过审查的基础设施声明中。

## S3 操作 {#s3-operations}

### S3 存储桶管理 {#s3-bucket-management}

```typescript
const bucket = process.env.ARTIFACT_BUCKET;
const commit = process.env.RELEASE_COMMIT;
if (!bucket || !/^[a-z0-9][a-z0-9.-]+$/.test(bucket)) throw new Error('Select ARTIFACT_BUCKET');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Select a full RELEASE_COMMIT');
await $`aws s3api head-bucket --bucket ${bucket}`;
await $`npm run verify:release-artifact -- ${commit}`;
await $`aws s3 cp dist/ ${`s3://${bucket}/releases/${commit}/`} --recursive`;
```

存储桶的加密、访问策略和生命周期应单独置备。上传发布前缀并不代表有权删除现有对象或激活该发布。

## Lambda 函数 {#lambda-functions}

### Lambda 部署 {#lambda-deployment}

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

项目在移动服务别名之前，会先校验 zip 包的运行时/架构并调用新的限定版本。请保留先前的别名目标以便恢复。

## ECS/Fargate 部署 {#ecsfargate-deployment}

### ECS 任务管理 {#ecs-task-management}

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

在经过审查的任务定义中声明镜像摘要、任务角色和网络配置。仅凭调度稳定并不能证明应用的发布标识或数据兼容性。

## EKS 集成 {#eks-integration}

### EKS 集群管理 {#eks-cluster-management}

使用私有的临时 kubeconfig，而不是修改开发者全局的当前上下文：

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

上述命令是在完成本地凭据配置后执行的只读集群检查。如需执行显式的发布切换，请使用 [Kubernetes 部署方案](../deployment/k8s-deploy.md)。

## CloudFormation/CDK {#cloudformationcdk}

### CloudFormation 堆栈管理 {#cloudformation-stack-management}

```typescript
const stack = process.env.CLOUDFORMATION_STACK;
if (!stack) throw new Error('Select CLOUDFORMATION_STACK');
await $`aws cloudformation validate-template --template-body file://infra/template.yaml`;
await $`aws cloudformation describe-stacks --stack-name ${stack} --query ${'Stacks[0].{Name:StackName,Status:StackStatus}'} --output json`;
```

模板校验检查的是模板语法，而非所提议变更的安全性。对于变更操作，请使用项目的变更集审查与执行路径。如果该路径由 CDK 负责，请调用锁定的 CDK 项目脚本，而不是在 Xec 中另行生成一套基础设施模型。

## 使用 CloudWatch 进行监控 {#monitoring-with-cloudwatch}

### CloudWatch 指标与告警 {#cloudwatch-metrics-and-alarms}

```typescript
const group = process.env.CLOUDWATCH_LOG_GROUP;
if (!group) throw new Error('Select CLOUDWATCH_LOG_GROUP');
const since = Date.now() - 15 * 60_000;
const count = (await $`aws logs filter-log-events --log-group-name ${group} --start-time ${since} --limit 100 --query ${'length(events)'} --output json`.json<unknown>());
console.log({ observedCount: count, since });
```

这是一个有界的诊断查询，而不是持久的事件计数器。请在监控声明中配置指标过滤器、告警阈值和通知目标。

## 配置 {#configuration}

### 面向 AWS 的 Xec 配置 {#xec-configuration-for-aws}

```yaml
version: '1.0'
tasks:
  aws:identity:
    command: xec run scripts/aws-identity.ts
  aws:stage:
    command: xec run scripts/stage-artifact.ts
```

将相应的示例保存在这些路径下。区域、profile 和预期账号均为显式输入；Xec 不会静默选择生产账号。

## 性能特征 {#performance-characteristics}

### AWS API 性能 {#aws-api-performance}

请在目标区域中实际测量每项操作。异步请求成功可能仅表示工作已被受理；在报告完成之前，请使用恰当的 waiter 和应用验收检查。

### 操作超时设置 {#operation-timings}

将操作超时时间设在高于服务商 waiter 配置预算的水平。重试读取操作不同于重试部分受理的变更操作；在重试变更前，请先核对已返回的资源或版本标识。

## 最佳实践 {#best-practices}

在执行变更前校验账号、区域和资源标识。优先使用基于角色的短期凭据。保留不可变产物和先前已验收的修订版本。将基础设施部署和应用部署的职责各自保留在现有的声明中。

## 故障排查 {#troubleshooting}

### 常见问题 {#common-issues}

检查所选 profile、区域、调用方身份以及被拒绝的具体 API。不要放宽无关权限、禁用 TLS 或隐藏失败的 waiter。保留操作标识以便诊断。

## 相关方案 {#related-recipes}

- [静态站点部署](../deployment/static-site-deploy.md)
- [Kubernetes 部署](../deployment/k8s-deploy.md)
- [备份与恢复](../maintenance/backup-restore.md)

## 另请参阅 {#see-also}

- [AWS CLI 参考](https://docs.aws.amazon.com/cli/latest/)
- [执行引擎](../../core/execution-engine/overview.md)
