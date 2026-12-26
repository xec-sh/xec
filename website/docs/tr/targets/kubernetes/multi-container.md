---
sidebar_position: 3
title: "Çoklu Konteyner Podları"
description: "Çoklu konteyner Kubernetes podlarında belirli konteynerleri hedefleme"
slug: "/tr/docs/targets/kubernetes/multi-container"
locale: "tr"
canonicalId: "targets/kubernetes/multi-container"
canonicalSha256: "8446113f56cce4d9"
---

# Çoklu Konteyner Podları {#multi-container-pods}

Bir pod; günlükleme, vekil sunucu veya metrikler için çalışan yan konteynerlerin (sidecar) yanında bir ana süreç olmak üzere birden fazla konteyner çalıştırabilir. `kubectl exec` çağrı başına tam olarak bir konteynerde çalışır; bu nedenle hangisinin seçileceğini Xec'in `container` seçeneği belirler.

## Bir Konteyneri Hedefleme {#targeting-a-container}

`container`, zincirleme ile değil hedefin oluşturulduğu yerde — nesne biçimiyle veya kısa gösterimin `:container` sonekiyle — ayarlanır:

```typescript
import { $ } from '@xec-sh/core';

await $.k8s({ pod: 'web-app-pod', container: 'app', namespace: 'production' })`curl -s http://localhost:8080/health`;

await $.k8s({ pod: 'web-app-pod', container: 'log-collector', namespace: 'production' })`tail -n 50 /var/log/app.log`;

// Shorthand form
await $.k8s('production/web-app-pod:log-collector')`tail -n 50 /var/log/app.log`;
```

`container` olmadan `kubectl exec`, podun varsayılanını (ilk konteynerini) kullanır.

## Konteynerleri Keşfetme {#discovering-containers}

Xec düzeyinde bir konteyner listeleme yoktur — bağdaştırıcı üzerinden doğrudan `kubectl`'e sorun:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

async function getContainers(pod: string, namespace: string): Promise<string[]> {
  const { stdout } = await k8s.executeKubectl([
    'get', 'pod', pod,
    '-n', namespace,
    '-o', 'jsonpath={.spec.containers[*].name}',
  ], { throwOnNonZeroExit: true });
  return stdout.trim().split(' ').filter(Boolean);
}
```

## Her Konteynerde Komut Çalıştırma {#running-a-command-in-every-container}

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const adapter = $.getAdapter('kubernetes') as KubernetesAdapter;
const { stdout } = await adapter.executeKubectl([
  'get', 'pod', 'multi-container-pod', '-n', 'production',
  '-o', 'jsonpath={.spec.containers[*].name}',
], { throwOnNonZeroExit: true });
const containers = stdout.trim().split(/\s+/).filter(Boolean);

const results = await Promise.all(
  containers.map((container) =>
    $.k8s({ pod: 'multi-container-pod', container, namespace: 'production' })`hostname`.nothrow()
  )
);

containers.forEach((container, i) => {
  console.log(container, results[i]!.ok ? 'ok' : results[i]!.stderr);
});
```

Her konteyner kendi `kubectl exec` sürecini alır — toplu işleme yoktur, bu nedenle komut başına konteyner başına bir alt süreç oluşturulur.

## Konteynerler Podun Ağını Paylaşır {#containers-share-the-pods-network}

Bir poddaki tüm konteynerler tek bir ağ ad alanını ve dolayısıyla tek bir IP'yi paylaşır. 8080 portunu dinleyen bir konteynere aynı poddaki diğer herhangi bir konteynerden `localhost:8080` üzerinden erişilebilir ve [port yönlendirme](./port-forwarding.md) belirli bir konteyneri değil podu hedefler — `portForward` üzerinde `container` seçeneği yoktur. Konteyneri adını belirterek değil, doğru uzak portu seçerek belirleyin.

## İlgili {#related}

- TTY, stdin, kabuk/ham ve hata yönetimi için [Pod Yürütme](./pod-execution.md) — tümü konteyner başına aynı şekilde geçerlidir.
- [Port Yönlendirme](./port-forwarding.md)
- [Dosya İşlemleri](./file-operations.md)
