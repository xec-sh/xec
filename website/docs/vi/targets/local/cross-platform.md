---
title: "Windows và các script đa nền tảng"
description: "Những gì hoạt động giống hệt nhau trên mọi hệ điều hành, những gì không thể, và cách viết lệnh chạy ổn định trên cả hai"
slug: "/vi/docs/targets/local/cross-platform"
locale: "vi"
canonicalId: "targets/local/cross-platform"
canonicalSha256: "114d706312e3c9ee"
---

# Windows và các script đa nền tảng {#windows-and-cross-platform-scripts}

Xec chạy trên Linux, macOS và Windows, và bộ kiểm thử đơn vị của nó chạy trên Windows trong
CI. Trang này vạch ra ranh giới giữa những gì được bảo đảm và những gì không thể bảo đảm.

Nói ngắn gọn: **Xec chuẩn hóa kết quả lệnh, cách thoát ký tự và vòng đời tiến trình, còn cú pháp shell tuân theo shell được chọn.** Một script coi các lệnh như chương trình kèm
đối số sẽ có tính khả chuyển. Một script viết cú pháp shell sẽ chỉ khả chuyển trong phạm vi của chính
cú pháp đó.

## Những gì giống hệt nhau trên mọi nền tảng {#what-is-identical-on-every-platform}

Đây là các hành vi của chính Xec, và chúng không thay đổi:

| | |
|---|---|
| **Thoát ký tự** | Một giá trị được nội suy đi tới lệnh dưới dạng chính xác một đối số, bất kể nó chứa gì — được bọc dấu nháy theo đúng shell sẽ phân tích nó, dù đó là shell nào. |
| **Đường dẫn** | `cd`, `cwd` và mọi tùy chọn đường dẫn đều được kết hợp qua `path.resolve`, vì vậy ký tự ổ đĩa sẽ xuất hiện ở nơi nền tảng có dùng ổ đĩa. |
| **`glob`** | Trả về đường dẫn phân tách bằng `/` ở mọi nơi, nhờ đó kết quả có thể so sánh và truyền ngược lại vào các mẫu. Một dấu `*` đơn không bao giờ vượt qua ranh giới thư mục. |
| **`lines()` và lặp theo dòng** | Một dòng kết thúc bằng `\n` hoặc `\r\n`; ký tự ngắt dòng không bao giờ nằm trong chuỗi dòng trả về. |
| **Thời gian chờ và `.kill()`** | Kết thúc tiến trình và mọi thứ nó đã khởi chạy — một nhóm tiến trình trên POSIX, `taskkill /t` trên Windows. |
| **Luồng dữ liệu** | `stdout`, `stderr`, `buffer()` và vòng lặp bất đồng bộ trả về cùng một lượng byte. |
| **Mã thoát và `ok`** | Một tiến trình bị hủy hoặc thất bại không bao giờ được báo cáo là thành công. |

## Những gì do nền tảng quyết định {#what-the-platform-decides}

### Shell {#the-shell}

Với `shell: true` — giá trị mặc định — các lệnh chạy qua `/bin/sh` trên POSIX
và `cmd.exe` trên Windows. Việc thoát ký tự cũng tuân theo: các giá trị được bọc theo phương ngữ của
shell đó, nhờ vậy lớp bảo vệ luôn khớp với trình phân tích cú pháp.

Chỉ định một shell khác và cả hai sẽ tuân theo shell đó:

```javascript
const pattern = 'error';
const file = 'app.log';

// bash on Windows (Git Bash, WSL), with POSIX quoting to match
await $.with({ shell: 'bash' })`grep ${pattern} ${file}`;
```

Xec không tự đi tìm bash trên Windows. Việc chọn shell dựa trên những gì
tình cờ được cài sẵn sẽ khiến cùng một máy cư xử khác nhau
trước và sau khi ai đó cài Git — vì vậy mặc định luôn là shell riêng của nền tảng,
và việc chuyển đổi phải được chỉ định tường minh.

### Shell làm gì với lệnh của bạn {#what-the-shell-does-with-your-command}

Đây là nơi tính khả chuyển kết thúc, và không một phép thoát ký tự nào thay đổi được điều đó:

```javascript
// cmd.exe prints the quotes; its echo does not strip them
await $`echo ${'hello world'}`;   // POSIX: hello world   cmd: "hello world"

// Variable references are spelled differently
await $`echo $HOME`;              // POSIX: expands        cmd: literal $HOME

// Separators, subshells, redirection to a file descriptor
await $`a && b`;                  // sh and cmd.exe support &&
await $`( a; b ) & c`;            // POSIX only

// And the tools themselves
await $`sleep 1`;                 // absent from Windows unless Git Bash is installed
await $`cat f | grep x | tr a-z A-Z`;
```

Các bit quyền (`chmod`) và tín hiệu POSIX cũng thuộc cùng nhóm này. Windows không có
cả hai: `.kill('SIGKILL')` kết thúc tiến trình và báo về một mã thoát khác 0 thông thường,
không có trường `signal`, vì không có tín hiệu nào để báo cáo.

## Viết các lệnh hoạt động trên cả hai {#writing-commands-that-work-on-both}

### Truyền giá trị dưới dạng đối số, không phải văn bản shell {#pass-values-as-arguments-not-as-shell-text}

Đây là toàn bộ kỹ thuật cần nắm. Một chương trình và các đối số của nó có tính khả chuyển; một
biểu thức shell thì không.

```javascript
const outputPath = 'report.txt';

// Portable — the value is an argument, escaped for whichever shell runs it
await $`node scripts/report.js ${outputPath}`;

// Not portable — `>` and `$HOME` are the shell's
await $`node scripts/report.js > $HOME/report.txt`;
```

### Tận dụng runtime thay vì các lệnh tích hợp của shell {#reach-for-the-runtime-instead-of-shell-built-ins}

Mọi thứ bạn định viết bằng `echo`, `cat`, `printf` hoặc `test` đều có một
cách tương đương hoạt động giống hệt nhau ở mọi nơi, bởi vì nó là cùng một
chương trình:

```javascript
// Instead of `echo "$SOME_VAR"`
const value = (await $`node -e ${'process.stdout.write(process.env.SOME_VAR ?? "")'}`).stdout;

// Instead of `test -d path && echo yes`
import { existsSync } from 'node:fs';
if (existsSync('reports')) { /* ... */ }
```

Phần lớn thời gian, câu trả lời đơn giản là không cần gọi shell: `node:fs`,
`node:path` và [các biến toàn cục của script](../../scripting/basics/execution-context.md)
đã bao phủ sẵn những việc mà các lệnh này từng đảm nhiệm.

### Hoặc chỉ định rõ một shell khi thực sự cần {#or-name-a-shell-and-mean-it}

Khi một script thực sự cần cú pháp POSIX, hãy khai báo điều đó một lần:

```javascript
const sh = $.with({ shell: 'bash' });

await sh`for f in *.log; do gzip "$f"; done`;
```

Trên Windows, điều này đòi hỏi bash phải có mặt — qua Git for Windows hoặc WSL — và
sẽ báo lỗi rõ ràng nếu không có, điều đó tốt hơn là hành xử khác biệt một cách âm thầm.

## Đích từ xa không phải đích cục bộ {#remote-targets-are-not-local-ones}

Một đích SSH, Docker hoặc Kubernetes chạy lệnh trên máy chủ *từ xa*, vì vậy
shell của máy từ xa mới là thứ quyết định, không phải máy của bạn. Chạy Xec từ Windows
vào một máy chủ Linux sẽ cho ngữ nghĩa POSIX, bởi vì đó là môi trường ở
đầu bên kia.

## Xem thêm {#see-also}

- [Cấu hình Shell](./shell-config.md) — chọn và tắt shell
- [Template literal](../../core/execution-engine/template-literals.md) — cách hoạt động của nội suy và thoát ký tự
- [Script khả chuyển](../../introduction/portable-scripts.md) — `$target` và tính khả chuyển giữa các môi trường thay vì hệ điều hành
