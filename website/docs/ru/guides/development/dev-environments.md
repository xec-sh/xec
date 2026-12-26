---
sidebar_position: 2
title: "Локальные среды разработки"
description: "Настройка и управление локальными средами разработки с помощью Xec"
slug: "/ru/docs/guides/development/dev-environments"
locale: "ru"
canonicalId: "guides/development/dev-environments"
canonicalSha256: "90db1e9e3f825d20"
---

# Локальные среды разработки {#local-development-environments}

## Проблема {#problem}

Командам разработки нужны согласованные, воспроизводимые локальные окружения,
соответствующие продакшену. Ручная настройка приводит к проблемам формата
«у меня на машине работает», расхождению конфигураций и потере времени при
онбординге новых разработчиков.

## Предварительные требования {#prerequisites}

- Установленный Xec CLI (`npm install -g --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10`)
- Установленный Docker (для сред на основе контейнеров)
- Базовое понимание конфигурации Xec

## Решение {#solution}

### Шаг 1: Инициализация среды разработки {#step-1-initialize-your-development-environment}

Создайте файл `.xec/config.yaml`, чтобы определить среду разработки:

```yaml
name: my-app-dev
description: Local development environment

targets:
  local:
    type: local
    env:
      NODE_ENV: development
      DEBUG: "app:*"
  
  containers:
    database:
      type: docker
      image: postgres:15
      ports:
        - "5432:5432"
      env:
        POSTGRES_USER: dev
        POSTGRES_PASSWORD: dev
        POSTGRES_DB: myapp
      volumes:
        - ./data/postgres:/var/lib/postgresql/data
    
    redis:
      type: docker
      image: redis:7-alpine
      ports:
        - "6379:6379"

tasks:
  setup:
    description: Setup development environment
    steps:
      - name: Install dependencies
        command: npm install
      
      - name: Start services
        task: start-services
      
      - name: Run migrations
        command: npm run migrate
      
      - name: Seed database
        command: npm run seed
  
  start-services:
    description: Start all development services
    steps:
      - name: Start database
        command: docker start myapp-postgres || docker run -d --name myapp-postgres -p 5432:5432 -e POSTGRES_USER=dev -e POSTGRES_PASSWORD=dev -e POSTGRES_DB=myapp postgres:15
      
      - name: Start Redis
        command: docker start myapp-redis || docker run -d --name myapp-redis -p 6379:6379 redis:7-alpine
      
      - name: Wait for services
        command: |
          echo "Waiting for services to be ready..."
          while ! nc -z localhost 5432; do sleep 1; done
          while ! nc -z localhost 6379; do sleep 1; done
          echo "All services ready!"
  
  dev:
    description: Start development server
    steps:
      - name: Ensure services running
        task: start-services
      
      - name: Start dev server
        command: npm run dev
        interactive: true
```

### Шаг 2: Создание скриптов для окружения {#step-2-create-environment-specific-scripts}

Создайте скрипты разработки в `.xec/scripts/dev-setup.js`:

```javascript
#!/usr/bin/env xec

import { $ } from '@xec-sh/core';
import { existsSync } from 'node:fs';

// Check required tools
async function checkRequirements() {
  const checks = [
    { cmd: 'node --version', name: 'Node.js', min: '18.0.0' },
    { cmd: 'npm --version', name: 'npm', min: '8.0.0' },
    { cmd: 'docker --version', name: 'Docker' }
  ];

  for (const check of checks) {
    try {
      const version = await $.exec(check.cmd).text();
      console.log(`✓ ${check.name}: ${version}`);
    } catch (error) {
      console.error(`✗ ${check.name} not found`);
      process.exit(1);
    }
  }
}

// Setup environment variables
async function setupEnv() {
  const envFile = '.env.local';
  
  if (!existsSync(envFile)) {
    console.log('Creating .env.local from template...');
    await $`cp .env.example ${envFile}`;
    
    // Generate secrets
    const secret = await $`openssl rand -hex 32`.text();
    await $`sed -i '' 's/JWT_SECRET=.*/JWT_SECRET=${secret}/' ${envFile}`;
  }
}

// Main setup
async function main() {
  console.log('🚀 Setting up development environment...\n');
  
  await checkRequirements();
  await setupEnv();
  
  // Run setup task
  await $`xec run setup`;
  
  console.log('\n✅ Development environment ready!');
  console.log('Run "xec run dev" to start the development server');
}

main().catch(console.error);
```

### Шаг 3: Управление несколькими окружениями {#step-3-manage-multiple-environments}

Создайте профили для разных сценариев разработки:

```yaml
# .xec/config.yaml
profiles:
  default:
    env:
      NODE_ENV: development
      API_URL: http://localhost:3000
  
  testing:
    env:
      NODE_ENV: test
      DATABASE_URL: postgres://test:test@localhost:5432/test
  
  staging:
    env:
      NODE_ENV: staging
      API_URL: https://staging.example.com

commands:
  env:
    switch:
      description: Switch environment profile
      options:
        - name: profile
          type: string
          required: true
          choices: [default, testing, staging]
      action: |
        echo "Switching to ${profile} environment..."
        xec config set profile ${profile}
        xec run setup
```

### Шаг 4: Разработка на основе контейнеров {#step-4-container-based-development}

Для полностью контейнеризованной разработки:

```yaml
# docker-compose.xec.yaml
version: '3.8'

services:
  app:
    build: .
    volumes:
      - .:/app
      - /app/node_modules
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=development
    command: npm run dev
    depends_on:
      - postgres
      - redis
  
  postgres:
    image: postgres:15
    environment:
      POSTGRES_USER: dev
      POSTGRES_PASSWORD: dev
      POSTGRES_DB: myapp
    volumes:
      - postgres_data:/var/lib/postgresql/data
  
  redis:
    image: redis:7-alpine

volumes:
  postgres_data:
```

Используйте совместно с Xec:

```javascript
#!/usr/bin/env xec
// .xec/scripts/docker-dev.js

import { $ } from '@xec-sh/core';

const compose = $.docker().compose('docker-compose.xec.yaml').withProject('myapp-dev');

// Start development environment
await compose.up();

// Follow logs
await compose.logs('app', true);
```

### Шаг 5: Горячая перезагрузка и отслеживание файлов {#step-5-hot-reload-and-file-watching}

Используйте наблюдатель CLI, чтобы запускать команду, задачу или скрипт при
изменении исходников. Локальный наблюдатель поддерживает устранение дребезга
(debouncing) и явный режим опроса (polling).

```bash
xec watch local src tests --pattern '*.ts' --command 'npm run check' --debounce 1000 --initial
```

В файловой системе, где нативные уведомления об изменениях ненадёжны, выберите
режим опроса.

```bash
xec watch local src tests --pattern '*.ts' --command 'npm run check' --poll --interval 1000
```

Команда проверки должна сама отвечать за свои зависимости сборки и тестирования.
Для именованной задачи используйте `--task check` с объявлением задачи Xec в
проекте.

## Рекомендуемые практики {#best-practices}

1. **Храните окружение в системе контроля версий**
   - Всегда фиксируйте `.xec/config.yaml` в репозитории
   - Используйте шаблоны `.env.example`
   - Документируйте требования для конкретных окружений

2. **Изолируйте зависимости**
   - Используйте контейнеры для сервисов
   - Избегайте глобальных установок
   - Явно фиксируйте версии

3. **Автоматизируйте всё**
   - Настройка одной командой
   - Автоматизированные проверки здоровья (health checks)
   - Самодокументируемые скрипты

4. **Паритет окружений**
   - Используйте те же версии, что и в продакшене
   - Применяйте единую структуру конфигурации
   - Тестируйте на данных, приближённых к продакшену

5. **Быстрые циклы обратной связи**
   - Горячая перезагрузка при изменении кода
   - Автоматический запуск тестов
   - Мгновенные уведомления об ошибках

## Частые ошибки {#common-pitfalls}

1. **Жёстко зашитые пути**
   - ❌ `/Users/john/projects/myapp`
   - ✅ Используйте относительные пути или `${XEC_PROJECT_ROOT}`

2. **Отсутствие проверок готовности**
   - ❌ Предполагать, что сервисы готовы немедленно
   - ✅ Всегда дожидайтесь перехода сервисов в здоровое состояние

3. **Незафиксированные файлы окружения**
   - ❌ Забывать обновлять `.env.example`
   - ✅ Используйте git-хуки для проверки обновлений

4. **Конфликты ресурсов**
   - ❌ Фиксированные порты без проверки доступности
   - ✅ Используйте динамические порты или проверяйте доступность перед привязкой

## Устранение неполадок {#troubleshooting}

### Проблема: порт уже используется {#issue-port-already-in-use}
```bash
# Find process using port
lsof -i :3000

# Kill process or use different port
xec config set ports.app 3001
```

### Проблема: права доступа в контейнере {#issue-container-permissions}
```yaml
# Fix volume permissions
services:
  app:
    user: "${UID}:${GID}"
    volumes:
      - .:/app:delegated
```

### Проблема: медленная синхронизация файлов {#issue-slow-file-syncing}
```yaml
# Optimize Docker volume performance
volumes:
  - .:/app:cached  # For read-heavy workloads
  - ./src:/app/src:delegated  # For write-heavy workloads
```

### Проблема: переменные окружения не загружаются {#issue-environment-variables-not-loading}
```javascript
// Check environment loading
await $`xec run env:check`;

// Debug specific variable
console.log(process.env.MY_VAR);
```

## Связанные руководства {#related-guides}

- [Отладка](./debugging.md) — Отладка скриптов Xec
- [Оркестрация контейнеров](../infrastructure/container-orchestration.md) — Продвинутые рабочие процессы Docker
