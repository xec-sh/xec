---
title: "AWS 連携レシピ"
description: "明示的な ID、ターゲット、および受け入れ検証を用いて Xec 経由で AWS CLI を使用する"
slug: "/ja/docs/recipes/integration/aws-integration"
locale: "ja"
canonicalId: "recipes/integration/aws-integration"
canonicalSha256: "9b0ff1596679ccc6"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# AWS 連携レシピ {#aws-integration-recipe}

## 実装リファレンス {#implementation-reference}

Xec は `packages/core/src/core/execution-engine.ts` を通じて AWS CLI コマンドを実行します。AWS SDK をバンドルしたり、クラウド認証情報をプロビジョニングしたりするものではありません。

## 概要 {#overview}

プロジェクトでサポートされている AWS CLI をインストールし、権限を制限したロールまたはプロファイルを設定します。リソース ID を明示的に渡し、初期リクエストの成功後に非同期操作を検証してください。以下の例はそれぞれ独立したスクリプトであり、単一のアカウントプロビジョニングプログラムではありません。

## AWS CLI のセットアップ {#aws-cli-setup}

### 基本的な AWS 設定 {#basic-aws-configuration}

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

プロバイダーのロール／SSO／ワークロードアイデンティティフローを使用してください。生成されたプロジェクトファイルに長期有効なキーを書き込まないでください。

## EC2 管理 {#ec2-management}

### EC2 インスタンス操作 {#ec2-instance-operations}

```typescript
const instance = process.env.EC2_INSTANCE_ID;
if (!instance || !/^i-[a-f0-9]+$/.test(instance)) throw new Error('Select EC2_INSTANCE_ID');
await $`aws ec2 describe-instances --instance-ids ${instance} --query ${'Reservations[].Instances[].{Id:InstanceId,State:State.Name}'} --output json`;
```

起動・停止操作の前に正確なインスタンスを調査してください。インスタンスの状態はアプリケーションのヘルスチェックではありません。プロビジョニングと不可逆な廃止処理は、プロジェクトのレビュー済みインフラ定義内に保持してください。

## S3 操作 {#s3-operations}

### S3 バケット管理 {#s3-bucket-management}

```typescript
const bucket = process.env.ARTIFACT_BUCKET;
const commit = process.env.RELEASE_COMMIT;
if (!bucket || !/^[a-z0-9][a-z0-9.-]+$/.test(bucket)) throw new Error('Select ARTIFACT_BUCKET');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Select a full RELEASE_COMMIT');
await $`aws s3api head-bucket --bucket ${bucket}`;
await $`npm run verify:release-artifact -- ${commit}`;
await $`aws s3 cp dist/ ${`s3://${bucket}/releases/${commit}/`} --recursive`;
```

バケットの暗号化、アクセスポリシー、およびライフサイクルは別途プロビジョニングされます。リリースプレフィックスをアップロードしても、既存のオブジェクトの削除やそのリリースの有効化が許可されるわけではありません。

## Lambda 関数 {#lambda-functions}

### Lambda デプロイ {#lambda-deployment}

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

プロジェクトは zip のランタイムとアーキテクチャを検証し、配信エイリアスを切り替える前に新しい修飾付きバージョンを呼び出して確認します。リカバリのために以前のエイリアスターゲットを保持してください。

## ECS/Fargate デプロイ {#ecsfargate-deployment}

### ECS タスク管理 {#ecs-task-management}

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

レビュー済みのタスク定義でイメージダイジェスト、タスクロール、およびネットワークを宣言してください。スケジューリングが安定しているだけでは、アプリケーションのリリース ID やデータ互換性は証明されません。

## EKS 連携 {#eks-integration}

### EKS クラスター管理 {#eks-cluster-management}

開発者のグローバルなカレントコンテキストを変更する代わりに、プライベートな一時 kubeconfig を使用してください：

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

上記のコマンドは、ローカルの認証情報設定後に行う読み取り専用のクラスター調査です。明示的なリリース移行には [Kubernetes デプロイレシピ](../deployment/k8s-deploy.md) を使用してください。

## CloudFormation/CDK {#cloudformationcdk}

### CloudFormation スタック管理 {#cloudformation-stack-management}

```typescript
const stack = process.env.CLOUDFORMATION_STACK;
if (!stack) throw new Error('Select CLOUDFORMATION_STACK');
await $`aws cloudformation validate-template --template-body file://infra/template.yaml`;
await $`aws cloudformation describe-stacks --stack-name ${stack} --query ${'Stacks[0].{Name:StackName,Status:StackStatus}'} --output json`;
```

検証（validation）はテンプレート構文をチェックするものであり、提案された変更の安全性を保証するものではありません。変更操作にはプロジェクトのチェンジセットレビューと実行パスを使用してください。CDK がそのパスを所有している場合は、Xec で別のインフラモデルを生成するのではなく、ロックされた CDK プロジェクトスクリプトを呼び出してください。

## CloudWatch による監視 {#monitoring-with-cloudwatch}

### CloudWatch メトリクスとアラーム {#cloudwatch-metrics-and-alarms}

```typescript
const group = process.env.CLOUDWATCH_LOG_GROUP;
if (!group) throw new Error('Select CLOUDWATCH_LOG_GROUP');
const since = Date.now() - 15 * 60_000;
const count = (await $`aws logs filter-log-events --log-group-name ${group} --start-time ${since} --limit 100 --query ${'length(events)'} --output json`.json<unknown>());
console.log({ observedCount: count, since });
```

これは範囲限定の診断クエリであり、永続的なイベントカウンターではありません。メトリクスフィルター、アラームしきい値、および通知先は監視定義側で設定してください。

## 設定 {#configuration}

### AWS 用 Xec 設定 {#xec-configuration-for-aws}

```yaml
version: '1.0'
tasks:
  aws:identity:
    command: xec run scripts/aws-identity.ts
  aws:stage:
    command: xec run scripts/stage-artifact.ts
```

対応する例をこれらのパスに保存してください。リージョン、プロファイル、および期待されるアカウントは明示的な入力であり、Xec が本番アカウントを暗黙的に選択することはありません。

## パフォーマンス特性 {#performance-characteristics}

### AWS API のパフォーマンス {#aws-api-performance}

ターゲットリージョンで各操作を計測してください。非同期リクエストが成功しても作業を受け付けただけの場合があるため、完了を報告する前に適切なウェイターとアプリケーション側の受け入れ確認を使用してください。

### 操作のタイムアウト設定 {#operation-timings}

操作のタイムアウトは、プロバイダーのウェイターに設定された予算時間よりも長く設定してください。読み取りのリトライは、部分的に受け付けられた変更操作のリトライとは異なります。先に返されたリソースやバージョンの識別子を照合してください。

## ベストプラクティス {#best-practices}

変更の前にアカウント、リージョン、およびリソース ID を検証してください。ロールベースの短命な認証情報を優先します。不変の成果物と以前に受け入れられたリビジョンを保持してください。インフラストラクチャとアプリケーションデプロイの責務は既存の定義内に保ってください。

## トラブルシューティング {#troubleshooting}

### よくある問題 {#common-issues}

選択されたプロファイル、リージョン、呼び出し元 ID、および拒否された正確な API を確認してください。無関係な権限を広げたり、TLS を無効化したり、失敗したウェイターを隠したりしないでください。診断のために操作識別子を保持してください。

## 関連レシピ {#related-recipes}

- [静的サイトのデプロイ](../deployment/static-site-deploy.md)
- [Kubernetes デプロイ](../deployment/k8s-deploy.md)
- [バックアップとリストア](../maintenance/backup-restore.md)

## 関連項目 {#see-also}

- [AWS CLI リファレンス](https://docs.aws.amazon.com/cli/latest/)
- [実行エンジン](../../core/execution-engine/overview.md)
