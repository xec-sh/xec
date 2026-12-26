---
sidebar_position: 2
title: "容器編排"
description: "透過 Xec 管理 Docker 服務與 Kubernetes 工作負載"
slug: "/zh-tw/docs/guides/infrastructure/container-orchestration"
locale: "zh-tw"
canonicalId: "guides/infrastructure/container-orchestration"
canonicalSha256: "8d6935488d524f93"
---

# 容器編排 {#container-orchestration}

## 問題 {#problem}

容器部署結合了產物選取、服務生命週期與應用程式就緒狀態（readiness）。Xec 提供共用的指令與 Docker 服務 API，讓腳本能夠明確管理這些操作並驗證其結果。

## 先決條件 {#prerequisites}

- Xec CLI 與其公開套件
- 若執行 Docker 範例，需有執行中的 Docker 常駐程式（daemon）
- 若執行 Kubernetes 範例，需有 `kubectl` 與已授權的 kubeconfig
- 符合範例要求的應用程式映像檔、清單檔（manifests）與健康檢查

## 解決方案 {#solution}

### 步驟 1：Docker 容器管理 {#step-1-docker-container-management}

使用公開的流暢 API（fluent API）宣告候選服務。在啟動前，為其指定不重複的名稱與應用程式健康檢查。此範例假設映像檔在連接埠 3000 提供 HTTP 服務，且內含支援 `fetch` 的 Node.js。

```typescript
import { $ } from '@xec-sh/core';

const candidate = $.docker().ephemeral('registry.example.com/myapp:1.2.3')
  .name('myapp-candidate')
  .autoRemove(false)
  .ports(['127.0.0.1:8081:3000'])
  .env({ NODE_ENV: 'production' })
  .command(['node', 'dist/index.js'])
  .healthcheck(
    'node -e "fetch(\'http://127.0.0.1:3000/health\').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"',
    { interval: '5s', timeout: '3s', retries: 3 }
  );

await candidate.start();
await candidate.waitForReady(60_000);
const status = await candidate.status();
if (!status.running || status.healthy !== true) throw new Error('Candidate is not ready');
console.log(status.containers);
```

在候選服務通過就緒檢查且宣告的流量切換成功之前，請保留現有的作用中服務。請使用 `$.docker().container(name)` 透過相同的生命週期介面檢查或控制現有服務。

### 步驟 2：Docker Compose 工作流程 {#step-2-docker-compose-workflows}

Compose 檔案負責管理其服務相依性、磁碟區（volumes）與健康檢查。請在建置、啟動、指令執行與日誌檢視過程中，一致地選用相同的專案名稱。

```typescript
import { $, retry } from '@xec-sh/core';

const compose = $.docker().compose('compose.yaml').withProject('myproject');
await compose.build();
await compose.up();
await retry(() => compose.exec('database', 'pg_isready -U postgres'), {
  maxRetries: 15,
  initialDelay: 1000,
  maxDelay: 1000,
  isRetryable: result => result.exitCode === 1 || result.exitCode === 2,
});
await compose.exec('app', 'npm run migrate');
await compose.exec('app', 'curl --fail --silent --show-error --max-time 5 http://localhost:3000/health');
console.log(await compose.ps());
```

就緒檢查指令用於測試服務本身。名稱出現在 `compose ps` 中，既不能證明服務已就緒，也不能證明部署的是預期的應用程式版本。針對藍綠部署（blue-green deployment），請為雙方各自指定獨立的 Compose 專案，驗證候選端後再透過應用程式設定的路由器切換流量。

### 步驟 3：Kubernetes 部署 {#step-3-kubernetes-deployments}

透過共用的指令引擎執行叢集操作，並明確指定 context 與 namespace。`$.k8s()` 提供 Pod 執行、檔案傳輸、日誌與連接埠轉發（port forwarding）功能。

```typescript
import { $ } from '@xec-sh/core';

const cluster = ['--context', 'staging', '--namespace', 'myapp'];
await $.exec('kubectl', {
  args: [...cluster, 'apply', '-f', 'k8s/staging/'],
  shell: false,
  timeout: '2m',
});
await $.exec('kubectl', {
  args: [...cluster, 'rollout', 'status', 'deployment/myapp', '--timeout=120s'],
  shell: false,
  timeout: '130s',
});
const pods = await $.exec('kubectl', {
  args: [...cluster, 'get', 'pods', '-l', 'app=myapp', '-o', 'json'],
  shell: false,
}).json<{ items: { metadata: { name: string } }[] }>();
if (pods.items.length === 0) throw new Error('Deployment has no matching pods');
for (const pod of pods.items) {
  const target = $.k8s({ pod: pod.metadata.name, namespace: 'myapp', context: 'staging' });
  await target`node --version`;
}
```

就緒（readiness）與存活（liveness）探針應定義在納入版控的清單檔中。在淘汰前一版本之前，滾動更新（rollout）還必須通過應用程式的驗收檢查。

### 步驟 4：混合編排 {#step-4-hybrid-orchestration}

共用的探針可同時作用於本機 Docker 與 Kubernetes 目標。請在結果中保留目標識別資訊，讓操作人員能夠定位失敗的工作負載。

```typescript
import { $, parallel } from '@xec-sh/core';

const targets = [
  { name: 'local/myapp', exec: $.docker('myapp') },
  { name: 'staging/myapp-0', exec: $.k8s({ pod: 'myapp-0', namespace: 'myapp', context: 'staging' }) },
];
const result = await parallel(
  targets.map(target => target.exec`curl --fail --silent --show-error --max-time 5 http://localhost:3000/health`.nothrow()),
  { maxConcurrent: 2 }
);
for (const [index, observation] of result.results.entries()) {
  console.log(targets[index]?.name, observation instanceof Error ? observation.message : observation.exitCode);
}
if (result.failed.length) throw new AggregateError(result.failed, 'Workload checks failed');
```

請使用 Xec 任務處理周邊的建置圖（build graph），並使用部署掛鉤（deployment hooks）處理應用程式專屬的啟用與回復（rollback）。[任務](../../configuration/tasks/overview.md)、[部署操作](../../ops/deploy.md)

### 步驟 5：容器登錄檔（Registry）管理 {#step-5-container-registry-management}

透過標準輸入傳遞具範圍限制的登錄檔憑證。發布前請驗證映像檔，並將其摘要（digest）保留在發布紀錄中。

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const registry = 'registry.example.com';
const image = `${registry}/myapp:1.2.3`;
const secrets = new SecretManager({ type: 'env' });
const token = await secrets.getRequired('registry-token');
if (!registerSecret(token)) throw new Error('Registry token is too short to register');
await $.exec('docker', {
  args: ['login', registry, '--username', 'automation', '--password-stdin'],
  shell: false,
  stdin: token,
});
await $.docker().build('.', image).execute();
await $`trivy image --exit-code 1 --severity CRITICAL ${image}`;
await $.docker().run`push ${image}`;
console.log(await $.docker().run`image inspect ${image} --format '{{json .RepoDigests}}'`.text());
```

請依據使用中與回復參照來設定登錄檔保留原則。淘汰舊映像檔與發布新映像檔屬於兩個獨立的操作。

## 最佳實務 {#best-practices}

- 鎖定映像檔版本並記錄登錄檔摘要。
- 為每個工作負載宣告資源限制與就緒檢查。
- 若不需要外部存取，請將本機測試連接埠繫結至迴環位址（loopback）。
- 明確指定 Kubernetes 的 context 與 namespace。
- 在驗收完成前保留先前的發布版本。
- 重試變更操作前，請先檢查指令失敗與部分執行結果。

## 常見陷阱 {#common-pitfalls}

`unhealthy` 狀態字串中本身就包含 `healthy` 文字。請精確比對結構化的健康狀態值，或使用流暢服務的 `status()` 與 `waitForReady()`。請將應用程式就緒狀態與處理程序存在與否分開看待。

## 疑難排解 {#troubleshooting}

### 問題：容器啟動失敗 {#issue-container-fails-to-start}

```typescript
import { $ } from '@xec-sh/core';

const container = $.docker().container('myapp-candidate');
console.log(await container.logs({ tail: 50 }));
console.log(await container.status());
```

### 問題：Pod 卡在 Pending 狀態 {#issue-pod-stuck-in-pending}

```bash
kubectl --context staging -n myapp describe pod myapp-0
kubectl --context staging -n myapp get events --sort-by=.lastTimestamp
kubectl --context staging -n myapp get pvc
```

### 問題：映像檔拉取錯誤 {#issue-image-pull-errors}

```typescript
import { $ } from '@xec-sh/core';

const image = 'registry.example.com/myapp:1.2.3';
await $.docker().pull(image);
await $`kubectl --context staging -n myapp describe pod myapp-0`;
```

請檢查 Pod 事件與設定的映像檔拉取機密（image-pull secret）參照。請將憑證內容排除在診斷輸出之外。

### 問題：服務探索失敗 {#issue-service-discovery-failing}

```bash
kubectl --context staging -n myapp get services
kubectl --context staging -n myapp get endpointslices
kubectl --context staging -n myapp get networkpolicies
```

## 相關指南 {#related-guides}

- [伺服器管理](./server-management.md)
- [跨環境工作](./multi-environment.md)
- [錯誤處理](../advanced/error-handling.md)
