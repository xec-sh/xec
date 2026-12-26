---
title: "Kubernetes Bağdaştırıcısı"
description: "kubectl aracılığıyla Kubernetes pod'larında komut yürütme"
slug: "/tr/docs/core/execution-engine/adapters/k8s-adapter"
locale: "tr"
canonicalId: "core/execution-engine/adapters/k8s-adapter"
canonicalSha256: "e2e97aeb60183e1a"
---

# Kubernetes Bağdaştırıcısı {#kubernetes-adapter}

Kubernetes bağdaştırıcısı, `kubectl` üzerine kurulu bağlantı noktası yönlendirme, günlük erişimi ve dosya kopyalama özellikleriyle mevcut Kubernetes pod'ları içinde komut yürütmeyi sağlar.

## Genel Bakış {#overview}

Kubernetes bağdaştırıcısı (`packages/core/src/adapters/kubernetes/index.ts`) `kubectl` komutunu çağırır ve şunları sağlar:

- Çoklu konteyner içeren bir pod'daki belirli bir konteyner dahil olmak üzere **pod komut yürütme**
- Bir pod'a **bağlantı noktası yönlendirme**
- **Günlük alma ve akış (streaming)**
- Bir pod'a/pod'dan **dosya kopyalama** (`kubectl cp` aracılığıyla)
- **Ad alanı (namespace) ve bağlam (context) hedefleme**

Küme kaynakları oluşturmaz, yamalamaz veya silmez — pod, Job, ConfigMap, Secret veya Namespace yoktur. Buradaki her şey halihazırda var olan bir pod'u hedefler; tıpkı SSH bağdaştırıcısının bağlandığı ana bilgisayarı sağlamaması gibi, yeni bir pod oluşturmak kapsam dışındadır.

## Temel Kullanım {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Execute in an existing pod — string shorthand or options object
const pod = $.k8s('production/my-app-7d9f8c6b5-x2vjm');
// same as: $.k8s({ pod: 'my-app-7d9f8c6b5-x2vjm', namespace: 'production' })

const files = await pod`ls -la /app`.text();
console.log(files);

// Execute in a specific container of a multi-container pod
const container = $.k8s({
  pod: 'multi-container-pod',
  container: 'app',
  namespace: 'default'
});

await container`cat /etc/config/app.yaml`;
```

`$.k8s(target)` her hedefle aynı zincirleme API'sine (`.env()`, `.cd()`, `.timeout()`, `.shell()`, `.retry()`, `.with()`, `.pwd()`, `.which()`, `.transfer` vb.) sahip bir `K8sExecutionContext` döndürür — K8s hedefine karşı yazılan bir adım, SSH, Docker veya yerel ortama karşı olduğu gibi çalışır.

## Pod Yapılandırması {#pod-configuration}

### Mevcut Pod'larla Çalışma {#working-with-existing-pods}

```typescript
// Connect to a running pod
const existing = $.k8s({
  pod: 'web-server-abc123',
  namespace: 'production'
});

// Execute commands
await existing`ps aux`;
for await (const line of existing`tail -f /var/log/app.log`) {
  console.log(line);
}

// A specific container
const sidecar = $.k8s({
  pod: 'app-pod',
  container: 'logging-agent',
  namespace: 'monitoring'
});
```

`KubernetesAdapterOptions` ayrıca `context` (hangi küme bağlamının kullanılacağı — bu olmadan `kubectl config current-context` neyse o kullanılır) ve `kubeconfig` (belirli bir kubeconfig dosyasının yolu) seçeneklerini kabul eder:

```typescript
const staging = $.k8s({
  pod: 'app-pod',
  namespace: 'staging',
  context: 'staging-cluster'
});
```

## Ad Alanı ve Bağlam {#namespace-and-context}

Bir ad alanı yönetim API'si yoktur (`createNamespace`, `deleteNamespace` ve benzerleri mevcut değildir) — hedefteki `namespace` yalnızca `kubectl`'in adlandırdığınız pod'u hangi ad alanında arayacağını seçer:

```typescript
// Default namespace
const defaultNs = $.k8s({ pod: 'my-pod' });

// A specific one
const prodNs = $.k8s({ pod: 'app-pod', namespace: 'production' });
```

### Pod'lar Arasında Veri Taşıma {#moving-data-between-pods}

Özel bir ad alanları arası kopyalama yöntemi yoktur; çıktıyı yakalayın ve yerel ortamda yaptığınız gibi bir sonraki komuta enterpolasyonla aktarın:

```typescript
const source = $.k8s({ pod: 'source-pod', namespace: 'dev' });
const dest = $.k8s({ pod: 'dest-pod', namespace: 'staging' });

const data = (await source`cat /data/export.json`).stdout;
await dest`cat > /data/import.json <<'XEC_EOF'
${data}
XEC_EOF`;
```

## Bağlantı Noktası Yönlendirme {#port-forwarding}

Bağlantı noktası yönlendirme, `.pod(name)` aracılığıyla ulaşılan bir **pod** yöntemidir — `$.k8s.portForward(...)` yoktur; `k8s` bir ad alanı değil bir yöntemdir ve yönlendirme doğrudan bağlam üzerinde sunulmaz:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-service-7d9f8c6b5-x2vjm');

// Forward a fixed local port to a pod port
const forward = await pod.portForward(8080, 80);

// Access the pod locally
const response = await fetch('http://localhost:8080');

// Close forwarding
await forward.close();
```

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'data', context: 'development' }).pod('database-pod');
const forward = await pod.portForwardDynamic(5432);
try {
  await $`psql -h 127.0.0.1 -p ${forward.localPort} -U app -d app -c 'SELECT 1'`;
} finally {
  await forward.close();
}
```

`K8sPortForward`; `.localPort`, `.remotePort`, `.isOpen` ve `.close()` özelliklerine sahiptir. Aynı pod üzerinde birden fazla bağlantı noktası için birden fazla yönlendirme açın — toplu/çoklu bağlantı noktası biçimi yoktur.

## Günlükler {#logs}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('app-pod');

// One-shot retrieval
const logs = await pod.logs({ tail: 100, timestamps: true });

// A specific container's logs
const nginxLogs = await pod.logs({ container: 'nginx' });

// The previous instance of a crashed/restarted container
const crashLogs = await pod.logs({ previous: true, container: 'app' });
```

### Günlük Akışı {#streaming-logs}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'production', context: 'production' }).pod('worker-0');
const stream = await pod.follow(line => { process.stdout.write(line); }, {
  container: 'app', tail: 100, timeout: 60_000,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

### Birden Fazla Pod'daki Günlükler {#logs-across-several-pods}

Etiket tabanlı bir günlük birleştirme çağrısı yoktur. Eşleşen pod'ları doğrudan `kubectl` ile listeleyin, ardından her birini okuyun:

```typescript
const names = (await $`kubectl get pods -n production -l app=web-server -o jsonpath='{.items[*].metadata.name}'`.text())
  .split(/\s+/);

for (const name of names) {
  const logs = await $.k8s({ namespace: 'production' }).pod(name).logs({ tail: 50 });
  console.log(`${name}:\n${logs}`);
}
```

`KubernetesAdapter.getPodFromSelector(selector, namespace?)` ve `.isPodReady(pod, namespace?)` yöntemleri de mevcuttur ve bunun tek pod'lu sürümünü gerçekleştirir (bir etiket seçici için ilk eşleşme ve bir hazırlık denetimi); bunlara `KubernetesAdapter` türüne dönüştürülmüş `($.getAdapter('kubernetes'))` üzerinden ulaşılabilir, ancak tek bir pod'un ötesindeki durumlar için `kubectl get pods` daha basittir.

## Dosya İşlemleri {#file-operations}

```typescript
const pod = $.k8s({ namespace: 'default' }).pod('app-pod');

// Copy a file (or a directory — kubectl cp handles both) to the pod
await pod.copyTo('/local/config.yaml', '/app/config.yaml');

// Copy from the pod
await pod.copyFrom('/app/logs/error.log', '/local/logs/error.log');

// With a specific container
await pod.copyTo('/local/nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
```

Sıkıştırma seçeneği yoktur — `copyTo`/`copyFrom`, `kubectl cp` komutunu komut satırında davrandığı şekilde çalıştırır. Bunlar pod'a özgü çağrılardır; hedefler arası tek tip arayüz, hedefin ad alanını, konteynerini ve küme bağlamını taşıyan `$.k8s(pod).transfer.upload(local, remote)` ve `.download(remote, local)` aracılığıyla aynı `kubectl cp` komutuna ulaşır. Yalnızca `$.transfer.copy()` URL dilbilgisinin Kubernetes bacağı yoktur — bu yalnızca yerel/SSH/Docker yollarını işler.

## Çok Konteynerli Pod'lar {#multi-container-pods}

Bir yan konteyner (sidecar) — Istio'nunki gibi bir hizmet ağı vekili, bir günlük aracısı veya aynı pod içinde ana konteynerle birlikte çalışan herhangi bir şey — diğer konteynerlerle aynı şekilde ulaşılır: adını açıkça belirtin.

```typescript
// The main container
const app = $.k8s({ pod: 'app-pod', container: 'app', namespace: 'default' });
await app`npm run migrate`;

// A sidecar
const proxy = $.k8s({ pod: 'app-pod', container: 'istio-proxy', namespace: 'default' });
await proxy`curl -s localhost:15000/clusters`;
```

Özel bir "bu pod'daki konteynerleri listele" çağrısı yoktur — doğrudan `kubectl get pod` üzerinden okuyun: `` await $`kubectl get pod app-pod -n default -o jsonpath='{.spec.containers[*].name}'` ``.

## Hata Yönetimi {#error-handling}

Hatalar, belirli bir hata kodu yerine üzerinde dallanılacak bir `kind` içeren ve `ExecutionError` sınıfından türeyen `KubernetesError` veya `CommandError` fırlatır:

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const pod = $.k8s({ pod: 'app-pod', namespace: 'default' });

try {
  await pod`command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    if (error.kind === 'not-found') {
      console.error('Pod or container does not exist');
    } else if (error.kind === 'connection-refused' || error.kind === 'connection-lost') {
      console.error('Cluster unreachable — check kubeconfig and context');
    }
  }
}
```

## Uygulama Ayrıntıları {#implementation-details}

Kubernetes bağdaştırıcısı şu dosyalarda uygulanmıştır:
- `packages/core/src/adapters/kubernetes/index.ts` — ana bağdaştırıcı, `kubectl` çağrısı, bağlantı noktası yönlendirme, günlük akışı, dosya kopyalama
- `packages/core/src/adapters/kubernetes/kubernetes-api.ts` — `K8sExecutionContext`/`K8sPod`, bu sayfa boyunca gösterilen akıcı arayüz
- `packages/core/src/adapters/kubernetes/kubernetes-utils.ts` — hedef ayrıştırma ve yardımcılar

## Ayrıca Bakınız {#see-also}

- [SSH Bağdaştırıcısı](/tr/docs/core/execution-engine/adapters/ssh-adapter)
- [Docker Bağdaştırıcısı](/tr/docs/core/execution-engine/adapters/docker-adapter)
- [Akış](/tr/docs/core/execution-engine/features/streaming)
