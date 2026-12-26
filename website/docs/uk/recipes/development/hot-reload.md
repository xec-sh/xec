---
title: "Робочі процеси розробки з гарячим перезавантаженням"
description: "Реалізація робочих процесів із гарячим перезавантаженням та живою розробкою за допомогою Xec"
slug: "/uk/docs/recipes/development/hot-reload"
locale: "uk"
canonicalId: "recipes/development/hot-reload"
canonicalSha256: "5e1217d7ccc785ae"
source_files:
  - apps/xec/src/commands/watch.ts
  - packages/loader/src/watch/file-watcher.ts
---

# Робочі процеси розробки з гарячим перезавантаженням {#hot-reload-development-workflows}

## Проблема {#problem}

Налаштування ефективних робочих процесів розробки з автоматичним перезбиранням, гарячою заміною модулів (HMR) і синхронізованим перезавантаженням браузера між кількома сервісами та середовищами.

## Рішення {#solution}

Xec надає інтегровані можливості відстеження файлів і виконання команд, тоді як обраний сервер розробки відповідає за HMR і перезапуски бекенду. Використовуйте спільний спостерігач (watcher) Xec для додаткових кроків збирання замість впровадження другого спостерігача або протоколу перезавантаження.

## Швидкий приклад {#quick-example}

```typescript
// The package scripts own their framework's HMR/restart behavior.
// Xec awaits both programs and propagates failure and cancellation.
await $.parallel.all([
  $`npm run dev:frontend`,
  $`npm run dev:backend`
], { maxConcurrency: 2 });
```

## Повні рецепти гарячого перезавантаження {#complete-hot-reload-recipes}

### Конфігурація {#configuration}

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

### Повностековий сервер розробки {#full-stack-development-server}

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

### Гаряче перезавантаження для мобільної розробки {#mobile-development-hot-reload}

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

## Приклади використання {#usage-examples}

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

## Найкращі практики {#best-practices}

1. **Ефективно використовуйте відстеження файлів** із правильними шаблонами ігнорування
2. **Використовуйте debounce для частих змін**, щоб уникнути зайвих перезбирань
3. **Реалізуйте коректне завершення (graceful shutdown)** для всіх процесів
4. **Використовуйте гарячу заміну модулів**, коли це можливо
5. **Відокремлюйте процеси збирання та обслуговування**
6. **Відстежуйте споживання пам'яті** під час тривалих сесій розробки
7. **Кешуйте залежності** для швидшого перезбирання

## Усунення несправностей {#troubleshooting}

### Порт уже зайнятий {#port-already-in-use}

Перевірте процес, що слухає порт, і налаштований порт сервера. Зупиняйте лише той процес розробки, який належить вам, або оберіть інший порт через конфігурацію цього сервера.

```bash
lsof -i :3000
```

### Гаряче перезавантаження не працює {#hot-reload-not-working}

Передусім перевірте виведення сервера розробки. Переконайтеся в правильності шляху спостереження, ігнорованих каталогів і того, чи очікує інструмент повного перезапуску, чи підтримує HMR. Використовуйте спостерігач Xec для файлів поза графом відстеження цього фреймворку; уникайте ситуації, коли два інструменти перезбирають один і той самий вихідний каталог.

## Пов'язані теми {#related-topics}

- [Налаштування бази даних](database-setup.md)
- [Мокування API](api-mocking.md)
- [Генерація тестових даних](test-data.md)
- [Розробка з Docker](../deployment/docker-deploy.md)
