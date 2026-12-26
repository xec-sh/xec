---
title: "Mimari"
description: "Xec'in teknik mimarisi ve tasarımı"
slug: "/tr/docs/introduction/architecture"
locale: "tr"
canonicalId: "introduction/architecture"
canonicalSha256: "e4c6bee7c15e42bc"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/adapters/base-adapter.ts
  - apps/xec/src/main.ts
---

# Mimari {#architecture}

## Sistem Genel Bakışı {#system-overview}

Xec aynı çalıştırma modeli için üç giriş noktasına sahiptir: doğrudan işlemler için CLI, programatik denetim için TypeScript betikleri ve kütüphane çağrıları, tekrarlanabilir iş akışları için ise proje görevleri. Core komut çalıştırmanın sahibidir; Ops işlem bileşiminin sahibidir. CLI, ayrı bir çalıştırma motoru oluşturmadan ayrıştırma, yapılandırma ve etkileşim ekler.

Bu sayfa depo (repository) mimarisini açıklar. Kurulu sürümler yalnızca yayımlanmış API'lerini sunar; yayımlanmamış bir kaynak kod değişikliği yalnızca belgelendirmesi değiştiği için kullanılabilir hale gelmez. [Xec Ne Zaman Kullanılmalı](./when-to-use.md) giriş noktaları arasındaki seçimi ve sınırlarını açıklar.

## Monorepo Yapısı {#monorepo-structure}

Yayımlanmış Xec komutları depo iş akışını yönetir; Turborepo çalışma alanı derleme grafiğini ve önbelleğini yönetir:

:::filetree{title="xec/"}
- `apps/`
  - `xec/` — CLI uygulaması (@xec-sh/cli) — ince sarmalayıcı
- `packages/`
  - `core/` — Kabuk çalıştırma motoru (@xec-sh/core)
  - `ssh/` — SSH protokolü, güven ve bağlantı sahipliği (@xec-sh/ssh)
  - `ops/` — DevOps işlemleri kütüphanesi (@xec-sh/ops)
  - `kit/` — TUI/CLI bileşenleri (@xec-sh/kit)
  - `loader/` — Betik yükleme ve modüller (@xec-sh/loader)
  - `testing/` — Paylaşılan test yardımcıları (@xec-sh/testing)
- `.xec/`
  - `commands/` — Yerel proje komutları ve argüman şemaları
  - `lib/` — Paylaşılan depo komut uygulaması
  - `config.yaml` — Proje iş akışları
- `website/` — Lumen + Prism belgelendirme sitesi
- `turbo.json` — Çalışma alanı görev grafiği ve önbelleği
:::
### Paket Bağımlılıkları {#package-dependencies}

Oklar her paketten çalışma zamanında içe aktardığı paketlere doğru işaret eder. `@xec-sh/testing` gösterilmemiştir — diğer Xec paketlerine bağımlı değildir ve gerekli çalıştırıcı eş bağımlılığı aracılığıyla Vitest test paketleri tarafından tüketilir.

```mermaid
flowchart TD
    CLI["@xec-sh/cli"] --> OPS["@xec-sh/ops"]
    CLI --> CORE["@xec-sh/core"]
    CLI --> KIT["@xec-sh/kit"]
    CLI --> LOADER["@xec-sh/loader"]
    CORE --> SSH["@xec-sh/ssh"]
    OPS --> CORE
    OPS --> KIT
    OPS --> LOADER
    LOADER --> KIT
```

## Çekirdek Bileşenler {#core-components}

### 1. Çalıştırma Motoru {#1-execution-engine}

Çalıştırma motoru (`packages/core/src/core/execution-engine.ts`) şunları yapan merkezi bileşendir:

- Komut şablonlarını ayrıştırır
- Uygun bağdaştırıcıları seçer
- Çalıştırma yaşam döngüsünü yönetir
- Akış (streaming) ve ara belleğe almayı (buffering) yönetir
- Hata yönetimi sağlar

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  const result = await engine.execute({ command: 'printf ready' });
  console.log(result.stdout);
} finally {
  await engine.dispose();
}
```

### 2. Bağdaştırıcı Sistemi {#2-adapter-system}

Bağdaştırıcılar (`packages/core/src/adapters/`) ortama özgü uygulamalar sağlar:

#### Temel Bağdaştırıcı Arayüzü {#base-adapter-interface}

```typescript
import type { LocalAdapter } from '@xec-sh/core';

// Inspect the real adapter contract rather than copying a second interface.
type ExecuteCommand = Parameters<LocalAdapter['execute']>[0];
type ExecuteResult = Awaited<ReturnType<LocalAdapter['execute']>>;
```

#### Bağdaştırıcı Uygulamaları {#adapter-implementations}

- **LocalAdapter**: Yerel işlem çalıştırma
- **SSHAdapter**: SSH üzerinden uzak çalıştırma
- **DockerAdapter**: Docker API üzerinden konteyner çalıştırma
- **KubernetesAdapter**: `kubectl` üzerinden pod çalıştırma

### 3. Komut Oluşturucu {#3-command-builder}

Motor etiketli şablonları ayrıştırır, arasına yerleştirilen (interpolated) değerleri kaçış karakterleriyle sarmalar ve seçilen bağdaştırıcıya bir `Command` iletir. Dizgi kabuk sözdizimi açık kalır; değerler kabuk programları değildir:

```typescript
import { $ } from '@xec-sh/core';

const filename = 'report with spaces.txt';
await $`printf '%s\n' ${filename}`;
```

### 4. Bağlantı Yönetimi {#4-connection-management}

#### Bağlantı Havuzu {#connection-pool}

```typescript
import { $ } from '@xec-sh/core';

const target = $.ssh('deploy@server.example.com');
try {
  await target`uptime`;
  await target`df -h`;
} finally {
  await $.dispose();
}
```

#### SSH Bağlantı Havuzu {#ssh-connection-pool}

Yayımlanan 0.13.0 mimarisinde bu havuzun sahibi `@xec-sh/ssh` paketidir. Core, ikinci bir bağlantı kayıt defteri olmadan komut politikasının ve sonuç eşlemesinin sahibidir. Bkz. [bağlantılar ve arızalar](../ssh/connections.md).

- Kalıcı SSH bağlantılarını korur
- Yapılandırılabilir havuz boyutu ve boşta kalma zaman aşımı sunar
- Ölü bağlantılar atılır; belirsiz uzak sonuçlar sessizce yeniden oynatılmaz
- Bağlantı sağlık kontrolleri yapar

### 5. CLI Katmanı {#5-cli-layer}

CLI (`apps/xec/src/`) şunları sağlar:

- Komut ayrıştırma ve yönlendirme
- Yapılandırma yükleme
- Betik çalıştırma
- Görev yönetimi
- Etkileşimli özellikler

```bash
xec run scripts/inspect.ts
xec on deploy@server.example.com 'uptime'
xec in app 'node --version'
```

## Veri Akışı {#data-flow}

### Komut Çalıştırma Akışı {#command-execution-flow}

Bir komut CLI'dan motor aracılığıyla seçilen bağdaştırıcıya gider ve sonuç aynı yoldan geri döner:

```mermaid
sequenceDiagram
    participant User
    participant CLI
    participant Engine
    participant Adapter
    participant Target
    
    User->>CLI: xec command
    CLI->>Engine: execute(command)
    Engine->>Adapter: select & prepare
    Adapter->>Target: execute
    Target-->>Adapter: output/result
    Adapter-->>Engine: process result
    Engine-->>CLI: return result
    CLI-->>User: display output
```

### Yapılandırma Yükleme {#configuration-loading}

Yapılandırma, çalıştırma başlamadan önce üç kaynaktan birleştirilir:

```mermaid
flowchart LR
    A["CLI args"] --> D["Config resolver"]
    B["Config file"] --> D
    C["Env vars"] --> D
    D --> E["Merged config"]
    E --> F["Execution context"]
```

## Şablon Dizgisi İşleme {#template-literal-processing}

### Ayrıştırma Aşaması {#parse-phase}

```typescript
import { $ } from '@xec-sh/core';

const value = 'one argument; not another command';
await $`printf '%s\n' ${value}`;
```

### Derleme Aşaması {#compilation-phase}

```typescript
import { ExecutionEngine, type Command } from '@xec-sh/core';

const command: Command = {
  command: process.execPath,
  args: ['-e', 'console.log("ready")'],
  shell: false,
};
const engine = new ExecutionEngine();
try { console.log((await engine.execute(command)).stdout); }
finally { await engine.dispose(); }
```

## Hata Mimarisi {#error-architecture}

### Hata Hiyerarşisi {#error-hierarchy}

Çalıştırma hataları `packages/core/src/core/error.ts` içindeki dışa aktarılan hata sınıflarını kullanır. Girdi ve uygulama hataları sıradan JavaScript hataları da olabilir. Gerçek sınıfları ve kararlı `code`/`kind` alanlarını kullanın:

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try { await $`exit 7`; }
catch (error) {
  if (error instanceof CommandError) console.error(error.exitCode);
  else if (error instanceof ExecutionError) console.error(error.code, error.kind);
  else throw error;
}
```

### Hata Akışı {#error-flow}

Başarısız bir çalıştırma, neyin yanlış gittiğiyle eşleşen alt sınıf olarak yüzeye çıkar:

```mermaid
flowchart TD
    A["Command execution"] --> B{"Succeeded?"}
    B -->|"exit code 0"| C["ExecutionResult"]
    B -->|"non-zero exit"| D["CommandError"]
    B -->|"timeout"| E["TimeoutError"]
    B -->|"connection failure"| F["ConnectionError"]
```

## Performans Optimizasyonları {#performance-optimizations}

### 1. Bağlantı Havuzlama {#1-connection-pooling}

- **SSH**: Komutlar arasında SSH bağlantılarını yeniden kullanın
- **Docker**: Docker istemci bağlantılarını koruyun
- **Kubernetes**: Her işlem için açıkça seçilen bağlamı (`context`) ve `kubeconfig` dosyasını koruyun

### 2. Tembel Yükleme {#2-lazy-loading}

```typescript
// A project can load a library only when the operation needs it.
const { Pipeline } = await import('@xec-sh/ops/pipeline');
const plan = Pipeline.create('inspect').step('version', { run: 'node --version' });
const result = await plan.run();
if (!result.success) throw new Error('Inspection failed');
```

### 3. Akış İşleme {#3-stream-processing}

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`printf 'one\ntwo\n'`) {
  console.log(line);
}
```

### 4. Paralel Çalıştırma {#4-parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const results = await $.parallel.all([
  $`node --version`,
  $`git --version`,
], { maxConcurrency: 2 });
console.log(results.map(result => result.exitCode));
```

## Güvenlik Mimarisi {#security-architecture}

### 1. Girdi Temizleme {#1-input-sanitization}

```typescript
import { $ } from '@xec-sh/core';

const untrustedFilename = 'file; echo not-a-command';
await $`printf '%s\n' ${untrustedFilename}`;
// $.raw deliberately disables interpolation escaping. Use it only with trusted shell text.
```

### 2. Gizli Bilgi Yönetimi {#2-secret-management}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const project = new ConfigurationManager();
await project.load();
const secrets = project.getSecretManager();

const apiToken = await secrets.get('API_TOKEN');
if (!apiToken) throw new Error('API_TOKEN is not configured');
// Pass it to the intended authenticated operation; do not print it.
```

### 3. İzin Modeli {#3-permission-model}

Xec, yerel işleminin ve yapılandırılmış uzak kimliğinin ayrıcalıklarıyla çalışır. Bir işletim sistemi korumalı alanı (sandbox) değildir. Kısıtlı servis kimlikleri ve hedef kimlik bilgileri kullanın ve yalnızca uygulamanızın gerektirdiği bağdaştırıcıları ve işlemleri etkinleştirin. Komut kaçışlama ve tanılama sansürleme yetkilendirmenin yerini almaz.

## Genişletme Noktaları {#extension-points}

### 1. Özel Bağdaştırıcılar {#1-custom-adapters}

Bağdaştırıcı uygulamaları dahili `BaseAdapter` sözleşmesini ve motor kayıt defterini takip eder. Bu, ayrı bir genel eklenti API'si değil, bir Core katkısıdır. [Bağdaştırıcı geliştirme kılavuzu](../core/execution-engine/adapters/concept.md) doğrulama, akış, hatalar ve imha (disposal) konularını açıklar. Belgelendirmeden kısaltılmış bir arayüzü ayrı bir çalıştırma mekanizmasına kopyalamayın.

### 2. Komut Kancaları {#2-command-hooks}

Gözlemleme için motorun bildirilen kancalarını ve olay türlerini kullanın. Telemetriyi çalıştırılabilir girdiden ayrı tutun ve hata yayılımını ile iptali koruyun. [execution-engine başvurusu](../api/execution-engine.md) genel yüzeyi belgeler.

### 3. Eklenti Sistemi {#3-plugin-system}

CLI, proje komutlarını `.xec/commands` altından keşfeder; kütüphaneler sıradan içe aktarmalar ve fonksiyonlar aracılığıyla birleştirilir. Ayrı bir genel `Plugin.install(xec)` sözleşmesi yoktur. Bkz. [komut oluşturma](../commands/custom/creating-commands.md).

## Test Mimarisi {#testing-architecture}

### Birim Testi {#unit-testing}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('retains the command exit code', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
});
```

### Entegrasyon Testi {#integration-testing}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH output', () => {
  it('preserves output from the fixture', async () => {
    const target = $.ssh(getSSHConfig('alpine-apk'));
    expect(await target`printf ready`.text()).toBe('ready');
  });
}, { containers: ['alpine-apk'], skipIfNoDocker: true });
```

### Test Yardımcıları {#test-utilities}

`@xec-sh/testing` adlandırılmış SSH/Docker fikstürleri, bir Kind küme yöneticisi, ikili keşfi ve kabuk adı doğrulaması sağlar. Bildirilen Vitest çalıştırıcısını gerektirir; fikstür atlamaları test sonuçlarında görünür kalmalıdır.

## Derleme Sistemi {#build-system}

### Turborepo İş Hattı {#turborepo-pipeline}

Depo, `.xec/config.yaml` içindeki proje görevlerini çalıştırmak için sabitlenmiş, yayımlanmış Xec CLI'sini kullanır. İş akışının ve sürüm politikasının sahibi Xec'tir; çalışma alanı bağımlılık grafiğinin, derleme sıralamasının ve görev önbelleğinin sahibi Turbo'dur. `pnpm build` komutu `xec run build` çalıştırır, bu da `turbo run build --filter=@xec-sh/cli` komutunu yürütür. Bu, CLI'yı ve önkoşul derlemelerini seçer. `pnpm build:full` tüm çalışma alanlarını derler.

Derlemeler, çalışma alanı bağımlılıklarının derlemelerine bağlıdır. Tür denetimleri bu derlenmiş genel bildirimleri bekler, ardından Turbo'nun görev önbelleğini yeniden kullanır. Paylaşılan TypeScript yapılandırması ve derleyici başlatıcıları açık genel önbellek girdileridir: bir paketin nasıl derlendiğini değiştirmek etkilenen önbellek sonuçlarını geçersiz kılar. Depo komutlarının `.xec/tsconfig.json` içinde ayrı bir tür denetimi vardır ve paket kaynaklarıyla birlikte lint denetiminden geçirilir.

Her paket betiği yayımlanmış sürücüyü depo kökünden çağırır: örneğin `pnpm --dir ../.. run package:build packages/core`. Kök betik, taze kurulmuş bağımlılıklara sahip yalıtılmış bir sürüm anlık görüntüsü de dahil olmak üzere, sabitlenmiş Xec CLI'sini doğrudan çalıştırmak için Node kullanır. Ortak Ops iş hattı derleyici yapılandırmasını doğrular, çıktıyı `dist`'in özel bir kardeş dizinine yayar, isteğe bağlı olarak Kit'i Bun ile paketler ve `dist`'i değiştirmeden önce çıktıyı kontrol eder. Kaynak haritası yollarını korur ve derleyici önbellek dosyalarını yapay öğeden (artifact) hariç tutar. `xec package clean` yalnızca o paketin oluşturulan `dist` dizinini kaldırır. Her iki işlem de sürüm hazırlığıyla aynı paket bazlı kilidi alır.

Derleme hataları önceki yapay öğeyi bozulmadan bırakır. Başarısız bir kurulum, dosya sistemi bu kurtarmayı onayladığında önceki yapay öğeyi geri yükler; başarısız kurtarma, inceleme için eski ve yeni dizinleri ve sahiplik kilidini korur. Bu iki yeniden adlandırmalı (two-rename) yayımlama, çökme-atomik bir dosya sistemi işlemi değildir: yeniden adlandırmalar arasındaki işlem ölümü tam olarak bu yolların uzlaştırılmasını gerektirir. Temizlik hataları, maskelemek yerine özgün hatayı korur.

Bir Turbo önbellek isabeti yeniden kullanılabilir bir görev sonucudur, sürüm kabulü değildir. Sürüm API'si yayımlamadan önce kaynak kimliğini, arşiv baytlarını ve tüketici sözleşmelerini ayrıca kontrol eder. Yerel entegrasyon kontrolleri hâlâ gerçek çalışma zamanlarını ve harici fikstürlerini gerektirir. Önceden önbelleğe alınmış bir birim sonucuyla değiştirilemezler.

### TypeScript Yapılandırması {#typescript-configuration}

Derlemeler ve tür denetimleri, bildirilen `@typescript/native` takma adı aracılığıyla **TypeScript 7** kullanır. `tsc` yürütülebilir dosyası paket betikleri ve paylaşılan derleyici başlatıcısı tarafından seçilir. `typescript` içe aktarması, kaynak AST'lerini inceleyen araçlar için ayrı olarak TypeScript 6 JavaScript Compiler API'sine bağlanmıştır; derleme derleyicisini seçmez.

Kök `tsconfig.json`, katı (strict) denetim ve `NodeNext` modül semantiği sağlar. Paket yapılandırmaları kendi kaynak/çıktı sınırlarını bildirir. JavaScript yayımı ve bildirim oluşturma paket derlemesinin parçasıdır; `typecheck` komutu `--noEmit` kullanır. Tam kurulu sürümler dondurulmuş kilit dosyasından (lockfile) gelir.

Bir orkestratörü değiştirmek derleyiciyi hızlandırmaz. Uçtan uca derleme hızını, değişmemiş derleme ve tek paket değişikliği durumları dahil olmak üzere aynı kaynak, derleyici, makine ve önbellek durumuyla değerlendirin. Bir proje komutu içine ikinci bir derleme zamanlayıcısı eklemek yerine grafik/önbellek sahibini açık tutun.

## Dağıtım Mimarisi {#deployment-architecture}

### Paket Yayımlama {#package-publishing}

Depo, `@xec-sh/cli/release` paketinden `workspaceRelease`'i kaydeder. Politikası paket kapsamını, GitHub deposunu, kayıt defterini (registry), gerekli CI'yı ve Core, SSH ile Linux yardımcıları için arşiv kontrollerini belirtir.

```mermaid
flowchart LR
    A["--prepare"] --> B["Checked archives, SHA-512 inventory and local tag"]
    B --> C["--push"]
    C --> D["main and tag on origin"]
    D --> E["Required push CI passes on that commit"]
    E --> F["--ship --managed-registry"]
    F --> G["Registry archives verified"]
    G --> H["GitHub release verified"]
```

Bir yeniden deneme, mühürlenmiş baytları ve özgün not aralığını kullanır. Yalnızca GitHub kurtarması kalırsa, `--github-only` sürümü yazmadan önce tam kayıt defteri envanterini doğrular. Önkoşullar, kimlik doğrulama ve kurtarma için [Doğrulanmış paket sürümleri](../ops/release.md) sayfasına bakın.

### Dağıtım Kanalları {#distribution-channels}

Omnitron kayıt defteri, SSH istemcisi dahil genel npm paketlerini sunar. GitHub Releases doğrulanan etiketi, sürüm notlarını ve paket envanterini kaydeder. Çalışma alanı tarifi bağımsız ikili dosyalar, Docker görüntüleri veya Homebrew formülleri yayımlamaz.

## Belgelendirme mimarisi {#future-architecture}

### Lumen ve Prism {#planned-enhancements}

Web sitesi `website/package.json` içinde sabitlenmiş yayımlanmış Lumen ve Prism paketleriyle oluşturulmuştur. Lumen Markdown derlemesinin, kod vurgulamanın, korpus bağlantı kontrollerinin, arama dizinlemenin ve seçici React hidrasyonunun sahibidir. Prism paylaşılan temayı, denetimleri ve erişilebilir etkileşim ilkellerini sağlar.

Xec site derlemesini çalıştırır ve genel rota/çapa sözleşmesini doğrular. Ana sayfa örnekleri, sunucu tarafı oluşturma, etkileşimli sekmeler, kopyalama eylemleri ve belgelendirme derleyici kontrolü tarafından paylaşılan tek bir kaynak envanterinden gelir. Yerel `xec docs check` komutu örnekleri derlenmiş çalışma alanı genel dışa aktarımlarına göre derler; onları çalıştırmaz veya API saplamaları (stub) ile değiştirmez. Tarayıcı testleri oluşturulan sayfaları doğrular. [Katkıda Bulunma](https://github.com/xec-sh/xec/blob/main/CONTRIBUTING.md) kapsamlı kontrolleri ve yayımlanmış sürücü ile aday çalışma alanı bildirimleri arasındaki ayrımı açıklar.

Görev bağımlılıkları, iş hatları ve iş akışı orkestrasyonu mevcut [Ops](../ops/index.md) yetenekleridir; web sitesi ayrı bir görev motoru uygulamaz.

## Mimari sorumluluklar {#summary}

Her garantiyi sahibiyle birlikte tutun. Core çalıştırma kimliğini, sonucunu, akışını ve yaşam döngüsü semantiğini korur. Ops bu yetenekleri açık hata ve kurtarma politikasına sahip işlemlerde birleştirir. CLI bu işlemleri yerel argüman doğrulamasıyla insanlara ve ajanlara sunar. Belgelendirme ve testler aynı genel yolu kullanmalıdır; bildirilen bir başarı atlanan veya uygulanmamış bir işlemi değil, gözlemlenen bir sonucu tanımlamalıdır.


## Ayrıca bakın {#related-documentation}

- [Temel kavramlar](./core-concepts.md).
- [Çalıştırma motoru](../core/execution-engine/overview.md).
- [Bağdaştırıcı geliştirme](../core/execution-engine/adapters/concept.md).
- [Performans ve optimizasyon](../core/execution-engine/performance/optimization.md).
