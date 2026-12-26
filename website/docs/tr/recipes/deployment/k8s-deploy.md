---
title: "Kubernetes Dağıtımı"
description: "Kubernetes manifestlerini açık küme kimliği ve dağıtım kabulü ile dağıtın"
slug: "/tr/docs/recipes/deployment/k8s-deploy"
locale: "tr"
canonicalId: "recipes/deployment/k8s-deploy"
canonicalSha256: "e7a995abdcaa2104"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Kubernetes Dağıtımı {#kubernetes-deployment}

## Sorun {#problem}

Bilinen bir sürümü hedeflenen kümeye ve ad alanına (namespace) uygulayın, ardından API kabulünü, dağıtım (rollout) hazırlığını ve uygulama sağlığını birbirinden ayırın.

## Çözüm {#solution}

İş yükü bildirimlerini uygulamanın manifestlerinde veya chart'ında tutun. Xec, seçilen sağlayıcı komutlarını açık bağlam (context) ve ad alanıyla yürütür ve sonuçlarını bekler. Gözden geçirilmemiş bir küme, gizli bilgi veya yük dengeleyici politikası sentezlemez.

## Hızlı Örnek {#quick-example}

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('KUBE_CONTEXT and KUBE_NAMESPACE are required');
await $`kubectl --context ${context} --namespace ${namespace} apply -k deploy/overlays/staging`;
await $`kubectl --context ${context} --namespace ${namespace} rollout status deployment/myapp --timeout=180s`.timeout(200_000);
```

Katman (overlay) zaten kabul edilmiş imaj özetini (digest) ve doğru ad alanını bildiriyor olmalıdır. Başarılı bir rollout yine de uygulama kabulü gerektirir.

## Eksiksiz Kubernetes Dağıtım Tarifleri {#complete-kubernetes-deployment-recipes}

### Yapılandırma {#configuration}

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

Yapılandırılmış pod hedefleri tanılama için kullanışlıdır; manifestleri uygulamak bir pod içinde çalıştırılan bir komut değil, bir küme API işlemi olmaya devam eder.

### Tam Kubernetes Dağıtım Betiği {#full-kubernetes-deployment-script}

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

Bu betiği kullanmadan önce adlandırılmış proje kontrolleri uygulanmış olmalıdır. Önceki kabul edilmiş manifest/chart revizyonunu kalıcı hale getirin ve uygulamadan önce şema uyumluluğunu değerlendirin. Hata durumunda gözlemlenen rollout'u bildirin ve gözden geçirilmiş kurtarma prosedürünü kullanın; körü körüne yeniden denemeyin veya belirtilmemiş bir revizyona geri dönmeyin.

### Helm Dağıtımı {#helm-deployment}

Proje tarafından kullanılan Helm CLI'ını ve chart'ı sabitleyin. Bu örnek açık sürüm, bağlam ve ad alanı geçirir ve bildirilen kaynakları bekler:

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('Select the cluster and namespace');
await $`helm upgrade --install myapp ./deploy/chart --kube-context ${context} --namespace ${namespace} --values deploy/values.staging.yaml --wait --timeout 5m`.timeout(330_000);
await $`helm test myapp --kube-context ${context} --namespace ${namespace} --timeout 2m`.timeout(150_000);
```

`helm test` komutunun bir uygulama kontrolü oluşturabilmesi için chart testlerinin gerçekten mevcut olması gerekir. Kurtarma bayrakları Helm sürümleri arasında farklılık gösterir; [sabitlenen CLI için referansı](https://helm.sh/docs/helm/helm_upgrade/) kullanın ve güncellemeden önce kabul edilen sürüm revizyonunu kaydedin.

### Flagger ile Kanarya Dağıtımı {#canary-deployment-with-flagger}

Flagger kanarya ilerlemesinin, metriklerin ve trafik politikasının sahibidir. CRD'lerini/denetleyicisini ayrı olarak kurup doğrulayın ve Canary kaynağını uygulamanın gözden geçirilmiş manifestlerinde tutun. Xec bu bildirimi uygular ve projenin kabul kontrolünü çağırır:

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('Select cluster and namespace');
await $`kubectl --context ${context} --namespace ${namespace} apply -f deploy/canary.yaml`;
await $`npm run verify:canary -- ${context} ${namespace}`.timeout(900_000);
```

Analiz reddedilirse veya hâlâ tamamlanmamışsa kabul komutu başarısız olmalıdır. Oluşturulmuş bir Canary nesnesi, başarılı bir kanarya rollout'u değildir.

### ArgoCD ile GitOps {#gitops-with-argocd}

Kurulumun sahibi ArgoCD olduğunda, gözden geçirilmiş GitOps kaynağını normal inceleme yolu üzerinden güncelleyin. Aynı kaynaklara paralel bir dağıtım mekanizmasından ayrıca `kubectl apply` uygulamayın.

```typescript
const application = process.env.ARGO_APPLICATION;
if (!application) throw new Error('Select ARGO_APPLICATION');
await $`argocd app sync ${application}`.timeout(300_000);
await $`argocd app wait ${application} --sync --health --timeout 180`.timeout(200_000);
```

Tam ArgoCD sunucusunu önceden yapılandırın ve kimlik doğrulamasını yapın. Eşitlemeden sonra beklenen kaynak revizyonunu ve uygulama davranışını doğrulayın.

## Kullanım Örnekleri {#usage-examples}

```bash
KUBE_CONTEXT=staging-cluster KUBE_NAMESPACE=myapp-staging xec run scripts/deploy-k8s.ts
```

Ayrıca tam betiğin gerektirdiği kabul edilmiş `APP_IMAGE` özetini ve uygulama sağlık URL'sini sağlayın. Eksik bir girdi uygulamadan önce başarısız olur.

## En İyi Uygulamalar {#best-practices}

Tam küme kimliği, en az ayrıcalıklı kimlik bilgileri, değişmez imajlar ve gözden geçirilmiş manifestler kullanın. İş yükü hazırlığını veri geçişinden ve iş düzeyindeki kabulden ayırın. Sağlayıcıya özgü politikaları bildirim kaynağında tutun.

## Sorun Giderme {#troubleshooting}

### Pod Sorunları {#pod-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get pods
kubectl --context staging-cluster --namespace myapp-staging describe deployment myapp
xec logs pods.api --tail 100
```

Başarısız zamanlamayı, imaj çekmelerini, çıkışları ve hazırlığı ayrı ayrı inceleyin.

### Servis Sorunları {#service-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get service myapp
kubectl --context staging-cluster --namespace myapp-staging get endpointslices -l kubernetes.io/service-name=myapp
```

### Ingress Sorunları {#ingress-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get ingress
```

Seçilen denetleyiciyi, ana bilgisayarı, TLS gizli bilgisini ve gerçek harici yanıtı doğrulayın. Bir yönlendirme veya sertifika hatasını gizlemek için TLS denetimini devre dışı bırakmayın.

## İlgili Konular {#related-topics}

- [Kubernetes Hedefleri](../../targets/kubernetes/overview.md)
- [Docker Dağıtımı](docker-deploy.md)
- [Sağlık Kontrolleri](../maintenance/health-checks.md)
