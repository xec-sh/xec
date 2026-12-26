---
title: "Công thức tích hợp AWS"
description: "Sử dụng AWS CLI thông qua Xec với danh tính, target và bước chấp nhận tường minh"
slug: "/vi/docs/recipes/integration/aws-integration"
locale: "vi"
canonicalId: "recipes/integration/aws-integration"
canonicalSha256: "9b0ff1596679ccc6"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Công thức tích hợp AWS {#aws-integration-recipe}

## Tham chiếu triển khai {#implementation-reference}

Xec thực thi các lệnh AWS CLI thông qua `packages/core/src/core/execution-engine.ts`; Xec không đóng gói sẵn AWS SDK hay cấp phát thông tin xác thực đám mây.

## Tổng quan {#overview}

Cài đặt phiên bản AWS CLI được dự án hỗ trợ và cấu hình một role/profile giới hạn quyền. Truyền danh tính tài nguyên một cách tường minh và xác minh các thao tác bất đồng bộ sau khi yêu cầu ban đầu thành công. Các ví dụ dưới đây là những script riêng lẻ, không phải một chương trình cấp phát tài khoản đơn nhất.

## Thiết lập AWS CLI {#aws-cli-setup}

### Cấu hình AWS cơ bản {#basic-aws-configuration}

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

Sử dụng luồng role/SSO/workload-identity của nhà cung cấp. Không ghi các khóa dài hạn vào các tệp dự án được tạo ra.

## Quản lý EC2 {#ec2-management}

### Thao tác với máy ảo EC2 {#ec2-instance-operations}

```typescript
const instance = process.env.EC2_INSTANCE_ID;
if (!instance || !/^i-[a-f0-9]+$/.test(instance)) throw new Error('Select EC2_INSTANCE_ID');
await $`aws ec2 describe-instances --instance-ids ${instance} --query ${'Reservations[].Instances[].{Id:InstanceId,State:State.Name}'} --output json`;
```

Kiểm tra chính xác các máy ảo trước khi thực hiện thao tác bật/tắt. Trạng thái của máy ảo không phải là bước kiểm tra sức khỏe của ứng dụng. Giữ việc cấp phát và thu hồi không thể đảo ngược trong phần khai báo hạ tầng đã rà soát của dự án.

## Thao tác với S3 {#s3-operations}

### Quản lý S3 Bucket {#s3-bucket-management}

```typescript
const bucket = process.env.ARTIFACT_BUCKET;
const commit = process.env.RELEASE_COMMIT;
if (!bucket || !/^[a-z0-9][a-z0-9.-]+$/.test(bucket)) throw new Error('Select ARTIFACT_BUCKET');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Select a full RELEASE_COMMIT');
await $`aws s3api head-bucket --bucket ${bucket}`;
await $`npm run verify:release-artifact -- ${commit}`;
await $`aws s3 cp dist/ ${`s3://${bucket}/releases/${commit}/`} --recursive`;
```

Mã hóa, chính sách truy cập và vòng đời của bucket được cấp phát riêng biệt. Việc tải lên một tiền tố phát hành không cấp quyền xóa các đối tượng hiện có hay kích hoạt bản phát hành đó.

## Hàm Lambda {#lambda-functions}

### Triển khai Lambda {#lambda-deployment}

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

Dự án xác minh runtime/kiến trúc của gói zip và gọi thử phiên bản đã định danh mới trước khi chuyển alias phục vụ. Giữ lại target alias trước đó để phục hồi.

## Triển khai ECS/Fargate {#ecsfargate-deployment}

### Quản lý tác vụ ECS {#ecs-task-management}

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

Khai báo digest của image, task role và mạng trong định nghĩa tác vụ đã được rà soát. Riêng việc lập lịch ổn định không chứng minh được danh tính phát hành hay tính tương thích dữ liệu của ứng dụng.

## Tích hợp EKS {#eks-integration}

### Quản lý cụm EKS {#eks-cluster-management}

Sử dụng một kubeconfig tạm thời riêng biệt thay vì thay đổi context hiện tại toàn cục của nhà phát triển:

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

Các lệnh trên chỉ là thao tác kiểm tra cụm ở chế độ chỉ đọc sau khi cấu hình thông tin xác thực cục bộ. Sử dụng [công thức triển khai Kubernetes](../deployment/k8s-deploy.md) để thực hiện chuyển đổi bản phát hành tường minh.

## CloudFormation/CDK {#cloudformationcdk}

### Quản lý Stack CloudFormation {#cloudformation-stack-management}

```typescript
const stack = process.env.CLOUDFORMATION_STACK;
if (!stack) throw new Error('Select CLOUDFORMATION_STACK');
await $`aws cloudformation validate-template --template-body file://infra/template.yaml`;
await $`aws cloudformation describe-stacks --stack-name ${stack} --query ${'Stacks[0].{Name:StackName,Status:StackStatus}'} --output json`;
```

Bước kiểm tra tính hợp lệ (validation) chỉ kiểm tra cú pháp template, không kiểm tra mức độ an toàn của các thay đổi được đề xuất. Sử dụng luồng rà soát và thực thi change-set của dự án cho các thao tác thay đổi. Nếu CDK sở hữu luồng đó, hãy gọi script dự án CDK đã khóa thay vì tạo một mô hình hạ tầng khác trong Xec.

## Giám sát với CloudWatch {#monitoring-with-cloudwatch}

### Chỉ số và cảnh báo CloudWatch {#cloudwatch-metrics-and-alarms}

```typescript
const group = process.env.CLOUDWATCH_LOG_GROUP;
if (!group) throw new Error('Select CLOUDWATCH_LOG_GROUP');
const since = Date.now() - 15 * 60_000;
const count = (await $`aws logs filter-log-events --log-group-name ${group} --start-time ${since} --limit 100 --query ${'length(events)'} --output json`.json<unknown>());
console.log({ observedCount: count, since });
```

Đây là truy vấn chẩn đoán có giới hạn, không phải bộ đếm sự kiện bền vững. Hãy cấu hình bộ lọc chỉ số, ngưỡng cảnh báo và đích thông báo trong phần khai báo giám sát.

## Cấu hình {#configuration}

### Cấu hình Xec cho AWS {#xec-configuration-for-aws}

```yaml
version: '1.0'
tasks:
  aws:identity:
    command: xec run scripts/aws-identity.ts
  aws:stage:
    command: xec run scripts/stage-artifact.ts
```

Lưu các ví dụ tương ứng theo các đường dẫn này. Vùng (region), profile và tài khoản kỳ vọng là các đầu vào tường minh; Xec không âm thầm tự chọn tài khoản production.

## Đặc điểm hiệu năng {#performance-characteristics}

### Hiệu năng AWS API {#aws-api-performance}

Đo lường từng thao tác trong vùng target. Một yêu cầu bất đồng bộ thành công có thể mới chỉ là đã tiếp nhận công việc; hãy dùng waiter phù hợp và bước chấp nhận ứng dụng trước khi báo cáo hoàn tất.

### Thời gian thao tác {#operation-timings}

Đặt thời gian chờ (timeout) của thao tác lớn hơn ngân sách đã cấu hình của provider waiter. Việc thử lại một thao tác đọc khác với việc thử lại một thao tác thay đổi mới được tiếp nhận một phần; hãy đối soát mã định danh tài nguyên/phiên bản trả về của nó trước.

## Thực hành tốt nhất {#best-practices}

Xác thực tài khoản, vùng và danh tính tài nguyên trước khi thay đổi. Ưu tiên thông tin xác thực ngắn hạn dựa trên role. Giữ nguyên các artifact bất biến và các bản sửa đổi đã được chấp nhận trước đó. Giữ trách nhiệm triển khai hạ tầng và ứng dụng trong các phần khai báo hiện có của chúng.

## Xử lý sự cố {#troubleshooting}

### Các vấn đề thường gặp {#common-issues}

Kiểm tra profile đã chọn, vùng, danh tính bên gọi và chính xác API bị từ chối. Không nới rộng các quyền không liên quan, không tắt TLS hay che giấu một waiter thất bại. Giữ lại mã định danh thao tác để phục vụ chẩn đoán.

## Công thức liên quan {#related-recipes}

- [Triển khai trang web tĩnh](../deployment/static-site-deploy.md)
- [Triển khai Kubernetes](../deployment/k8s-deploy.md)
- [Sao lưu và khôi phục](../maintenance/backup-restore.md)

## Xem thêm {#see-also}

- [Tài liệu tham chiếu AWS CLI](https://docs.aws.amazon.com/cli/latest/)
- [Execution Engine](../../core/execution-engine/overview.md)
