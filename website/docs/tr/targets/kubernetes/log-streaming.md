---
sidebar_position: 5
title: "Günlük Akışı"
description: "Sınırlı arabellekleme ve açık tamamlanma ile Kubernetes günlüklerini alın veya takip edin"
slug: "/tr/docs/targets/kubernetes/log-streaming"
locale: "tr"
canonicalId: "targets/kubernetes/log-streaming"
canonicalSha256: "fea44fe0cdf39fbd"
---

# Günlük Akışı {#log-streaming}

Pod tutamaçları, `$.k8s(...)` üzerinde seçilen ad alanı, bağlam ve kubeconfig ile `kubectl logs` komutunu çalıştırır. Tek seferlik alma işlemi metin döndürür; akış ise gözlemlenebilir tamamlanma ve beklenen kapatma özelliklerine sahip bir tutamaç sunar.

## Statik Alma {#static-retrieval}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const logs = await pod.logs({ tail: 100, timestamps: true });
console.log(logs);

// Requires an actual previous container instance.
const previous = await pod.logs({ previous: true, tail: 200 });
```

`pod.logs()` takip etmez. Sıfır olmayan bir kubectl çıkışı, `ExecutionError` ve `code: 'KUBERNETES_ERROR'` ile reddedilir.

## Gerçek Zamanlı Akış {#real-time-streaming}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const stream = await pod.streamLogs(
  line => process.stdout.write(line),
  { follow: true, tail: 10, maxBuffer: 1024 * 1024 }
);

try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

Geri çağrı işlevi, özgün yeni satır karakterleri dahil tam satırları alır. Boş satırlar, boşluklar ve yerel parçalar arasında bölünmüş UTF-8 korunur. Sonlandırılmamış bir son satır, yeni satır eklenmeden bir kez iletilir. Kırpma veya biçimlendirme çağıranın tercihine bağlıdır.

`stream.completion`, alt işlem ve çıktısı bittikten sonra sonuçlanır. Başarısız bir çıkış, geri çağrı hatası, iptal, son teslim tarihi veya arabellek sınırı durumunda reddedilir. `await stream.stop()` sonlandırma ister ve aynı tamamlanmayı bekler; tekrarlanan çağrılar sonucu paylaşır. Kasıtlı durdurma yapay bir kubectl hatası üretmez, ancak halihazırda gözlemlenmiş bir hata, hata olarak kalır.

`follow()`, `follow: true` seçeneğini etkinleştirir; seçenekleri `follow` ve `previous` alanlarını içermez:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const stream = await pod.follow(line => process.stdout.write(line), {
  tail: 20, timestamps: true,
});

// When the owning operation is finished:
await stream.stop();
```

## Son Teslim Tarihleri ve İptal {#deadlines-and-cancellation}

Takip akışlarının varsayılan olarak son teslim tarihi yoktur. `timeout` milisaniye cinsindendir; `0` bunu devre dışı bırakır. Takip etmeyen akışlar, bağdaştırıcının yapılandırılmış son teslim tarihini kullanır. `maxBuffer`, tüm akışı tutmak yerine her günlük satırını ve yakalanan stderr'i sınırlar. Bir sınır veya son teslim tarihi, tamamlanma reddedilmeden önce sahip olunan kubectl işlemini durdurur.

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const cancellation = new AbortController();
const stream = await pod.follow(line => process.stdout.write(line), {
  signal: cancellation.signal,
  timeout: 60_000,
  maxBuffer: 1024 * 1024,
});

try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

Bu API'yi gömerken sahip olan işlemin `AbortSignal` nesnesini geçirin. Bir Xec CLI betiğinde `getExecutionSignal()`, komutun işbirlikçi iptal kapsamını sunar; rekabet eden işlem sinyali işleyicileri kurmayın.

## Konteynere Özgü Akış {#container-specific-streaming}

```typescript
const multiPod = $.k8s({ namespace: 'production' }).pod('multi-container-pod');
const stream = await multiPod.follow(line => process.stdout.write(line), {
  container: 'nginx', tail: 50,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

## Düşük Düzey Bağdaştırıcı Biçimi {#low-level-adapter-form}

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;
const stream = await k8s.streamLogs('web-server-pod', line => process.stdout.write(line), {
  namespace: 'production', context: 'production-cluster',
  follow: true, timestamps: true,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

## Çoklu Pod'lar {#multiple-pods}

Yerleşik bir birleştirme yoktur. Her akışa sahip çıkın, tamamlanma işleyicileri ekleyin ve tüm kapatmaları bekleyin. `finally` bloğu, daha önceki bir akış açıldıktan sonra sonraki bir akışın başlatılamaması durumunu da kapsar.

```typescript
import type { K8sLogStream } from '@xec-sh/core';

async function streamAll(pods: string[], namespace: string, signal: AbortSignal) {
  const streams: K8sLogStream[] = [];
  try {
    for (const name of pods) {
      streams.push(await $.k8s({ namespace }).pod(name).follow(
        line => process.stdout.write(`[${name}] ${line}`), { signal, tail: 50 },
      ));
    }
    await Promise.all(streams.map(stream => stream.completion));
  } finally {
    await Promise.allSettled(streams.map(stream => stream.stop()));
  }
}
```

## En İyi Uygulamalar {#best-practices}

- Takip etmeden önce iletilen ilk geçmişi sınırlamak için `tail` değerini sınırlandırın.
- `completion` durumunu gözlemleyin; bir tutamaç almak akışın sağlıklı kaldığının kanıtı değildir.
- İşleminizin sahip olduğu kaynakları serbest bırakmadan önce `stop()` çağrısını bekleyin.
- `previous: true` gerçek bir önceki konteyner örneği gerektirir; yedek (fallback) mekanizması yoktur.
