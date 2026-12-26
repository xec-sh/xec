---
title: "Рабочие процессы разработки с горячей перезагрузкой"
description: "Реализация горячей перезагрузки и процессов живой разработки с помощью Xec"
slug: "/ru/docs/recipes/development/hot-reload"
locale: "ru"
canonicalId: "recipes/development/hot-reload"
canonicalSha256: "5e1217d7ccc785ae"
source_files:
  - apps/xec/src/commands/watch.ts
  - packages/loader/src/watch/file-watcher.ts
---

# Рабочие процессы разработки с горячей перезагрузкой {#hot-reload-development-workflows}

## Проблема {#problem}

Организация эффективных процессов разработки с автоматической пересборкой,
горячей заменой модулей (HMR) и синхронизированным обновлением браузера
одновременно в нескольких сервисах и окружениях.

## Решение {#solution}

Xec предоставляет встроенные возможности отслеживания файлов и выполнения
команд, при этом выбранный сервер разработки сам отвечает за HMR и перезапуск
бэкенда. Используйте общий наблюдатель Xec для дополнительных шагов сборки,
вместо того чтобы вводить второй наблюдатель или собственный протокол
перезагрузки.

## Быстрый пример {#quick-example}

```typescript
// The package scripts own their framework's HMR/restart behavior.
// Xec awaits both programs and propagates failure and cancellation.
await $.parallel.all([
  $`npm run dev:frontend`,
  $`npm run dev:backend`
], { maxConcurrency: 2 });
```

## Полные рецепты горячей перезагрузки {#complete-hot-reload-recipes}

### Конфигурация {#configuration}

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

### Сервер разработки полного цикла {#full-stack-development-server}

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

### Горячая перезагрузка для мобильной разработки {#mobile-development-hot-reload}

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

## Примеры использования {#usage-examples}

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

## Лучшие практики {#best-practices}

1. **Эффективно настраивайте отслеживание файлов** с корректными шаблонами
   игнорирования
2. **Устраняйте дребезг (debounce) при частых изменениях**, чтобы избежать
   избыточных пересборок
3. **Реализуйте корректное завершение (graceful shutdown)** для всех процессов
4. **Используйте горячую замену модулей**, когда это возможно
5. **Разделяйте процессы сборки и обслуживания запросов**
6. **Отслеживайте потребление памяти** во время длительных сеансов разработки
7. **Кэшируйте зависимости** для более быстрой пересборки

## Устранение неполадок {#troubleshooting}

### Порт уже занят {#port-already-in-use}

Проверьте слушающий процесс и настроенный порт сервера. Останавливайте только
тот процесс разработки, который принадлежит вам, либо выберите другой порт в
конфигурации этого сервера.

```bash
lsof -i :3000
```

### Горячая перезагрузка не работает {#hot-reload-not-working}

Сначала проверьте вывод сервера разработки. Убедитесь в правильности
отслеживаемого пути, игнорируемых каталогов и того, ожидает ли инструмент
полного перезапуска или поддерживает HMR. Используйте наблюдатель Xec для
файлов вне графа отслеживания самого фреймворка; не допускайте, чтобы два
инструмента пересобирали один и тот же выходной каталог.

## Связанные темы {#related-topics}

- [Настройка базы данных](database-setup.md)
- [Имитация API](api-mocking.md)
- [Генерация тестовых данных](test-data.md)
- [Разработка в Docker](../deployment/docker-deploy.md)
