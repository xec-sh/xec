---
title: "AWS Entegrasyon Tarifi"
description: "AWS CLI'yi Xec üzerinden açık kimlik, hedefler ve kabul ölçütleriyle kullanma"
slug: "/tr/docs/recipes/integration/aws-integration"
locale: "tr"
canonicalId: "recipes/integration/aws-integration"
canonicalSha256: "9b0ff1596679ccc6"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# AWS Entegrasyon Tarifi {#aws-integration-recipe}

## Uygulama Referansı {#implementation-reference}

Xec, AWS CLI komutlarını `packages/core/src/core/execution-engine.ts` aracılığıyla yürütür; bir AWS SDK paketlemez veya bulut kimlik bilgileri sağlamaz.

## Genel Bakış {#overview}

Projenin desteklediği AWS CLI sürümünü kurun ve sınırlı bir rol/profil yapılandırın. Kaynak kimliklerini açıkça iletin ve ilk istek başarılı olduktan sonra eşzamansız işlemleri doğrulayın. Aşağıdaki örnekler tek bir hesap sağlama programı değil, ayrı betiklerdir.

## AWS CLI Kurulumu {#aws-cli-setup}

### Temel AWS Yapılandırması {#basic-aws-configuration}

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

Sağlayıcının rol/SSO/iş yükü kimliği akışını kullanın. Oluşturulan proje dosyalarına uzun ömürlü anahtarlar yazmayın.

## EC2 Yönetimi {#ec2-management}

### EC2 Örnek İşlemleri {#ec2-instance-operations}

```typescript
const instance = process.env.EC2_INSTANCE_ID;
if (!instance || !/^i-[a-f0-9]+$/.test(instance)) throw new Error('Select EC2_INSTANCE_ID');
await $`aws ec2 describe-instances --instance-ids ${instance} --query ${'Reservations[].Instances[].{Id:InstanceId,State:State.Name}'} --output json`;
```

Bir başlatma/durdurma işleminden önce tam olarak hangi örneklerin etkileneceğini inceleyin. Bir örneğin durumu, bir uygulama sağlık kontrolü değildir. Sağlama ve geri alınamaz kullanımdan kaldırma işlemlerini projenin gözden geçirilmiş altyapı bildiriminde tutun.

## S3 İşlemleri {#s3-operations}

### S3 Bucket Yönetimi {#s3-bucket-management}

```typescript
const bucket = process.env.ARTIFACT_BUCKET;
const commit = process.env.RELEASE_COMMIT;
if (!bucket || !/^[a-z0-9][a-z0-9.-]+$/.test(bucket)) throw new Error('Select ARTIFACT_BUCKET');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Select a full RELEASE_COMMIT');
await $`aws s3api head-bucket --bucket ${bucket}`;
await $`npm run verify:release-artifact -- ${commit}`;
await $`aws s3 cp dist/ ${`s3://${bucket}/releases/${commit}/`} --recursive`;
```

Bucket'ın şifrelemesi, erişim politikası ve yaşam döngüsü ayrı olarak sağlanır. Bir sürüm ön eki yüklemek, mevcut nesneleri silme veya o sürümü etkinleştirme yetkisi vermez.

## Lambda İşlevleri {#lambda-functions}

### Lambda Dağıtımı {#lambda-deployment}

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

Proje, bir sunum takma adını (alias) taşımadan önce zip dosyasının çalışma zamanını/mimarisini doğrular ve yeni nitelikli sürümü çağırır. Kurtarma için önceki takma ad hedefini koruyun.

## ECS/Fargate Dağıtımı {#ecsfargate-deployment}

### ECS Görev Yönetimi {#ecs-task-management}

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

İmaj özetini (digest), görev rolünü ve ağı gözden geçirilmiş görev tanımında bildirin. Tek başına kararlı zamanlama, uygulamanın sürüm kimliğini veya veri uyumluluğunu kanıtlamaz.

## EKS Entegrasyonu {#eks-integration}

### EKS Küme Yönetimi {#eks-cluster-management}

Geliştiricinin genel geçerli bağlamını değiştirmek yerine özel bir geçici kubeconfig kullanın:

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

Yukarıdaki komutlar yerel kimlik bilgisi yapılandırması sonrası salt okunur küme incelemesi içindir. Açık bir sürüm geçişi için [Kubernetes dağıtım tarifini](../deployment/k8s-deploy.md) kullanın.

## CloudFormation/CDK {#cloudformationcdk}

### CloudFormation Yığın Yönetimi {#cloudformation-stack-management}

```typescript
const stack = process.env.CLOUDFORMATION_STACK;
if (!stack) throw new Error('Select CLOUDFORMATION_STACK');
await $`aws cloudformation validate-template --template-body file://infra/template.yaml`;
await $`aws cloudformation describe-stacks --stack-name ${stack} --query ${'Stacks[0].{Name:StackName,Status:StackStatus}'} --output json`;
```

Doğrulama, önerilen değişikliklerin güvenliğini değil şablon sözdizimini kontrol eder. Değişiklikler için projenin değişiklik kümesi (change-set) inceleme ve yürütme yolunu kullanın. Bu yola CDK sahip ise, Xec içinde başka bir altyapı modeli oluşturmak yerine sabitlenmiş CDK proje betiğini çağırın.

## CloudWatch ile İzleme {#monitoring-with-cloudwatch}

### CloudWatch Metrikleri ve Alarmları {#cloudwatch-metrics-and-alarms}

```typescript
const group = process.env.CLOUDWATCH_LOG_GROUP;
if (!group) throw new Error('Select CLOUDWATCH_LOG_GROUP');
const since = Date.now() - 15 * 60_000;
const count = (await $`aws logs filter-log-events --log-group-name ${group} --start-time ${since} --limit 100 --query ${'length(events)'} --output json`.json<unknown>());
console.log({ observedCount: count, since });
```

Bu, kalıcı bir olay sayacı değil, sınırlı bir tanılama sorgusudur. Metrik filtrelerini, alarm eşiklerini ve bildirim hedeflerini izleme bildiriminde yapılandırın.

## Yapılandırma {#configuration}

### AWS için Xec Yapılandırması {#xec-configuration-for-aws}

```yaml
version: '1.0'
tasks:
  aws:identity:
    command: xec run scripts/aws-identity.ts
  aws:stage:
    command: xec run scripts/stage-artifact.ts
```

İlgili örnekleri bu yollar altına kaydedin. Bölge, profil ve beklenen hesap açık girdilerdir; Xec sessizce bir üretim hesabı seçmez.

## Performans Özellikleri {#performance-characteristics}

### AWS API Performansı {#aws-api-performance}

Her işlemi hedef bölgede ölçün. Başarılı bir eşzamansız istek yalnızca işi kabul etmiş olabilir; tamamlanma bildiriminden önce uygun bekleyiciyi (waiter) ve uygulama kabulünü kullanın.

### İşlem Süreleri {#operation-timings}

İşlem zaman aşımlarını sağlayıcı bekleyicisinin yapılandırılmış bütçesinin üzerine ayarlayın. Bir okuma işlemini yeniden denemek, kısmen kabul edilmiş bir değişikliği yeniden denemekten farklıdır; önce döndürülen kaynak/sürüm kimliğini uzlaştırın.

## En İyi Uygulamalar {#best-practices}

Değişiklikten önce hesabı, bölgeyi ve kaynak kimliğini doğrulayın. Rol tabanlı kısa ömürlü kimlik bilgilerini tercih edin. Değişmez yapıtları ve önceden kabul edilmiş revizyonları koruyun. Altyapı ve uygulama dağıtım sorumluluklarını mevcut bildirimlerinde tutun.

## Sorun Giderme {#troubleshooting}

### Yaygın Sorunlar {#common-issues}

Seçilen profili, bölgeyi, çağıran kimliğini ve reddedilen kesin API'yi kontrol edin. İlgisiz izinleri genişletmeyin, TLS'yi devre dışı bırakmayın veya başarısız bir bekleyiciyi gizlemeyin. Tanılama için işlem kimliğini koruyun.

## İlgili Tarifler {#related-recipes}

- [Statik Site Dağıtımı](../deployment/static-site-deploy.md)
- [Kubernetes Dağıtımı](../deployment/k8s-deploy.md)
- [Yedekleme ve Geri Yükleme](../maintenance/backup-restore.md)

## Ayrıca Bakınız {#see-also}

- [AWS CLI referansı](https://docs.aws.amazon.com/cli/latest/)
- [Yürütme Motoru](../../core/execution-engine/overview.md)
