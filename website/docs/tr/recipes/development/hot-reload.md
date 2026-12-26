---
title: "Hot Reload Geliştirme İş Akışları"
description: "Xec kullanarak hot reload ve canlı geliştirme iş akışları uygulayın"
slug: "/tr/docs/recipes/development/hot-reload"
locale: "tr"
canonicalId: "recipes/development/hot-reload"
canonicalSha256: "5e1217d7ccc785ae"
source_files:
  - apps/xec/src/commands/watch.ts
  - packages/loader/src/watch/file-watcher.ts
---

# Hot Reload Geliştirme İş Akışları {#hot-reload-development-workflows}

## Sorun {#problem}

Birden fazla servis ve ortam genelinde otomatik yeniden derleme, sıcak modül değişimi (HMR) ve eşzamanlı tarayıcı yenileme ile verimli geliştirme iş akışları kurmak.

## Çözüm {#solution}

Xec entegre dosya izleme ve komut yürütme yetenekleri sağlarken, seçilen geliştirme sunucusu HMR ve arka uç yeniden başlatmalarına sahip olur. İkinci bir izleyici veya yenileme protokolü tanıtmak yerine ek derleme adımları için paylaşılan Xec izleyicisini kullanın.

## Hızlı Örnek {#quick-example}

```typescript
// The package scripts own their framework's HMR/restart behavior.
// Xec awaits both programs and propagates failure and cancellation.
await $.parallel.all([
  $`npm run dev:frontend`,
  $`npm run dev:backend`
], { maxConcurrency: 2 });
```

## Tam Hot Reload Tarifleri {#complete-hot-reload-recipes}

### Yapılandırma {#configuration}

```yaml
version: '1.0'
tasks:
  dev:
    description: Start the project development servers
    command: xec run scripts/dev-server.ts
  watch-assets:
    description: Rebuild additional assets through Xec's shared watcher
    command: xec watch local "src/assets/**/*" --command "npm run build:assets"
```

### Tam Yığın (Full-Stack) Geliştirme Sunucusu {#full-stack-development-server}

```typescript
// scripts/dev-server.ts
import { $ } from '@xec-sh/core';

// Vite/React/your backend runtime own HMR and process replacement. Xec does not
// create another WebSocket protocol or rewrite the application's configuration.
// Define these scripts in package.json before starting this orchestrator.
await $.parallel.all([
  $`npm run dev:frontend`,
  $`npm run dev:backend`,
  $`xec watch local "src/assets/**/*" --command "npm run build:assets"`
], { maxConcurrency: 3 });
```

### Mobil Geliştirme Hot Reload {#mobile-development-hot-reload}

```typescript
// Let the project's installed mobile toolchain own hot reload and device selection.
// Start the desired emulator separately; do not start every device implicitly.
const platform = args[0];
if (platform === 'react-native') {
  await $`npm run dev:mobile`;
} else if (platform === 'flutter') {
  await $`flutter run --hot`;
} else {
  throw new Error('Select react-native or flutter');
}
```

## Kullanım Örnekleri {#usage-examples}

```bash
# Start full development environment
xec dev

# Watch specific files
xec watch local "src/**/*.ts" --command "npm run build"

# Run the full-stack script directly
xec run scripts/dev-server.ts

# Mobile development
xec run scripts/mobile-dev.ts react-native
```

## En İyi Uygulamalar {#best-practices}

1. Uygun yoksayma (ignore) desenleriyle **dosya izlemeyi verimli kullanın**
2. Aşırı yeniden derlemelerden kaçınmak için **hızlı değişiklikleri geciktirin (debounce)**
3. Tüm süreçler için **zarif kapatma (graceful shutdown) uygulayın**
4. Mümkün olduğunda **sıcak modül değişimi (HMR) kullanın**
5. Derleme ve sunum süreçlerini **birbirinden ayırın**
6. Uzun geliştirme oturumları sırasında **bellek kullanımını izleyin**
7. Daha hızlı yeniden derlemeler için **bağımlılıkları önbelleğe alın**

## Sorun Giderme {#troubleshooting}

### Bağlantı Noktası Zaten Kullanımda {#port-already-in-use}

Dinleyiciyi ve yapılandırılmış sunucu bağlantı noktasını inceleyin. Yalnızca size ait olan geliştirme sürecini durdurun veya o sunucunun yapılandırması aracılığıyla başka bir bağlantı noktası seçin.

```bash
lsof -i :3000
```

### Hot Reload Çalışmıyor {#hot-reload-not-working}

Önce geliştirme sunucusunun çıktısını kontrol edin. İzlenen yolu, yoksayılan dizinleri ve aracın tam bir yeniden başlatma mı beklediğini yoksa HMR destekleyip desteklemediğini doğrulayın. İlgili çatının izleme grafiği dışındaki dosyalar için Xec'in izleyicisini kullanın; iki aracın aynı çıktı dizinini yeniden derlemesinden kaçının.

## İlgili Konular {#related-topics}

- [Veritabanı Kurulumu](database-setup.md)
- [API Taklit Etme (Mocking)](api-mocking.md)
- [Test Verisi Oluşturma](test-data.md)
- [Docker Geliştirme](../deployment/docker-deploy.md)
