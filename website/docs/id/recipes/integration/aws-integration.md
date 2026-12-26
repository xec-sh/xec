---
title: "Resep Integrasi AWS"
description: "Menggunakan AWS CLI melalui Xec dengan identitas, target, dan penerimaan eksplisit"
slug: "/id/docs/recipes/integration/aws-integration"
locale: "id"
canonicalId: "recipes/integration/aws-integration"
canonicalSha256: "9b0ff1596679ccc6"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Resep Integrasi AWS {#aws-integration-recipe}

## Referensi Implementasi {#implementation-reference}

Xec mengeksekusi perintah AWS CLI melalui `packages/core/src/core/execution-engine.ts`; Xec tidak membundel AWS SDK maupun menyediakan kredensial cloud.

## Ikhtisar {#overview}

Instal AWS CLI yang didukung proyek dan konfigurasikan peran/profil dengan hak terbatas. Teruskan identitas sumber daya secara eksplisit dan verifikasi operasi asinkron setelah permintaan awal berhasil. Contoh-contoh di bawah ini adalah skrip terpisah, bukan satu program penyediaan akun tunggal.

## Penyiapan AWS CLI {#aws-cli-setup}

### Konfigurasi Dasar AWS {#basic-aws-configuration}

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

Gunakan alur peran/SSO/workload-identity penyedia. Jangan menuliskan kunci berumur panjang ke dalam file proyek yang dihasilkan.

## Manajemen EC2 {#ec2-management}

### Operasi Instans EC2 {#ec2-instance-operations}

```typescript
const instance = process.env.EC2_INSTANCE_ID;
if (!instance || !/^i-[a-f0-9]+$/.test(instance)) throw new Error('Select EC2_INSTANCE_ID');
await $`aws ec2 describe-instances --instance-ids ${instance} --query ${'Reservations[].Instances[].{Id:InstanceId,State:State.Name}'} --output json`;
```

Periksa instans yang tepat sebelum operasi start/stop. Status instans bukanlah pemeriksaan kesehatan aplikasi. Simpan penyediaan dan penghentian permanen di dalam deklarasi infrastruktur proyek yang telah ditinjau.

## Operasi S3 {#s3-operations}

### Manajemen Bucket S3 {#s3-bucket-management}

```typescript
const bucket = process.env.ARTIFACT_BUCKET;
const commit = process.env.RELEASE_COMMIT;
if (!bucket || !/^[a-z0-9][a-z0-9.-]+$/.test(bucket)) throw new Error('Select ARTIFACT_BUCKET');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Select a full RELEASE_COMMIT');
await $`aws s3api head-bucket --bucket ${bucket}`;
await $`npm run verify:release-artifact -- ${commit}`;
await $`aws s3 cp dist/ ${`s3://${bucket}/releases/${commit}/`} --recursive`;
```

Enkripsi, kebijakan akses, dan siklus hidup bucket disediakan secara terpisah. Mengunggah awalan rilis tidak memberikan izin untuk menghapus objek yang ada atau mengaktifkan rilis tersebut.

## Fungsi Lambda {#lambda-functions}

### Deployment Lambda {#lambda-deployment}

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

Proyek memverifikasi runtime/arsitektur zip dan memanggil versi terkuafikasi baru sebelum memindahkan alias penyajian. Pertahankan target alias sebelumnya untuk pemulihan.

## Deployment ECS/Fargate {#ecsfargate-deployment}

### Manajemen Tugas ECS {#ecs-task-management}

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

Deklarasikan digest image, peran tugas, dan jaringan dalam definisi tugas yang telah ditinjau. Penjadwalan yang stabil saja tidak membuktikan identitas rilis aplikasi atau kompatibilitas data.

## Integrasi EKS {#eks-integration}

### Manajemen Klaster EKS {#eks-cluster-management}

Gunakan kubeconfig sementara yang privat alih-alih mengubah konteks aktif global pengembang:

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

Perintah di atas adalah inspeksi klaster hanya-baca setelah konfigurasi kredensial lokal. Gunakan [resep deployment Kubernetes](../deployment/k8s-deploy.md) untuk transisi rilis eksplisit.

## CloudFormation/CDK {#cloudformationcdk}

### Manajemen Stack CloudFormation {#cloudformation-stack-management}

```typescript
const stack = process.env.CLOUDFORMATION_STACK;
if (!stack) throw new Error('Select CLOUDFORMATION_STACK');
await $`aws cloudformation validate-template --template-body file://infra/template.yaml`;
await $`aws cloudformation describe-stacks --stack-name ${stack} --query ${'Stacks[0].{Name:StackName,Status:StackStatus}'} --output json`;
```

Validasi memeriksa sintaks templat, bukan keamanan perubahan yang diusulkan. Gunakan jalur peninjauan dan eksekusi change-set proyek untuk mutasi. Jika CDK memiliki jalur tersebut, panggil skrip proyek CDK yang terkunci alih-alih membuat model infrastruktur lain di Xec.

## Pemantauan dengan CloudWatch {#monitoring-with-cloudwatch}

### Metrik dan Alarm CloudWatch {#cloudwatch-metrics-and-alarms}

```typescript
const group = process.env.CLOUDWATCH_LOG_GROUP;
if (!group) throw new Error('Select CLOUDWATCH_LOG_GROUP');
const since = Date.now() - 15 * 60_000;
const count = (await $`aws logs filter-log-events --log-group-name ${group} --start-time ${since} --limit 100 --query ${'length(events)'} --output json`.json<unknown>());
console.log({ observedCount: count, since });
```

Ini adalah kueri diagnostik terbatas, bukan penghitung kejadian yang persisten. Konfigurasikan filter metrik, ambang alarm, dan tujuan notifikasi di dalam deklarasi pemantauan.

## Konfigurasi {#configuration}

### Konfigurasi Xec untuk AWS {#xec-configuration-for-aws}

```yaml
version: '1.0'
tasks:
  aws:identity:
    command: xec run scripts/aws-identity.ts
  aws:stage:
    command: xec run scripts/stage-artifact.ts
```

Simpan contoh-contoh terkait di bawah jalur ini. Wilayah (region), profil, dan akun yang diharapkan adalah input eksplisit; Xec tidak secara diam-diam memilih akun produksi.

## Karakteristik Performa {#performance-characteristics}

### Performa API AWS {#aws-api-performance}

Ukur setiap operasi di wilayah target. Permintaan asinkron yang berhasil mungkin baru menerima pekerjaan; gunakan waiter yang sesuai dan penerimaan aplikasi sebelum melaporkan penyelesaian.

### Waktu Operasi {#operation-timings}

Tetapkan batas waktu operasi di atas anggaran yang dikonfigurasi pada waiter penyedia. Mencoba ulang pembacaan berbeda dengan mencoba ulang mutasi yang baru diterima sebagian; rekonsiliasi pengidentifikasi sumber daya/versi yang dikembalikannya terlebih dahulu.

## Praktik Terbaik {#best-practices}

Validasi akun, wilayah, dan identitas sumber daya sebelum mutasi. Utamakan kredensial berumur pendek berbasis peran. Pertahankan artefak immutable dan revisi yang telah diterima sebelumnya. Pisahkan tanggung jawab infrastruktur dan deployment aplikasi pada deklarasinya masing-masing.

## Pemecahan Masalah {#troubleshooting}

### Masalah Umum {#common-issues}

Periksa profil terpilih, wilayah, identitas pemanggil, dan API persis yang ditolak. Jangan memperluas izin yang tidak terkait, menonaktifkan TLS, atau menyembunyikan waiter yang gagal. Pertahankan pengidentifikasi operasi untuk diagnosis.

## Resep Terkait {#related-recipes}

- [Deployment Situs Statis](../deployment/static-site-deploy.md)
- [Deployment Kubernetes](../deployment/k8s-deploy.md)
- [Pencadangan dan Pemulihan](../maintenance/backup-restore.md)

## Lihat Juga {#see-also}

- [Referensi AWS CLI](https://docs.aws.amazon.com/cli/latest/)
- [Mesin Eksekusi](../../core/execution-engine/overview.md)
