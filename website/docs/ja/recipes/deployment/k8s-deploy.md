---
title: "Kubernetes デプロイメント"
description: "明示的なクラスター識別とロールアウト検証を伴う Kubernetes マニフェストのデプロイ"
slug: "/ja/docs/recipes/deployment/k8s-deploy"
locale: "ja"
canonicalId: "recipes/deployment/k8s-deploy"
canonicalSha256: "e7a995abdcaa2104"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Kubernetes デプロイメント {#kubernetes-deployment}

## 課題 {#problem}

既知のリリースを意図したクラスターと名前空間（namespace）へ適用し、API での受け入れ、ロールアウトの完了状態、およびアプリケーションの健全性を区別して確認すること。

## 解決策 {#solution}

ワークロードの宣言はアプリケーションのマニフェストまたはチャートに保持します。Xec は選択されたプロバイダーコマンドを明示的なコンテキストと名前空間付きで実行し、その結果を待機します。未レビューのクラスター、シークレット、またはロードバランサーポリシーを自動的に合成することはありません。

## クイック例 {#quick-example}

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('KUBE_CONTEXT and KUBE_NAMESPACE are required');
await $`kubectl --context ${context} --namespace ${namespace} apply -k deploy/overlays/staging`;
await $`kubectl --context ${context} --namespace ${namespace} rollout status deployment/myapp --timeout=180s`.timeout(200_000);
```

オーバーレイには、承認済みのイメージダイジェストと正しい名前空間がすでに宣言されている必要があります。ロールアウトが成功しても、アプリケーションとしての受け入れ検証は引き続き必要です。

## 完全な Kubernetes デプロイメントレシピ {#complete-kubernetes-deployment-recipes}

### 設定 {#configuration}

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

設定済みの Pod ターゲットは診断に役立ちますが、マニフェストの適用自体は Pod 内で実行するコマンドではなく、クラスター API 操作のまま維持します。

### 完全な Kubernetes デプロイメントスクリプト {#full-kubernetes-deployment-script}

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

このスクリプトを使用する前に、指定されているプロジェクトのチェック処理を実装しておく必要があります。適用前には、前回承認されたマニフェストまたはチャートのリビジョンを永続化し、スキーマの互換性を評価してください。失敗時は観測されたロールアウト状態を報告し、レビュー済みの復旧手順に従ってください。盲目的な再試行や未指定リビジョンへのロールバックは行わないでください。

### Helm デプロイメント {#helm-deployment}

プロジェクトで使用する Helm CLI とチャートのバージョンを固定してください。この例では、明示的なリリース名、コンテキスト、名前空間を渡し、宣言されたリソースの完了を待機します。

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('Select the cluster and namespace');
await $`helm upgrade --install myapp ./deploy/chart --kube-context ${context} --namespace ${namespace} --values deploy/values.staging.yaml --wait --timeout 5m`.timeout(330_000);
await $`helm test myapp --kube-context ${context} --namespace ${namespace} --timeout 2m`.timeout(150_000);
```

`helm test` でアプリケーションチェックを確立するには、チャートテストが実際に存在している必要があります。復旧用フラグは Helm のバージョンによって異なるため、[固定した CLI のリファレンス](https://helm.sh/docs/helm/helm_upgrade/)を参照し、更新前に承認済みリリースリビジョンを記録してください。

### Flagger によるカナリアデプロイメント {#canary-deployment-with-flagger}

カナリアの進行、メトリクス、トラフィックポリシーは Flagger が管理します。CRD とコントローラーは別途インストールおよび検証し、Canary リソースはアプリケーションのレビュー済みマニフェスト内で管理してください。Xec はその宣言を適用し、プロジェクトの受け入れチェックを呼び出します。

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('Select cluster and namespace');
await $`kubectl --context ${context} --namespace ${namespace} apply -f deploy/canary.yaml`;
await $`npm run verify:canary -- ${context} ${namespace}`.timeout(900_000);
```

分析が拒否された場合や未完了の場合は、受け入れコマンドが失敗する必要があります。Canary オブジェクトが作成されただけでは、カナリアロールアウトの成功とは言えません。

### ArgoCD による GitOps {#gitops-with-argocd}

ArgoCD がインストールを管理している場合は、通常のレビュー手順を通じてレビュー済み GitOps ソースを更新してください。並列のデプロイメント機構から同じリソースに対して `kubectl apply` を併用しないでください。

```typescript
const application = process.env.ARGO_APPLICATION;
if (!application) throw new Error('Select ARGO_APPLICATION');
await $`argocd app sync ${application}`.timeout(300_000);
await $`argocd app wait ${application} --sync --health --timeout 180`.timeout(200_000);
```

正確な ArgoCD サーバーを事前に設定および認証しておきます。同期後は、期待されるソースリビジョンとアプリケーションの動作を検証してください。

## 使用例 {#usage-examples}

```bash
KUBE_CONTEXT=staging-cluster KUBE_NAMESPACE=myapp-staging xec run scripts/deploy-k8s.ts
```

完全なスクリプトで要求される承認済み `APP_IMAGE` ダイジェストおよびアプリケーションのヘルスチェック URL も指定してください。入力が不足している場合は、適用前に失敗します。

## ベストプラクティス {#best-practices}

正確なクラスター識別子、最小権限の認証情報、イミュータブルなイメージ、レビュー済みマニフェストを使用してください。ワークロードのレディネス確認と、データマイグレーションおよびビジネスレベルの受け入れ検証は分離します。プロバイダー固有のポリシーは宣言的なソースに保持してください。

## トラブルシューティング {#troubleshooting}

### Pod の問題 {#pod-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get pods
kubectl --context staging-cluster --namespace myapp-staging describe deployment myapp
xec logs pods.api --tail 100
```

スケジューリングの失敗、イメージのプル、終了、レディネスをそれぞれ個別に調査してください。

### Service の問題 {#service-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get service myapp
kubectl --context staging-cluster --namespace myapp-staging get endpointslices -l kubernetes.io/service-name=myapp
```

### Ingress の問題 {#ingress-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get ingress
```

選択されたコントローラー、ホスト、TLS シークレット、および実際の外部からの応答を検証してください。ルーティングや証明書のエラーを隠すために TLS チェックを無効化しないでください。

## 関連トピック {#related-topics}

- [Kubernetes ターゲット](../../targets/kubernetes/overview.md)
- [Docker デプロイメント](docker-deploy.md)
- [ヘルスチェック](../maintenance/health-checks.md)
