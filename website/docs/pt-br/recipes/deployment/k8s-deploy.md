---
title: "Implantação no Kubernetes"
description: "Implante manifestos Kubernetes com identidade explícita de cluster e aceitação de rollout"
slug: "/pt-br/docs/recipes/deployment/k8s-deploy"
locale: "pt-br"
canonicalId: "recipes/deployment/k8s-deploy"
canonicalSha256: "e7a995abdcaa2104"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Implantação no Kubernetes {#kubernetes-deployment}

## Problema {#problem}

Aplicar um release conhecido no cluster e namespace pretendidos e, em seguida, distinguir entre aceitação pela API, prontidão do rollout e saúde da aplicação.

## Solução {#solution}

Mantenha as declarações de carga de trabalho nos manifestos ou no chart da aplicação. O Xec executa os comandos do provedor selecionado com contexto e namespace explícitos e aguarda seus resultados. Ele não sintetiza políticas não revisadas de cluster, segredos ou balanceadores de carga.

## Exemplo Rápido {#quick-example}

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('KUBE_CONTEXT and KUBE_NAMESPACE are required');
await $`kubectl --context ${context} --namespace ${namespace} apply -k deploy/overlays/staging`;
await $`kubectl --context ${context} --namespace ${namespace} rollout status deployment/myapp --timeout=180s`.timeout(200_000);
```

O overlay já deve declarar o digest da imagem aceita e o namespace correto. Um rollout bem-sucedido ainda exige aceitação da aplicação.

## Receitas Completas de Implantação no Kubernetes {#complete-kubernetes-deployment-recipes}

### Configuração {#configuration}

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

Alvos de pod configurados são úteis para diagnósticos; aplicar manifestos continua sendo uma operação da API do cluster, não um comando executado dentro de um pod.

### Script Completo de Implantação no Kubernetes {#full-kubernetes-deployment-script}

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

As verificações de projeto nomeadas devem ser implementadas antes de usar este script. Persista a revisão anterior aceita do manifesto/chart e avalie a compatibilidade do esquema antes de aplicar. Em caso de falha, relate o rollout observado e siga o procedimento de recuperação revisado; não repita cegamente nem faça rollback para uma revisão não especificada.

### Implantação com Helm {#helm-deployment}

Fixe a CLI do Helm e o chart usados pelo projeto. Este exemplo passa release, contexto e namespace explícitos e aguarda os recursos declarados:

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('Select the cluster and namespace');
await $`helm upgrade --install myapp ./deploy/chart --kube-context ${context} --namespace ${namespace} --values deploy/values.staging.yaml --wait --timeout 5m`.timeout(330_000);
await $`helm test myapp --kube-context ${context} --namespace ${namespace} --timeout 2m`.timeout(150_000);
```

Testes do chart precisam realmente existir para que `helm test` estabeleça uma verificação da aplicação. Flags de recuperação diferem entre versões do Helm; consulte a [referência da CLI fixada](https://helm.sh/docs/helm/helm_upgrade/) e registre a revisão aceita do release antes da atualização.

### Implantação Canary com Flagger {#canary-deployment-with-flagger}

O Flagger gerencia a progressão canary, métricas e política de tráfego. Instale e valide seus CRDs/controlador separadamente e mantenha o recurso Canary nos manifestos revisados da aplicação. O Xec aplica essa declaração e invoca a verificação de aceitação do projeto:

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('Select cluster and namespace');
await $`kubectl --context ${context} --namespace ${namespace} apply -f deploy/canary.yaml`;
await $`npm run verify:canary -- ${context} ${namespace}`.timeout(900_000);
```

O comando de aceitação deve falhar se a análise for rejeitada ou ainda estiver incompleta. Um objeto Canary criado não equivale a um rollout canary bem-sucedido.

### GitOps com ArgoCD {#gitops-with-argocd}

Quando o ArgoCD gerencia a instalação, atualize a fonte GitOps revisada pelo caminho normal de revisão. Não execute também `kubectl apply` sobre os mesmos recursos a partir de um mecanismo de implantação paralelo.

```typescript
const application = process.env.ARGO_APPLICATION;
if (!application) throw new Error('Select ARGO_APPLICATION');
await $`argocd app sync ${application}`.timeout(300_000);
await $`argocd app wait ${application} --sync --health --timeout 180`.timeout(200_000);
```

Configure e autentique o servidor exato do ArgoCD antecipadamente. Verifique a revisão de origem esperada e o comportamento da aplicação após a sincronização.

## Exemplos de Uso {#usage-examples}

```bash
KUBE_CONTEXT=staging-cluster KUBE_NAMESPACE=myapp-staging xec run scripts/deploy-k8s.ts
```

Forneça também o digest aceito de `APP_IMAGE` e a URL de saúde da aplicação exigidos pelo script completo. Uma entrada ausente falha antes da aplicação.

## Boas Práticas {#best-practices}

Use identidade exata do cluster, credenciais com privilégio mínimo, imagens imutáveis e manifestos revisados. Separe a prontidão da carga de trabalho da migração de dados e da aceitação em nível de negócio. Mantenha políticas específicas de provedor em sua fonte declarativa.

## Solução de Problemas {#troubleshooting}

### Problemas com Pods {#pod-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get pods
kubectl --context staging-cluster --namespace myapp-staging describe deployment myapp
xec logs pods.api --tail 100
```

Inspecione separadamente falhas de agendamento, download de imagens, encerramentos e prontidão.

### Problemas com Services {#service-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get service myapp
kubectl --context staging-cluster --namespace myapp-staging get endpointslices -l kubernetes.io/service-name=myapp
```

### Problemas com Ingress {#ingress-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get ingress
```

Verifique o controlador selecionado, o host, o segredo TLS e a resposta externa real. Não desabilite a verificação de TLS para ocultar um erro de roteamento ou de certificado.

## Tópicos Relacionados {#related-topics}

- [Alvos Kubernetes](../../targets/kubernetes/overview.md)
- [Implantação com Docker](docker-deploy.md)
- [Verificações de Saúde](../maintenance/health-checks.md)
