---
sidebar_position: 2
sidebar_label: "Dağıtım"
title: "Dağıtım Motoru"
description: "Açık dağıtım kancaları, hedef eşzamanlılığı, doğrulama ve kurtarma"
slug: "/tr/docs/ops/deploy"
locale: "tr"
canonicalId: "ops/deploy"
canonicalSha256: "e05bd0ee7d6358a1"
---

# Dağıtım Motoru {#deployment-engine}

`Deployer`, bir hedef tanımlayıcı listesi için kancaları (hook) koordine eder. Kancalar dağıtımı ve varsa trafik yönlendirmesini gerçekleştirir. Tek başına bir hedef adı SSH bağlantısı seçmez: `Command` açıkça bir bağdaştırıcı belirtmediği sürece `ctx.exec` yerel olarak çalışır.

## Temel Kullanım {#basic-usage}

```typescript
import { Deployer } from '@xec-sh/ops';

const deployer = Deployer.create({
  name: 'api', targets: ['web-1.example.com', 'web-2.example.com'],
  strategy: 'rolling', maxConcurrent: 1, abortOnFirstFailure: true,
  timeout: 120_000,
  hooks: {
    deploy: async ctx => {
      await ctx.exec({
        command: 'deployctl', args: ['activate', ctx.version],
        adapter: 'ssh',
        adapterOptions: { type: 'ssh', host: ctx.target, username: 'deploy' },
      });
    },
    rollback: async ctx => {
      if (!ctx.previousVersion) throw new Error('No previous version recorded');
      await ctx.exec({
        command: 'deployctl', args: ['activate', ctx.previousVersion],
        adapter: 'ssh',
        adapterOptions: { type: 'ssh', host: ctx.target, username: 'deploy' },
      });
    },
  },
});

const result = await deployer.deploy('v1.2.3');
console.log(result.success, result.targets);
```

Bu örnekteki `deployctl`, uygulamanın kendi dağıtım komutudur. Xec aktarım, iptal ve yürütme sonuçlarının sahipliğini üstlenir; uygulamanın ise bir sürümün nasıl etkin hale geleceğini tanımlaması gerekir.

## Stratejiler {#strategies}

| Strateji | Zamanlama |
| --- | --- |
| `rolling` | En fazla `maxConcurrent` hedef; varsayılan sınır birdir. |
| `canary` | Önce ilk hedefi tek seferlik dağıtır, doğrular, ardından kalan hedeflere sırayla geçer. |
| `all-at-once` | Tüm hedefleri eşzamanlı olarak başlatır. |
| `blue-green` | Aynı eşzamanlı kanca zamanlaması; kaynak sağlama (provisioning) ve trafik değiştirme açık kanca sorumluluğu olarak kalır. |

`strategy` zorunludur. `abortOnFirstFailure` ile rolling zamanlaması bir başarısızlıktan sonra yeni hedefleri kabul etmeyi durdurur, ancak halihazırda çalışmakta olan tüm hedefleri bekler. Denenmeyen hedefler `skipped: true` ve `success: false` ile kaydedilir.

## Sağlık Kontrolleri {#health-checks}

Özel bir `verify` kancası yerini almadığı sürece, dağıtım kancasından sonra yapılandırılmış bir sağlık kontrolü çalışır. Hem URL hem de komut sağlanmışsa her ikisi de geçmelidir. `retries` deneme sayısını; `interval` başarısız denemeler arasındaki gecikmeyi belirtir.

```typescript
import { Deployer } from '@xec-sh/ops';

const deployer = Deployer.create({
  name: 'api', targets: ['web-1.example.com'], strategy: 'rolling',
  healthCheck: { url: 'https://{{target}}/health', timeout: 5000, retries: 3, interval: 1000 },
  hooks: {
    deploy: async ctx => {
      await ctx.exec`deployment-tool --target ${ctx.target} --version ${ctx.version}`;
    },
  },
});
console.log(await deployer.deploy('v1.2.3'));
```

`healthCheck.command` güvenilir yerel kabuk kaynağıdır. Tırnaksız bir `{{target}}` yer tutucusu, kabuk için tırnak içine alınmış bir argümanla değiştirilir. Bu yer tutucunun etrafına ek kabuk tırnakları koymayın. Daha karmaşık kontroller için `verify` kancasını ve normal bir `ctx.exec` şablonunu veya düz argüman vektörünü tercih edin.

## Kancalar {#hooks}

| Kanca | Ne zaman |
| --- | --- |
| `beforeDeploy` | Hedefin dağıtımından önce. |
| `deploy` | Zorunlu dağıtım eylemi. |
| `verify` | İsteğe bağlı doğrulama; false döndürmek hedefi başarısız kılar. |
| `afterDeploy` | Başarılı doğrulamadan sonra. |
| `rollback` | Bir hedef başarısız olduktan sonra açık kurtarma. |
| `onError` | Kurtarma tamamlandıktan sonra hata işleme. |

Bağlam `target`, `version`, `previousVersion`, `attempt`, `signal`, `exec`, `healthCheck()` ve `log()` alanlarını içerir. Şablonlar yerine konulan verileri kaçış karakterleriyle güvenli hale getirir. Dize komutları güvenilir kabuk kaynağı olarak desteklenmeye devam eder. Her iki biçim de çekirdek `ExecutionResult` promise'i döndürür ve beklenmeyen sıfır dışı çıkışlarda reddedilir.

Başlatılan tüm `ctx.exec` komutları kanca işlemi tamamlanmadan önce birleştirilerek beklenir. Beklenen bir sıfır dışı sonuç için `throwOnNonZeroExit: false` ile bir `Command` kullanın. Dağıtım yapılandırmasındaki `env` ve `cwd`, yerel kanca komutlarına uygulanır.

## Geri Alma {#rollback}

Bir hedef başarısızlığı, yalnızca özgün işlem sonlandıktan sonra yapılandırılmış `rollback` kancasını çağırır. Kurtarma, yeni ve sınırlı bir iptal kapsamı alır. `rolledBack: true` bu kancanın başarıyla tamamlandığı anlamına gelir; `rollbackError` ve `handlerError` kurtarma veya hata işleyici hatalarını ortaya çıkarır.

Açık `deployer.rollback()` yöntemi, bilinen son iyi sürümü dağıtım kancaları aracılığıyla yeniden dağıtır. Başarılı bir dağıtımdan sonra bu, önceki başarılı sürümdür; başarısız bir dağıtımdan sonra ise son başarılı sürümdür. Sürüm geçmişi bellektedir ve başarısız olan ilk dağıtımın geri yüklenecek bilinen iyi bir sürümü yoktur.

## Sonuç {#result}

`success` her hedef için başarılı sonuçlar gerektirir. `targets` yapılandırılan sırayı korur ve hata, süre ve kurtarma alanlarını içerir. `summary` toplam hedefleri, başarılı hedefleri, başarısızlıkları ve başarılı geri alma kancalarını sayar.

## İptal {#cancellation}

`deploy(version, { signal })` ve `rollback({ signal })` bir `AbortSignal` kabul eder. Çekirdek komutlar iptali ve hedef başına süre sınırını (`timeout`, varsayılan beş dakika) devralır. Özel kancalar asenkron işlere `ctx.signal` iletmelidir. İşlem kanca temizliğini ve yerel komutların tamamlanmasını bekler; bunlar hâlâ çalışırken başarı döndürmez.
