---
title: "TypeScript Kurulumu"
description: "Xec betikleri için TypeScript yapılandırması, genel türler ve doğrulama"
slug: "/tr/docs/scripting/basics/typescript-setup"
locale: "tr"
canonicalId: "scripting/basics/typescript-setup"
canonicalSha256: "a52807b6e2a2a272"
---

# Xec Betikleri için TypeScript Yapılandırması {#typescript-configuration-for-xec-scripts}

Xec, TypeScript betiklerini doğrudan yükler. Derleme (transpilation) betiği çalıştırılabilir hale getirir; `tsc --noEmit` ise yürütmeden önce türleri ayrı olarak doğrular.

## Sıfır Yapılandırmalı TypeScript {#zero-configuration-typescript}

```bash
xec run script.js
xec run script.ts
```

Betik yükleyicisi `.ts`, `.mts` ve JavaScript uzantılarını destekler. Betikler bir JSX işleme ortamı değildir.

## Yerleşik Tür Tanımları {#built-in-type-definitions}

Arayüzleri yerel olarak yeniden üretmek yerine paketin genel türlerini kullanın:

```typescript
import { $, type ProcessPromise, type ExecutionResult } from '@xec-sh/core';

const pending: ProcessPromise = $`node --version`;
const result: ExecutionResult = await pending;
console.log(result.stdout);
```

## TypeScript Projesi Oluşturma {#creating-a-typescript-project}

### Temel Kurulum {#basic-setup}

Doğrudan içe aktarılan paketleri betik projesinde bildirin. Global olarak kurulmuş bir CLI, kendi TypeScript bildirimlerini ilgisiz bir proje için kullanılabilir hale getirmez.

```bash
npm init -y
npm pkg set type=module
npm config set registry=https://registry.omnitron.dev/ --location=project
npm install --save-exact @xec-sh/core@0.13.10 @xec-sh/ops@0.13.10
npm install --save-exact --save-dev @xec-sh/cli@0.13.10 typescript @types/node
```

`tsconfig.json` içinde ESM farkındalıklı çözümleme kullanın:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "types": ["node"]
  },
  "include": ["scripts/**/*.ts", "xec-env.d.ts"],
  "exclude": ["node_modules", "dist"]
}
```

Bir sonraki bölümdeki içe aktarma ile `xec-env.d.ts` dosyasını oluşturun, ardından doğrulayın ve çalıştırın:

```bash
npx tsc --noEmit
npx xec run scripts/inspect.ts
```

## Global Bağlam için Tür Tanımları {#type-definitions-for-global-context}

```typescript
import '@xec-sh/cli/globals';
```

Bu, Xec'in testlerinde gerçek CLI'a karşı kontrol edilen bildirimlerin aynısını yükler:

- `$`: yerel olarak çağrılabilir Core motoru.
- `$target`: `xec run`, `xec on` veya `xec in` için seçilen motor.
- `$targetInfo`: Loader `TargetInfo` üstverisi; `name` ve `type` zorunludur.
- `args` ve `argv`: betik argümanları ve çağrı bağlamı.
- `use` ve `x`: dinamik modül yükleme yardımcıları.
- `fs`, `path`, `glob`, `which`, `sleep`, `retry`, `within`, `parseArgs`, `log`, `prism` ve `kit` dahil Ops yardımcı araçları.
- `Xec` tür ad alanı ve genel Core/yapılandırma türleri.

`__filename` ve `__dirname` çalışma zamanında enjekte edilir ve Node'un türleri tarafından bildirilir. `fetch` çalışma zamanı tarafından sağlanır. `$config`, `chalk`, `_` ve `dayjs` Xec global değişkenleri değildir. Uygulama bağımlılıklarını açıkça içe aktarın. Paketin bildirimlerinin yanında ikinci bir `declare global` listesi tutmayın.

```typescript
import '@xec-sh/cli/globals';
import type { TargetInfo } from '@xec-sh/loader';

const target: TargetInfo = $targetInfo;
console.log(target.type, target.name);
await $target`node --version`;
```

Bu bildirimler Xec tarafından çalıştırılan betikleri tanımlar. Bir bildirim dosyasını içe aktarmak, yalın `node` yürütmesine global değişkenler enjekte etmez.

## Gelişmiş Tür Desenleri {#advanced-type-patterns}

### Özel Komut Oluşturucular {#custom-command-builders}

Başka bir komut oluşturucu sınıfı eklemek yerine mevcut yapılandırılmış motoru kullanın. Her yapılandırma çağrısı bir yürütme bağlamı döndürür:

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

const build: CallableExecutionEngine = $.cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30_000);
await build`npm run build`;
```

### Sonuç Türü Koruyucuları {#result-type-guards}

Gerçek sonuç zaten kendi durumunu taşır. `ok` hem başarılı bir çıkış hem de sonlandırıcı bir sinyal olmamasını gerektirir:

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

function report(result: ExecutionResult): void {
  if (result.ok) console.log(result.stdout);
  else console.error(result.exitCode, result.signal, result.cause, result.stderr);
}
report(await $`npm test`.nothrow());
```

### Genel Komut Sarmalayıcıları {#generic-command-wrappers}

Paylaşılan yeniden deneme yardımcısı bir fabrika fonksiyonu alır ve çıkarılan sonuç türünü korur. Mevcut bir `ProcessPromise` üzerinde yinelenen `await`, yürütmeyi tekrarlamaz.

```typescript
import { $ } from '@xec-sh/core';
import { retry } from '@xec-sh/ops';

const result = await retry(
  () => $`curl --fail https://api.example.com/health`,
  { maxAttempts: 3, initialDelay: 1000 },
);
console.log(result.stdout);
```

Yalnızca yinelenen etkileri kabul edilebilir olan işlemleri yeniden deneyin. Uzak bir mutasyonun bilinmeyen tamamlanma durumu otomatik bir yeniden oynatmayı değil, mutabakatı (reconciliation) gerektirir.

## Modül İçe Aktarmaları ve NPM Paketleri {#module-imports-and-npm-packages}

### Türlerle Dinamik İçe Aktarmalar {#dynamic-imports-with-types}

Normal bir dinamik içe aktarma, paketin dışa aktarılan türlerini korur:

```typescript
const { join } = await import('node:path');
const output = join(process.cwd(), 'dist');
console.log(output);
```

`use()` çalışma zamanında yerel veya uzak modülleri çözümleyebilir. Bildirilmemiş uzak bir paket için derleme zamanı bildirimleri üretemez. Betiğin statik tür denetimine ihtiyacı olduğunda paketi kurun ve sabitleyin; yalnızca uzak API'yi varsayan uydurma ortam (ambient) arayüzlerinden kaçının.

Yayınlanan 0.13.0 kaynağında, eksik bir yalın içe aktarma (bare import) yerel olarak başarısız olur. Yükleyici dahili bir paket adını bir CDN'e ifşa etmez veya bu ada sahip genel bir paketi getirmez. Uzak çözümleme açık bir URL veya `npm:` gibi uzak bir ön ek gerektirir. Bu modüller uygulama tarafından seçilir ve Xec'in kendi çalışma zamanı bağımlılıkları değildir.

### Uzak Modül Bütünlüğü {#remote-module-integrity}

Getirilen modüller sürecin ayrıcalıklarıyla çalışır. Yükleyici, yürütmeden önce uzak baytları doğrular ve özetlerini (digest) modül kilit dosyasına kaydeder. Bu bütünlük denetimi modül davranışını yalıtmaz (sandbox).

| Mod | Davranış |
| --- | --- |
| `lockfile` | İlk getirmede bir özet kaydeder ve sonraki baytların eşleşmesini zorunlu kılar. |
| `strict` | Daha önce kaydedilmiş bir URL/özet gerektirir. |
| `off` | Yalnızca özet denetimlerini devre dışı bırakır; protokol ve ana bilgisayar ilkesi geçerli kalır. Güvenilir derleme veya dağıtım girdileri için uygun değildir. |

```typescript
import { ModuleLoader } from '@xec-sh/loader';

const options: ConstructorParameters<typeof ModuleLoader>[0] = {
  cacheDir: '.xec/module-cache',
  integrity: {
    mode: 'strict',
    allowedHosts: ['esm.sh'],
    lockfilePath: './module-lock.json',
  },
};
const loader = new ModuleLoader(options);
```

Hem `module-lock.json` dosyasını hem de kardeş `module-lock.json.pins/` dizinini gözden geçirilmiş sürüm girdileriyle birlikte tutun. Yayınlanan 0.13.0 sürümünde JSON dosyası bir v2 depo tanımlayıcısıdır; dizindeki her dosya, başlangıçtaki bir BOM dahil olmak üzere kurallı bir URL'yi tam UTF-8 baytlarına sabitler. Eşzamanlı yazıcılar farklı sabitlemeler (pins) ekleyebilir ancak mevcut bir özeti değiştiremez. URL kimliği sorguyu (query) içerir; saklanan tanılama URL'leri kimlik bilgilerini ve sorgu değerlerini hariç tutar.

Bir uyuşmazlıktan sonra, güven girdilerini değiştirmeden önce hedeflenen yukarı akış (upstream) kaynağını inceleyin. Hatayı susturmak için bir sabitlemeyi kaldırmak, bir sonraki kullanımda yeni kodu kabul etmek anlamına gelir. Eski dönüştürülmüş kaynak kilitleri ve değiştirilebilir v2 anlık görüntüleri olduğu gibi reddedilir; açıkça değiştirilemez (immutable) bir depo oluşturmadan önce kaynaklarını inceleyin.

HTTP alma işleminin yeniden denemeler, yönlendirmeler ve yanıt gövdeleri genelinde tek bir son tarihi (deadline) vardır. Her atlama (hop) ana bilgisayar ilkesini karşılamalıdır; özel başlıklar özgün kaynakta (origin) kalır ve paylaşılan yanıt önbelleğini atlar. İçerik uzunluğu olmayan yanıtlar dahil olmak üzere her kaynak 8 MiB ile sınırlandırılmıştır. Yerel grafik hazırlığı varsayılan olarak 30 saniye, 128 URL, toplam 32 MiB kaynak ve dört eşzamanlı getirme ile sınırlıdır. Farklı sınırlar belirlemek için yükleyicinin `graph` seçeneklerini yapılandırın.

### Yerel Modül Grafikleri {#native-module-graphs}

Yayınlanan 0.13.0 yükleyicisi, girişi değerlendirmeden önce her değişmez uzak bağımlılığı hazırlar. Yerel ESM döngüleri, canlı bağlamaları, varsayılan dışa aktarmaları ve üst düzey `await` ifadelerini korur. Hatalı bir bağımlılık modül yan etkilerinden önce başarısız olur. Yalın JavaScript paketlenmez veya yeniden yazılmaz; TypeScript/JSX paylaşılan dönüştürücüyü kullanır.

Uzak grafikler HTTP(S) ESM bağımlılıkları veya açık `node:` yerleşik modülleri gerektirir. Yalın paketler, CommonJS, içe aktarma öznitelikleri ve varlıklar reddedilir. Sağlayıcı ön ekleri URL'leri seçer; rastgele paketleri desteklenen ESM'ye dönüştürmezler. Gözden geçirilmiş bir ESM uç noktası kullanın. JSR paket üstverisi/dışa aktarma haritası çözümlemesi uygulanmamıştır.

Uzak bir hedefi değerlendirmeden doğrulamak için `ModuleLoader.prepare(specifier, { signal })` kullanın. Hesaplanan dinamik bir içe aktarma için, dışa aktarılan fonksiyonu çağırmadan önce olası hedefleri hazırlayın. Hazırlanmamış bir hedef ağ isteği yapmadan `MODULE_NOT_PREPARED` ile başarısız olur. Çalışma zamanı hata sarmalaması özel kod olmadan mesajı koruyabilir.

`ModuleGraph` yerel komut grafiklerinin de sahibidir. Yerel eşzamanlı `module.registerHooks` (bu yeteneğe sahip Node 22.15 veya üzeri) gerektirir. Yerel testler Node 22/24 ve Deno 2.9.8'i kapsar. Node 20 ve Bun getirme işleminden önce grafik oluşturmayı reddeder; mevcut betik API'leri beyan edilen çalışma zamanı desteğini korur.

Dışa aktarılan geri çağırmalar sonuçlanana kadar yükleyiciyi veya grafiği canlı tutun, ardından `dispose()` çağırın. İmha işlemi etkin hazırlığı/değerlendirmeyi reddeder. Bir `AbortSignal` hazırlığı iptal eder ve istekleri boşaltır; halihazırda yürütülmekte olan JavaScript'i veya üst düzey `await` ifadesini kesintiye uğratamaz. Yürütmenin kendisi kesin bir son tarih gerektirdiğinde süreç yalıtımı kullanın.

Aynı sahip üzerindeki yinelenen içe aktarmalar aynı ad alanını ve yan etkileri paylaşır. `clearCache()` sabitlemeleri, çağıran dosyaları ve canlı modül kimliklerini korurken HTTP yanıtlarını temizler; etkin modül işlemlerini reddeder. `cache: false` yanıt saklamayı devre dışı bırakır ancak bu yerel kimliği korur. İmha işlemi çalışma zamanının ESM kayıt defterini boşaltmaz; sınırsız yeniden yüklemeler için yeni bir süreç kullanın.

Ayrı `ModuleExecutor` varsayılan olarak ESM kullanır ve açık CommonJS/UMD seçimi gerektirir. Yürütme hataları asla başka bir biçimde yeniden denenmez. Satır içi değerlendirme, içe aktarmaların projeye göreli anlamlarını koruması için yazılabilir bir çalışma dizinine ihtiyaç duyar.

### NPM Paket Türleri {#npm-package-types}

Platformun `fetch` işlevini kullanın ve dış verileri çalışma zamanında doğrulayın. Tek başına bir tür bildirimi (type assertion) JSON'u doğrulamaz:

```typescript
interface ApiResponse { id: number; name: string }

function isApiResponse(value: unknown): value is ApiResponse {
  if (typeof value !== 'object' || value === null) return false;
  return 'id' in value && typeof value.id === 'number'
    && 'name' in value && typeof value.name === 'string';
}

async function fetchData(): Promise<ApiResponse> {
  const response = await fetch('https://api.example.com/data');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const value: unknown = await response.json();
  if (!isApiResponse(value)) throw new Error('Invalid API response');
  return value;
}
```

## Yapılandırma Türleri {#configuration-types}

### Tür Güvenli Yapılandırma Erişimi {#typed-configuration-access}

Genel yapılandırma API'sini açıkça yükleyin ve gerçek yapılandırma türünü kullanın:

```typescript
import { config, type Configuration } from '@xec-sh/ops';

await config.load();
const targets = config.get<Configuration['targets']>('targets');
const production = targets?.hosts?.production;
if (production) console.log(production.host);
```

Adlandırılmış hedefler `hosts`, `containers` ve `pods` altında gruplanır. Düz bir harita değildirler ve `$targetInfo.config` yalnızca seçilen hedefin yapılandırmasıdır.

## Türlerle Hata Yönetimi {#error-handling-with-types}

### Özel Hata Türleri {#custom-error-types}

Uygulama bağlamı eklerken özgün nedeni (`cause`) koruyun:

```typescript
import { $, CommandError } from '@xec-sh/core';

class DeploymentError extends Error {
  constructor(readonly stage: string, cause: unknown) {
    super(`Deployment failed during ${stage}`, { cause });
    this.name = 'DeploymentError';
  }
}

async function build(): Promise<void> {
  try { await $`npm run build`; }
  catch (error) { throw new DeploymentError('build', error); }
}

try { await build(); }
catch (error) {
  if (error instanceof DeploymentError && error.cause instanceof CommandError) {
    console.error(error.stage, error.cause.exitCode);
  }
  throw error;
}
```

## IDE Entegrasyonu {#ide-integration}

### VS Code Kurulumu {#vs-code-setup}

Projenin yüklü TypeScript'ini ve CI ile aynı `tsconfig.json` dosyasını kullanın. Standart TypeScript paketi için çalışma alanı SDK'sı `node_modules/typescript/lib` konumundadır. Bir derleyici takma adı veya yerel derleyici kullanıyorsanız, bu yolun var olduğunu varsaymak yerine düzenleyiciniz tarafından desteklenen SDK'yı yapılandırın.

Yerel bir CLI kurulumunda kabuk sarmalayıcı yönlendirmesi olmadan hata ayıklanabilir:

```json
{
  "version": "0.2.0",
  "configurations": [{
    "type": "node",
    "request": "launch",
    "name": "Debug Xec Script",
    "program": "${workspaceFolder}/node_modules/@xec-sh/cli/bin/xec",
    "args": ["run", "${file}"],
    "skipFiles": ["<node_internals>/**"],
    "console": "integratedTerminal"
  }]
}
```

## TypeScript Betiklerini Test Etme {#testing-typescript-scripts}

### Birim Testi {#unit-testing-with-jest}

Aynı uygulama fonksiyonları seçilen bir test çalıştırıcısında test edilebilir. Xec'in yayınlanan fikstür yardımcıları **Vitest** gerektirir, bu nedenle buradaki örneklerde bu çalıştırıcı kullanılmıştır:

```typescript
import { expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

it('rejects unsafe fixture names', () => {
  expect(() => validateShellName('fixture; exit 0', 'container')).toThrow();
});
```

### Entegrasyon Testi {#integration-testing}

Sahte bir `ProcessPromise` üretmeden gerçek yürütme API'sini test edin:

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('reports a real child exit code', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
  expect(result.ok).toBe(false);
});
```

CLI sınırı ve yalıtılmış SSH testleri için [Komut Testi](../../commands/custom/command-testing.md) sayfasına bakın. Entegrasyon atlama nedenlerini görünür tutun.

## En İyi Uygulamalar {#best-practices}

1. Yan etkileri olan betikleri çalıştırmadan önce türleri doğrulayın.
2. Kopyalar veya geniş `any` bildirimleri tutmak yerine genel türleri içe aktarın.
3. Türlerini daraltmadan önce kullanıcı girdilerini ve harici JSON verilerini doğrulayın.
4. İşlemleri ve kaynak temizliğini `await` ile bekleyin; iptal ve hata nedenlerini koruyun.
5. Dağıtım, sürüm çıkarma ve yeniden deneme mantığını mevcut paylaşılan API'lerde tutun.

## Eksiksiz TypeScript Örneği {#complete-typescript-example}

Bir sürümü incelemek için [çalışma alanı sürüm komutu](../../ops/release.md#use-the-library-in-another-workspace) ile birlikte `pnpm exec xec release VERSION --prepare --dry-run` kullanın. Yararlı bir TypeScript uzantısı, gerçek arşiv üzerinde projeye özgü bir denetimdir. Katalog paketinin `exports` içinde yer almasa bile bir şema göndermesi gerektiğini varsayalım.

Bunu `.xec/lib/verify-catalog.ts` olarak kaydedin. Bu örnek Xec 0.13.10'da kullanılabilir olan doğrulanmış pakete göreli dosya listesini kullanır. `@xec-sh/ops` paketini CLI ile birlikte tam çalışma alanı geliştirme bağımlılığı olarak sabitleyin.

```typescript
import type { PrepareReleaseOptions } from '@xec-sh/ops/release';

export const verifyCatalog: NonNullable<PrepareReleaseOptions['verifyArtifact']> =
  async ({ artifact, files }) => {
    if (artifact.name === '@example/catalog' && !files.has('schema.json')) {
      throw new Error('Missing schema.json in ' + artifact.name);
    }
  };
```

Komutta `../lib/verify-catalog.ts` içinden `verifyCatalog`'u içe aktarın ve `workspaceRelease` içinde `verifyArtifact: verifyCatalog` ayarını yapın. Xec manifesti zaten kontrol etmiş ve arşiv içeriklerini listelemiştir. Yollar `package/` ön ekini içermez.

Tek kullanımlık bir çalışma alanında paketin `files` listesinden `schema.json` dosyasını çıkararak test edin. Kaynak dosya mevcut olsa bile hazırlık aşaması arşivi reddetmelidir.
