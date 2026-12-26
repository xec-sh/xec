---
sidebar_label: "Template Literals"
title: "API Template Literals"
description: "Tách biệt cú pháp lệnh đáng tin cậy khỏi dữ liệu đối số, với hợp đồng shell và argv tường minh"
slug: "/vi/docs/core/execution-engine/template-literals"
locale: "vi"
canonicalId: "core/execution-engine/template-literals"
canonicalSha256: "d6e0c2ac207d8c37"
---

# API Template Literals {#template-literals-api}

Một tagged template giúp tách biệt câu lệnh bạn viết khỏi các giá trị nhận được tại thời điểm chạy. Phần chuỗi nguyên văn là cú pháp chương trình đáng tin cậy; các giá trị được thay thế vào là đối số. Hãy giữ vững ranh giới đó khi giá trị đến từ người dùng, cấu hình, tệp tin, API hoặc một lệnh khác.

```typescript
import { $ } from '@xec-sh/core';

const file = 'README.md';
const result = await $`wc -c -- ${file}`;
console.log(result.stdout);
```

Ví dụ này sử dụng các công cụ POSIX. Hãy chọn các công cụ có sẵn trên đích thực thi; việc nội suy an toàn không tự biến cú pháp shell hay chương trình trở nên khả chuyển giữa các nền tảng.

## Cách sử dụng cơ bản {#basic-usage}

Một template là một chương trình shell. Các toán tử trong phần văn bản nguyên văn của nó, như `|`, `&&` và `>`, sẽ được shell đã chọn diễn giải. Các toán tử nằm bên trong giá trị nội suy vẫn chỉ là dữ liệu.

```typescript
import { $ } from '@xec-sh/core';

const value = 'text; with $(shell syntax)';
const result = await $`printf '%s\n' ${value}`;
console.log(result.stdout);
```

Hãy sử dụng dấu phân cách `--` tường minh ở những nơi chương trình được gọi hỗ trợ. Việc thoát ký tự (escaping) ngăn một giá trị biến thành mã nguồn shell; nó không thể ngăn một chương trình coi đối số như `--delete` là một tùy chọn.

## Tự động thoát ký tự {#automatic-escaping}

Cách đặt dấu ngoặc tuân theo shell đích: từ được bọc ngoặc đơn trong POSIX, chuỗi nguyên văn trong PowerShell, hoặc mã hóa được hỗ trợ của `cmd.exe`. Shell được chọn thông qua cấu hình của engine hoặc đích thực thi, chứ không suy đoán từ bản thân đối số.

**Ranh giới phát hành:** cơ chế xử lý dấu ngoặc bao quanh và các quy tắc fail-closed dưới đây là các bản sửa lỗi trong **Xec 0.13.0**, chưa có trong bản phát hành 0.12.0. Trên 0.12.0, hãy đặt các phép thế vô hướng bên ngoài dấu ngoặc nguyên văn; sử dụng mảng đối số với `shell: false` tường minh khi cần truyền chính xác dữ liệu tùy ý.

Trong Xec 0.13.0, các giá trị vô hướng nằm trong dấu ngoặc thông thường của POSIX và PowerShell cũng được hỗ trợ. Đừng thêm dấu ngoặc chỉ để thoát ký tự cho một đối số; Xec đã tự làm điều đó.

```typescript
import { $ } from '@xec-sh/core';

const name = 'Engineer';
await $`printf '%s\n' ${name}`;
```

Các phép mở rộng shell phức tạp, here-document, chuỗi nguyên văn ANSI-C và phép nội suy đứng sau ký tự thoát hoặc nằm trong chú thích sẽ bị từ chối khi template chứa giá trị nội suy. Mảng nằm trong dấu ngoặc cũng bị từ chối vì một từ được bọc ngoặc không thể đại diện cho nhiều đối số. Hãy phân tách thao tác riêng biệt hoặc dùng kịch bản với mảng đối số tường minh; đừng dùng `.raw` để vượt qua sự từ chối này đối với dữ liệu đầu vào không đáng tin cậy.

Phép mở rộng phần trăm, mở rộng trễ và ngắt dòng của `cmd.exe` không thể bị vô hiệu hóa một cách đáng tin cậy bằng dấu mũ (caret) qua mọi chế độ gọi lệnh. Nhánh `main` đã tăng cường bảo mật sẽ từ chối các giá trị nội suy đó, cũng như phép nội suy bên trong dấu ngoặc nguyên văn của `cmd`. Thực thi trực tiếp qua argv là hướng đi phù hợp. Byte NUL bị từ chối vì chuỗi đối số của hệ điều hành không thể chứa chúng.

## Đối số trực tiếp không qua shell {#direct-arguments-without-a-shell}

Sử dụng đối tượng lệnh công khai khi bạn đã có tệp thực thi và một mảng đối số:

```typescript
import { $ } from '@xec-sh/core';

const values = ['a b', '%PATH%', '$(not executed)', 'line1\nline2'];
const result = await $.execute({
  command: process.execPath,
  args: ['-e', 'console.log(JSON.stringify(process.argv.slice(1)))', '--', ...values],
  shell: false,
});
console.log(result.stdout);
```

Cách này bảo toàn ranh giới đối số mà không cần trình phân tích cú pháp shell. Chương trình được gọi vẫn tự diễn giải các tùy chọn và đầu vào của riêng nó; hãy xác thực ngữ nghĩa đó riêng biệt. Một bộ điều hợp từ xa có thể cần mã hóa argv cho tầng truyền tải của nó, vì vậy hãy tham khảo hợp đồng của đích thực thi thay vì mặc định rằng mọi giao thức từ xa đều hỗ trợ argv nguyên bản.

## Các kiểu dữ liệu và cách xử lý {#data-types-and-their-handling}

| Giá trị | Cách biểu diễn |
| --- | --- |
| String | Một đối số đã thoát ký tự |
| Number hoặc boolean | Giá trị dạng văn bản của nó |
| Array | Các đối số tách biệt đã thoát ký tự; mảng rỗng không đóng góp đối số nào |
| Plain object | Văn bản JSON dưới dạng một đối số |
| `null` hoặc `undefined` | Một đối số rỗng, giữ nguyên vị trí của nó |
| Promise/thenable | Được await trước khi kết xuất |
| Execution result | Đầu ra văn bản đã cắt khoảng trắng của nó |

Hãy gọi hàm để sử dụng giá trị trả về của nó; việc nội suy trực tiếp tham chiếu hàm sẽ không tự gọi hàm đó. Tránh dùng các đối tượng không thể tuần tự hóa làm đầu vào lệnh: đối tượng có tham chiếu vòng có thể rơi về biểu diễn chuỗi mặc định, vốn không phải một hợp đồng dữ liệu hữu ích.

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
await $`wc -c -- ${files}`;

const flags = process.env['VERBOSE'] === '1' ? ['--verbose'] : [];
await $`git status ${flags}`;
```

Đừng dùng `undefined` để bỏ qua một cờ lệnh: nó sẽ đóng góp một đối số rỗng. Hãy tạo một mảng chỉ gồm các đối số thực sự cần thiết.

## Promise và giá trị bất đồng bộ {#promises-and-async-values}

Kết quả lệnh trả về vẫn giữ nguyên tính chất dữ liệu trong thao tác tiếp theo:

```typescript
import { $ } from '@xec-sh/core';

const revision = await $`git rev-parse --short HEAD`.text();
await $`printf 'Revision: %s\n' ${revision}`;
```

Các giá trị Promise được await trước khi lệnh bắt đầu chạy. Bản thân việc tạo một Promise đầu vào có thể đã bắt đầu thực thi công việc, vì vậy tính lười biếng (laziness) của một template không phải là bản xem trước không tác dụng phụ cho mọi đoạn mã dùng để tạo đầu vào của nó.

## Chế độ Raw - Không thoát ký tự {#raw-mode---without-escaping}

`$.exec(command)` chấp nhận một chuỗi lệnh hoàn chỉnh đáng tin cậy. `$.raw` là một tagged template chèn các giá trị nguyên văn. Cả hai đều cố ý trao cho đầu vào quyền lực của một chương trình shell.

```typescript
import { $ } from '@xec-sh/core';

// Static program source owned by this script.
const command = 'git status --short';
const result = await $.exec(command);
console.log(result.stdout);
```

Không xây dựng các chuỗi này từ tham số người dùng, phản hồi API, bí mật hoặc đầu ra chuẩn của lệnh. Một tệp cấu hình cục bộ không tự động trở nên đáng tin cậy chỉ vì nó nằm trên đĩa. Các lệnh tác vụ YAML trên nhánh `main` đã tăng cường bảo mật cũng dùng chung ranh giới nguyên văn/dữ liệu của Core; chúng không biến mọi giá trị đã phân giải thành mã nguồn `.raw`.

## Làm việc với biến môi trường {#working-with-environment}

Truyền biến môi trường tường minh thông qua API của lệnh:

```typescript
import { $ } from '@xec-sh/core';

const result = await $`node --version`.env({ NODE_ENV: 'test' });
console.log(result.stdout);
```

Hãy sử dụng hợp đồng môi trường/stdin của đích thực thi cho thông tin xác thực và đăng ký các bí mật để che giấu trong chẩn đoán. Thoát ký tự không phải là che giấu thông tin: việc đặt một bí mật vào đối số có thể làm lộ nó qua siêu dữ liệu tiến trình ngay cả khi shell không thể thực thi nó như mã lệnh.

## Xử lý lỗi trong Template Literals {#error-handling-in-template-literals}

Mặc định các lệnh sẽ reject khi thất bại. `.nothrow()` cho phép bạn kiểm tra kết quả lệnh đã hoàn tất; hãy kiểm tra `ok` hoặc `exitCode`. Nó không biến việc mất kết nối truyền tải hay thao tác hủy chưa được xác nhận thành thành công.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git diff --quiet`.nothrow();
if (result.exitCode === 1) console.log('Working tree has changes');
else if (!result.ok) throw new Error(`git diff failed: ${result.exitCode}`);
```

Hãy await lệnh mà việc hoàn tất của nó thực sự quan trọng. Mất xác nhận phản hồi không phải bằng chứng cho thấy thao tác từ xa không làm gì cả, và việc lặp lại một lệnh đòi hỏi quyết định riêng theo từng loại thao tác.

## Gỡ lỗi Template Literals {#debugging-template-literals}

Chế độ verbose và các sự kiện `command:start` mô tả quá trình thực thi. Chúng không phải API chạy thử (dry-run). `ProcessPromise.toString()` không để lộ kế hoạch lệnh đã phân giải. Để tự động hóa có thể rà soát được, hãy tách biệt phần xác thực đầu vào/kế hoạch thuần túy khỏi quá trình thực thi và giữ các nhà cung cấp có tác dụng phụ ra khỏi luồng xem trước.

## Xem thêm {#see-also}

- [Cấu hình shell cục bộ](../../targets/local/shell-config.md)
- [Kịch bản khả chuyển](../../introduction/portable-scripts.md)
- [Hợp đồng giá trị và xem trước tác vụ](../../configuration/tasks/overview.md)
- [Lỗi thực thi](./features/error-handling.md)
