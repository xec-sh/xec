---
title: "Cấu trúc lệnh"
description: "Cách các lệnh CLI tích hợp sẵn được cấu trúc và điều phối"
slug: "/vi/docs/commands/custom/command-structure"
locale: "vi"
canonicalId: "commands/custom/command-structure"
canonicalSha256: "3f78e4d86da98778"
source_files:
  - apps/xec/src/main.ts
  - apps/xec/src/utils/command-base.ts
  - apps/xec/src/utils/command-manifest.ts
  - apps/xec/src/utils/cli-command-manager.ts
---

# Cấu trúc lệnh {#command-structure}

Cách các lệnh tích hợp sẵn của CLI được tổ chức và cách một lần gọi lệnh
được định tuyến tới chúng. Đây là tài liệu nội bộ — bạn không cần những thông tin này để
viết lệnh của riêng mình; để viết lệnh tùy chỉnh, hãy xem
[Tạo lệnh](./creating-commands.md).

## Cấu trúc mã nguồn {#source-layout}

- `apps/xec/src/main.ts` — thiết lập chương trình và định tuyến lời gọi lệnh
- `apps/xec/src/utils/command-manifest.ts` — tên, mô tả và bí danh (alias)
  của các lệnh tích hợp sẵn
- `apps/xec/src/utils/command-base.ts` — `BaseCommand`, `SubcommandBase`,
  xử lý tùy chọn (option)
- `apps/xec/src/commands/*.ts` — mỗi tệp là một module cho một lệnh tích hợp sẵn
- `apps/xec/src/utils/cli-command-manager.ts` — khám phá và nạp
  các lệnh động từ `.xec/commands/`

## Bản kê khai lệnh (Command Manifest) {#the-command-manifest}

`xec --help` chỉ cần tên và một dòng mô tả cho mỗi lệnh — không cần phần
triển khai chi tiết. Bản kê khai (manifest) lưu giữ siêu dữ liệu (metadata) mà trợ giúp cần mà không phải nạp sẵn toàn bộ phần
triển khai cùng các phụ thuộc của chúng. Module của một lệnh
chỉ được import khi lệnh đó thực sự được gọi:

```typescript
// apps/xec/src/utils/command-manifest.ts
export interface CommandManifestEntry {
  name: string;         // as typed
  description: string;  // as shown in `xec --help`
  aliases: string[];    // alternative names
  module: string;       // module under ./commands/ that registers it
}

export const COMMAND_MANIFEST: readonly CommandManifestEntry[] = [
  { name: 'config', description: 'Manage Xec configuration', aliases: ['conf', 'cfg'], module: 'config' },
  { name: 'copy',   description: 'Copy files between targets', aliases: ['cp'], module: 'copy' },
  // Other built-in commands are declared by the same manifest.
];
```

Sự sai lệch giữa bản kê khai và các module thực tế được phát hiện bởi
`apps/xec/test/command-manifest.test.ts`, tệp kiểm thử này sẽ nạp mọi module và báo lỗi
nếu hai bên không khớp nhau.

Khi khởi động, `registerBuiltInCommands()` (trong `main.ts`) chỉ import một
module mà từ khóa lệnh đã phân giải trỏ tới (`findCommand()` phân giải
tên và bí danh — ví dụ `xec cfg` sẽ nạp module `config`). Mọi lệnh khác
đều được đăng ký dưới dạng stub chỉ gồm tên, mô tả
và bí danh từ bản kê khai. Bộ phân tích cú pháp gốc (root parser) phân biệt giá trị của tùy chọn với từ khóa lệnh:
`xec --cwd /x config get` chọn `config`, chứ không phải `/x`. Nếu một stub đã mô tả được
gọi, action của nó sẽ đăng ký schema gốc thực tế và phân tích lời gọi lệnh.

Các lệnh động (dynamic command) cũng được xử lý tương tự: tên, mô tả và
các chuỗi `.alias()` dạng literal được đọc trực tiếp từ mã nguồn mà không cần
import tệp, và module chỉ được import khi thực thi lệnh. Đó là lý do
mô tả và bí danh của một lệnh động có thể xuất hiện trong `--help` mà
tệp đó không bao giờ bị thực thi trước.

## BaseCommand {#basecommand}

Mỗi lệnh tích hợp sẵn là một lớp kế thừa `BaseCommand`
(`apps/xec/src/utils/command-base.ts`). Constructor nhận vào một cấu hình
khai báo; `create()` chuyển nó thành một `Command` của commander:

```typescript
import type { Command } from 'commander';

export interface CommandConfig {
  name: string;
  description: string;
  aliases?: string[];
  arguments?: string;              // commander argument spec, e.g. '[fileOrTask]'
  options?: Array<{
    flags: string;
    description: string;
    defaultValue?: any;
  }>;
  examples?: Array<{ command: string; description: string }>;
  validateOptions?: (options: any) => void;
}

export abstract class BaseCommand {
  constructor(protected config: CommandConfig) { /* ... */ }
  abstract create(): Command; // Implemented by the internal CLI base class
  abstract execute(args: any[]): Promise<void>;
}
```

`create()` thêm ba tùy chọn vào mọi lệnh — `-o, --output <format>`
(`text|json|yaml|csv`), `-c, --config <path>` và `--dry-run` — cùng với các
tham số, bí danh và tùy chọn tùy chỉnh đã khai báo. Cờ ngắn `-v` và `-q` thuộc về root; cờ dài `--verbose` và `--quiet` cũng được
đăng ký trên lệnh. Một cờ được khai báo không đồng nghĩa rằng mọi
lệnh đều hỗ trợ mọi định dạng đầu ra hoặc chế độ xem trước (preview): action sở hữu lệnh sẽ xác thực
các tổ hợp đó trước khi gây ra hiệu ứng. Các ví dụ đã khai báo được nối vào đầu ra của `--help`.

### Từ argv đến execute() {#from-argv-to-execute}

Hàm xử lý action mà `create()` cài đặt sẽ giải nén dạng lời gọi
`(...positionals, options, command)` của commander, hợp nhất tùy chọn của lệnh
với `verbose`/`quiet` của chương trình gốc, giữ lại nguồn gốc tùy chọn của Commander,
chạy hook `validateOptions`
nếu được khai báo, cấu hình bộ định dạng đầu ra, và cuối cùng gọi:

`this.execute([...positionalArgs, this.options])`. Đây là dạng lời gọi nội bộ, không phải một script độc lập.

Vì vậy bên trong `execute()`, đối tượng tùy chọn đã hợp nhất là phần tử **cuối cùng** và
các tham số vị trí (positional) đứng trước nó — mẫu mà mọi lệnh đều tuân theo:

```typescript
// A standalone illustration of the argument shape, not a public RunCommand class.
function readArguments(args: unknown[]) {
  const fileOrTask = args[0];
  const options = args[args.length - 1];
  return { fileOrTask, options };
}
```

Mọi ngoại lệ bị ném ra từ `execute()` đều được hàm xử lý action bắt lại và
chuyển tới `handleError()` từ `@xec-sh/ops`, hàm này in lỗi mở rộng
và thoát với mã từ ánh xạ `getExitCode()` — bảng mã lỗi
nằm trong [Tài liệu tham chiếu CLI](../cli-reference.md#exit-codes).

### Đăng ký lệnh {#registration}

Một module lệnh xuất mặc định (default-export) một hàm để đăng ký chính nó:

Hàm đăng ký tích hợp sẵn khởi tạo lớp lệnh và truyền
`cmd.create()` vào `program.addCommand(...)`. Các lệnh dự án sử dụng cách đăng ký
`command(program)` công khai như trình bày trong [Tạo lệnh](./creating-commands.md)
và không import `RunCommand` hay `BaseCommand` nội bộ.

### Các hàm trợ giúp nhận biết cấu hình {#configuration-aware-helpers}

`BaseCommand` mang theo bộ công cụ mà một lệnh cần để làm việc với
cấu hình dự án; toàn bộ được khởi tạo theo nhu cầu bởi
`initializeConfig()`:

- `initializeConfig(options)` — dựng `ConfigurationManager` (tuân thủ
  `--config` và profile), `TargetResolver` và `TaskManager`.
- `getCommandDefaults()` — giá trị mặc định riêng của lệnh từ phần
  `commands.<name>` trong cấu hình; `applyDefaults()` chỉ hợp nhất
  sau khi xác thực dựa trên schema gốc thực tế. Giá trị truyền tường minh luôn thắng
  giá trị cấu hình, và cấu hình ghi đè giá trị mặc định của bộ phân tích cú pháp. Chỉ
  những lệnh khai báo hỗ trợ giá trị mặc định theo cấu hình mới tham gia cơ chế này.
- `resolveTarget(spec)` / `findTargets(pattern)` — tra cứu đích (target) đã cấu hình
  (`hosts.web-1`, `containers.*`).
- `createTargetEngine(target)` — ánh xạ một đích đã phân giải thành execution
  engine: `local` trả về `$` toàn cục, `ssh`/`docker`/`kubernetes`
  trả về `$.ssh(...)`, `$.docker(...)`, `$.k8s(...)` được dựng từ
  cấu hình của đích (bao gồm chính sách host-key SSH và `env` theo từng đích).

### Các hàm trợ giúp đầu ra và tương tác {#output-and-interaction-helpers}

Trải nghiệm người dùng đồng nhất đến từ lớp cơ sở thay vì từng lệnh riêng lẻ:
`output()`/`table()` đi qua `OutputFormatter` và tuân thủ
`-o text|json|yaml|csv`; `startSpinner()`/`stopSpinner()` và `log()` nhận biết
chế độ quiet; các tác vụ tương tác sử dụng `@xec-sh/kit` và phải xử lý việc hủy lệnh một cách tường minh;
`isDryRun()`/`isVerbose()`/`isQuiet()` đọc các tùy chọn đã hợp nhất.

### SubcommandBase {#subcommandbase}

Các lệnh là nhóm lệnh con (`docker` là một ví dụ) kế thừa
`SubcommandBase`, triển khai `setupSubcommands(command)`, và thừa hưởng hàm
`execute()` vốn sẽ in trợ giúp khi không có lệnh con nào được truyền vào.

`ConfigAwareCommand` là bí danh tương thích ngược cho `BaseCommand` —
một số module vẫn import nó dưới tên đó.

## Định tuyến lời gọi lệnh {#invocation-routing}

`run()` trong `main.ts` định tuyến mã nguồn hiện tại theo thứ tự sau. Ranh giới
argv cục bộ tường minh và phạm vi tùy chọn đã chỉnh sửa là các điểm mới hơn bản npm 0.12.0:

1. Chỉ có `--version`/`-V` sẽ in phiên bản và thoát — không nạp
   lệnh, không đọc cấu hình.
2. Phân giải tùy chọn gốc và áp dụng `--cwd`. `-- <executable> [args]` tường minh
   chạy argv cục bộ mà không nạp lệnh dự án, cấu hình hay đích.
3. Khám phá lệnh gốc được chọn. `-e` / `--eval` và `--repl` ở mức gốc
   được chuyển qua lệnh `run`; các cách viết giống vậy sau một từ khóa lệnh sẽ thuộc
   về lệnh hoặc script đó.
4. Một từ khóa lệnh là đường dẫn script sẽ chạy qua runtime của script.
5. Tên tác vụ (task) đã cấu hình không thuộc sở hữu của lệnh nào sẽ chạy qua `TaskManager`, với
   cùng ngữ pháp tham số có tên như `xec run <task>`.
6. Các tên tệp thực thi khác chạy cục bộ với argv nguyên văn. Không có
   dạng trực tiếp gắn tiền tố đích; `on`, `in` và các định nghĩa tác vụ sở hữu việc chọn
   đích. Một tên có khả năng gõ nhầm của lệnh tích hợp sẵn không nằm trên PATH sẽ nhận được
   gợi ý và thoát với mã `127`.
7. Bộ điều phối Commander gốc xử lý các lệnh tích hợp sẵn và lệnh dự án theo tên hoặc
   bí danh. Không có tham số sẽ hiển thị trợ giúp; tùy chọn/tham số không hợp lệ là lỗi phân tích cú pháp.

## Chủ đề liên quan {#related-topics}

- [Tạo lệnh](./creating-commands.md) — viết các lệnh động trong
  `.xec/commands/`
- [Kiểm thử lệnh](./command-testing.md) — các chiến lược kiểm thử
- [Tài liệu tham chiếu CLI](../cli-reference.md) — các cờ, biến môi trường và mã
  thoát
