---
sidebar_position: 5
sidebar_label: "Екосистема"
title: "Екосистема Xec"
description: "Огляд екосистеми Xec — пакети, архітектура та інтеграції"
slug: "/uk/docs/introduction/ecosystem"
locale: "uk"
canonicalId: "introduction/ecosystem"
canonicalSha256: "cea0581970973e74"
---

# Екосистема Xec {#the-xec-ecosystem}

Xec розділяє виконання команд, SSH-підключення, операції, завантаження скриптів, термінальний інтерфейс і тестову інфраструктуру на пакети з явними власниками. CLI компонує ці можливості для автоматизації проєкту. Ці приклади використовують Xec 0.13.10. Пакет SSH уперше вийшов у версії 0.13.0.

## Архітектура {#architecture}

Пакети утворюють шари: тонкий CLI поверх бібліотеки операцій, яка спирається на рушій виконання та інші базові пакети. Стрілки ведуть від кожного пакета до його залежностей; `@xec-sh/testing` стоїть окремо — він використовується лише в наборах тестів.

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

## Пакети {#packages}

Налаштуйте [реєстр проєкту для pnpm 12](./installation.md#project-installation), перш ніж використовувати ці приклади. Та сама URL-адреса обслуговує як Xec, так і публічні залежності.

### @xec-sh/core {#xec-shcore}
Рушій виконання команд оболонки. Використовуйте його для запуску команд локально, через SSH, у Docker-контейнерах або в подах Kubernetes.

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

Власний SSH-клієнт: довіра до хостів, криптографія, оренда з'єднань (leases), канали, SFTP і переадресація. Core делегує цю механіку саме йому. Такі застосунки, як термінали та файлові менеджери, можуть використовувати його незалежно від виконання команд. Про API SSH дивіться у [посібнику з бібліотеки SSH](../ssh/overview.md) та у [порівнянні з ssh2](../ssh/comparison.md).

### @xec-sh/linux-fs {#xec-shlinux-fs}

```bash
pnpm add --save-exact @xec-sh/linux-fs@0.13.10
```

Цей необов'язковий пакет публікує синхронізований звичайний файл у Linux x64 та arm64. Функція `renameNoReplace` приймає відкритий дескриптор каталогу та два імені в цьому каталозі. Наявний файл призначення повертає `EEXIST`. Невдала синхронізація каталогу повідомляє, що публікація вже відбулася. Клієнти можуть використовувати це розрізнення для узгодження запису після переривання.

`describeLinuxTree` фіксує довірене вихідне дерево файлів перед доставленням. `linuxTreeVerifierPath` визначає розташування незалежного статичного верифікатора для x64 або arm64. Адміністратор на боці отримувача може перевірити повністю підготовлене дерево Linux перед запуском інсталятора. Верифікатор перевіряє власника, права доступу, вміст і внутрішні символічні посилання. Зберігайте верифікатор поза межами передачі та автентифікуйте його окремо.

### @xec-sh/ops {#xec-shops}
Бібліотека DevOps-операцій. Використовуйте її автономно в будь-якому проєкті — CLI не обов'язковий.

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
TUI-компоненти для створення інтерфейсів командного рядка — підказки, індикатори виконання, таблиці, кольори.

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
Завантаження скриптів, розв'язання модулів, REPL і трансформація TypeScript.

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
Допоміжні утиліти Vitest для тестових середовищ Docker/SSH/Kubernetes. Обов'язковою peer-залежністю є Vitest 5.1; запускайте наведений код у файлі `*.test.ts` за допомогою `pnpm exec vitest run`.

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
Інструмент командного рядка xec — тонка обгортка над `@xec-sh/ops`.

```bash
pnpm add --save-dev --save-exact @xec-sh/cli@0.13.10
pnpm exec xec run deploy.ts
pnpm exec xec on server-1 "docker-compose up -d"
pnpm exec xec in my-container "npm test"
```

## Коли який пакет використовувати {#when-to-use-which-package}

| Сценарій використання | Пакет |
|----------|---------|
| Канали SSH, передача файлів і володіння з'єднанням | `@xec-sh/ssh` |
| Написання shell-скриптів на TypeScript | `@xec-sh/core` |
| Бібліотека для DevOps-автоматизації | `@xec-sh/ops` |
| Створення CLI-інструментів | `@xec-sh/kit` |
| Завантаження скриптів і модулів | `@xec-sh/loader` |
| Тестова інфраструктура | `@xec-sh/testing` |
| Готовий до використання CLI | `@xec-sh/cli` |

## Ключові принципи проєктування {#key-design-principles}

1. **Передусім бібліотека** — уся функціональність міститься в бібліотеках (`core`, `ops`), а CLI є лише тонкою обгорткою.
2. **Жодної прив'язки до постачальника** — будь-який пакет можна використовувати незалежно.
3. **Типобезпека** — повноцінний TypeScript у суворому режимі, без `any` у публічних API.
4. **Кросплатформність середовищ виконання** — працює в Node.js, Bun і Deno.
5. **Композиційність** — поєднуйте пакети залежно від потреб.
6. **Готовність до продакшену** — пул з'єднань, політики повторних спроб, перевірки стану та керування секретами.
