---
sidebar_position: 1
title: "Kubernetes Hedefine Genel Bakış"
description: "Pod/ad alanı/konteyner hedefleme ve çoklu küme bağlamıyla kubectl exec üzerinden Kubernetes pod'ları içinde komut yürütme"
slug: "/tr/docs/targets/kubernetes/overview"
locale: "tr"
canonicalId: "targets/kubernetes/overview"
canonicalSha256: "7c3f7ed6c488b883"
---

# Kubernetes Hedefine Genel Bakış {#kubernetes-target-overview}

## Genel Bakış {#overview}

Kubernetes hedefleri, `kubectl exec` komutunu çalıştırarak pod'lar içinde komut yürütür. Xec, Kubernetes API'si ile doğrudan konuşmaz — `kubectl` ikili dosyasını tıpkı bir terminalden çalıştırdığınız gibi yönlendirir. Bağdaştırıcı `packages/core/src/adapters/kubernetes/` konumunda yer alır.

## Ön Koşullar {#prerequisites}

```bash
kubectl version --client
kubectl cluster-info
kubectl config current-context
```

Bağdaştırıcı yaygın kurulum konumlarında (Homebrew, Docker Desktop, standart Linux yolları) `kubectl` arar ve aksi halde `PATH` üzerindeki `kubectl` aracına geri döner. Sizinki başka bir yerde bulunuyorsa `kubectlPath` ayarını açıkça yapın.

## Temel Yürütme {#basic-execution}

```typescript
import { $ } from '@xec-sh/core';

// Shorthand: [namespace/]pod[:container]
await $.k8s('api-pod')`ls -la /app`;
await $.k8s('prod/api-7d9f')`hostname`;
await $.k8s('prod/api-7d9f:sidecar')`ps aux`;

// Object form — the only form that accepts every option
await $.k8s({ pod: 'api-pod', namespace: 'production', container: 'app' })`npm test`;
```

`$.k8s(target)` tam olarak bir argüman alır: ya kısa yol dizesi ya da bir seçenekler nesnesi — ikisi birleştirilemez. Sonrasında zincirlenecek bir `.container(...)` yöntemi yoktur; bunu ilk çağrıda veya kısa yolun `:container` sonekinde ayarlayın.

## Zincirleme {#chaining}

`$.k8s(...)`, herhangi bir şey çalıştırmadan önce iyileştirebileceğiniz bir bağlam döndürür:

```typescript
const app = $.k8s({ pod: 'api-pod' })
  .cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30000)                              // milliseconds; duration strings such as '30s' also work
  .retry({ maxRetries: 3, initialDelay: 1000 });

await app`npm test`;
```

Her çağrı geçerli olanı değiştirmek yerine yeni bir bağlam döndürür, bu nedenle diğer bağdaştırıcılar gibi birleşir. `.env(...)` önceden ayarlanmış olanla birleşir; diğerleri üzerine yazar.

## Pod API'si {#the-pod-api}

`.pod(name)`, bağlamda halihazırda ayarlanmış olan ad alanında, düz exec'ten daha fazlasını sunan tek bir pod'a bağlı bir tutamaç döndürür:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');

await pod.exec`hostname`;                // through a shell, interpolated values quoted
await pod.raw`echo "no escaping here"`;  // values interpolated literally

await pod.logs({ tail: 100 });
await pod.portForward(8080, 80);
await pod.copyTo('./config.json', '/app/config.json');
```

`pod.exec` ve `pod.raw`, herhangi bir Xec komutunun döndürdüğü aynı `ProcessPromise` nesnesini döndürür — `.nothrow()`, `.timeout()`, `for await` satır yinelemesi ve `.pipe()` hepsi çalışır. Konteyner seçimi için [Pod Yürütme](./pod-execution.md) ve [Çok Konteynerli Pod'lar](./multi-container.md) sayfalarına; her yetenek hakkında ayrıntılı bilgi için [Günlük Akışı](./log-streaming.md), [Bağlantı Noktası Yönlendirme](./port-forwarding.md) ve [Dosya İşlemleri](./file-operations.md) sayfalarına bakın.

## Küme ve Bağlam {#cluster-and-context}

Her çağrı kendi kümesini adlandırabilir:

```typescript
await $.k8s({ pod: 'api', context: 'production-cluster', kubeconfig: '/etc/kubernetes/production.yaml' })`whoami`;
```

`context` olmadan, bir hedef çalıştırıldığı makinede `kubectl config current-context` komutunun o anda işaret ettiği kümeye karşı çalışır — operatörün yerel kubectl durumundan bağımsız olarak belirli bir kümeye ulaşması gereken her şey için bunu açıkça ayarlayın.

Her `$.k8s(...)` çağrısı için tekrarlamak yerine varsayılanları ayarlamak amacıyla bağdaştırıcıyı baştan bir kez yapılandırın:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    kubernetes: {
      context: 'production-cluster',
      kubeconfig: '/etc/kubernetes/production.yaml',
      namespace: 'production',
      kubectlPath: '/usr/local/bin/kubectl',
      kubectlTimeout: 30000,
    },
  },
});
```

Bireysel bir `$.k8s(...)` çağrısına geçirilen hedef başına değerler bu varsayılanları geçersiz kılar.

## Düşük Düzey Bağdaştırıcı Erişimi {#low-level-adapter-access}

Pod API'sinin kapsamadığı şeyler için — pod hazırlığını denetleme, etiket seçici çözümleme, rastgele `kubectl` çalıştırma — doğrudan bağdaştırıcıya erişin:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

await k8s.isPodReady('api-pod', 'production');
const pod = await k8s.getPodFromSelector('app=web', 'production');
const { stdout } = await k8s.executeKubectl(['get', 'pods', '-o', 'name'], {
  context: 'production-cluster', throwOnNonZeroExit: true,
  timeout: 10_000, maxBuffer: 1024 * 1024,
});
```

`new KubernetesAdapter(config)` yukarıdaki `configure()` ile aynı yapılandırma şeklini alarak motor dışında bağımsız bir örnek oluşturur. `$` tarafından yönetilmez, bu nedenle işiniz bittiğinde kendi `.dispose()` yöntemini çağırın.

## Hata Yönetimi {#error-handling}

`executeKubectl` varsayılan olarak olağan bir sıfır olmayan çıkış için `{ stdout, stderr, exitCode }` döndürür. Bunu reddetmek için `throwOnNonZeroExit: true` geçirin. Bir başlatma hatası, çıktı sınırı, zaman aşımı veya iptal yine de reddedilir; hiçbir zaman başarılı bir boş sonuca dönüştürülmez. Zaman aşımları ve iptal, sahip olunan işlem temizliğini bekler.

Reddedilen bir kubectl çıkışı, `code: 'KUBERNETES_ERROR'` ile `ExecutionError` kullanır — stdout/stderr doğrudan hata üzerinde değil `.details` üzerinde yer alır:

```typescript
import { ExecutionError } from '@xec-sh/core';

try {
  await $.k8s('worker-pod')`failing-command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    console.error(error.code, error.details?.stderr);
  }
}

// Or without throwing
const result = await $.k8s('worker-pod')`risky-operation`.nothrow();
if (!result.ok) {
  console.error(result.exitCode, result.stderr);
}
```

## İlgili Sayfalar {#related}

- [Pod Yürütme](./pod-execution.md)
- [Çok Konteynerli Pod'lar](./multi-container.md)
- [Bağlantı Noktası Yönlendirme](./port-forwarding.md)
- [Günlük Akışı](./log-streaming.md)
- [Dosya İşlemleri](./file-operations.md)
- [`.xec/config.yaml` içindeki Kubernetes hedefleri](../../configuration/targets/kubernetes-targets.md)
- [`xec in` — CLI pod yürütme](../../commands/built-in/in.md)
