---
title: "Hata Yönetimi"
description: "Hata türleri, çıkış kodu açıklaması ve başarısızlık sınıflandırması"
slug: "/tr/docs/core/execution-engine/features/error-handling"
locale: "tr"
canonicalId: "core/execution-engine/features/error-handling"
canonicalSha256: "b9c5769ed497b830"
---

# Hata Yönetimi {#error-handling}

Çıkış kodu kararları için tamamlanmış komut sonuçlarını, güvenilir bir sonucu engelleyen başarısızlıklar için ise sınıflandırılmış hataları kullanın. Bir işlemi yeniden denemek ayrı bir karardır: kaybolan bir yanıt, uzak etkisinin başarısız olduğunu kanıtlamaz.

## Genel Bakış {#overview}

Hata yönetimi (`packages/core/src/core/error.ts`) şunları sağlar:

- Açık hata işleme için **sonuç (Result) kalıbı**
- İleti ifadelerinden bağımsız, programatik dallanma için **kararlı bir başarısızlık sınıflandırması** (`kind`)
- Üstel geri çekilmeli (exponential backoff) **otomatik yeniden deneme mantığı**
- Bağdaştırıcılar arasında **hata bağlamının korunması**
- **Zarif bozulma (graceful degradation)** stratejileri
- **Olay tabanlı günlükleme** ve kurtarma

## Sonuç Kalıbı {#result-pattern}

### Temel Kullanım {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Using nothrow() to get a Result instead of throwing
const result = await $`command-that-might-fail`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.error('Exit code:', result.exitCode);
  console.error('Stderr:', result.stderr);
}
```

### Sonuç Türü Tanımı {#result-type-definition}

`@xec-sh/core` paketinden `ExecutionResult` türünü içe aktarın. `ok`, `exitCode`, `signal` ve `cause` alanları tamamlanma durumunu açıklar. `stdout`, `stderr`, `stdall` ve `buffer()` yakalanan çıktıyı sunar. Üstveriler arasında `command`, `duration`, `startedAt`, `finishedAt`, `adapter`, `host` ve `container` bulunur. `throwIfFailed()` başarısız tamamlanmış bir sonucu `CommandError` hatasına dönüştürür.

Xec 0.13.0 sürümünde `.nothrow()` yalnızca tamamlanmış başarısız bir sonucun işlenmesini değiştirir. Girdi çözümleme, kimlik doğrulama, süreç başlatma (spawn), iptal ve bilinmeyen sonuç hataları `.text()` ve `.cache()` üzerinden de dahil olmak üzere reddedilme (rejection) olarak kalır. Reddedilen veya belirsiz denemeler tamamlanmış sonuç olarak önbelleğe alınmaz; `.nothrow()` açık olduğunda sıfır olmayan tamamlanmış sonuçlar önbelleğe alınabilir. Bir bağdaştırıcı, iptal sonrasında onaylanmış sonlandırmayı sinyali veya `aborted` kanıtıyla birlikte bir sonuç olarak bildirebilir. Bu uç durumu yakalanan bir hatadan türetmek yerine bizzat doğrulamalıdır.

Yayınlanan 0.12.0 sürümünde, `.nothrow()` altında bu başarısızlıkları yapay bir çıkış kodu 1'e dönüştürebilen bir kusur bulunmaktadır. Bu yapay değeri uzakta tamamlanma kanıtı veya yeniden deneme yetkisi olarak görmeyin; düzeltilmiş sürümü kullanana kadar hata fırlatan (throwing) yolu tercih edin.

## Hata Sınıfları {#error-classes}

`CommandError`, `ConnectionError`, `TimeoutError`, `AdapterError`, `DockerError`, `KubernetesError` ve `MaxBufferExceededError` sınıfları `ExecutionError` sınıfından türer. `code` alanı hata türünü tanımlar, `kind` başarısızlığı sınıflandırır ve `details` bağdaştırıcıya özgü bağlamı içerir.

`RetryError`, `Error` sınıfından türer ve denenen sonuçları kaydeder. `instanceof` kontrolleri için herkese açık sınıfları kullanın.

### Belirli Hataları İşleme {#handling-specific-errors}

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try {
  await $.ssh({ host: 'web-1', username: 'deploy' })`systemctl is-active api`;
} catch (error) {
  if (error instanceof CommandError) console.error('Service check exited', error.exitCode);
  else if (error instanceof ExecutionError) console.error('Transport failure', error.kind);
  throw error;
}
```

### Bir Başarısızlığın Nedeni {#why-a-failure-failed}

```typescript
import { $, classifyFailure } from '@xec-sh/core';

try {
  await $.docker('api')`./migrate.sh`;
} catch (error) {
  const kind = classifyFailure(error);
  if (kind === 'outcome-unknown' || kind === 'connection-lost') {
    console.error('Inspect migration state before deciding whether to repeat it');
  }
  throw new Error(`Migration failed (${kind})`, { cause: error });
}
```

Sınıflandırmalar şunlardır: `command-failed`, `outcome-unknown`, `timeout`, `connection-lost`, `connection-refused`, `authentication`, `not-found`, `permission-denied`, `invalid-usage`, `host-key-mismatch` ve `unknown`. `recoverable`, yeni bir aktarımın başarılı olabileceği bağlantı başarısızlıklarını tanımlar. Uygulamalar bir işlemi tekrarlamanın güvenli olup olmadığını ayrıca belirlemelidir.

## Yeniden Deneme Mantığı {#retry-logic}

### Otomatik Yeniden Denemeler {#automatic-retries}

```typescript
import { $, retry } from '@xec-sh/core';

// retry() takes a function returning a command, not a chained call.
// It retries when the command throws a CommandError (the default for a
// command that isn't .nothrow()'d) — other failures propagate immediately.
const result = await retry(() => $`curl --fail --silent https://api.example.com/health`, {
  maxRetries: 5,
  initialDelay: 1000,      // ms before the first retry
  maxDelay: 10000,         // cap on the delay between retries
  backoffMultiplier: 2,    // exponential backoff
  onRetry: (attempt, result, nextDelay) => {
    console.log(`Retry ${attempt} after exit code ${result.exitCode}, waiting ${nextDelay}ms`);
  }
});
```

Tüm denemelerin tükenmesi `RetryError` fırlatır; bu hata `attempts`, `lastResult` ve tüm ara `results` değerlerini taşır:

```typescript
import { $, retry, RetryError } from '@xec-sh/core';

try {
  await retry(() => $`curl --fail --silent https://api.example.com/health`, { maxRetries: 3 });
} catch (error) {
  if (error instanceof RetryError) {
    console.log(`Failed after ${error.attempts} attempts`);
    console.log('Last exit code:', error.lastResult.exitCode);
  }
}
```

Aynı seçenekler, türetilen motor üzerinden çalıştırılan her komuta uygulanan bir zincir olarak da mevcuttur — her çağrıyı tek tek `retry(() => ...)` içine sarmalamak istemediğinizde kullanışlıdır:

```typescript
await $.retry({ maxRetries: 3 })`unstable-service`;
```

### Koşullu Yeniden Denemeler {#conditional-retries}

```typescript
import { $, retry } from '@xec-sh/core';

await retry(() => $`curl --fail --silent --show-error https://api.example.com/health`, {
  maxRetries: 3,
  initialDelay: 500,
  jitter: true,
  isRetryable: result => [7, 28, 52, 56].includes(result.exitCode),
});
```

Bu örnek, seçili curl bağlantı başarısızlıkları için salt okunur bir sağlık yoklamasını yeniden dener. `CommandError` dışındaki bir aktarım hatası hemen yayılır.

### Geri Çekilme (Backoff) {#backoff}

```typescript
import { $, retry } from '@xec-sh/core';

await retry(() => $`curl --fail --silent https://api.example.com/health`, {
  maxRetries: 3,
  initialDelay: 500,
  maxDelay: 5000,
  backoffMultiplier: 2,
  jitter: true,
  isRetryable: result => [7, 28].includes(result.exitCode),
});
```

`backoffMultiplier: 1` sabit bir gecikme verir. `maxRetries` ilk denemeyi hariç tutar. Aynı çekirdek seçenekler `$.retry(options)` üzerinden de kullanılabilir.

## Hata Bağlamı {#error-context}

### Bir Sonuçtan veya Hatadan Bağlam Okuma {#reading-context-from-a-result-or-error}

```typescript
const remote = $.ssh({ host: 'server.com', username: 'user' });

const result = await remote`failing-command`.nothrow();
if (!result.ok) {
  console.log('Context:', {
    adapter: result.adapter,
    host: result.host,
    command: result.command,
    duration: result.duration,
  });
}
```

Bir `ExecutionError` nesnesinin başarısızlık hakkında bildiği her şey `.details` içindedir — şekli sınıfa bağlıdır. `CommandError.details` içinde `exitCode`, `signal`, `stdout`, `stderr`, `duration` ve `callSite` bulunur; `ConnectionError.details` içinde ise `host` ve `originalError` yer alır.

```typescript
import { $, CommandError } from '@xec-sh/core';
const remote = $.ssh({ host: 'web-1', username: 'deploy' });
try {
  await remote`failing-command`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Failed at:', error.callSite);
    console.log('Stderr:', error.stderr);
  }
}
```

### Özel Bağlam Ekleme {#adding-custom-context}

Fırlatılan bir hataya rastgele özel bağlam (bir dağıtım adı, bir hizmet sürümü) eklemenin yerleşik bir yolu yoktur. Bunun yerine standart `cause` zincirini kullanın:

```typescript
try {
  await $`command`;
} catch (error) {
  throw new Error('deployment failed for web-api@1.2.3', { cause: error });
}
```

## Hata Kurtarma {#error-recovery}

### Yedekleme Zincirleri {#fallback-chains}

Alternatif hedefleri yalnızca veri tutarlılığının ikameye izin verdiği okuma işlemleri için tanımlayın. Başarısız bir dağıtım veya taşıma (migration), özgün hedefin incelenmesini gerektirir. Kullanılamayan işlemi bildirirken özgün hatayı koruyun. Xec, uygulamanın bu kararı verebilmesi için başarısızlık sınıflandırmasını dışa açar.

### Devre Kesici Kalıbı {#circuit-breaker-pattern}

Devre kesici (circuit breaker), çağıranın hizmet politikasına aittir. Bir iş akışı gerektirdiğinde hata eşiğini, bekleme süresini, salt okunur kurtarma yoklamasını ve paylaşılan durumu açıkça tanımlayın. Xec bu politika için sınıflandırılmış başarısızlıkları ve çalıştırma olaylarını sunar. SSH bağlantı havuzu ise aktarım yeniden kullanımını bağımsız olarak yönetir.

## Zaman Aşımı Yönetimi {#timeout-handling}

### Komut Zaman Aşımları {#command-timeouts}

```typescript
import { ExecutionError } from '@xec-sh/core';

// Simple timeout
try {
  await $`long-running-command`.timeout(5000);  // 5 seconds
} catch (error) {
  if (error instanceof ExecutionError && error.kind === 'timeout') {
    console.log('Command timed out:', error.message);
  }
}

// Timeout with a custom signal
await $`server-process`.timeout(10000, 'SIGTERM');

// A duration string reads better than a bare number of milliseconds
await $`graceful-shutdown`.timeout('10s', 'SIGTERM');
```

`.timeout()` bir süre ve isteğe bağlı bir sinyal alır — bu sinyal süreci durduramazsa zorla sonlandırmak için ayrı bir ek süre (grace-period) seçeneği yoktur.

Onaylanmış bir yerel zaman aşımı `TimeoutError` üretebilir. Uzak gönderimden sonra bir son süre (deadline), tamamlanma onaylanmadığı için bunun yerine `ExecutionOutcomeUnknownError` üretebilir. Hem `timeout` hem de `outcome-unknown` durumlarını kanıtlarına göre işleyin; yalnızca `timeout` durumunu incelemek belirsiz uzak işlemleri kaçırır. Tek başına bir zaman aşımı veya kanal kapanması, uzakta sonlandırmayı kanıtlamaz.

### Basamaklı Zaman Aşımları {#cascading-timeouts}

```typescript
// Different timeouts for different stages
async function deployWithTimeouts() {
  const remote = $.ssh({ host: 'server.com', username: 'deploy' });
  
  // Quick commands with short timeout
  await remote`git pull`.timeout(10000);
  
  // Build with longer timeout
  await remote`npm run build`.timeout(60000);
  
  // Deployment with very long timeout
  await remote`npm run deploy`.timeout(300000);
}
```

## Doğrulama ve İddialar {#validation-and-assertions}

### Girdi Doğrulama {#input-validation}

```typescript
import { $ } from '@xec-sh/core';

async function checkService(service: string) {
  const allowed = new Set(['api', 'worker']);
  if (!allowed.has(service)) throw new Error('Unknown managed service');
  return $`systemctl is-active ${service}`;
}

console.log(await checkService('api'));
```

Çalıştırmadan önce işlemi ve bağımsız değişkenlerini doğrulayın. Şablon enterpolasyonu bağımsız değişken değerlerini kaçış karakterleriyle güvenli hale getirir. Bir komut dizesini birkaç yasaklı alt dize açısından kontrol etmek, tüm kabuk programının güvenli olduğunu kanıtlayamaz.

### Çıktı İddiaları {#output-assertions}

`ProcessPromise` üzerinde yerleşik bir `.assert()` yoktur — sonucu doğrudan kontrol edin:

```typescript
const result = await $`echo "test"`;
if (result.exitCode !== 0 || !/test/.test(result.stdout)) {
  throw new Error(`Unexpected output: ${result.stdout}`);
}

// Or against a health check's parsed output
const status = await $`health-check`.json();
if (status.status !== 'healthy') {
  throw new Error('Health check failed');
}
```

## Hata Toplama {#error-aggregation}

### Paralel Hata İşleme {#parallel-error-handling}

```typescript
import { $, parallel } from '@xec-sh/core';

// parallel() sorts commands into succeeded/failed by exit code, so a
// .nothrow()'d failure lands in `failed` as an ExecutionResult rather than
// rejecting the whole batch
async function deployToAllServers(servers: string[]) {
  const { failed } = await parallel(
    servers.map(server => $.ssh(server)`deploy.sh`.nothrow())
  );
  
  if (failed.length > 0) {
    console.error('Deployment failures:', failed);
    throw new Error(`${failed.length} of ${servers.length} servers failed`);
  }
}
```

### Hata Özetleri {#error-summaries}

```typescript
import { ExecutionError } from '@xec-sh/core';
// Summarize multiple errors
class ErrorSummary {
  private errors: ExecutionError[] = [];
  
  add(error: ExecutionError) {
    this.errors.push(error);
  }
  
  getSummary() {
    const byCode = this.errors.reduce((acc, err) => {
      acc[err.code] = (acc[err.code] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    
    return {
      total: this.errors.length,
      byCode,
      mostCommon: Object.entries(byCode)
        .sort(([,a], [,b]) => b - a)[0],
      samples: this.errors.slice(0, 3)
    };
  }
}
```

## Günlükleme ve Hata Ayıklama {#logging-and-debugging}

### Hata Günlükleme {#error-logging}

`command:complete`, bağdaştırıcı tarafından döndürülen sonuçları bildirir. Dolayısıyla `.nothrow()` ile tamamlanmış sıfır olmayan bir çıkış bu olaya ulaşır. Varsayılan hata fırlatma politikasında ise aynı çıkış bir `CommandError` olur ve aktarım ile çalıştırma hatalarının yanında `command:error` olayına ulaşır. Sonuç ve reddetme gözlemcilerini komutun kullandığı politikayla tutarlı tutun:

```typescript
$.on('command:complete', ({ command, exitCode, duration }) => {
  if (exitCode !== 0) {
    console.error({ level: 'ERROR', command, exitCode, duration });
  }
});

$.on('command:error', ({ command, error, duration, timestamp }) => {
  console.error({
    timestamp: timestamp.toISOString(),
    level: 'ERROR',
    command,
    error,      // the error message, as a string
    duration,
  });
});

// $.verbose echoes every command (with secrets masked) to stderr before it
// runs — the closest built-in equivalent to a debug mode. It only exists on
// the top-level global $; a derived engine needs .config.set({ verbose: true }).
$.verbose = true;
await $`failing-command`;
```

### Hata Telemetrisi {#error-telemetry}

```typescript
// Event listeners do not turn background I/O into awaited execution work.
// Handle delivery failure locally; do not let telemetry hide command failure.
$.on('command:error', ({ command, error, duration }) => {
  void fetch('https://telemetry.example.com/errors', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    signal: AbortSignal.timeout(5_000),
    body: JSON.stringify({
      service: 'xec-automation',
      command,
      error,
      duration,
      timestamp: Date.now()
    })
  }).then(response => {
    if (!response.ok) console.error('Error telemetry was rejected', response.status);
  }).catch(() => console.error('Error telemetry could not be delivered'));
});
```

## En İyi Uygulamalar {#best-practices}

### Yapılması Gerekenler ✅ {#dos-}

Gerçek başarısızlığı sınıflandırın, nedeni (`cause`) koruyun, yeniden denemeleri ve son süreleri sınırlandırın ve bilinmeyen bir uzak sonucun ardından durumu kontrol edin. Tanılama kayıtlarında kimlik doğrulama hatalarını, yetkilendirme başarısızlıklarını ve tamamlanmış sıfır olmayan çıkışları ayırt edilebilir tutun.

### Yapılmaması Gerekenler ❌ {#donts-}

Yalnızca bağlantı kurtarılabilir olduğu için yan etkileri yeniden denemekten, başarısız sonuçları yutmaktan veya belirsiz bir değişiklikten sonra hedef değiştirmekten kaçının. Özgün hatayla birlikte işlemi ve hedefi de bildirin.

## Uygulama Ayrıntıları {#implementation-details}

Hata yönetimi şu dosyalarda uygulanmıştır:
- `packages/core/src/types/result.ts` - `ExecutionResult` tür tanımı
- `packages/core/src/core/result.ts` - `ExecutionResult` uygulaması
- `packages/core/src/core/error.ts` - Hata sınıfları ve `explainExitCode`
- `packages/core/src/core/failure-kind.ts` - `FailureKind` sınıflandırması
- `packages/core/src/utils/retry-adapter.ts` - Yeniden deneme mantığı uygulaması

## Ayrıca Bakınız {#see-also}

- [Çalıştırma API'si](/tr/docs/core/execution-engine/api/execution-api)
- [Bağlantı Havuzlama](/tr/docs/core/execution-engine/features/connection-pooling)
- [Performans Optimizasyonu](/tr/docs/core/execution-engine/performance/optimization)
- [Hata Ayıklama Kılavuzu](/tr/docs/guides/development/debugging)
