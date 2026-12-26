---
title: "Mocking API"
description: "Server dan layanan API tiruan (mock) untuk pengembangan dan pengujian"
slug: "/id/docs/recipes/development/api-mocking"
locale: "id"
canonicalId: "recipes/development/api-mocking"
canonicalSha256: "1ca0dd694e66cdac"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/health/index.ts
---

# Resep Mocking API {#api-mocking-recipe}

## Referensi Implementasi {#implementation-reference}

Resep ini menggunakan API eksekusi publik Xec dan API Node standar. Titik masuk Xec-nya adalah:

- `packages/core/src/core/execution-engine.ts`
- `packages/ops/src/health/index.ts`

## Ikhtisar {#overview}

Deklarasikan alat mock yang dipilih dalam lockfile aplikasi dan perintah peluncurannya di package.json. Contoh di bawah ini menggunakan skrip mock:json, mock:wiremock, mock:express, dan mock:graphql milik proyek. Contoh tersebut menunjukkan orkestrasi Xec; implementasi mock beserta pengujian rute/skemanya menjadi milik aplikasi. Tidak ada dependensi yang dipasang secara implisit saat runtime.

## Mock JSON Server {#json-server-mock}

### Penyiapan Cepat JSON Server {#quick-json-server-setup}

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

### JSON Server dengan Docker {#json-server-with-docker}

```typescript
// docker-compose.mock.yml belongs to the project: pin its image, publish only
// a loopback test port, and mount .fixtures/api.json read-only.
await $`docker compose -f docker-compose.mock.yml up -d --wait`;
await $`docker compose -f docker-compose.mock.yml ps`;
```

## Penyiapan WireMock {#wiremock-setup}

### WireMock untuk Mocking Kompleks {#wiremock-for-complex-mocking}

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

## Server Mock Express Kustom {#custom-express-mock-server}

### Server Express dengan TypeScript {#express-server-with-typescript}

```typescript
// Keep the mock server as an ordinary application module, with declared
// Express dependencies and its own route tests. Xec orchestrates that module.
await $`npm run typecheck:mock`;
await $`npm run mock:express`;
```

### Menjalankan Server Kustom {#running-the-custom-server}

```typescript
// mock:express must bind 127.0.0.1 and honor PORT; do not expose test fixtures publicly.
await $`npm run mock:express`.env({ HOST: '127.0.0.1', PORT: '3001' });
```

## Server Mock GraphQL {#graphql-mock-server}

### Mock Apollo Server {#apollo-server-mock}

```typescript
// The project's GraphQL schema/resolvers remain in a tested module. Do not
// generate source strings or install dependencies at runtime in the orchestrator.
await $`npm run test:mock-schema`;
await $`npm run mock:graphql`;
```

## Pengujian dengan API Mock {#testing-with-mock-apis}

### Contoh Pengujian Integrasi {#integration-test-example}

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

## Konfigurasi Layanan Mock {#mock-service-configuration}

### Konfigurasi Xec {#xec-configuration}

Simpan contoh integrasi sebagai `scripts/test-api.ts`. Setiap perintah server berjalan di latar depan; pemilik proses tersebut juga memiliki tanggung jawab penghentiannya. Tidak diperlukan pencarian nama proses atau `pkill` global.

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

## Karakteristik Performa {#performance-characteristics}

### Performa Server Mock {#mock-server-performance}

Ukur implementasi mock yang dipilih menggunakan bentuk fixture nyata aplikasi dan konkurensi permintaannya.

### Waktu Respons {#response-times}

Gunakan kesiapan eksplisit dan batas waktu permintaan. Latensi buatan harus berupa skenario mock yang dideklarasikan, bukan jeda sleep tetap yang menggantikan penerimaan server.

### Penggunaan Sumber Daya {#resource-usage}

Ikat mock ke loopback dan bersihkan hanya proses serta kontainer yang dimiliki. Xec tidak menyediakan router HTTP aplikasi atau menyertakan Express, Apollo, JSON Server, atau WireMock.

## Praktik Terbaik {#best-practices}

1. **Kontrol Versi Data Mock**
   - Simpan `db.json` di dalam git
   - Gunakan `.gitignore` untuk data yang dihasilkan
   - Pertahankan skrip seed

2. **Respons Mock yang Konsisten**
   - Gunakan ID yang deterministik
   - Stempel waktu yang konsisten
   - Skenario kesalahan yang dapat diprediksi

3. **Pemisahan Lingkungan**
   - Port yang berbeda untuk mock yang berbeda
   - Konfigurasi khusus lingkungan
   - Konvensi penamaan yang jelas

4. **Manajemen Status Mock**
   - Atur ulang di antara proses pengujian
   - Kemampuan snapshot dan pemulihan
   - Endpoint pembersihan status

## Pemecahan Masalah {#troubleshooting}

### Masalah Umum {#common-issues}

1. **Konflik Port**
   ```bash
   # Find process using port
   lsof -i :3000
   # Kill process
   kill -9 <PID>
   ```

2. **Kerusakan Data Mock**
   ```bash
   # Restore from backup
   cp db.backup.json db.json
   # Restart server
   ```

3. **Masalah Jaringan Docker**
   ```bash
   # Use host network
   docker run --network host ...
   ```

## Resep Terkait {#related-recipes}

- [Penyiapan Basis Data](./database-setup.md) - Konfigurasi basis data
- [Data Pengujian](./test-data.md) - Menghasilkan data pengujian
- [Hot Reload](./hot-reload.md) - Alur kerja pengembangan
- [GitHub Actions](../integration/github-actions.md) - CI/CD dengan mock

## Lihat Juga {#see-also}

- [Operasi HTTP](../../scripting/basics/command-execution.md)
- [Target Docker](../../targets/docker/overview.md)
- [Panduan Pengujian](../../guides/automation/testing.md)
