---
sidebar_position: 2
title: "Локальні середовища розробки"
description: "Налаштування та керування локальними середовищами розробки за допомогою Xec"
slug: "/uk/docs/guides/development/dev-environments"
locale: "uk"
canonicalId: "guides/development/dev-environments"
canonicalSha256: "90db1e9e3f825d20"
---

# Локальні середовища розробки {#local-development-environments}

## Проблема {#problem}

Командам розробки потрібні узгоджені та відтворювані локальні середовища, що відповідають продакшену. Ручне налаштування призводить до проблем на кшталт «на моїй машині працює», дрейфу конфігурації та марної витрати часу на онбординг нових розробників.

## Передумови {#prerequisites}

- Встановлений Xec CLI (`npm install -g --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10`)
- Встановлений Docker (для контейнерних середовищ)
- Базове розуміння конфігурації Xec

## Рішення {#solution}

### Крок 1: Ініціалізація середовища розробки {#step-1-initialize-your-development-environment}

Створіть файл `.xec/config.yaml`, щоб визначити середовище розробки:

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

### Крок 2: Створення скриптів для конкретного середовища {#step-2-create-environment-specific-scripts}

Створіть скрипти налаштування розробки у `.xec/scripts/dev-setup.js`:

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

### Крок 3: Керування кількома середовищами {#step-3-manage-multiple-environments}

Створіть профілі для різних сценаріїв розробки:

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

### Крок 4: Розробка в контейнерах {#step-4-container-based-development}

Для повністю контейнеризованої розробки:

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

Використання з Xec:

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

### Крок 5: Гаряче перезавантаження та відстеження файлів {#step-5-hot-reload-and-file-watching}

Використовуйте спостерігач (watcher) у CLI для запуску команди, завдання або скрипту під час зміни вихідних файлів. Локальний спостерігач підтримує дебаунсинг і явний режим опитування (polling).

```bash
xec watch local src tests --pattern '*.ts' --command 'npm run check' --debounce 1000 --initial
```

У файлових системах, де нативні сповіщення про зміни працюють ненадійно, оберіть режим опитування:

```bash
xec watch local src tests --pattern '*.ts' --command 'npm run check' --poll --interval 1000
```

Залишайте відповідальність за залежності збірки та тестів за самою командою перевірки. Для іменованого завдання використовуйте `--task check` із відповідним оголошенням завдання Xec у проєкті.

## Найкращі практики {#best-practices}

1. **Контролюйте версії вашого середовища**
   - Завжди додавайте `.xec/config.yaml` до системи контролю версій
   - Використовуйте шаблони `.env.example`
   - Документуйте вимоги, специфічні для середовища

2. **Ізолюйте залежності**
   - Використовуйте контейнери для сервісів
   - Уникайте глобальних інсталяцій
   - Фіксуйте версії явно

3. **Автоматизуйте все**
   - Налаштування однією командою
   - Автоматизовані перевірки стану
   - Самодокументовані скрипти

4. **Паритет середовищ**
   - Узгоджуйте версії з продакшеном
   - Використовуйте однакову структуру конфігурації
   - Тестуйте на даних, наближених до продакшену

5. **Швидкі цикли зворотного зв'язку**
   - Гаряче перезавантаження при зміні коду
   - Автоматичний запуск тестів
   - Миттєві сповіщення про помилки

## Поширені помилки {#common-pitfalls}

1. **Жорстко прописані шляхи**
   - ❌ `/Users/john/projects/myapp`
   - ✅ Використовуйте відносні шляхи або `${XEC_PROJECT_ROOT}`

2. **Відсутність перевірок готовності (health checks)**
   - ❌ Припущення, що сервіси готові миттєво
   - ✅ Завжди очікуйте переходу сервісів у здоровий стан

3. **Незакомічені файли середовища**
   - ❌ Забування оновити `.env.example`
   - ✅ Використовуйте git-хуки для перевірки оновлень

4. **Конфлікти ресурсів**
   - ❌ Фіксовані порти без перевірки доступності
   - ✅ Використовуйте динамічні порти або перевіряйте їх перед прив'язкою

## Усунення несправностей {#troubleshooting}

### Проблема: Порт уже використовується {#issue-port-already-in-use}
```bash
# Find process using port
lsof -i :3000

# Kill process or use different port
xec config set ports.app 3001
```

### Проблема: Права доступу в контейнері {#issue-container-permissions}
```yaml
# Fix volume permissions
services:
  app:
    user: "${UID}:${GID}"
    volumes:
      - .:/app:delegated
```

### Проблема: Повільна синхронізація файлів {#issue-slow-file-syncing}
```yaml
# Optimize Docker volume performance
volumes:
  - .:/app:cached  # For read-heavy workloads
  - ./src:/app/src:delegated  # For write-heavy workloads
```

### Проблема: Змінні середовища не завантажуються {#issue-environment-variables-not-loading}
```javascript
// Check environment loading
await $`xec run env:check`;

// Debug specific variable
console.log(process.env.MY_VAR);
```

## Пов'язані настанови {#related-guides}

- [Налагодження](./debugging.md) — налагодження скриптів Xec
- [Оркестрація контейнерів](../infrastructure/container-orchestration.md) — розширені робочі процеси Docker
