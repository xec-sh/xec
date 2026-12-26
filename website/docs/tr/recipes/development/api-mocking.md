---
title: "API Taklit Etme"
description: "Geliştirme ve test için sahte API sunucuları ve servisleri"
slug: "/tr/docs/recipes/development/api-mocking"
locale: "tr"
canonicalId: "recipes/development/api-mocking"
canonicalSha256: "1ca0dd694e66cdac"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/health/index.ts
---

# API Taklit Etme Tarifi {#api-mocking-recipe}

## Uygulama Referansı {#implementation-reference}

Bu tarif, Xec'in genel yürütme API'sini ve standart Node API'lerini kullanır. Xec giriş noktaları şunlardır:

- `packages/core/src/core/execution-engine.ts`
- `packages/ops/src/health/index.ts`

## Genel Bakış {#overview}

Seçilen sahte (mock) aracını uygulama kilit dosyasında (lockfile) ve başlatma komutlarını package.json içinde bildirin. Aşağıdaki örnekler projeye ait mock:json, mock:wiremock, mock:express ve mock:graphql betiklerini kullanır. Bunlar Xec orkestrasyonunu gösterir; sahte uygulama ile rota/şema testleri uygulamaya aittir. Çalışma zamanında örtük olarak hiçbir bağımlılık kurulmaz.

## JSON Server Mock {#json-server-mock}

### Hızlı JSON Server Kurulumu {#quick-json-server-setup}

```typescript
import { mkdir, writeFile } from 'node:fs/promises';

await mkdir('.fixtures', { recursive: true });
await writeFile('.fixtures/api.json', JSON.stringify({
  users: [
    { id: '1', name: 'Alice', email: 'alice@example.invalid' },
    { id: '2', name: 'Bob', email: 'bob@example.invalid' }
  ]
}, null, 2));
// The project's mock:json script starts its pinned JSON Server on loopback.
// Keep it in the foreground so failure and cancellation propagate through Xec.
await $`npm run mock:json`;
```

### Docker ile JSON Server {#json-server-with-docker}

```typescript
// docker-compose.mock.yml belongs to the project: pin its image, publish only
// a loopback test port, and mount .fixtures/api.json read-only.
await $`docker compose -f docker-compose.mock.yml up -d --wait`;
await $`docker compose -f docker-compose.mock.yml ps`;
```

## WireMock Kurulumu {#wiremock-setup}

### Karmaşık Taklitler için WireMock {#wiremock-for-complex-mocking}

```typescript
import { mkdir, writeFile } from 'node:fs/promises';

await mkdir('.fixtures/wiremock/mappings', { recursive: true });
const login = {
  request: {
    method: 'POST',
    url: '/api/auth/login',
    bodyPatterns: [
      { matchesJsonPath: '$.email' },
      { matchesJsonPath: '$.password' }
    ]
  },
  response: {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
    jsonBody: { token: 'synthetic-test-token' }
  }
};
await writeFile('.fixtures/wiremock/mappings/login.json', JSON.stringify(login, null, 2));
// The application owns the pinned WireMock dependency/container and its mount.
await $`npm run mock:wiremock`;
```

## Özel Express Sahte Sunucusu {#custom-express-mock-server}

### TypeScript ile Express Sunucusu {#express-server-with-typescript}

```typescript
// Keep the mock server as an ordinary application module, with declared
// Express dependencies and its own route tests. Xec orchestrates that module.
await $`npm run typecheck:mock`;
await $`npm run mock:express`;
```

### Özel Sunucuyu Çalıştırma {#running-the-custom-server}

```typescript
// mock:express must bind 127.0.0.1 and honor PORT; do not expose test fixtures publicly.
await $`npm run mock:express`.env({ HOST: '127.0.0.1', PORT: '3001' });
```

## GraphQL Sahte Sunucusu {#graphql-mock-server}

### Apollo Server Mock {#apollo-server-mock}

```typescript
// The project's GraphQL schema/resolvers remain in a tested module. Do not
// generate source strings or install dependencies at runtime in the orchestrator.
await $`npm run test:mock-schema`;
await $`npm run mock:graphql`;
```

## Sahte API'lerle Test Etme {#testing-with-mock-apis}

### Entegrasyon Testi Örneği {#integration-test-example}

```typescript
import { HealthChecker } from '@xec-sh/ops';
import { getExecutionSignal } from '@xec-sh/core';

const stop = new AbortController();
const inherited = getExecutionSignal();
const signal = inherited ? AbortSignal.any([stop.signal, inherited]) : stop.signal;
const server = $`npm run mock:json`.env({ HOST: '127.0.0.1', PORT: '3001' })
  .signal(signal).nothrow().start();
try {
  await HealthChecker.create().http('http://127.0.0.1:3001/users', { timeout: 1000 })
    .waitUntilHealthy({ timeout: 10_000, interval: 100, signal });
  const response = await fetch('http://127.0.0.1:3001/users', { signal: AbortSignal.any([signal, AbortSignal.timeout(2000)]) });
  if (!response.ok) throw new Error(`Mock returned HTTP ${response.status}`);
  const users: unknown = await response.json();
  if (!Array.isArray(users) || users.length !== 2) throw new Error('Expected both configured fixture users');
  await $`npm run test:api`.env({ API_URL: 'http://127.0.0.1:3001' }).signal(signal);
} finally {
  stop.abort();
  await server; // Terminate only the process owned here; never pkill by command name.
}
```

## Sahte Servis Yapılandırması {#mock-service-configuration}

### Xec Yapılandırması {#xec-configuration}

Entegrasyon örneğini `scripts/test-api.ts` olarak kaydedin. Her sunucu komutu ön planda çalışır; o sürecin sahibi kapatılmasından da sorumludur. Süreç adı aramasına veya genel `pkill` kullanımına gerek yoktur.

```yaml
version: '1.0'
tasks:
  mock:json:
    command: npm run mock:json
  mock:wiremock:
    command: npm run mock:wiremock
  mock:graphql:
    command: npm run mock:graphql
  test:api:
    description: Start one owned mock, await health, test and clean up
    command: xec run scripts/test-api.ts
```

## Performans Özellikleri {#performance-characteristics}

### Sahte Sunucu Performansı {#mock-server-performance}

Seçilen sahte uygulamayı, uygulamanın gerçek fikstür şekli ve istek eşzamanlılığı ile ölçün.

### Yanıt Süreleri {#response-times}

Açık hazırlık (readiness) ve istek süre sınırları kullanın. Yapay gecikme, sunucunun kabulünü bekleyen sabit bir `sleep` değil, bildirilmiş bir sahte senaryo olmalıdır.

### Kaynak Kullanımı {#resource-usage}

Sahte sunucuları loopback adresine bağlayın ve yalnızca sahip olunan süreçleri ve konteynerleri temizleyin. Xec bir uygulama HTTP yönlendiricisi sağlamaz veya Express, Apollo, JSON Server ya da WireMock paketlerini içermez.

## En İyi Uygulamalar {#best-practices}

1. **Sahte Verileri Sürüm Kontrolünde Tutun**
   - `db.json` dosyasını git içinde tutun
   - Üretilen veriler için `.gitignore` kullanın
   - Tohum (seed) betiklerini güncel tutun

2. **Tutarlı Sahte Yanıtlar**
   - Belirlenimci (deterministic) kimlikler kullanın
   - Tutarlı zaman damgaları kullanın
   - Öngörülebilir hata senaryoları oluşturun

3. **Ortam Ayrımı**
   - Farklı sahte servisler için farklı portlar kullanın
   - Ortama özgü yapılandırmalar belirleyin
   - Açık adlandırma kuralları kullanın

4. **Sahte Durum Yönetimi**
   - Test çalıştırmaları arasında sıfırlama yapın
   - Anlık görüntü alma ve geri yükleme yetenekleri ekleyin
   - Durum sıfırlama uç noktalarını temiz tutun

## Sorun Giderme {#troubleshooting}

### Yaygın Sorunlar {#common-issues}

1. **Port Çakışmaları**
   ```bash
   # Find process using port
   lsof -i :3000
   # Kill process
   kill -9 <PID>
   ```

2. **Sahte Veri Bozulması**
   ```bash
   # Restore from backup
   cp db.backup.json db.json
   # Restart server
   ```

3. **Docker Ağ Sorunları**
   ```bash
   # Use host network
   docker run --network host ...
   ```

## İlgili Tarifler {#related-recipes}

- [Veritabanı Kurulumu](./database-setup.md) - Veritabanı yapılandırması
- [Test Verileri](./test-data.md) - Test verisi üretme
- [Hot Reload](./hot-reload.md) - Geliştirme iş akışı
- [GitHub Actions](../integration/github-actions.md) - Sahte servislerle CI/CD

## Ayrıca Bkz. {#see-also}

- [HTTP İşlemleri](../../scripting/basics/command-execution.md)
- [Docker Hedefleri](../../targets/docker/overview.md)
- [Test Kılavuzu](../../guides/automation/testing.md)
