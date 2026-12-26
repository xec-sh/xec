---
title: "AWS 통합 레시피"
description: "명시적 자격 증명, 대상 및 승인 절차를 통해 Xec으로 AWS CLI 사용하기"
slug: "/ko/docs/recipes/integration/aws-integration"
locale: "ko"
canonicalId: "recipes/integration/aws-integration"
canonicalSha256: "9b0ff1596679ccc6"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# AWS 통합 레시피 {#aws-integration-recipe}

## 구현 참조 {#implementation-reference}

Xec은 `packages/core/src/core/execution-engine.ts`를 통해 AWS CLI 명령을 실행합니다. AWS SDK를 번들링하거나 클라우드 자격 증명을 프로비저닝하지 않습니다.

## 개요 {#overview}

프로젝트에서 지원하는 AWS CLI를 설치하고 제한된 역할/프로필을 구성하세요. 리소스 식별자를 명시적으로 전달하고 초기 요청이 성공한 후 비동기 작업을 검증하세요. 아래 예제는 단일 계정 프로비저닝 프로그램이 아니라 개별 스크립트입니다.

## AWS CLI 설정 {#aws-cli-setup}

### 기본 AWS 구성 {#basic-aws-configuration}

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

공급자의 역할/SSO/워크로드 ID 흐름을 사용하세요. 생성된 프로젝트 파일에 장기 키를 기록하지 마세요.

## EC2 관리 {#ec2-management}

### EC2 인스턴스 작업 {#ec2-instance-operations}

```typescript
const instance = process.env.EC2_INSTANCE_ID;
if (!instance || !/^i-[a-f0-9]+$/.test(instance)) throw new Error('Select EC2_INSTANCE_ID');
await $`aws ec2 describe-instances --instance-ids ${instance} --query ${'Reservations[].Instances[].{Id:InstanceId,State:State.Name}'} --output json`;
```

시작/중지 작업 전에 정확한 인스턴스를 검사하세요. 인스턴스 상태는 애플리케이션 상태 확인이 아닙니다. 프로비저닝과 되돌릴 수 없는 폐기는 프로젝트의 검토된 인프라 선언에 유지하세요.

## S3 작업 {#s3-operations}

### S3 버킷 관리 {#s3-bucket-management}

```typescript
const bucket = process.env.ARTIFACT_BUCKET;
const commit = process.env.RELEASE_COMMIT;
if (!bucket || !/^[a-z0-9][a-z0-9.-]+$/.test(bucket)) throw new Error('Select ARTIFACT_BUCKET');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Select a full RELEASE_COMMIT');
await $`aws s3api head-bucket --bucket ${bucket}`;
await $`npm run verify:release-artifact -- ${commit}`;
await $`aws s3 cp dist/ ${`s3://${bucket}/releases/${commit}/`} --recursive`;
```

버킷의 암호화, 액세스 정책 및 수명 주기는 별도로 프로비저닝됩니다. 릴리스 접두사를 업로드한다고 해서 기존 객체를 삭제하거나 해당 릴리스를 활성화할 권한이 부여되는 것은 아닙니다.

## Lambda 함수 {#lambda-functions}

### Lambda 배포 {#lambda-deployment}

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

프로젝트는 서비스 별칭(alias)을 이동하기 전에 zip의 런타임/아키텍처를 검증하고 새 정규화된 버전을 호출합니다. 복구를 위해 이전 별칭 대상을 유지하세요.

## ECS/Fargate 배포 {#ecsfargate-deployment}

### ECS 작업 관리 {#ecs-task-management}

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

검토된 작업 정의에 이미지 다이제스트, 작업 역할 및 네트워크를 선언하세요. 안정적인 스케줄링만으로는 애플리케이션의 릴리스 식별자나 데이터 호환성이 증명되지 않습니다.

## EKS 통합 {#eks-integration}

### EKS 클러스터 관리 {#eks-cluster-management}

개발자의 전역 현재 컨텍스트를 변경하는 대신 비공개 임시 kubeconfig를 사용하세요:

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

위의 명령은 로컬 자격 증명 구성 후 수행하는 읽기 전용 클러스터 검사입니다. 명시적 릴리스 전환에는 [Kubernetes 배포 레시피](../deployment/k8s-deploy.md)를 사용하세요.

## CloudFormation/CDK {#cloudformationcdk}

### CloudFormation 스택 관리 {#cloudformation-stack-management}

```typescript
const stack = process.env.CLOUDFORMATION_STACK;
if (!stack) throw new Error('Select CLOUDFORMATION_STACK');
await $`aws cloudformation validate-template --template-body file://infra/template.yaml`;
await $`aws cloudformation describe-stacks --stack-name ${stack} --query ${'Stacks[0].{Name:StackName,Status:StackStatus}'} --output json`;
```

검증은 제안된 변경 사항의 안전성이 아니라 템플릿 구문을 확인합니다. 변경 작업에는 프로젝트의 변경 세트(change-set) 검토 및 실행 경로를 사용하세요. CDK가 해당 경로를 소유하는 경우 Xec에서 다른 인프라 모델을 생성하는 대신 잠금된 CDK 프로젝트 스크립트를 호출하세요.

## CloudWatch를 통한 모니터링 {#monitoring-with-cloudwatch}

### CloudWatch 지표 및 알람 {#cloudwatch-metrics-and-alarms}

```typescript
const group = process.env.CLOUDWATCH_LOG_GROUP;
if (!group) throw new Error('Select CLOUDWATCH_LOG_GROUP');
const since = Date.now() - 15 * 60_000;
const count = (await $`aws logs filter-log-events --log-group-name ${group} --start-time ${since} --limit 100 --query ${'length(events)'} --output json`.json<unknown>());
console.log({ observedCount: count, since });
```

이는 영구적인 이벤트 카운터가 아니라 제한된 진단 쿼리입니다. 모니터링 선언에서 지표 필터, 알람 임계값 및 알림 대상을 구성하세요.

## 구성 {#configuration}

### AWS용 Xec 구성 {#xec-configuration-for-aws}

```yaml
version: '1.0'
tasks:
  aws:identity:
    command: xec run scripts/aws-identity.ts
  aws:stage:
    command: xec run scripts/stage-artifact.ts
```

해당 경로 아래에 해당 예제를 저장하세요. 리전, 프로필 및 예상 계정은 명시적 입력입니다. Xec은 프로덕션 계정을 조용히 선택하지 않습니다.

## 성능 특성 {#performance-characteristics}

### AWS API 성능 {#aws-api-performance}

대상 리전에서 각 작업을 측정하세요. 성공한 비동기 요청은 작업이 수락되었음을 의미할 뿐일 수 있으므로, 완료를 보고하기 전에 적절한 대기자(waiter)와 애플리케이션 승인을 사용하세요.

### 작업 시간 초과 {#operation-timings}

공급자 대기자의 구성된 예산보다 높게 작업 시간 초과를 설정하세요. 읽기 재시도는 부분적으로 수락된 변경 작업 재시도와 다르므로 반환된 리소스/버전 식별자를 먼저 조정(reconcile)하세요.

## 모범 사례 {#best-practices}

변경 전에 계정, 리전 및 리소스 식별자를 검증하세요. 역할 기반의 단기 자격 증명을 선호하세요. 불변 아티팩트와 이전에 승인된 수정 버전을 유지하세요. 인프라 및 애플리케이션 배포 책임은 기존 선언에 유지하세요.

## 문제 해결 {#troubleshooting}

### 일반적인 문제 {#common-issues}

선택한 프로필, 리전, 호출자 ID 및 거부된 정확한 API를 확인하세요. 관련 없는 권한을 넓히거나, TLS를 비활성화하거나, 실패한 대기자를 숨기지 마세요. 진단을 위해 작업 식별자를 유지하세요.

## 관련 레시피 {#related-recipes}

- [정적 사이트 배포](../deployment/static-site-deploy.md)
- [Kubernetes 배포](../deployment/k8s-deploy.md)
- [백업 및 복원](../maintenance/backup-restore.md)

## 함께 보기 {#see-also}

- [AWS CLI 참조](https://docs.aws.amazon.com/cli/latest/)
- [실행 엔진](../../core/execution-engine/overview.md)
