---
title: "Мокирование API"
description: "Мок-серверы и сервисы API для разработки и тестирования"
slug: "/ru/docs/recipes/development/api-mocking"
locale: "ru"
canonicalId: "recipes/development/api-mocking"
canonicalSha256: "1ca0dd694e66cdac"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/health/index.ts
---

# Рецепт мокирования API {#api-mocking-recipe}

## Ссылка на реализацию {#implementation-reference}

В рецепте используются публичный API выполнения Xec и стандартные API Node. Его точки входа Xec:

- `packages/core/src/core/execution-engine.ts`
- `packages/ops/src/health/index.ts`

## Обзор {#overview}

Объявите выбранный инструмент мокирования в файле блокировки (lockfile) приложения и команды его запуска в `package.json`. В примерах ниже используются принадлежащие проекту скрипты `mock:json`, `mock:wiremock`, `mock:express` и `mock:graphql`. Они показывают оркестрацию со стороны Xec; сама реализация мока и тесты его маршрутов/схем принадлежат приложению. Никакие зависимости не устанавливаются неявно во время выполнения.

## Мок на JSON Server {#json-server-mock}

### Быстрая настройка JSON Server {#quick-json-server-setup}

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

### JSON Server в Docker {#json-server-with-docker}

```typescript
// docker-compose.mock.yml belongs to the project: pin its image, publish only
// a loopback test port, and mount .fixtures/api.json read-only.
await $`docker compose -f docker-compose.mock.yml up -d --wait`;
await $`docker compose -f docker-compose.mock.yml ps`;
```

## Настройка WireMock {#wiremock-setup}

### WireMock для сложного мокирования {#wiremock-for-complex-mocking}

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

## Пользовательский мок-сервер на Express {#custom-express-mock-server}

### Сервер Express на TypeScript {#express-server-with-typescript}

```typescript
// Keep the mock server as an ordinary application module, with declared
// Express dependencies and its own route tests. Xec orchestrates that module.
await $`npm run typecheck:mock`;
await $`npm run mock:express`;
```

### Запуск пользовательского сервера {#running-the-custom-server}

```typescript
// mock:express must bind 127.0.0.1 and honor PORT; do not expose test fixtures publicly.
await $`npm run mock:express`.env({ HOST: '127.0.0.1', PORT: '3001' });
```

## Мок-сервер GraphQL {#graphql-mock-server}

### Мок на Apollo Server {#apollo-server-mock}

```typescript
// The project's GraphQL schema/resolvers remain in a tested module. Do not
// generate source strings or install dependencies at runtime in the orchestrator.
await $`npm run test:mock-schema`;
await $`npm run mock:graphql`;
```

## Тестирование с мок-API {#testing-with-mock-apis}

### Пример интеграционного теста {#integration-test-example}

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

## Конфигурация мок-сервиса {#mock-service-configuration}

### Конфигурация Xec {#xec-configuration}

Сохраните пример интеграции в `scripts/test-api.ts`. Каждая команда сервера работает на переднем плане (foreground); владелец этого процесса также отвечает за его остановку. Поиск по имени процесса или глобальный `pkill` не требуется.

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

## Характеристики производительности {#performance-characteristics}

### Производительность мок-сервера {#mock-server-performance}

Измеряйте выбранную реализацию мока на реальной форме фикстур и параллелизме запросов вашего приложения.

### Время отклика {#response-times}

Используйте явные проверки готовности и дедлайны запросов. Искусственная задержка должна быть объявленным сценарием мока, а не фиксированной паузой (`sleep`), подменяющей проверку готовности сервера принимать запросы.

### Потребление ресурсов {#resource-usage}

Привязывайте моки к loopback-интерфейсу и очищайте только принадлежащие вам процессы и контейнеры. Xec не предоставляет HTTP-маршрутизатор приложения и не включает в комплект Express, Apollo, JSON Server или WireMock.

## Лучшие практики {#best-practices}

1. **Контроль версий для мок-данных**
   - Храните `db.json` в git
   - Используйте `.gitignore` для сгенерированных данных
   - Поддерживайте скрипты начального заполнения (seed-скрипты)

2. **Согласованные ответы моков**
   - Используйте детерминированные идентификаторы
   - Согласованные временные метки
   - Предсказуемые сценарии ошибок

3. **Разделение окружений**
   - Разные порты для разных моков
   - Конфигурации для конкретных окружений
   - Понятные соглашения об именовании

4. **Управление состоянием моков**
   - Сброс между прогонами тестов
   - Возможности снимков состояния (snapshot) и восстановления
   - Явные конечные точки очистки состояния

## Устранение неполадок {#troubleshooting}

### Частые проблемы {#common-issues}

1. **Конфликты портов**
   ```bash
   # Find process using port
   lsof -i :3000
   # Kill process
   kill -9 <PID>
   ```

2. **Повреждение мок-данных**
   ```bash
   # Restore from backup
   cp db.backup.json db.json
   # Restart server
   ```

3. **Сетевые проблемы Docker**
   ```bash
   # Use host network
   docker run --network host ...
   ```

## Связанные рецепты {#related-recipes}

- [Настройка базы данных](./database-setup.md) — конфигурация базы данных
- [Тестовые данные](./test-data.md) — генерация тестовых данных
- [Горячая перезагрузка](./hot-reload.md) — рабочий процесс разработки
- [GitHub Actions](../integration/github-actions.md) — CI/CD с моками

## См. также {#see-also}

- [HTTP-операции](../../scripting/basics/command-execution.md)
- [Цели Docker](../../targets/docker/overview.md)
- [Руководство по тестированию](../../guides/automation/testing.md)
