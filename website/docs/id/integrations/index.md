---
title: "Integrasi"
description: "Panduan integrasi untuk CI/CD, penyedia cloud, dan alat pihak ketiga"
slug: "/id/docs/integrations"
locale: "id"
canonicalId: "integrations/index"
canonicalSha256: "5cc807f5dfc4a5b2"
---

# Integrasi {#integrations}

## Ringkasan {#overview}

Mulailah dengan satu [tugas verifikasi](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)
yang berjalan di mesin pengembang. Penyedia menyiapkan runner, melakukan checkout
revisi, dan menginstal dependensi yang terkunci. Jalankan tugas yang sama di sana
sebelum menambahkan environment atau kredensial pengiriman.

## Platform CI/CD {#cicd-platforms}

### Integrasi yang Tersedia {#available-integrations}
- [GitHub Actions](../recipes/integration/github-actions.md) - Alur kerja GitHub Actions dengan Xec
- [GitLab CI](../recipes/integration/gitlab-ci.md) - Pipeline GitLab CI/CD
- [Jenkins](../recipes/integration/jenkins.md) - Integrasi pipeline Jenkins
- [Integrasi AWS](../recipes/integration/aws-integration.md) - Integrasi layanan AWS

Untuk panduan CI/CD secara umum:
- [Panduan Pipeline CI/CD](../guides/automation/ci-cd-pipelines.md) - Membangun pipeline CI/CD dengan Xec

## Platform Kontainer & Orkestrasi {#container--orchestration-platforms}

### Docker {#docker}
- [Target Docker](../targets/docker/overview.md) - Penyiapan target Docker
- [Docker Compose](../targets/docker/compose-integration.md) - Integrasi Docker Compose
- [Siklus Hidup Kontainer](../targets/docker/container-lifecycle.md) - Manajemen kontainer
- [Jaringan Docker](../targets/docker/networking.md) - Konfigurasi jaringan
- [Volume Docker](../targets/docker/volume-management.md) - Manajemen volume

### Kubernetes {#kubernetes}
- [Target Kubernetes](../targets/kubernetes/overview.md) - Konfigurasi target K8s
- [Eksekusi Pod](../targets/kubernetes/pod-execution.md) - Eksekusi di dalam pod
- [Port Forwarding](../targets/kubernetes/port-forwarding.md) - Penerusan layanan (service forwarding)
- [Streaming Log](../targets/kubernetes/log-streaming.md) - Log real-time
- [Pod Multi-Kontainer](../targets/kubernetes/multi-container.md) - Penyiapan pod yang kompleks

## Alur Kerja Pengembangan {#development-workflows}

### Resep Deployment {#deployment-recipes}
- [Deployment Node.js](../recipes/deployment/node-app-deploy.md) - Deployment aplikasi Node.js
- [Deployment Situs Statis](../recipes/deployment/static-site-deploy.md) - Deployment situs web statis
- [Deployment Docker](../recipes/deployment/docker-deploy.md) - Deployment kontainer
- [Deployment Kubernetes](../recipes/deployment/k8s-deploy.md) - Otomatisasi deployment K8s

### Manajemen Infrastruktur {#infrastructure-management}
- [Manajemen Server](../guides/infrastructure/server-management.md) - Mengelola banyak server
- [Orkestrasi Kontainer](../guides/infrastructure/container-orchestration.md) - Alur kerja Docker/K8s

## Contoh Integrasi Cepat {#quick-integration-examples}

### GitHub Actions {#github-actions}

Gunakan [alur kerja lengkap](../recipes/integration/github-actions.md#complete-cicd-workflow)
untuk menyiapkan Node dan biner pnpm yang telah ditentukan versinya. Setelah instalasi terkunci (`frozen install`), satu
langkah menjalankan seluruh pemeriksaan.

```yaml
- run: pnpm exec xec run ci
```

### Integrasi Docker {#docker-integration}

```typescript
import { $ } from '@xec-sh/core';

// The remote compose.yaml owns ports, volumes and service configuration.
async function deployDocker(tag: string) {
  if (!/^[a-zA-Z0-9_.-]+$/.test(tag)) throw new Error('Invalid image tag');
  const image = `registry.example.com/myapp:${tag}`;
  await $`docker build -t ${image} .`;
  await $`docker push ${image}`;
  const remote = $.ssh({ host: 'prod.example.com', username: 'deploy' })
    .cd('/srv/myapp').env({ APP_IMAGE: image });
  // compose.yaml reads APP_IMAGE. up replaces the container; restart would not.
  await remote`docker compose pull`;
  await remote`docker compose up -d --wait`;
}
```

### Integrasi AWS {#aws-integration}

```typescript
async function deployToECS(cluster: string, service: string) {
  const registry = process.env.ECR_REGISTRY;
  if (!registry) throw new Error('ECR_REGISTRY is required');
  await $`aws ecr get-login-password --region us-east-1`
    .pipe($`docker login --username AWS --password-stdin ${registry}`);
  const image = `${registry}/${service}:latest`;
  await $`docker build -t ${image} .`;
  await $`docker push ${image}`;
  // The service task definition must reference this image tag.
  await $`aws ecs update-service --cluster ${cluster} --service ${service} --force-new-deployment`;
  await $`aws ecs wait services-stable --cluster ${cluster} --services ${service}`.timeout(600_000);
}
```

### Deployment Kubernetes {#kubernetes-deployment}

```typescript
async function deployToK8s(context: string, namespace: string, deployment: string, image: string) {
  // Use the same explicit context and namespace for change and acceptance.
  const kubeArgs = ['--context', context, '--namespace', namespace];
  await $`kubectl ${kubeArgs} set image ${`deployment/${deployment}`} ${`app=${image}`}`;
  await $`kubectl ${kubeArgs} rollout status ${`deployment/${deployment}`} --timeout=10m`.timeout(610_000);
}
```

### Integrasi GitLab CI {#gitlab-ci-integration}

[Resep GitLab](../recipes/integration/gitlab-ci.md) menggunakan npm. Jalankan
`npm ci` diikuti dengan `npx --no-install xec run ci` di dalam job verifikasi.
Simpan kredensial environment di dalam job terpisah yang terlindungi.

### Pipeline Jenkins {#jenkins-pipeline}

Kedua [gaya pipeline Jenkins](../recipes/integration/jenkins.md) menjalankan tugas yang
sama setelah checkout dan instalasi. Gunakan label agent untuk memilih runtime.
Tangkap kode keluar (exit status) tugas sebelum memproses laporan.

## Pola Integrasi {#integration-patterns}

### Handler Webhook {#webhook-handlers}

```typescript
// Invoke only after the HTTP boundary authenticates the sender, verifies the
// signature on raw bytes and authorizes this repository. Do not expose this as
// an unauthenticated endpoint. The checkout is an isolated, unprivileged CI workspace.
async function validateVerifiedCommit(commit: string) {
  if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit)) throw new Error('Expected a full Git object ID');
  const checkedOut = await $`git rev-parse HEAD`.text();
  if (checkedOut.trim() !== commit) throw new Error('Checkout does not match the verified event');
  await $`npm ci`;
  await $`npx --no-install xec run ci`;
}
```

### Integrasi API {#api-integrations}

```typescript
async function createJiraIssue(title: string, description: string) {
  const { JIRA_URL, JIRA_USER, JIRA_TOKEN } = process.env;
  if (!JIRA_URL || !JIRA_USER || !JIRA_TOKEN) throw new Error('Jira credentials and URL are required');
  const response = await fetch(new URL('/rest/api/2/issue', JIRA_URL), {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    headers: {
      Authorization: `Basic ${Buffer.from(`${JIRA_USER}:${JIRA_TOKEN}`).toString('base64')}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ fields: {
      project: { key: 'PROJ' }, summary: title, description, issuetype: { name: 'Task' }
    } })
  });
  if (!response.ok) throw new Error(`Jira returned HTTP ${response.status}`);
  return response.json();
}
```

### Notifikasi Slack {#slack-notifications}

```typescript
async function notifySlack(webhook: string, message: string) {
  const response = await fetch(webhook, {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: message })
  });
  if (!response.ok) throw new Error(`Notification failed with HTTP ${response.status}`);
}
```

### Otomatisasi Berbasis Event {#event-driven-automation}

```typescript
import { Pipeline } from '@xec-sh/ops';

// The trusted event handler selects this versioned pipeline.
const result = await Pipeline.create('delivery')
  .step('tests', { run: 'npm test' })
  .step('build', { run: 'npm run build', dependsOn: ['tests'] })
  .step('deploy', { run: 'npm run deploy', dependsOn: ['build'] })
  .run({}, { onEvent: event => { console.log(event.type); } });
if (!result.success) throw new Error('Delivery failed');
```

## Pertimbangan Keamanan {#security-considerations}

### Manajemen Rahasia (Secrets) {#secret-management}

1. **Jangan pernah melakukan commit rahasia (secrets)** ke dalam version control
2. **Gunakan variabel environment** atau layanan manajemen rahasia
3. **Rotasi kredensial** secara berkala
4. **Batasi cakupan rahasia** hingga izin minimum yang diperlukan
5. **Audit akses rahasia** melalui logging

Untuk penanganan kredensial yang aman, lihat:
- [Perintah Secrets](../commands/built-in/secrets.md) - Mengelola rahasia dengan Xec

### Keamanan Jaringan {#network-security}

1. **Gunakan kunci SSH** alih-alih kata sandi
2. **Terapkan daftar putih IP (IP whitelisting)** jika memungkinkan
3. **Gunakan VPN atau bastion host** untuk akses produksi
4. **Aktifkan logging audit** untuk semua operasi
5. **Gunakan TLS/SSL** untuk semua komunikasi

## Optimasi Performa {#performance-optimization}

### Connection Pooling {#connection-pooling}

```typescript
// Engines derived from $ share its adapter pool. The CLI disposes it at exit.
const server = $.ssh({ host: 'prod.example.com', username: 'deploy' });
await server`node --version`;
await server`df -h`;
```

Untuk informasi lebih lanjut tentang connection pooling:
- [Connection Pooling](../core/execution-engine/features/connection-pooling.md) - Manajemen koneksi SSH

### Strategi Caching {#caching-strategies}

```typescript
// Cache only observations whose staleness is acceptable; refresh before mutation.
const cache = new Map<string, { checkedAt: number; healthy: boolean }>();
async function getHealth(url: string) {
  const cached = cache.get(url);
  if (cached && Date.now() - cached.checkedAt < 5_000) return cached.healthy;
  const response = await fetch(url, { signal: AbortSignal.timeout(2_000) });
  const healthy = response.ok;
  cache.set(url, { checkedAt: Date.now(), healthy });
  return healthy;
}
```

## Pemecahan Masalah {#troubleshooting}

### Masalah Umum {#common-issues}

1. **Kegagalan autentikasi** - Periksa kredensial dan izin
2. **Timeout jaringan** - Sesuaikan nilai timeout dan periksa konektivitas
3. **Pembatasan laju (Rate limiting)** - Terapkan logika backoff dan coba ulang (retry)
4. **Perubahan API** - Selalu perbarui SDK dan integrasi
5. **Batas sumber daya** - Pantau dan skalakan sesuai kebutuhan

### Teknik Debug {#debug-techniques}

```bash
# Enable debug output
xec --verbose run scripts/deploy.ts

# Test connectivity
xec on hosts.production echo test

# Verify credentials
xec inspect --validate

# Check API access
curl -H "Authorization: Bearer $TOKEN" https://api.example.com/status
```

## Dokumentasi Terkait {#related-documentation}

- [Pipeline CI/CD](../guides/automation/ci-cd-pipelines.md) - Praktik terbaik CI/CD
- [Referensi API](../api/index.md) - Dokumentasi API inti
- [Konfigurasi](../configuration/overview.md) - Panduan konfigurasi
- [Resep](../recipes/index.md) - Contoh integrasi
- [Pola](../patterns/index.md) - Pola umum dan praktik terbaik
