---
sidebar_position: 2
title: "Cấu hình Shell"
description: "Lựa chọn shell, đặt dấu ngoặc và thoát ký tự lệnh đa nền tảng cho thực thi cục bộ"
slug: "/vi/docs/targets/local/shell-config"
locale: "vi"
canonicalId: "targets/local/shell-config"
canonicalSha256: "f9b2c8ac4aa1b460"
---

# Cấu hình Shell {#shell-configuration}

Tùy chọn `shell` kiểm soát việc một lệnh có chạy qua shell hay không, và chạy bằng shell nào. Mọi giá trị được nội suy vào khuôn mẫu `` $`...` `` đều được đặt dấu ngoặc tự động theo shell đó.

## Tùy chọn `shell` {#the-shell-option}

`shell` có kiểu `boolean | string`:

- **`true` (mặc định)** — ủy quyền cho cơ chế xử lý shell tích hợp của Node: `/bin/sh -c "command"` trên POSIX, `cmd.exe` trên Windows. Đây là chế độ chạy khi `shell` không được thiết lập.
- **một chuỗi** — đường dẫn hoặc tên trần của một tệp thực thi duy nhất, được gọi dưới dạng `<shell> -c "command"`. Giá trị này chỉ được phép là đúng tệp thực thi: `'/bin/bash -i'` không phải đường dẫn hợp lệ và việc khởi chạy nó sẽ thất bại với lỗi `ENOENT` — không có trường riêng nào cho các cờ bổ sung.
- **`false`** — không dùng shell. `command` được thực thi dưới dạng `argv[0]` với `args` là các đối số của nó; đường ống (pipe), chuyển hướng luồng và mở rộng `$VAR` không khả dụng.

```typescript
await $`ls -la`; // shell: true (default)

await $.shell('/bin/bash')`echo $BASH_VERSION`;
await $.shell('/bin/zsh')`echo $ZSH_VERSION`;

// Skip the shell. This needs args as a separate array, which the template
// literal form can't produce — it always collapses to one command string.
await $.exec('node', { args: ['--version'], shell: false });
```

`.shell(...)` tồn tại trên cả `$` (được giữ lại trên engine trả về) lẫn trên một lệnh đơn đang chờ chạy — `` $`cmd`.shell('/bin/zsh') ``, được áp dụng trước khi lệnh bắt đầu.

Một shell dạng chuỗi luôn được gọi với cờ `-c`, đó là lý do cơ chế này hoạt động với các shell chấp nhận cờ đó cho một chuỗi lệnh — `bash`, `zsh`, `sh`, `dash` và `fish` đều hỗ trợ. Trên Windows, hãy giữ nguyên `cmd.exe` làm mặc định (`shell: true`): việc đặt tường minh `shell: 'cmd.exe'` vẫn sẽ gọi nó kèm `-c`, một cờ mà `cmd.exe` không hiểu — nó cần `/c`, nên không thể chọn làm shell dạng chuỗi theo cách này.

## Cấu hình shell của một đích thực thi {#configuring-a-targets-shell}

```yaml
# .xec/config.yaml
targets:
  local:
    type: local
    shell: /bin/bash
```

Không có trường `shellArgs` nào — `shell` quyết định tất cả và nó chỉ nhận đúng một đường dẫn tệp thực thi.

## Tệp khởi động {#startup-files}

Một shell dạng chuỗi chạy ở chế độ phi tương tác thông qua `-c`, nên các tệp khởi động tương tác/đăng nhập không được tự động nạp:

| Shell | Được nạp bởi `-c` |
|-------|------------------|
| bash  | `$BASH_ENV`, nếu được thiết lập — không phải `.bashrc` hay `.bash_profile` |
| zsh   | `$ZDOTDIR/.zshenv` — không phải `.zshrc` |
| sh    | không có |

Hãy nạp những gì bạn cần một cách tường minh:

```typescript
await $.shell('/bin/bash')`source ~/.bashrc && my-alias`;
```

## Đặt dấu ngoặc và thoát ký tự {#quoting-and-escaping}

Các giá trị được nội suy vào khuôn mẫu `` $`...` `` được đặt dấu ngoặc cho chính shell sẽ chạy chúng. Phương ngữ (`'posix'`, `'cmd'` hoặc `'powershell'`) được xác định từ bất kỳ giá trị `.shell(...)` nào đang được thiết lập — không phải từ hệ điều hành máy chủ:

```typescript
const userInput = "'; rm -rf /";
await $`echo ${userInput}`; // one literal argument, not executed

await $.shell('pwsh')`echo ${userInput}`; // quoted for PowerShell, even on Linux
```

Đặt dấu ngoặc chỉ ngăn chặn chèn *giá trị*. Nó không thể ngăn chặn chèn *tùy chọn* — giá trị `-rf` là một đối số hoàn toàn hợp lệ trong mọi phương ngữ. Hãy sử dụng dấu phân cách `--` tường minh tại vị trí gọi nếu giá trị có thể bị kẻ tấn công kiểm soát và bị đọc nhầm thành cờ lệnh.

Để tự đặt dấu ngoặc cho một giá trị khi bạn đang tự lắp ghép chuỗi lệnh — cho `$.exec()`, một kịch bản được sinh ra hoặc một dòng nhật ký — thay vì đi qua khuôn mẫu tự động thoát ký tự:

```typescript
import { quoteForShell } from '@xec-sh/core';

const userInput = process.argv[2] ?? 'hello world';
const safe = quoteForShell(userInput, 'posix');
await $.exec('echo ' + safe);
```

## Tính khả chuyển {#portability}

`sh` chỉ dành cho POSIX — không có mảng, không có `[[ ]]`, không có mở rộng dấu ngoặc nhọn:

```typescript
// Fails under /bin/sh
await $.shell('/bin/sh')`[[ -f file ]] && echo exists`;

// Works under any POSIX shell
await $`[ -f file ] && echo exists`;
await $.shell('/bin/bash')`[[ -f file ]] && echo exists`;
```

Không tính năng nào trong số đó chạy được trên Windows, nơi có shell mặc định là `cmd.exe` — thậm chí nó không có cả `[`. Xem [Kịch bản Windows và đa nền tảng](./cross-platform.md) để biết điều gì hoạt động nhất quán xuyên suốt các hệ điều hành và điều gì thì không.

## Tài liệu liên quan {#related-documentation}

- [Tổng quan cục bộ](./overview.md) - kiến thức nền tảng về đích cục bộ
- [Kịch bản Windows và đa nền tảng](./cross-platform.md) - những gì hoạt động giống nhau trên mọi hệ điều hành
- [Khắc phục sự cố](./troubleshooting.md) - các sự cố shell phổ biến
