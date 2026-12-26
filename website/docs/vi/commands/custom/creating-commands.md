---
title: "Tạo lệnh tùy chỉnh"
description: "Thêm các lệnh dành riêng cho dự án trong thư mục .xec/commands"
slug: "/vi/docs/commands/custom/creating-commands"
locale: "vi"
canonicalId: "commands/custom/creating-commands"
canonicalSha256: "714b83351ff4258b"
---

# Tạo lệnh tùy chỉnh {#creating-custom-commands}

Sử dụng lệnh dự án khi một thao tác cần có các đối số, bước xác thực và phần trợ giúp riêng. Đặt tệp lệnh vào `.xec/commands/` và gọi bằng `xec <name>`. Dùng tác vụ (task) cho một chuỗi bước đã cấu hình sẵn, hoặc dùng script TypeScript cho một chương trình tái sử dụng; lệnh tùy chỉnh không cần thêm một trình chạy CLI thứ hai.

## Cấu trúc lệnh {#command-structure}

Tệp lệnh export một hàm nhận đối tượng chương trình [Commander](https://github.com/tj/commander.js) của CLI và tự đăng ký vào đó:

```typescript
// .xec/commands/greet.ts
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('greet [name]')
    .description('Print a greeting')
    .allowUnknownOption(false)
    .allowExcessArguments(false)
    .option('-u, --uppercase', 'Shout it')
    .action(async (name = 'World', options: { uppercase?: boolean }) => {
      const greeting = `Hello, ${name}!`;
      log.success(options.uppercase ? greeting.toUpperCase() : greeting);
    });
}
```

```bash
xec greet Alice --uppercase
# HELLO, ALICE!
```

Hàm được export có thể đặt tên là `command`, `setup`, hoặc là default export — bộ nạp (loader) chấp nhận cả ba cách. Tên đã đăng ký phải khớp với tên tệp được phát hiện (hoặc tên lồng nhau tương ứng). TypeScript được biên dịch chuyển đổi theo nhu cầu; việc import một lệnh chỉ nên đăng ký lược đồ (schema) của nó. Hãy đặt các tác vụ có tác dụng phụ (effects) vào bên trong action của lệnh để việc hiển thị trợ giúp và phát hiện lệnh luôn an toàn. Cài đặt `commander` làm dependency phát triển để có kiểu `Command` dùng trong các ví dụ này.

Bộ nạp ở phiên bản 0.13.0 giữ nguyên thư mục gốc cho các câu lệnh import TypeScript lồng nhau, bao gồm cả các câu lệnh import được thực hiện sau đó bên trong một action. Tính năng này yêu cầu module hook đồng bộ của Node (Node 22.15 trở lên có API đó; riêng CLI yêu cầu Node 22.18). Ngược lại, bản npm 0.12.0 di chuyển tệp entry đã chuyển đổi sang `.xec/.tmp/`, khiến các lệnh import tương đối và `import.meta.url` có thể trỏ sai vị trí. Bản sửa lỗi này đã có trong 0.13.0.

## Lệnh có thể sử dụng những gì {#what-a-command-can-use}

### Biến toàn cục của script — không cần import {#script-globals--no-imports}

Mọi biến toàn cục sẵn có cho script `xec run` đều khả dụng bên trong một lệnh:
`$`, `kit`, `log`, `prism`, `glob`, `fs`, `retry`, `sleep`, `within`, `yaml`
và các biến khác. Xem [Ngữ cảnh thực thi](../../scripting/basics/execution-context.md)
để biết danh sách đầy đủ.

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program.command('source-count')
    .description('Count project TypeScript source files')
    .allowExcessArguments(false)
    .action(async () => {
      const files = await glob(['src/**/*.ts']);
      log.info(`${files.length} TypeScript files`);
    });
}
```

### Import có kiểu dữ liệu — ngay cả trong dự án trống {#typed-imports--even-in-a-bare-project}

Để hỗ trợ IntelliSense và khai báo dependency rõ ràng, hãy import tĩnh các gói.
Trên Node CLI được hỗ trợ, `@xec-sh/core`, `@xec-sh/ops`, `@xec-sh/kit` và
`@xec-sh/loader` là các dependency đi kèm sẵn và được cung cấp cho lệnh của bạn
khi dự án chưa cài đặt chúng. Một dự án *đã* tự cài đặt một trong các gói này —
để ghim phiên bản — sẽ giữ bản sao riêng của nó: cơ chế phân giải thông thường luôn được ưu tiên. Hãy cài đặt các gói trong dự án khi bạn cần kiểu dữ liệu cho trình soạn thảo hoặc cần ghim phiên bản runtime. Các gói import từ bên thứ ba khác phải được dự án khai báo và cài đặt.

```typescript
import type { Command } from 'commander';
import { $ } from '@xec-sh/core';
import type { ExecutionResult } from '@xec-sh/core';

export function command(program: Command) {
  program
    .command('status')
    .description('Show git status, typed')
    .action(async () => {
      const result: ExecutionResult = await $`git status --short`;
      log.info(`${result.lines().length} changed files`);
    });
}
```

### Target {#targets}

Engine thực thi chịu trách nhiệm quản lý việc chạy lệnh từ xa và chính sách truyền tải của nó. Hãy xem trước (preview) trước khi tạo engine hoặc chạy bất kỳ lệnh nào; chỉ riêng một cờ lệnh không làm cho một action an toàn để xem trước. Ví dụ chỉ đọc này yêu cầu dấu vân tay khóa máy chủ (host-key fingerprint) được xác minh độc lập và một SSH agent:

```typescript
import type { Command } from 'commander';
import { $ } from '@xec-sh/core';

export function command(program: Command) {
  program.command('check-host <host>')
    .description('Read uptime from a verified SSH host')
    .requiredOption('--host-key <fingerprint>', 'Verified SHA256 host fingerprint')
    .option('--username <name>', 'Remote account', 'deploy')
    .option('--dry-run', 'Print the target without connecting')
    .allowExcessArguments(false)
    .action(async (host: string, options: { hostKey: string; username: string; dryRun?: boolean }) => {
      if (options.dryRun) {
        log.info(`Would read uptime from ${options.username}@${host}`);
        return;
      }
      const remote = $.ssh({ host, username: options.username,
        expectedHostFingerprint: options.hostKey, agent: process.env.SSH_AUTH_SOCK });
      const result = await remote`uptime`.timeout(10_000);
      log.info(result.stdout.trim());
    });
}
```

Một quy trình triển khai còn cần thêm hợp đồng về artifact, quyền sở hữu và khả năng khôi phục của ứng dụng. Việc tải một thư mục lên và khởi động lại tiến trình không phải là một quá trình triển khai có tính giao dịch. Hãy tái sử dụng API triển khai chuyên trách thay vì nhúng một giao thức phát hành riêng vào trong action của CLI.

### Cấu hình dự án {#project-configuration}

Cấu hình mà phần còn lại của CLI sử dụng chỉ cách một lệnh import:

```typescript
import type { Command } from 'commander';
import { ConfigurationManager } from '@xec-sh/ops';

export function command(program: Command) {
  program
    .command('hosts')
    .description('List configured SSH targets')
    .action(async () => {
      const config = await new ConfigurationManager().load();
      const hosts = config.targets?.hosts ?? {};
      for (const name of Object.keys(hosts)) {
        log.info(name);
      }
    });
}
```

## Cơ chế phát hiện lệnh {#discovery}

Xec tìm kiếm các tệp lệnh tại:

1. `.xec/commands/` và `.xec/cli/` trong thư mục hiện tại
2. `.xec/commands/` trong các thư mục cha, tối đa ba cấp
3. Các thư mục trong `XEC_COMMANDS_PATH`, phân tách bằng dấu phân cách đường dẫn của nền tảng
   (`:` trên Unix, `;` trên Windows trong mã nguồn hiện tại; bản npm 0.12.0 tách bằng `:`)

Các tệp có phần mở rộng `.js`, `.mjs`, `.ts`, `.tsx` sẽ được đăng ký; các tệp `.test.*`,
`.spec.*` và tệp bắt đầu bằng dấu chấm (dot-file) sẽ bị bỏ qua. Một lệnh động có cùng tên với lệnh tích hợp sẵn sẽ thay thế lệnh đó.

### Lệnh lồng nhau {#nested-commands}

Các thư mục con trở thành tên phân tách bằng dấu hai chấm:

:::filetree{title=".xec/commands/"}
- `db/`
  - `migrate.ts` — xec db:migrate
  - `backup.ts` — xec db:backup
- `cache/`
  - `clear.ts` — xec cache:clear
:::
## Mô tả và bí danh không cần thực thi {#descriptions-and-aliases-without-execution}

`xec --help` phải in ra một dòng cho mỗi lệnh mà không cần thực thi mọi tệp lệnh
— việc nạp tất cả chúng sẽ chạy bước chuyển đổi TypeScript và bất kỳ thứ gì mỗi tệp
import vào, chỉ để in ra một câu mô tả. Vì vậy cơ chế phát hiện sẽ *đọc* tệp và lấy:

1. Đối số chuỗi chữ (literal) đầu tiên của `.description('...')`, hoặc thuộc tính
   `description: '...'` dạng chuỗi chữ
2. Nếu không có, dòng đầu tiên của khối chú thích `/** ... */` mở đầu tệp
3. Nếu không có, một dòng chú thích `// Description: ...`

Bí danh (alias) hoạt động theo cách tương tự: các chuỗi `.alias('...')` và `.aliases([...])`
dạng chữ được ghi nhận trước khi tệp được nạp, vì vậy `xec dep` sẽ tìm thấy lệnh
`deploy` của bạn. Mô tả hoặc bí danh được *tính toán* tại thời điểm chạy sẽ không hiển thị
cho đến khi lệnh thực sự được gọi — hãy giữ chúng ở dạng chuỗi chữ.

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('deploy')
    .alias('dep')                       // found without executing the file
    .description('Deploy the app')      // ditto
    .action(async () => { /* ... */ });
}
```

Lệnh thực sự được gọi luôn được nạp đầy đủ, nên các tùy chọn và `--help` của chính nó hoạt động như thực tế.

## Lỗi và mã thoát {#errors-and-exit-codes}

Việc ném lỗi (throw) từ một action sẽ được báo cáo và thoát với mã khác 0 — trong CI đó là kết quả có thể quan sát được. Một lệnh bị lỗi có thể đã tạo ra thay đổi trước đó; hãy giữ lại nguyên nhân lỗi và kiểm tra đích đến trước khi thử lại:

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('migrate')
    .description('Run database migrations')
    .action(async () => {
      // The normal execution error retains status, bounded output and cause.
      // Do not retry a migration until its effects have been inspected.
      await $`./bin/migrate`;
    });
}
```

## Kiểm thử lệnh {#testing-commands}

Tệp lệnh là một module; hãy kiểm thử nó như một module:

Import hàm `command` được export từ tệp lệnh thực tế của bạn trong bộ kiểm thử Vitest, sau đó đăng ký nó vào một đối tượng `Command` mới của Commander. Khẳng định (assert) tên đã đăng ký, các tùy chọn và mô tả, rồi gọi CLI thật để kiểm tra hành vi thực thi có thể quan sát được. Tài liệu [hướng dẫn kiểm thử lệnh](./command-testing.md#output-capture) có một bài kiểm thử hoàn chỉnh chạy trên CLI đã cài đặt.

Ở mức đầu cuối (end-to-end), bản thân CLI chính là bộ khung kiểm thử:

```bash
xec greet Alice --uppercase
xec --help | grep greet
```

## Khắc phục sự cố {#troubleshooting}

```bash
# See discovery: which directories were scanned, what was found, load errors
XEC_DEBUG=1 xec --help

# A command that fails to load reports its real error here too —
# a syntax error is a syntax error, not "command not found"
XEC_DEBUG=1 xec your-command
```

Trong bộ nạp 0.13.0, không có mã nguồn TypeScript nào bị ghi lại sang vị trí khác.
`import.meta.url` giữ nguyên URL tệp gốc kèm theo một query đồ thị nội bộ; dùng
`fileURLToPath(import.meta.url)` để lấy đường dẫn của nó hoặc `new URL('./asset', import.meta.url)`
cho dữ liệu tương đối. Mỗi lần nạp có trạng thái ESM cục bộ độc lập; các gói bare package và
CommonJS giữ nguyên bộ nhớ đệm thông thường của Node. CLI giữ đồ thị này trong suốt quá trình chạy action và dọn dẹp, sau đó hủy đăng ký các hook của nó. Đây là mã cục bộ đáng tin cậy, không phải môi trường sandbox.

Chủ sở hữu thư viện có thể sử dụng `ModuleGraph` từ `@xec-sh/loader` trong phiên bản 0.13.0.
Hãy giữ nó tồn tại qua các callback trì hoãn (deferred callbacks) và giải phóng (dispose) sau khi chúng hoàn tất.
Việc giải phóng không hoàn tác các tác dụng phụ hay xóa khỏi registry ESM của Node; hãy dùng tiến trình mới cho các chu kỳ watch/reload không giới hạn. Bản npm 0.12.0 vẫn ghi tệp entry tạm thời và giữ lại nó khi bật `XEC_DEBUG`.

## Chia sẻ lệnh {#sharing-commands}

- `XEC_COMMANDS_PATH=/path/to/shared/commands` bổ sung một thư mục vào quá trình phát hiện lệnh
- Thư mục `.xec/commands/` ở thư mục cha phục vụ mọi dự án nằm bên dưới nó —
  thư mục gốc của monorepo là nơi tự nhiên cho các lệnh dùng chung
