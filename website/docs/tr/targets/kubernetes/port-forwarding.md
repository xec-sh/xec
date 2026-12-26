---
sidebar_position: 4
title: "Port Yönlendirme"
description: "Pod hizmetlerine yerel erişim için Kubernetes port yönlendirmesi"
slug: "/tr/docs/targets/kubernetes/port-forwarding"
locale: "tr"
canonicalId: "targets/kubernetes/port-forwarding"
canonicalSha256: "b3c91ebf4007569c"
---

# Port Yönlendirme {#port-forwarding}

Port yönlendirme, `kubectl port-forward` komutunu bir alt süreç olarak çalıştırır ve yerel bir portu bir pod portuna bağlar. Tek bir konteyneri değil, podun paylaşılan ağ ad alanını hedefler — bkz. [Çok Konteynerli Podlar](./multi-container.md).

## Sabit Yerel Port {#fixed-local-port}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'default' }).pod('web-app');

const forward = await pod.portForward(8080, 80); // already open when this resolves
console.log(`Access app at: http://localhost:${forward.localPort}`);

await $`curl http://localhost:8080/health`;

await forward.close();
```

## Dinamik Yerel Port {#dynamic-local-port}

Bırakın işletim sisteminden yerel bir portu kubectl istesin. Döndürülen `localPort`, önceden tahmin edilen rastgele bir aday değil, kubectl tarafından bildirilen gerçek dinleyicidir:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const forward = await pod.portForwardDynamic(3000); // remote port 3000, local port assigned
console.log(`API available at: http://localhost:${forward.localPort}`);

await forward.close();
```

## Yönlendirme Durumu {#forward-state}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const forward = await pod.portForward(5432, 5432);

console.log(forward.localPort, forward.remotePort, forward.isOpen); // true

await forward.close();
console.log(forward.isOpen); // false
```

Açtığınız yönlendirmeleri her zaman kapatın — her biri canlı bir `kubectl` alt sürecidir:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const dbForward = await pod.portForward(5432, 5432);
try {
  await $`pg_dump -h localhost -p ${dbForward.localPort} mydb > backup.sql`;
} finally {
  await dbForward.close();
}
```

## Süre Sınırları, İptal ve Sahiplik {#deadlines-cancellation-and-ownership}

Her iki pod yöntemi de son argüman olarak `{ timeout, signal, maxBuffer }` kabul eder.
`timeout` hazırlanma süresini milisaniye cinsinden sınırlar (`0` bu süre sınırını devre dışı bırakır).
Sinyal hazır olduktan sonra da bağlı kalır; böylece iptal işlemi açık bir yönlendirmeyi de kapatır.
Podun hedefindeki bağlam (context) ve kubeconfig bu işleme uygulanır.

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
import { getExecutionSignal } from '@xec-sh/core';

const forward = await pod.portForwardDynamic(3000, {
  timeout: 10_000,
  signal: getExecutionSignal(),
  maxBuffer: 1024 * 1024,
});
try {
  await $`curl http://localhost:${forward.localPort}/health`;
} finally {
  await forward.close();
}
```

kubectl hazır olduğunu bildirmeden önce sıfır çıkış koduyla bile çıkarsa promise reddedilir. `close()` yerel sonlandırmayı bekler; bağdaştırıcının elden çıkarılması (disposal) da açık veya başlamakta olan yönlendirmelerini bekler. Hazır bir yönlendirme daha sonra durabilir: `isOpen` bu durumu yansıtır ve uygulama düzeyinde bağlantının yine de kontrol edilmesi gerekir.

## Çoklu Yönlendirmeler {#multiple-forwards}

```typescript
const k8s = $.k8s({ namespace: 'production' });

const webForward = await k8s.pod('web-server').portForward(8080, 80);
const dbForward = await k8s.pod('database').portForward(5432, 5432);

await $`curl http://localhost:${webForward.localPort}/health`;
await $`pg_isready -h localhost -p ${dbForward.localPort}`;

await Promise.all([webForward.close(), dbForward.close()]);
```

## Düşük Düzey Bağdaştırıcı Biçimi {#low-level-adapter-form}

Bir pod tutamacı olmadan, bağdaştırıcının kendi `portForward` yöntemi açık bir `.open()` çağrısı gerektirir — pod API'sinin aksine otomatik olarak açılmaz:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

const forward = await k8s.portForward('nginx-pod', 0, 80, {
  namespace: 'production',
  dynamicLocalPort: true,
});
await forward.open();

await forward.close();
```

## Hata Yönetimi {#error-handling}

```typescript
async function robustPortForward(podName: string, localPort: number, remotePort: number) {
  const pod = $.k8s({ namespace: 'default' }).pod(podName);

  try {
    return await pod.portForward(localPort, remotePort);
  } catch (error) {
    if (error instanceof Error && error.message.includes('address already in use')) {
      return await pod.portForwardDynamic(remotePort);
    }
    throw error;
  }
}
```

## En İyi Uygulamalar {#best-practices}

- Yerel port çakışmalarını önlemek için dinamik portları (`portForwardDynamic`) tercih edin.
- Bir `finally` bloğunda `close()` çağrısını await ile bekleyin ve sahip olan işlemin sinyalini iletin. Xec CLI betikleri, birbiriyle yarışan süreç sinyal işleyicileri yerine kendi iptal kapsamını kullanır.
- `kubectl port-forward` varsayılan olarak yalnızca localhost'a bağlanır; ek kurulum olmadan yönlendirmelere başka makinelerden erişilemez.
- Bir yönlendirmeye güvenmeden önce bağlantıyı test edin: `` await $`nc -z localhost ${forward.localPort}`.nothrow() ``.
