---
sidebar_position: 5
sidebar_label: "Sağlık Kontrolleri"
title: "Sağlık Kontrolü Çerçevesi"
description: "Açık iptal desteğine sahip eşzamansız HTTP, TCP, komut ve özel kontroller"
slug: "/tr/docs/ops/health"
locale: "tr"
canonicalId: "ops/health"
canonicalSha256: "3c5364b479a33a79"
---

# Sağlık Kontrolü Çerçevesi {#health-check-framework}

`HealthChecker`, bildirilen gözlemleri değerlendirir ve her kontrol için bir sonuç döndürür. Kontroller varsayılan olarak eşzamanlı çalışır; `run({ sequential: true })` ise bunları bildirim sırasına göre çalıştırır.

## Kullanım {#usage}

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .http('https://api.example.com/health', { status: 200, timeout: 5000 })
  .tcp('db.example.com', 5432, { timeout: 3000 })
  .command({ command: 'docker', args: ['ps', '--format', '{{.Names}}'], shell: false }, { contains: 'api' })
  .run();
console.log(report.healthy, report.checks);
```

## Kontrol Türleri {#check-types}

### HTTP {#http}

`http(url, options)` yanıt durumunu `status` (varsayılan 200) ile karşılaştırır. İsteğe bağlı `contains` seçeneği yanıt gövdesini de denetler. `method`, `headers` ve `body` fetch işlevine iletilir. Zaman aşımı yanıt üstbilgilerini ve gövde okumasını kapsar; varsayılan süresi on saniyedir.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .http('https://api.example.com/health', { status: 200, contains: '"ok":true', timeout: 5000 })
  .run();
console.log(report.summary);
```

### TCP {#tcp}

`tcp(host, port, { timeout })` bir TCP bağlantısının kurulup kurulamadığını bildirir. Hizmet protokolünü doğrulamaz veya kimlik doğrulaması yapmaz. Kontrol sonuçlanmadan önce soket kapatılır. Varsayılan zaman aşımı beş saniyedir.

### Komut {#command}

`command(source, options)` güvenilir kabuk kaynağını veya değişmez `args` içeren bir çekirdek `Command` nesnesini kabul eder. Komut, ortak eşzamansız Xec yürütme motorunu kullanır. Varsayılan son süresi on saniyedir.

Hem `exitCode` (varsayılan sıfır) hem de isteğe bağlı `contains` eşleşmelidir. Sıfır olmayan bir durum kodu beklenebilir, ancak çıktı koşulunu asla atlamaz. İptal edilen veya sinyal gönderilen bir komut sağlıklı sayılmaz. Koşul tam protokol çıktısını okur; tanılama iletileri ise temizlenmiş (sanitized) olarak kalır.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .command({ command: 'git', args: ['rev-parse', '--is-inside-work-tree'], shell: false }, {
    exitCode: 0, contains: 'true', timeout: 5000, cwd: process.cwd(),
  }).run();
console.log(report.healthy);
```

Komut seçenekleri ayrıca `env`, `cwd` ve `signal` alanlarını da kabul eder. Değerler yapılandırmadan veya kullanıcılardan geldiğinde, arasına değer yerleştirilen kabuk dizeleri yerine argüman vektörlerini tercih edin.

### Özel {#custom}

Özel bir kontrol bir boole değeri veya o iletiyle birlikte sağlıklı bir sonuç anlamına gelen bir dize döndürür. Çalıştırmanın isteğe bağlı iptal sinyalini alır. Özel eşzamansız işler iptalle uyumlu çalışmalıdır.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .custom('version', async signal => {
    const response = await fetch('https://api.example.com/version', { signal });
    if (!response.ok) { await response.body?.cancel(); return false; }
    return (await response.text()).startsWith('1.');
  }).run({ signal: AbortSignal.timeout(5000) });
console.log(report.healthy);
```

## Sağlıklı Olana Kadar Bekle {#wait-until-healthy}

```typescript
import { HealthChecker } from '@xec-sh/ops';

const checker = HealthChecker.create().tcp('127.0.0.1', 8080);
const report = await checker.waitUntilHealthy({ timeout: 60_000, interval: 1000 });
console.log(report.summary);
```

Yoklama (polling), etkin kontroller ve yeniden deneme gecikmeleri dahil olmak üzere tek bir genel son süre kullanır. Son süreden sonra fazladan sınırsız bir kontrol gerçekleştirmez. Çağıranın `signal` değeri yoklamayı ve etkin komutları iptal eder. İptal, sıradan bir sağlıksız gözlem gibi görünmek yerine çalıştırmayı reddeder.

## Rapor Yapısı {#report-structure}

Rapor `healthy`, `timestamp`, toplam `duration`, sıralı `checks` ve sağlıklı/sağlıksız sayılarının özetini içerir. Her kontrolde `name`, `healthy`, `duration` ve isteğe bağlı `message` veya `error` bulunur. Boş bir denetleyicinin gözlemi yoktur; bir raporu hazırlık kanıtı olarak değerlendirmeden önce hazırlık politikanızın gerektirdiği kontrolleri bildirin.
