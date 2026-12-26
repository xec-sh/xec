---
sidebar_position: 5
sidebar_label: "Экосистема"
title: "Экосистема Xec"
description: "Обзор экосистемы Xec — пакеты, архитектура и интеграции"
slug: "/ru/docs/introduction/ecosystem"
locale: "ru"
canonicalId: "introduction/ecosystem"
canonicalSha256: "cea0581970973e74"
---

# Экосистема Xec {#the-xec-ecosystem}

Xec разделяет выполнение команд, SSH-подключения, операции, загрузку скриптов,
терминальный интерфейс и тестовую инфраструктуру на пакеты с явными
владельцами. CLI объединяет эти возможности для автоматизации проектов. В
приведённых примерах используется Xec 0.13.10. Пакет SSH впервые вышел в
версии 0.13.0.

## Архитектура {#architecture}

Пакеты образуют слои: тонкий CLI поверх библиотеки операций, которая строится на
движке выполнения и других базовых пакетах. Стрелки указывают от каждого пакета
к тем, от которых он зависит; `@xec-sh/testing` стоит особняком — он используется
только в наборах тестов.

```mermaid
flowchart TD
    subgraph FOUNDATION["Foundation packages"]
        CORE["@xec-sh/core<br/>Shell execution engine"]
        LOADER["@xec-sh/loader<br/>Script loading, modules"]
        KIT["@xec-sh/kit<br/>TUI/CLI components"]
        TESTING["@xec-sh/testing<br/>Test utilities"]
    end
    CLI["@xec-sh/cli<br/>Thin CLI wrapper"] --> OPS["@xec-sh/ops<br/>DevOps operations library"]
    CORE --> SSH["@xec-sh/ssh<br/>Connections and channels"]
    OPS --> CORE
    OPS --> LOADER
    OPS --> KIT
    LOADER --> KIT
```

## Пакеты {#packages}

Перед использованием этих примеров настройте
[реестр проекта для pnpm 12](./installation.md#project-installation). Один и тот
же URL обслуживает и Xec, и публичные зависимости.

### @xec-sh/core {#xec-shcore}
Движок выполнения команд оболочки. Используйте его для запуска команд локально,
по SSH, в контейнерах Docker или в подах Kubernetes.

```bash
pnpm add --save-exact @xec-sh/core@0.13.10
```

```typescript
import { $, configure } from '@xec-sh/core';

// Local execution
const result = await $`echo "Hello, world!"`;

// SSH
const $ssh = $.ssh({ host: 'server.example.com', username: 'deploy' });
await $ssh`docker-compose up -d`;

// Docker
const $docker = $.docker({ container: 'my-app' });
await $docker`npm run build`;

// Kubernetes
const $k8s = $.k8s({ pod: 'api-server', namespace: 'production' });
await $k8s`cat /var/log/app.log`;

// Utilities
import { echo, sleep, glob, kill, parseDuration } from '@xec-sh/core';
await sleep('5s');
echo`Build complete!`;
const files = await glob('src/**/*.ts');
```

### @xec-sh/ssh {#xec-shssh}

```bash
pnpm add --save-exact @xec-sh/ssh@0.13.10
```

Собственный SSH-клиент: доверие к хостам, криптография, аренда подключений,
каналы, SFTP и проброс портов. Core делегирует эти механики ему. Приложения,
такие как терминалы и файловые менеджеры, могут использовать его независимо от
выполнения команд. Подробнее об SSH API см. в
[руководстве по библиотеке SSH](../ssh/overview.md) и
[сравнении с ssh2](../ssh/comparison.md).

### @xec-sh/linux-fs {#xec-shlinux-fs}

```bash
pnpm add --save-exact @xec-sh/linux-fs@0.13.10
```

Этот необязательный пакет публикует синхронизированный обычный файл на Linux x64
и arm64. Функция `renameNoReplace` принимает открытый дескриптор каталога и
два имени в этом каталоге. Если целевой файл уже существует, возвращается
`EEXIST`. Ошибка синхронизации каталога сообщает, что публикация уже произошла.
Вызывающий код может использовать это различие для сверки записи после
прерывания.

Функция `describeLinuxTree` фиксирует доверенное исходное дерево перед
доставкой. `linuxTreeVerifierPath` находит независимый статический верификатор
для x64 или arm64. Принимающий администратор может проверить всё подготовленное
дерево Linux перед запуском установщика. Верификатор проверяет владение, права
доступа, содержимое и внутренние символические ссылки. Храните верификатор вне
передаваемого дерева и аутентифицируйте его отдельно.

### @xec-sh/ops {#xec-shops}
Библиотека DevOps-операций. Используйте её автономно в любом проекте — CLI не
требуется.

```bash
pnpm add --save-exact @xec-sh/ops@0.13.10
```

```typescript
import { Deployer, HealthChecker, Pipeline, Workflow, Discovery } from '@xec-sh/ops';

// Deploy with health checks
const deployer = Deployer.create({
  name: 'api',
  targets: ['web-1', 'web-2'],
  strategy: 'rolling',
  hooks: {
    deploy: async (ctx) => { await ctx.exec`docker pull myapp:${ctx.version}`; },
    verify: async (ctx) => ctx.healthCheck(),
  },
});
await deployer.deploy('v1.2.3');

// CI/CD Pipeline
const result = await Pipeline.create('ci')
  .step('test', { run: 'pnpm test', matrix: { node: ['22', '24'] } })
  .step('build', { run: 'pnpm build', dependsOn: ['test'] })
  .step('deploy', { run: 'pnpm deploy', dependsOn: ['build'], condition: ctx => ctx.branch === 'main' })
  .run({ branch: 'main' });

// Health checks
const report = await HealthChecker.create()
  .http('https://api.example.com/health')
  .tcp('db.example.com', 5432)
  .command('docker ps', { contains: 'my-service' })
  .run();

// Infrastructure discovery
const targets = await Discovery.create()
  .docker({ label: 'env=prod' })
  .kubernetes({ namespace: 'production' })
  .scan();

// Configuration management
import { ConfigurationManager } from '@xec-sh/ops';
const config = new ConfigurationManager({
  projectRoot: '/my/project',
  configDirName: '.myapp',       // Custom config dir
  envPrefix: 'MYAPP_',           // Custom env prefix
});
```

### @xec-sh/kit {#xec-shkit}
TUI-компоненты для создания интерфейсов CLI — запросы ввода (prompts), спиннеры,
таблицы, цвета.

```bash
pnpm add --save-exact @xec-sh/kit@0.13.10
```

```typescript
import { text, select, confirm, spinner, prism, table, date } from '@xec-sh/kit';

const name = await text({ message: 'Project name?' });
const framework = await select({
  message: 'Framework?',
  options: [
    { value: 'next', label: 'Next.js' },
    { value: 'nuxt', label: 'Nuxt' },
  ],
});
const s = spinner();
s.start('Installing...');
// ...
s.stop('Done!');
```

### @xec-sh/loader {#xec-shloader}
Загрузка скриптов, разрешение модулей, REPL, трансформация TypeScript.

```bash
pnpm add --save-exact @xec-sh/loader@0.13.10
```

```typescript
import { ScriptExecutor, ModuleLoader, startREPL, FileWatcher, PluginManager } from '@xec-sh/loader';

// Execute TypeScript scripts
const executor = new ScriptExecutor();
await executor.executeScript('./deploy.ts');

// Watch mode
const watcher = new FileWatcher('./src', { extensions: ['.ts'] });
watcher.on('change', (event) => console.log(`Changed: ${event.relativePath}`));
watcher.start();

// Plugin system
const plugins = new PluginManager();
plugins.register({
  name: 'alias',
  resolveSpecifier: (spec) => spec.startsWith('@/') ? spec.replace('@/', './src/') : undefined,
});
```

### @xec-sh/testing {#xec-shtesting}
Вспомогательные инструменты Vitest для тестовых окружений Docker/SSH/Kubernetes.
Vitest 5.1 является обязательной peer-зависимостью; запускайте следующий код в
файле `*.test.ts` командой `pnpm exec vitest run`.

```bash
pnpm add --save-exact -D @xec-sh/testing@0.13.10 vitest@^5.1.0
```

```typescript
import { it } from 'vitest';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH Tests', () => {
  it('should execute on remote', async () => {
    const config = getSSHConfig('ubuntu-apt');
    // ...
  });
});
```

### @xec-sh/cli {#xec-shcli}
Инструмент командной строки xec — тонкая обёртка над `@xec-sh/ops`.

```bash
pnpm add --save-dev --save-exact @xec-sh/cli@0.13.10
pnpm exec xec run deploy.ts
pnpm exec xec on server-1 "docker-compose up -d"
pnpm exec xec in my-container "npm test"
```

## Когда какой пакет использовать {#when-to-use-which-package}

| Сценарий использования | Пакет |
|----------|---------|
| Каналы SSH, передача файлов и владение подключением | `@xec-sh/ssh` |
| Написание shell-скриптов на TypeScript | `@xec-sh/core` |
| Библиотека автоматизации DevOps | `@xec-sh/ops` |
| Создание инструментов CLI | `@xec-sh/kit` |
| Загрузка скриптов и модулей | `@xec-sh/loader` |
| Тестовая инфраструктура | `@xec-sh/testing` |
| Готовый к использованию CLI | `@xec-sh/cli` |

## Ключевые принципы проектирования {#key-design-principles}

1. **Библиотека в первую очередь** — вся функциональность находится в библиотеках (`core`, `ops`), а CLI — это лишь тонкая обёртка
2. **Отсутствие привязки к поставщику** — используйте любой пакет независимо
3. **Типобезопасность** — строгий режим TypeScript, без `any` в публичных API
4. **Поддержка разных сред выполнения** — работает на Node.js, Bun и Deno
5. **Композируемость** — комбинируйте пакеты по мере необходимости
6. **Готовность к продакшену** — пулинг подключений, политики повторных попыток, проверки состояния и управление секретами
