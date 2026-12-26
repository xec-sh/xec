---
title: "Deployment Kubernetes"
description: "Deploy manifes Kubernetes dengan identitas klaster eksplisit dan penerimaan rollout"
slug: "/id/docs/recipes/deployment/k8s-deploy"
locale: "id"
canonicalId: "recipes/deployment/k8s-deploy"
canonicalSha256: "e7a995abdcaa2104"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Deployment Kubernetes {#kubernetes-deployment}

## Masalah {#problem}

Menerapkan rilis yang diketahui ke klaster dan namespace yang dituju, lalu membedakan penerimaan API, kesiapan rollout, dan kesehatan aplikasi.

## Solusi {#solution}

Simpan deklarasi beban kerja di dalam manifes atau chart aplikasi. Xec mengeksekusi perintah penyedia yang dipilih dengan konteks dan namespace eksplisit serta menunggu hasilnya. Xec tidak mensintesis kebijakan klaster, secret, atau load-balancer yang tidak ditinjau.

## Contoh Cepat {#quick-example}

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('KUBE_CONTEXT and KUBE_NAMESPACE are required');
await $`kubectl --context ${context} --namespace ${namespace} apply -k deploy/overlays/staging`;
await $`kubectl --context ${context} --namespace ${namespace} rollout status deployment/myapp --timeout=180s`.timeout(200_000);
```

Overlay harus sudah mendeklarasikan digest image yang diterima dan namespace yang tepat. Rollout yang berhasil tetap memerlukan penerimaan dari sisi aplikasi.

## Resep Deployment Kubernetes Lengkap {#complete-kubernetes-deployment-recipes}

### Konfigurasi {#configuration}

```yaml
version: '1.0'
targets:
  pods:
    api:
      type: kubernetes
      context: staging-cluster
      namespace: myapp-staging
      selector: app=myapp
tasks:
  deploy:k8s:
    command: xec run scripts/deploy-k8s.ts
```

Target pod yang dikonfigurasi berguna untuk diagnostik; penerapan manifes tetap merupakan operasi API klaster, bukan perintah yang dijalankan di dalam pod.

### Skrip Deployment Kubernetes Lengkap {#full-kubernetes-deployment-script}

```typescript
// scripts/deploy-k8s.ts
import { HealthChecker } from '@xec-sh/ops';
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
const expectedImage = process.env.APP_IMAGE;
const healthURL = process.env.APP_HEALTH_URL;
if (!context || !namespace || !expectedImage || !healthURL || !/@sha256:[a-f0-9]{64}$/.test(expectedImage)) {
  throw new Error('Select context, namespace, pinned APP_IMAGE and APP_HEALTH_URL');
}
// Project-owned verification checks the rendered overlay and migration contract.
await $`npm run verify:k8s-manifests -- ${context} ${namespace} ${expectedImage}`;
await $`kubectl --context ${context} --namespace ${namespace} apply -k deploy/overlays/staging`;
await $`kubectl --context ${context} --namespace ${namespace} rollout status deployment/myapp --timeout=180s`.timeout(200_000);
const servingImage = (await $`kubectl --context ${context} --namespace ${namespace} get deployment myapp -o ${'jsonpath={.spec.template.spec.containers[?(@.name=="app")].image}'}`.text()).trim();
if (servingImage !== expectedImage) throw new Error('Deployment image differs from the accepted artifact');
await HealthChecker.create().http(healthURL, { status: 200, timeout: 3000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 1000 });
await $`npm run verify:deployed-app -- ${context} ${namespace} ${expectedImage}`;
```

Pemeriksaan proyek yang disebutkan harus diimplementasikan sebelum menggunakan skrip ini. Simpan revisi manifes/chart yang diterima sebelumnya dan evaluasi kompatibilitas skema sebelum melakukan apply. Jika terjadi kegagalan, laporkan rollout yang teramati dan gunakan prosedur pemulihan yang sudah ditinjau; jangan mengulang secara membabi buta atau melakukan rollback ke revisi yang tidak ditentukan.

### Deployment Helm {#helm-deployment}

Kunci versi Helm CLI dan chart yang digunakan oleh proyek. Contoh ini meneruskan rilis, konteks, dan namespace secara eksplisit serta menunggu resource yang dideklarasikan:

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('Select the cluster and namespace');
await $`helm upgrade --install myapp ./deploy/chart --kube-context ${context} --namespace ${namespace} --values deploy/values.staging.yaml --wait --timeout 5m`.timeout(330_000);
await $`helm test myapp --kube-context ${context} --namespace ${namespace} --timeout 2m`.timeout(150_000);
```

Pengujian chart harus benar-benar tersedia agar `helm test` dapat menetapkan pemeriksaan aplikasi. Flag pemulihan berbeda antarversi Helm; gunakan [referensi untuk CLI yang dikunci](https://helm.sh/docs/helm/helm_upgrade/) dan catat revisi rilis yang diterima sebelum pembaruan.

### Canary Deployment dengan Flagger {#canary-deployment-with-flagger}

Flagger mengelola progres canary, metrik, dan kebijakan lalu lintas. Pasang dan validasi CRD/controller-nya secara terpisah dan simpan resource Canary di manifes aplikasi yang telah ditinjau. Xec menerapkan deklarasi tersebut dan memanggil pemeriksaan penerimaan proyek:

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('Select cluster and namespace');
await $`kubectl --context ${context} --namespace ${namespace} apply -f deploy/canary.yaml`;
await $`npm run verify:canary -- ${context} ${namespace}`.timeout(900_000);
```

Perintah penerimaan harus gagal jika analisis ditolak atau masih belum selesai. Objek Canary yang berhasil dibuat bukanlah rollout canary yang berhasil.

### GitOps dengan ArgoCD {#gitops-with-argocd}

Ketika ArgoCD mengelola instalasi, perbarui sumber GitOps yang ditinjau melalui jalur peninjauan normalnya. Jangan pula menjalankan `kubectl apply` pada resource yang sama dari mekanisme deployment paralel.

```typescript
const application = process.env.ARGO_APPLICATION;
if (!application) throw new Error('Select ARGO_APPLICATION');
await $`argocd app sync ${application}`.timeout(300_000);
await $`argocd app wait ${application} --sync --health --timeout 180`.timeout(200_000);
```

Konfigurasikan dan autentikasikan server ArgoCD yang tepat sebelumnya. Verifikasi revisi sumber yang diharapkan dan perilaku aplikasi setelah sinkronisasi.

## Contoh Penggunaan {#usage-examples}

```bash
KUBE_CONTEXT=staging-cluster KUBE_NAMESPACE=myapp-staging xec run scripts/deploy-k8s.ts
```

Sediakan juga digest `APP_IMAGE` yang diterima dan URL kesehatan aplikasi yang dibutuhkan oleh skrip lengkap. Input yang hilang akan gagal sebelum proses apply.

## Praktik Terbaik {#best-practices}

Gunakan identitas klaster yang tepat, kredensial dengan hak akses minimal, image yang tidak dapat diubah (immutable), dan manifes yang telah ditinjau. Pisahkan kesiapan beban kerja dari migrasi data dan penerimaan di tingkat bisnis. Simpan kebijakan khusus penyedia pada sumber deklaratifnya.

## Pemecahan Masalah {#troubleshooting}

### Masalah Pod {#pod-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get pods
kubectl --context staging-cluster --namespace myapp-staging describe deployment myapp
xec logs pods.api --tail 100
```

Periksa kegagalan penjadwalan, penarikan image, keluar proses, dan kesiapan secara terpisah.

### Masalah Service {#service-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get service myapp
kubectl --context staging-cluster --namespace myapp-staging get endpointslices -l kubernetes.io/service-name=myapp
```

### Masalah Ingress {#ingress-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get ingress
```

Verifikasi controller yang dipilih, host, secret TLS, dan respons eksternal yang sebenarnya. Jangan menonaktifkan pemeriksaan TLS untuk menyembunyikan error perutean atau sertifikat.

## Topik Terkait {#related-topics}

- [Target Kubernetes](../../targets/kubernetes/overview.md)
- [Deployment Docker](docker-deploy.md)
- [Pemeriksaan Kesehatan](../maintenance/health-checks.md)
