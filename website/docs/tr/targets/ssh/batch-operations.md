---
sidebar_position: 5
title: "SSH Toplu İşlemleri"
description: "Birden fazla SSH sunucusunda komut çalıştırma"
slug: "/tr/docs/targets/ssh/batch-operations"
locale: "tr"
canonicalId: "targets/ssh/batch-operations"
canonicalSha256: "5a3da9f5184f7339"
---

# SSH Toplu İşlemleri {#ssh-batch-operations}

## Genel Bakış {#overview}

Özel bir "bunu N sunucuda çalıştır" API'si yoktur. Çoklu sunucu yürütmesi, bir `$.ssh(host)` bağlamları listesi üzerinde düz `Promise.all`/`Promise.allSettled` kullanımı veya bir hedef deseniyle CLI'ın `xec on` komutudur. (`$.batch()` mevcuttur ancak bununla ilgisizdir: tek bir hedefe karşı bir komut dizesi veya `Command` nesnesi dizisini paralelleştirir ve etiketli şablon olarak çağrılabilmesi yerine doğrudan bir `Promise` döndürür — `$.batch(hosts)\`cmd\`` çalışmaz.)

## Her Sunucuda Çalıştırma {#running-on-every-host}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com', 'web3.example.com'];

// Fails fast: rejects as soon as any host fails
const uptimes = await Promise.all(
  hosts.map(host => $.ssh(`deploy@${host}`)`uptime`.text())
);
uptimes.forEach((up, i) => console.log(`${hosts[i]}: ${up}`));
```

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

// Resilient: every host runs regardless of others failing
const settled = await Promise.allSettled(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl status nginx`.text())
);

for (const [i, result] of settled.entries()) {
  if (result.status === 'fulfilled') {
    console.log(`${hosts[i]}: ${result.value}`);
  } else {
    console.error(`${hosts[i]} failed:`, result.reason.message);
  }
}
```

Açılacak reddedilmiş bir promise olmadan yalnızca her sunucunun sonucunu istediğinizde, `.nothrow()` genellikle `Promise.allSettled` yönteminden daha iyi bir seçenektir:

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

const results = await Promise.all(hosts.map(host => $.ssh(`deploy@${host}`)`uptime`.nothrow()));
const failed = results.filter(r => !r.ok);
```

## Eşzamanlılığı Sınırlama {#limiting-concurrency}

Yüzlerce sunucu üzerinde `Promise.all` çalıştırmak aynı anda o kadar çok SSH bağlantısı açar. Bunun yerine işi parçalara bölün:

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

async function runWithConcurrency<T>(items: string[], limit: number, fn: (item: string) => Promise<T>): Promise<T[]> {
  const results: T[] = [];
  for (let i = 0; i < items.length; i += limit) {
    const chunk = items.slice(i, i + limit);
    results.push(...await Promise.all(chunk.map(fn)));
  }
  return results;
}

await runWithConcurrency(hosts, 5, host => $.ssh(`deploy@${host}`)`apt-get update`);
```

## Başarısız Sunucuları Yeniden Deneme {#retrying-failed-hosts}

`$.ssh(target).retry({ maxRetries, initialDelay, maxDelay })` tek bir sunucunun komutunu hata durumunda yeniden dener (bkz. [SSH Genel Bakışı](./overview.md)). Etkileri güvenle tekrarlanabilen işlemler için yeniden deneme kullanın. Burada `command`, uygulama sahipliğinde bir kabuk betiğidir. Bir toplu işlemde yalnızca başarısız olan sunucuları yeniden denemek için her sonuçlanan (settled) sonucu inceleyin.

```typescript
async function withHostRetry(hosts: string[], command: string, maxAttempts = 3) {
  let remaining = hosts;
  const succeeded: string[] = [];

  for (let attempt = 1; attempt <= maxAttempts && remaining.length > 0; attempt++) {
    const results = await Promise.allSettled(
      remaining.map(host => $.ssh(`deploy@${host}`)`sh -c ${command}`)
    );

    const stillFailing: string[] = [];
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') succeeded.push(remaining[i]!);
      else stillFailing.push(remaining[i]!);
    });

    remaining = stillFailing;
    if (remaining.length > 0 && attempt < maxAttempts) {
      await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
    }
  }

  return { succeeded, failed: remaining };
}
```

## Sıralı / Kademeli Yürütme {#rolling--sequential-execution}

Her sunucuyu aynı anda etkilememesi gereken değişiklikler için sırayla yürütün ve ilk hatada durun:

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

for (const host of hosts) {
  console.log(`Deploying to ${host}...`);
  await $.ssh(`deploy@${host}`)`
    cd /app &&
    git pull &&
    npm ci &&
    npm run build &&
    pm2 reload app
  `;
}
```

Biri başarısız olduktan sonra sonraki sunucuların yine de çalışması gerekiyorsa döngü gövdesini `try`/`catch` içine alın.

## CLI Üzerinden {#from-the-cli}

`xec on`, yapılandırılmış bir veya daha fazla sunucuya karşı bir komut yürütür. `*` veya `{...}` içeren bir hedef deseni, `.xec/config.yaml` dosyasının `targets.hosts` bölümüne göre genişletilir:

```bash
xec on hosts.web-1 "uptime"
xec on "hosts.web-*" "systemctl status nginx" --parallel
xec on "hosts.*" --task deploy --parallel --max-concurrent 5 --fail-fast
```

`--parallel`, eşleşen sunucularda eşzamanlı olarak çalışır (varsayılan en fazla 10 eşzamanlı, `--max-concurrent` ile ayarlanır); bu seçenek olmadan sunucular birer birer çalışır. `--fail-fast`, biri başarısız olduğunda yeni sunucuları başlatmayı durdurur (halihazırda çalışan sunucular iptal edilmez). Hedef desenleri sunucu adlarını eşleştirir — etiket tabanlı seçim yoktur.

## İlgili Belgeler {#related-documentation}

- [SSH Genel Bakışı](./overview.md) - `.retry()` ve komut başına diğer zincirleme yöntemler
- [Bağlantı Yapılandırması](./connection-config.md) - birçok sunucuya dağıtım yaparken havuz boyutlandırması
- [Kimlik Doğrulama](./authentication.md) - sunucu başına kimlik bilgileri
