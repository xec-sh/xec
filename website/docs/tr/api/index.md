---
title: "API Referansı"
description: "Xec çekirdek ve CLI paketleri için eksiksiz API referansı"
slug: "/tr/docs/api"
locale: "tr"
canonicalId: "api/index"
canonicalSha256: "1abd7afa1e787d4b"
---

# API Referansı {#api-reference}

## Genel Bakış {#overview}

Çekirdek çalıştırma motoru (@xec-sh/core) ve CLI (@xec-sh/cli) paketleri dahil olmak üzere Xec ekosistemi için eksiksiz API referansı.

## Paket Yapısı {#package-structure}

### @xec-sh/core {#xec-shcore}
Farklı ortamlarda evrensel komut çalıştırma sağlayan çekirdek çalıştırma motoru.

- [Çalıştırma Motoru API'si](./execution-engine.md) - Ana çalıştırma arayüzü
- [Process Promise API'si](./process-promise.md) - Komut çalıştırma sonuçları
- [Türler Referansı](./types.md) - TypeScript tür tanımları

### @xec-sh/ssh {#xec-shssh}
SSH protokolü, ana bilgisayar anahtarı güveni, bağlantılar, kanallar, SFTP ve tüneller. Core, SSH bağdaştırıcısı için bu paketi kullanır; komut orkestrasyonu yerine doğrudan bir bağlantıya veya kanala ihtiyaç duyduğunuzda paketi doğrudan içe aktarın.

- [SSH genel bakış](../ssh/overview.md) - bağlantı sahipliği ve örnekler
- [Güvenlik](../ssh/security.md) - güven, kriptografi ve sınırlar
- [ssh2 ile karşılaştırma](../ssh/comparison.md) - kapsam ve API farklılıkları

### @xec-sh/ops {#xec-shops}
CLI'nin üzerinde ince bir sarmalayıcı olarak çalıştığı operasyon kütüphanesi — dağıtımlar, işlem hatları, iş akışları, sağlık kontrolleri, hedef keşfi ve gizli bilgiler.

- [Operasyonlar](../ops/index.md) - genel bakış ve giriş noktaları
- [Dağıtım](../ops/deploy.md), [İşlem Hattı](../ops/pipeline.md), [İş Akışı](../ops/workflow.md)
- [Sağlık](../ops/health.md), [Keşif](../ops/discovery.md), [Gizli Bilgiler](../ops/secrets.md)

### @xec-sh/cli {#xec-shcli}
Xec için komut satırı arayüzü.

- [Komut Sistemi](../commands/overview.md) - Komut sistemine genel bakış
- [CLI Referansı](../commands/cli-reference.md) - Eksiksiz CLI referansı
- [Yapılandırma](../configuration/overview.md) - Yapılandırma yönetimi

### @xec-sh/loader {#xec-shloader}
Betik yükleme: TypeScript dönüştürücüsü, modül çözümleyici, REPL ve izleme modu. `xec run` üzerinden kullanılır; ayrıca doğrudan da içe aktarılabilir.

- [İlk Betik](../scripting/basics/first-script.md) - betik çalıştırma
- [TypeScript Kurulumu](../scripting/basics/typescript-setup.md) - global değişkenler için türler

### @xec-sh/kit {#xec-shkit}
Terminal arayüzü: istemler, döndürücüler, tablolar, ilerleme çubukları ve renkler. Betiklerde `kit` global değişkeni olarak kullanılabilir.

- [Kit](../kit/index.md) - bileşenler ve kullanım

### @xec-sh/testing {#xec-shtesting}
Test araçları — Docker fikstür yönetimi, kind kümeleri, SSH yardımcıları. Çalışma zamanı bağımlılığı yoktur; yalnızca test paketleri tarafından kullanılır.

Bunların birbirine nasıl bağımlı olduğunu görmek için [Mimari](../introduction/architecture.md) sayfasına bakın.

## Çekirdek Dışa Aktarımları {#core-exports}

### Ana İşlev (`$`) {#main-function-}

```typescript
import { $ } from '@xec-sh/core';

// Template literal syntax
const result = await $`ls -la`;

// With target — string shorthands
const sshResult = await $.ssh('deploy@host:2222')`uptime`;
const k8sResult = await $.k8s('prod/api-pod:sidecar')`ls /app`;
const dockerResult = await $.docker('my-app')`ps aux`;

// With target — full options
const dockerResult2 = await $.docker({ container: 'my-app' })`ps aux`;
```

`$.ssh()`, `[user@]host[:port]` biçiminde bir dize veya bir seçenek nesnesi (`Omit<SSHAdapterOptions, 'type'>`) kabul eder. `$.k8s()`, `[namespace/]pod[:container]` biçiminde bir dize veya bir seçenek nesnesi (`Omit<KubernetesAdapterOptions, 'type'>`) kabul eder. `$.docker()` ise bir kapsayıcı adı dizesi, bir seçenek nesnesi kabul eder veya hiçbir argüman almadan hedefe bağlı bir motor yerine akıcı Docker API'sini döndürür.

### Programatik Çalıştırma {#programmatic-execution}

`$.run` ve `$.raw` etiketli şablonlardır (tagged templates). Bunların sıradan işlevler gibi çağrılması (`$.run('echo hello')`) çalıştırmadan önce reddedilir. Güvenilir komut metinleri için `$.exec()`, açık çalıştırılabilir argümanlar için ise bir `Command` nesnesi kullanın.

```typescript
import { $ } from '@xec-sh/core';

// Full control via a Command object
const result = await $.execute({
  command: 'npm install',
  cwd: '/project',
  timeout: 60000,
});

// Command already assembled in a variable
const cmd = 'echo hello';
await $.exec(cmd);

// Interpolated values represent arguments
const message = 'hello; this remains one argument';
await $`printf '%s\n' ${message}`;
```

### Tür Tanımları {#type-definitions}

```typescript
import type {
  ProcessPromise,
  ExecutionResult,
  Command,
  AdapterType,
  SSHAdapterOptions,
  DockerAdapterOptions,
  KubernetesAdapterOptions,
  CallableExecutionEngine,
  SSHExecutionContext,
  K8sExecutionContext,
  K8sPod,
  DockerOptions,
  RetryOptions,
  PipeTarget,
} from '@xec-sh/core';
```

## Hızlı Başvuru {#quick-reference}

### Çalıştırma Yöntemleri {#execution-methods}

| Yöntem | Açıklama | Döndürdüğü Değer |
|--------|-------------|---------|
| `` $`command` `` | Şablon değişmezi ile çalıştırma | `ProcessPromise` |
| `$.execute(command)` | Bir `Command` nesnesi çalıştır | `Promise<ExecutionResult>` |
| `$.ssh(target)` | SSH çalıştırma bağlamı (kısa dize veya seçenekler) | `SSHExecutionContext` |
| `$.docker(container)` | Docker çalıştırma bağlamı (kapsayıcı adı dizesi veya seçenek nesnesi) | `ExecutionEngine` |
| `$.docker()` | Akıcı Docker API'si | `DockerFluentAPI` |
| `$.k8s(target?)` | Kubernetes çalıştırma bağlamı (kısa dize, seçenekler veya boş) | `K8sExecutionContext` |
| `$.local()` | Yerel çalıştırma bağlamı | `ExecutionEngine` |
| `$.with(config)` | Birleştirilmiş yapılandırmayla türetilmiş motor | `ExecutionEngine` |

### ProcessPromise Yöntemleri {#processpromise-methods}

| Yöntem | Açıklama | Döndürdüğü Değer |
|--------|-------------|---------|
| `.pipe(target)` | Çıktıyı komuta, akışa veya işleve yönlendir | `ProcessPromise` |
| `.nothrow()` | Sıfır olmayan çıkışta hata fırlatma | `ProcessPromise` |
| `.quiet()` | Çıktıyı bastır | `ProcessPromise` |
| `.timeout(ms, signal?)` | Zaman aşımı belirle | `ProcessPromise` |
| `.signal(abortSignal)` | Bir AbortSignal ekle | `ProcessPromise` |
| `.cwd(path)` | Çalışma dizinini ayarla | `ProcessPromise` |
| `.env(vars)` | Ortam değişkenlerini ayarla | `ProcessPromise` |
| `.shell(shell)` | Kabuk seç (dize veya mantıksal değer) | `ProcessPromise` |
| `.interactive()` | Etkileşimli komutlar için stdio'yu devral | `ProcessPromise` |
| `.stdout(stream)` / `.stderr(stream)` | Çıktı akışlarını yönlendir | `ProcessPromise` |
| `.cache(options?)` | Sonucu önbelleğe al | `ProcessPromise` |
| `.kill(signal?)` | İşlemi sonlandır | `void` |
| `.text()` | Kırpılmış metin çıktısını al | `Promise<string>` |
| `.json()` | JSON çıktısını ayrıştır | `Promise<T>` |
| `.lines()` | Çıktı satırlarını al | `Promise<string[]>` |
| `.buffer()` | Çıktıyı metinden yeniden kodlanmış bir `Buffer` olarak al | `Promise<Buffer>` |

`stdin` bir yöntem değil, bir özelliktir (`NodeJS.WritableStream`). Bir `ProcessPromise` aynı zamanda eşzamansız yinelenebilir (async-iterable) yapıdadır; komutun bitmesini beklemeden satırları geldikçe akış halinde sunar: `for await (const line of $`cmd`)`. `ProcessPromise.buffer()`, önceden kodu çözülmüş `stdout` dizesini yeniden kodladığı için ikili (binary) çıktı açısından güvenli değildir; komutun yazdığı tam baytları almak için bunun yerine beklenen `ExecutionResult` üzerinde `.buffer()` çağrısı yapın (`(await $`cmd`).buffer()`).

### Bağdaştırıcı Seçenek Türleri {#adapter-option-types}

```typescript
// SSH (programmatic API uses `username`; YAML target config uses `user`)
interface SSHAdapterOptions {
  type: 'ssh';
  host: string;
  username: string;
  port?: number;
  privateKey?: string | Buffer;
  passphrase?: string;
  password?: string;
  sudo?: {
    enabled: boolean;
    password?: string;
    user?: string;
    passwordMethod?: 'stdin' | 'askpass' | 'echo' | 'secure';
  };
}

// Docker
interface DockerAdapterOptions {
  type: 'docker';
  container: string;
  user?: string;
  workdir?: string;
  tty?: boolean;
  runMode?: 'exec' | 'run';
  image?: string;
  volumes?: string[];
  autoRemove?: boolean;
}

// Kubernetes
interface KubernetesAdapterOptions {
  type: 'kubernetes';
  pod: string;
  container?: string;
  namespace?: string;
  execFlags?: string[];
  tty?: boolean;
  stdin?: boolean;
}
```

### Komut Nesnesi {#command-object}

`$.execute()` bir `Command` alır:

```typescript
import { $, type Command } from '@xec-sh/core';

const command = {
  command: process.execPath,
  args: ['--version'],
  shell: false,
  cwd: process.cwd(),
  timeout: '10s',
  maxBuffer: 1024 * 1024,
} satisfies Command;
console.log((await $.execute(command)).stdout);
```

## Hata Yönetimi {#error-handling}

### Hata Türleri {#error-types}

`@xec-sh/core` tarafından dışa aktarılan hata sınıfları:

```typescript
import { $ } from '@xec-sh/core';

import {
  ExecutionError,
  CommandError,
  ConnectionError,
  TimeoutError,
  AdapterError,
  DockerError,
  KubernetesError,
  RetryError,
} from '@xec-sh/core';

try {
  await $`command`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Exit code:', error.exitCode);
    console.log('Stderr:', error.stderr);
  }
}
```

### Bir Hata Neden Oluştu {#why-a-failure-failed}

Her `ExecutionError`, kararlı ve makine tarafından okunabilir bir sınıflandırma olan `kind` alanını ve bir `recoverable` bayrağını taşır. Sürümler ve araçlar arasında değişebilen mesaj metni yerine bu alanlara göre dallanma yapın.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

import { classifyFailure, isRecoverable, type FailureKind } from '@xec-sh/core';

try {
  await $.docker({ container: 'api' })`./migrate.sh`;
} catch (error) {
  if (error instanceof ExecutionError && error.recoverable) {
    // The daemon went away mid-flight; a fresh connection may succeed.
    console.error('Transport recovery is available:', error.kind);
    // Reconcile the migration outcome before deciding whether to run it again.
  }
}
```

`kind` şunlardan biridir: `command-failed`, `outcome-unknown`, `timeout`, `connection-lost`, `connection-refused`, `authentication`, `not-found`, `permission-denied`, `invalid-usage`, `host-key-mismatch` veya `unknown`. Yalnızca `connection-lost` ve `connection-refused` değerleri `recoverable` olarak raporlanır — reddedilen kimlik bilgilerini veya eksik bir kapsayıcıyı yeniden denemek yalnızca hatayı büyütür; kayıtlı olanla artık eşleşmeyen bir ana bilgisayar anahtarı ise eş taraf bir taklitçi olabileceğinden asla otomatik olarak yeniden denenmemelidir.

`classifyFailure(error)`, doğrudan kabuk üzerinden çalıştırdığınız bir araçtan gelen ham bir stderr dizesi dahil olmak üzere fırlatılan herhangi bir değere aynı kuralları uygular.

### Sonuç Deseni {#result-pattern}

```typescript
import { $ } from '@xec-sh/core';

// Using nothrow for Result pattern
const result = await $`command`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed:', result.stderr);
}
```

## İleri Düzey Kullanım {#advanced-usage}

### SSH Bağlantılarını Yeniden Kullanma {#ssh-connection-reuse}

SSH bağdaştırıcısı bağlantıları otomatik olarak havuzlar — aynı ana bilgisayara gönderilen tekrarlanan komutlar tek bir bağlantıyı yeniden kullanır. Yönetilecek ayrı bir havuz nesnesi yoktur:

```typescript
import { $ } from '@xec-sh/core';

const server = $.ssh('deploy@server.example.com');

// All of these share a pooled connection
await server`uptime`;
await server`df -h`;
await server`systemctl status app`;
```

### Akış İşleme {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';

// Stream output line by line
for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Log:', line);
}
```

### Paralel Çalıştırma {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const targets = ['host1', 'host2', 'host3'];

const results = await Promise.all(
  targets.map(host =>
    $.ssh(host)`uptime`.nothrow()
  )
);

results.forEach((result, i) => {
  console.log(`${targets[i]}: ${result.stdout}`);
});
```

`Promise.all` tüm komutları aynı anda çalıştırır. `parallel()` bir eşzamanlılık sınırı ekler ve komutları çıkış koduna göre `succeeded` ve `failed` olarak ayırır; böylece `.nothrow()` uygulanmış bir başarısızlık, tüm grubu reddetmek yerine `ExecutionResult` olarak `failed` içine yerleşir:

```typescript
import { $, parallel } from '@xec-sh/core';

const targets = ['host1', 'host2', 'host3'];
const { succeeded, failed } = await parallel(
  targets.map(host => $.ssh(host)`uptime`.nothrow()),
  { maxConcurrent: 5 }
);
```

## İlgili Belgeler {#related-documentation}

- [Çalıştırma Motoru](./execution-engine.md) - Ayrıntılı motor API'si
- [Process Promise](./process-promise.md) - Promise zinciri API'si
- [Türler](./types.md) - TypeScript tanımları
- [Yapılandırma](../configuration/overview.md) - Yapılandırma sistemi
- [Komutlar](../commands/overview.md) - Komut referansı
- [Örnekler](../scripting/basics/first-script.md) - Kullanım örnekleri
