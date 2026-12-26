---
title: "AWS 整合配方"
description: "透過 Xec 以明確的身分、目標與驗收機制使用 AWS CLI"
slug: "/zh-tw/docs/recipes/integration/aws-integration"
locale: "zh-tw"
canonicalId: "recipes/integration/aws-integration"
canonicalSha256: "9b0ff1596679ccc6"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# AWS 整合配方 {#aws-integration-recipe}

## 實作參考 {#implementation-reference}

Xec 透過 `packages/core/src/core/execution-engine.ts` 執行 AWS CLI 命令；它並未內建 AWS SDK，也不負責佈建雲端憑證。

## 概觀 {#overview}

安裝專案支援的 AWS CLI 並設定權限受限的角色/設定檔。請明確傳遞資源識別碼，並在初始請求成功後驗證非同步操作。以下範例為各自獨立的指令碼，而非單一的帳號佈建程式。

## AWS CLI 設定 {#aws-cli-setup}

### 基本 AWS 組態 {#basic-aws-configuration}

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

請使用提供者的角色/SSO/工作負載身分（workload-identity）流程。切勿將長期有效的金鑰寫入產生的專案檔案中。

## EC2 管理 {#ec2-management}

### EC2 執行個體操作 {#ec2-instance-operations}

```typescript
const instance = process.env.EC2_INSTANCE_ID;
if (!instance || !/^i-[a-f0-9]+$/.test(instance)) throw new Error('Select EC2_INSTANCE_ID');
await $`aws ec2 describe-instances --instance-ids ${instance} --query ${'Reservations[].Instances[].{Id:InstanceId,State:State.Name}'} --output json`;
```

在執行啟動/停止操作前，請先檢查確切的執行個體。執行個體的狀態並不等同於應用程式的健康檢查。請將資源佈建與不可逆的除役操作保留在專案經過審查的基礎架構宣告中。

## S3 操作 {#s3-operations}

### S3 儲存貯體管理 {#s3-bucket-management}

```typescript
const bucket = process.env.ARTIFACT_BUCKET;
const commit = process.env.RELEASE_COMMIT;
if (!bucket || !/^[a-z0-9][a-z0-9.-]+$/.test(bucket)) throw new Error('Select ARTIFACT_BUCKET');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Select a full RELEASE_COMMIT');
await $`aws s3api head-bucket --bucket ${bucket}`;
await $`npm run verify:release-artifact -- ${commit}`;
await $`aws s3 cp dist/ ${`s3://${bucket}/releases/${commit}/`} --recursive`;
```

儲存貯體的加密、存取政策與生命週期均為獨立佈建。上傳一個發布前綴（release prefix）並不授權刪除現有物件或啟用該發布版本。

## Lambda 函式 {#lambda-functions}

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

專案會在移動服務別名（serving alias）之前，先驗證 zip 檔案的執行時期/架構並叫用新的限定版本（qualified version）。請保留先前的別名目標以供復原使用。

## ECS/Fargate 部署 {#ecsfargate-deployment}

### ECS 任務管理 {#ecs-task-management}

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

在經過審查的任務定義（task definition）中宣告映像檔摘要（digest）、任務角色與網路設定。僅有穩定的排程狀態並無法證明應用程式的發布身分或資料相容性。

## EKS 整合 {#eks-integration}

### EKS 叢集管理 {#eks-cluster-management}

請使用私有的暫時性 kubeconfig，而非變更開發者全域的目前內容（current context）：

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

上述命令是在完成本地憑證組態後的唯讀叢集檢查作業。若需執行明確的發布轉換，請使用 [Kubernetes 部署配方](../deployment/k8s-deploy.md)。

## CloudFormation/CDK {#cloudformationcdk}

### CloudFormation 堆疊管理 {#cloudformation-stack-management}

```typescript
const stack = process.env.CLOUDFORMATION_STACK;
if (!stack) throw new Error('Select CLOUDFORMATION_STACK');
await $`aws cloudformation validate-template --template-body file://infra/template.yaml`;
await $`aws cloudformation describe-stacks --stack-name ${stack} --query ${'Stacks[0].{Name:StackName,Status:StackStatus}'} --output json`;
```

驗證僅會檢查範本語法，而非所提議變更的安全性。對於變更操作，請使用專案的變更集（change-set）審查與執行路徑。若該路徑由 CDK 擁有，請叫用已鎖定版本的 CDK 專案指令碼，而非在 Xec 中產生另一份基礎架構模型。

## 使用 CloudWatch 進行監控 {#monitoring-with-cloudwatch}

### CloudWatch 指標與警示 {#cloudwatch-metrics-and-alarms}

```typescript
const group = process.env.CLOUDWATCH_LOG_GROUP;
if (!group) throw new Error('Select CLOUDWATCH_LOG_GROUP');
const since = Date.now() - 15 * 60_000;
const count = (await $`aws logs filter-log-events --log-group-name ${group} --start-time ${since} --limit 100 --query ${'length(events)'} --output json`.json<unknown>());
console.log({ observedCount: count, since });
```

這是一項有界限的診斷查詢，而非持久性的事件計數器。請在監控宣告中設定指標篩選條件、警示閾值與通知目的地。

## 組態 {#configuration}

### 用於 AWS 的 Xec 組態 {#xec-configuration-for-aws}

```yaml
version: '1.0'
tasks:
  aws:identity:
    command: xec run scripts/aws-identity.ts
  aws:stage:
    command: xec run scripts/stage-artifact.ts
```

將對應的範例儲存於這些路徑下。區域（region）、設定檔（profile）與預期帳號皆為明確輸入；Xec 不會暗中選取正式環境帳號。

## 效能特性 {#performance-characteristics}

### AWS API 效能 {#aws-api-performance}

在目標區域中量測每項操作。成功的非同步請求可能僅表示系統已受理該工作；在回報完成之前，請使用適當的 waiter 與應用程式驗收檢查。

### 操作逾時設定 {#operation-timings}

將操作逾時時間設定為高於提供者 waiter 所設定的預算。重試唯讀操作與重試已部分受理的變更操作截然不同；請先協調並確認其傳回的資源/版本識別碼。

## 最佳實踐 {#best-practices}

在變更狀態前，先驗證帳號、區域與資源識別碼。優先使用基於角色的短期有效憑證。保留不可變成品與先前已驗收的修訂版。將基礎架構與應用程式部署的職責保留在各自既有的宣告中。

## 疑難排解 {#troubleshooting}

### 常見問題 {#common-issues}

檢查所選取的設定檔、區域、呼叫端身分以及確切被拒絕的 API。切勿放寬無關的權限、停用 TLS 或隱藏失敗的 waiter。請保留操作識別碼以供診斷之用。

## 相關配方 {#related-recipes}

- [靜態網站部署](../deployment/static-site-deploy.md)
- [Kubernetes 部署](../deployment/k8s-deploy.md)
- [備份與還原](../maintenance/backup-restore.md)

## 延伸閱讀 {#see-also}

- [AWS CLI 參考文件](https://docs.aws.amazon.com/cli/latest/)
- [執行引擎](../../core/execution-engine/overview.md)
