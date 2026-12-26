---
sidebar_position: 5
sidebar_label: "Hệ sinh thái"
title: "Hệ sinh thái Xec"
description: "Tổng quan về hệ sinh thái Xec — các gói, kiến trúc và tích hợp"
slug: "/vi/docs/introduction/ecosystem"
locale: "vi"
canonicalId: "introduction/ecosystem"
canonicalSha256: "cea0581970973e74"
---

# Hệ sinh thái Xec {#the-xec-ecosystem}

Xec tách biệt việc thực thi lệnh, kết nối SSH, các thao tác vận hành, nạp script,
giao diện dòng lệnh TUI và hạ tầng kiểm thử thành các gói (package) với bên sở
hữu rõ ràng. CLI kết hợp các khả năng đó để phục vụ tự động hóa dự án. Các ví
dụ này sử dụng Xec 0.13.10. Gói SSH được phát hành lần đầu trong bản 0.13.0.

## Kiến trúc {#architecture}

Các gói tạo thành từng tầng: một CLI mỏng nằm trên thư viện thao tác vận hành,
vốn được xây dựng trên execution engine và các gói nền tảng khác. Mũi tên hướng
từ mỗi gói tới thành phần mà nó phụ thuộc; `@xec-sh/testing` đứng độc lập — nó
chỉ được dùng bởi các bộ kiểm thử.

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

## Các gói {#packages}

Hãy cấu hình [registry dự án cho pnpm 12](./installation.md#project-installation)
trước khi sử dụng các ví dụ này. Cùng một URL phục vụ cả Xec và các dependency công khai.

### @xec-sh/core {#xec-shcore}
Engine thực thi shell. Dùng gói này để chạy lệnh cục bộ, qua SSH, trong container Docker hoặc trên pod Kubernetes.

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

SSH client tự chủ: tin cậy host, mật mã học, cấp phát kết nối (connection lease),
kênh (channel), SFTP và chuyển tiếp cổng. Core ủy quyền các cơ chế này cho gói
này. Các ứng dụng như terminal và trình quản lý tệp có thể sử dụng nó độc lập với
việc thực thi lệnh. Xem [hướng dẫn thư viện SSH](../ssh/overview.md) và
[so sánh với ssh2](../ssh/comparison.md) để biết API SSH.

### @xec-sh/linux-fs {#xec-shlinux-fs}

```bash
pnpm add --save-exact @xec-sh/linux-fs@0.13.10
```

Gói tùy chọn này phát hành một tệp thông thường đã đồng bộ hóa trên Linux x64 và
arm64. `renameNoReplace` nhận một handle thư mục đang mở và hai tên trong thư
mục đó. Đích đến đã tồn tại sẽ trả về `EEXIST`. Lỗi đồng bộ thư mục báo rằng
việc phát hành đã diễn ra. Bên gọi có thể dùng sự phân biệt đó để đối soát lại
bản ghi sau khi bị gián đoạn.

`describeLinuxTree` ghi nhận một cây mã nguồn tin cậy trước khi bàn giao.
`linuxTreeVerifierPath` định vị trình xác minh tĩnh độc lập cho x64 hoặc arm64.
Quản trị viên phía nhận có thể xác minh toàn bộ cây Linux đã chuẩn bị trước khi
chạy trình cài đặt. Trình xác minh kiểm tra quyền sở hữu, phân quyền, nội dung
và các liên kết tượng trưng nội bộ. Hãy giữ trình xác minh bên ngoài gói truyền
tải và xác thực nó riêng biệt.

### @xec-sh/ops {#xec-shops}
Thư viện thao tác DevOps. Dùng độc lập trong mọi dự án — không cần CLI.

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
Các thành phần TUI để xây dựng giao diện CLI — lời nhắc nhập liệu, vòng xoay chờ (spinner), bảng biểu, màu sắc.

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
Nạp script, phân giải module, REPL, chuyển đổi mã TypeScript.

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
Các trình trợ giúp Vitest cho môi trường kiểm thử Docker/SSH/Kubernetes. Vitest
5.1 là peer dependency bắt buộc; hãy chạy đoạn mã sau trong một tệp `*.test.ts`
bằng lệnh `pnpm exec vitest run`.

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
Công cụ dòng lệnh xec — một lớp bọc mỏng trên `@xec-sh/ops`.

```bash
pnpm add --save-dev --save-exact @xec-sh/cli@0.13.10
pnpm exec xec run deploy.ts
pnpm exec xec on server-1 "docker-compose up -d"
pnpm exec xec in my-container "npm test"
```

## Khi nào nên dùng gói nào {#when-to-use-which-package}

| Trường hợp sử dụng | Gói |
|----------|---------|
| Kênh SSH, truyền tệp và quyền sở hữu kết nối | `@xec-sh/ssh` |
| Viết script shell bằng TypeScript | `@xec-sh/core` |
| Thư viện tự động hóa DevOps | `@xec-sh/ops` |
| Xây dựng công cụ CLI | `@xec-sh/kit` |
| Nạp script/module | `@xec-sh/loader` |
| Hạ tầng kiểm thử | `@xec-sh/testing` |
| CLI sẵn sàng sử dụng | `@xec-sh/cli` |

## Nguyên tắc thiết kế cốt lõi {#key-design-principles}

1. **Ưu tiên thư viện (Library-first)** — Mọi chức năng đều nằm trong các thư viện (`core`, `ops`), CLI chỉ là một lớp bọc mỏng
2. **Không phụ thuộc nhà cung cấp (Zero vendor lock-in)** — Dùng độc lập bất kỳ gói nào
3. **An toàn kiểu (Type-safe)** — TypeScript đầy đủ ở chế độ strict, không có `any` trong API công khai
4. **Đa runtime (Cross-runtime)** — Hoạt động trên Node.js, Bun, Deno
5. **Có thể kết hợp (Composable)** — Phối hợp các gói tùy theo nhu cầu
6. **Sẵn sàng cho production (Production-ready)** — Connection pooling, chính sách thử lại, kiểm tra tình trạng dịch vụ, quản lý secret
