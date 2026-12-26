---
title: "Мокування API"
description: "Мок-сервери та сервіси API для розробки та тестування"
slug: "/uk/docs/recipes/development/api-mocking"
locale: "uk"
canonicalId: "recipes/development/api-mocking"
canonicalSha256: "1ca0dd694e66cdac"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/health/index.ts
---

# Рецепт мокування API {#api-mocking-recipe}

## Довідка щодо реалізації {#implementation-reference}

Рецепт використовує публічний API виконання Xec та стандартні API Node. Його точки входу в Xec:

- `packages/core/src/core/execution-engine.ts`
- `packages/ops/src/health/index.ts`

## Огляд {#overview}

Оголосіть вибраний інструмент мокування в lock-файлі застосунку, а команди його запуску — у `package.json`. Наведені нижче приклади використовують скрипти `mock:json`, `mock:wiremock`, `mock:express` та `mock:graphql`, що належать проєкту. Вони демонструють оркестрацію Xec; реалізація мока та тести його маршрутів/схем належать застосунку. Під час виконання жодні залежності не встановлюються неявно.

## Мок JSON Server {#json-server-mock}

### Швидке налаштування JSON Server {#quick-json-server-setup}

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

### JSON Server із Docker {#json-server-with-docker}

```typescript
// docker-compose.mock.yml belongs to the project: pin its image, publish only
// a loopback test port, and mount .fixtures/api.json read-only.
await $`docker compose -f docker-compose.mock.yml up -d --wait`;
await $`docker compose -f docker-compose.mock.yml ps`;
```

## Налаштування WireMock {#wiremock-setup}

### WireMock для складного мокування {#wiremock-for-complex-mocking}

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

## Власний мок-сервер Express {#custom-express-mock-server}

### Сервер Express із TypeScript {#express-server-with-typescript}

```typescript
// Keep the mock server as an ordinary application module, with declared
// Express dependencies and its own route tests. Xec orchestrates that module.
await $`npm run typecheck:mock`;
await $`npm run mock:express`;
```

### Запуск власного сервера {#running-the-custom-server}

```typescript
// mock:express must bind 127.0.0.1 and honor PORT; do not expose test fixtures publicly.
await $`npm run mock:express`.env({ HOST: '127.0.0.1', PORT: '3001' });
```

## Мок-сервер GraphQL {#graphql-mock-server}

### Мок Apollo Server {#apollo-server-mock}

```typescript
// The project's GraphQL schema/resolvers remain in a tested module. Do not
// generate source strings or install dependencies at runtime in the orchestrator.
await $`npm run test:mock-schema`;
await $`npm run mock:graphql`;
```

## Тестування з мок-API {#testing-with-mock-apis}

### Приклад інтеграційного тесту {#integration-test-example}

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

## Конфігурація мок-сервісу {#mock-service-configuration}

### Конфігурація Xec {#xec-configuration}

Збережіть інтеграційний приклад як `scripts/test-api.ts`. Кожна серверна команда запускається на передньому плані; власник цього процесу також відповідає за його завершення. Пошук за назвою процесу або глобальний `pkill` не потрібні.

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

## Характеристики продуктивності {#performance-characteristics}

### Продуктивність мок-сервера {#mock-server-performance}

Вимірюйте вибрану реалізацію мока з реальною формою фікстур і конкурентністю запитів застосунку.

### Час відгуку {#response-times}

Використовуйте явні дедлайни готовності та запитів. Штучна затримка має бути задекларованим сценарієм мока, а не фіксованою паузою замість підтвердження готовності сервера.

### Використання ресурсів {#resource-usage}

Прив'язуйте моки до loopback-інтерфейсу та очищуйте лише власні процеси й контейнери. Xec не надає HTTP-маршрутизатор застосунку та не включає Express, Apollo, JSON Server або WireMock.

## Найкращі практики {#best-practices}

1. **Контроль версій мок-даних**
   - Зберігайте `db.json` у git
   - Використовуйте `.gitignore` для згенерованих даних
   - Підтримуйте скрипти початкового наповнення (seed scripts)

2. **Узгоджені мок-відповіді**
   - Використовуйте детерміновані ідентифікатори
   - Узгоджені часові мітки
   - Передбачувані сценарії помилок

3. **Розділення середовищ**
   - Різні порти для різних моків
   - Конфігурації, специфічні для середовища
   - Чіткі домовленості щодо іменування

4. **Керування станом мока**
   - Скидання між запусками тестів
   - Можливості створення знімків і відновлення стану
   - Кінцеві точки для очищення стану

## Усунення несправностей {#troubleshooting}

### Поширені проблеми {#common-issues}

1. **Конфлікти портів**
   ```bash
   # Find process using port
   lsof -i :3000
   # Kill process
   kill -9 <PID>
   ```

2. **Пошкодження мок-даних**
   ```bash
   # Restore from backup
   cp db.backup.json db.json
   # Restart server
   ```

3. **Проблеми мережі Docker**
   ```bash
   # Use host network
   docker run --network host ...
   ```

## Пов'язані рецепти {#related-recipes}

- [Налаштування бази даних](./database-setup.md) — конфігурація бази даних
- [Тестові дані](./test-data.md) — генерація тестових даних
- [Гаряче перезавантаження](./hot-reload.md) — робочий процес розробки
- [GitHub Actions](../integration/github-actions.md) — CI/CD із моками

## Див. також {#see-also}

- [HTTP-операції](../../scripting/basics/command-execution.md)
- [Цілі Docker](../../targets/docker/overview.md)
- [Посібник із тестування](../../guides/automation/testing.md)
