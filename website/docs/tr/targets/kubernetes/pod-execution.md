---
sidebar_position: 2
title: "Pod Yürütme"
description: "Xec ile Kubernetes pod'ları içinde komut çalıştırma"
slug: "/tr/docs/targets/kubernetes/pod-execution"
locale: "tr"
canonicalId: "targets/kubernetes/pod-execution"
canonicalSha256: "7fe9f32da19637d7"
---

# Pod Yürütme {#pod-execution}

Bir pod içindeki komut yürütme `kubectl exec` üzerinden gerçekleşir. Bu sayfa bu çağrıyı şekillendiren seçenekleri kapsar: pod seçimi, TTY/stdin, kabuk vs. ham (raw) yürütme, ortam ve çalışma dizini, zaman aşımları ve hata yönetimi. `$.k8s(...)` temelleri için [Kubernetes Hedefine Genel Bakış](./overview.md) sayfasına ve belirli bir konteyneri hedeflemek için [Çok Konteynerli Pod'lar](./multi-container.md) sayfasına bakın.

## Doğrudan Pod Yürütme {#direct-pod-execution}

```typescript
import { $ } from '@xec-sh/core';

const processes = await $.k8s({
  pod: 'web-server-abc123',
  namespace: 'production',
})`ps aux`.text();

console.log(processes);
```

## Pod Örneği Kullanma {#using-a-pod-instance}

Aynı pod üzerinde birden fazla komut çalıştırmak için bir kez tutamaç (handle) alın:

```typescript
const pod = $.k8s({ namespace: 'default' }).pod('my-app-pod');

const hostname = await pod.exec`hostname`.text();
const processes = await pod.exec`ps aux | grep node`;

console.log(`Pod: ${hostname}`);
```

## Etikete Göre Pod Seçimi {#pod-selection-by-label}

`-l` ile başlayan bir `pod` değeri, `exec` çağrısı çalışmadan önce eşleşen bir pod adına çözümlenir — bağdaştırıcı, seçicinin kendisi yerine seçicinin eşleştiği ilk pod'u bulur ve onun içine `exec` yapar:

```typescript
await $.k8s({
  pod: '-l app=web,env=production',
  namespace: 'production',
})`systemctl status nginx`;
```

Pod adlarında glob veya düzenli ifade (regex) eşleştirmesi yoktur — `-l` ön eki olmayan bir `pod` değeri doğrudan birebir pod adı olarak kullanılır.

## TTY ve Stdin {#tty-and-stdin}

```typescript
// Full interactive TTY (implies stdin)
await $.k8s({ pod: 'debug-pod', tty: true })`top -b -n 1`;

// Explicitly disable stdin (no -i passed to kubectl)
await $.k8s({ pod: 'worker-pod', stdin: false })`batch-process --config /app/config.json`;
```

`stdin` açıkça `false` olmadıkça `kubectl exec` varsayılan olarak `-i` alır — yalın komutlar zaten stdin bağlı olarak çalıştırılır. `tty: true` ayrıca `-t` ekler ve `stdin` seçeneğinden bağımsız olarak her zaman `-i` anlamını da taşır.

## Özel kubectl Bayrakları {#custom-kubectl-flags}

`execFlags`, `kubectl exec` çağrısına ham argümanlar ekler:

```typescript
await $.k8s({
  pod: 'my-pod',
  execFlags: ['--request-timeout=30s'],
})`long-running-command`;
```

## Kabuk vs. Ham Yürütme {#shell-vs-raw-execution}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
// Through a shell — interpolated values are quoted for it
await pod.exec`ps aux | grep node | wc -l`;
await pod.exec`echo $HOME`;                 // shell expands this

const userInput = 'x; rm -rf /tmp/*';
await pod.exec`echo ${userInput}`;          // safe: shell-escaped, printed literally
await pod.raw`echo ${userInput}`;           // unsafe: spliced into the command as-is
```

Her ikisi de yine pod içinde bir kabuk üzerinden çalışır (borular `|`, `&&`, yönlendirmeler her ikisinde de çalışır) — aradaki fark yalnızca araya yerleştirilen `${}` değerlerinin önce kaçış karakteriyle işlenip işlenmemesidir. `exec` varsayılandır ve güvenilmeyen değerler için güvenlidir; `raw` yalnızca zaten güvendiğiniz veya kabuk sözdizimi olması amaçlanan değerler için kullanın.

## Ortam ve Çalışma Dizini {#environment-and-working-directory}

`namespace` ve `container` bir kez, `$.k8s(...)` veya kısayol çağrısı sırasında ayarlanır — zincirleme ile değiştirilemezler. `env` ve `cwd` ise değiştirilebilir:

```typescript
const configured = $.k8s({ pod: 'my-pod' })
  .env({ DATABASE_URL: 'postgres://localhost:5432/mydb' })
  .cd('/app');

await configured`echo "DB: $DATABASE_URL" && pwd`;
```

Her ikisi de pod'a bir kabuk başlangıcı (`cd ... && export ... && <command>`) olarak ulaşır — Xec'i çalıştıran makinede değil, pod'un içinde çalışırlar.

## Zaman Aşımları ve Yeniden Denemeler {#timeouts-and-retries}

```typescript
const longRunning = $.k8s({ pod: 'batch-processor' }).timeout(300_000); // ms
await longRunning`large-batch-job --input /data/large-file.csv`;

const resilient = $.k8s({ pod: 'api-pod' }).retry({
  maxRetries: 3,
  initialDelay: 1000,
});
await resilient`curl -f http://external-api/data`;
```

## Akış Çıktısı {#streaming-output}

`ProcessPromise`, kubernetes dahil uzun süren herhangi bir komut için eşzamansız satır yinelemesini (async line iteration) destekler:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const tail = pod.exec`tail -f /var/log/app.log`;

for await (const line of tail) {
  if (line.includes('ERROR')) console.error(line);
}
```

Durdurmak için döngüden çıkın ve `tail.kill()` çağırın. Rastgele bir akış komutu yerine özellikle pod günlükleri için `pod.streamLogs()` / `pod.follow()` yöntemlerini tercih edin — bkz. [Günlük Akışı](./log-streaming.md).

## Hata Yönetimi {#error-handling}

```typescript
import { ExecutionError } from '@xec-sh/core';

try {
  await $.k8s({ pod: 'worker-pod' })`failing-command`;
} catch (error) {
  if (error instanceof ExecutionError && error.code === 'KUBERNETES_ERROR') {
    console.log('kubectl failed:', error.message);
    console.log('stderr:', error.details?.stderr);
  }
}
```

Fırlatılan bir hata yerine sonuç nesnesi almak için `.nothrow()` kullanın:

```typescript
const result = await $.k8s({ pod: 'test-pod' })`risky-operation`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed with code:', result.exitCode);
  console.log('Error:', result.stderr);
}
```

## Pod Hazır Olma Durumunu Kontrol Etme {#checking-pod-readiness}

`isPodReady` ve `getPodFromSelector` pod bağlamında değil, bağdaştırıcı üzerinde yer alır — bunlara `$.getAdapter('kubernetes')` üzerinden ulaşın:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

if (await k8s.isPodReady('my-pod', 'default')) {
  await $.k8s({ pod: 'my-pod' })`echo ready`;
}
```
