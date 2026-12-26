---
title: "Ngữ cảnh thực thi Script"
description: "Chọn nơi chạy lệnh, đọc đối số của script và giữ tách biệt rõ ràng giữa tác động cục bộ và từ xa."
slug: "/vi/docs/scripting/basics/execution-context"
locale: "vi"
canonicalId: "scripting/basics/execution-context"
canonicalSha256: "aa7257aba154e9da"
---

# Ngữ cảnh thực thi Script {#script-execution-context}

Một script chạy bên trong tiến trình Xec cục bộ. Các lệnh của nó có thể chạy cục bộ hoặc trên máy chủ SSH, container Docker hay pod Kubernetes được chọn qua CLI. Sự phân biệt này rất quan trọng: đọc một tệp cục bộ và chạy một lệnh trên máy chủ là hai tác động tách biệt.

## Hiểu về `$target` và `$` {#understanding-target-and-}

| Engine | Nơi các lệnh của nó chạy |
| --- | --- |
| `$` | Máy cục bộ đang chạy Xec |
| `$target` | Đích thực thi được chọn bởi `xec run`, `xec on` hoặc `xec in` |

`xec run inspect.ts`, `xec inspect.ts` và `xec -e` đều gắn cả hai engine vào máy cục bộ. `xec on hosts.staging inspect.ts` gắn `$target` vào máy chủ SSH đã cấu hình; `$` vẫn ở cục bộ. Việc chọn một đích từ xa không làm di chuyển bản thân script.

```typescript
// inspect.ts — Node must be installed on the selected target.
const local = await $`${process.execPath} --version`;
const selected = await $target`node --version`;
console.log({ local: local.stdout.trim(), target: selected.stdout.trim() });
```

Một lệnh từ xa thất bại không được phép chuyển dự phòng sang `$`: làm vậy sẽ thay đổi máy nhận thao tác. Hãy xử lý lỗi hoặc dừng quy trình làm việc.

## Biến ngữ cảnh toàn cục {#global-context-variables}

Xec cung cấp các giá trị sau khi nạp một script:

| Biến toàn cục | Ý nghĩa |
| --- | --- |
| `$` | Engine thực thi cục bộ có thể gọi trực tiếp |
| `$target` | Engine thực thi có thể gọi trực tiếp gắn với đích đã chọn |
| `$targetInfo` | Danh tính và cấu hình của đích |
| `args` | Các đối số truyền vào script, không bao gồm đường dẫn trình thực thi hoặc script |
| `argv` | Trình thông dịch, đường dẫn script, rồi đến các đối số script |
| `__filename`, `__dirname` | Tệp và thư mục cục bộ của script |

Các biến toàn cục này thuộc về runner của Xec. Chạy `node inspect.ts` thuần sẽ không có chúng. Các thư viện dự định dùng cho cả hai môi trường nên nhận một engine làm đối số thay vì phụ thuộc vào biến toàn cục sẵn có.

### Thông tin đích {#target-information}

`$targetInfo.type` là `local`, `ssh`, `docker` hoặc `kubernetes`. `name` định danh đích đã chọn; `host`, `container`, `pod` và `namespace` là siêu dữ liệu tùy chọn tương ứng với từng loại đích.

```typescript
import type { TargetInfo } from '@xec-sh/loader';

const target: TargetInfo = $targetInfo;
console.log(`Inspecting ${target.type}: ${target.name}`);
if (target.type === 'ssh') console.log(target.host);
```

Dùng thông tin danh tính để kiểm tra điều kiện tiên quyết của script. Không ghi log toàn bộ đối tượng `config`: nó có thể chứa thiết lập xác thực.

## Hàm tiện ích {#utility-functions}

Runner cũng cung cấp các tiện ích từ `@xec-sh/ops`, bao gồm `fs`, `path`, `os`, `glob`, `which`, `sleep`, `retry`, `within`, `parseArgs`, `yaml` và `csv`. Các trình trợ giúp trên terminal gồm `log`, `echo`, `prism`, `kit` và `spinner`.

```typescript
const files = await glob('src/**/*.ts');
console.log(`${files.length} local source files`);
```

Các tiện ích hệ thống tệp hoạt động trên máy cục bộ, ngay cả khi `$target` là từ xa. `glob` trả về đường dẫn tương đối theo thư mục làm việc của nó với dấu phân cách `/` trên mọi nền tảng; `{ absolute: true }` trả về đường dẫn tuyệt đối theo hệ điều hành bản địa. `*` khớp trong phạm vi một thư mục và `**` có thể vượt qua nhiều cấp thư mục. Xem [Thiết lập TypeScript](./typescript-setup.md#type-definitions-for-global-context) để biết đầy đủ khai báo toàn cục và cấu hình trình soạn thảo.

## Làm việc với nhiều đích thực thi {#working-with-multiple-targets}

Chạy cùng một script đối với một đích đã khai báo:

```bash
xec run inspect.ts
xec on hosts.staging inspect.ts
xec in containers.app inspect.ts
xec in pods.app inspect.ts
```

Bên trong script, hãy dùng `$target` cho các lệnh hướng tới lựa chọn đó. Nếu script chỉ hỗ trợ một loại đích nhất định, hãy từ chối lựa chọn không tương thích trước khi thực hiện thay đổi:

```typescript
if ($targetInfo.type !== 'ssh') {
  throw new Error('Select an SSH target with xec on hosts.<name> inspect.ts');
}
const version = await $target`node --version`;
console.log(version.stdout.trim());
```

Khi cần nhiều đích cấu hình độc lập trong cùng một quy trình, hãy dùng các [Core adapter](../../core/execution-engine/adapters/concept.md) hoặc một [pipeline](../../ops/pipeline.md). Hãy tái sử dụng giao ước kết nối và hủy bỏ của chúng thay vì gọi thêm một tiến trình CLI khác để dựng lại đích thực thi.

## Phân tích tham số {#parameter-parsing}

Một script nhận `args` thô. Hàm `parseArgs` được cung cấp sẵn xử lý các cờ đơn giản, cặp `--key=value` và các đối số vị trí:

```typescript
// xec inspect.ts --label=staging --verbose
const options = parseArgs(args);
console.log(options.label);   // 'staging'
console.log(options.verbose); // true
console.log(options._);       // positional arguments
```

Các giá trị vẫn giữ kiểu chuỗi hoặc boolean. Hãy kiểm tra hợp lệ các giá trị bắt buộc trước khi tạo tác động. Khi một quy trình cần tùy chọn có kiểu tĩnh, văn bản trợ giúp hoặc tự động hoàn thiện, hãy định nghĩa một [lệnh dự án](../../commands/custom/creating-commands.md) bằng schema lệnh của Xec thay vì viết thêm một bộ phân tích đối số khác.

Các cờ thuộc sở hữu của CLI như `--watch` và `--dry-run` được runner tiêu thụ. Hãy đặt chúng sau `--` để truyền vào script: `xec run inspect.ts -- --dry-run`. Script nhận đối số đó phải tự triển khai hành vi dry-run của riêng mình.

## Cô lập ngữ cảnh {#context-isolation}

Mỗi lần gọi CLI có tiến trình riêng. Xec khôi phục lại các biến toàn cục mà nó đã tiêm vào khi script kết thúc. Nó không tạo sandbox cho script hay theo dõi các giá trị tùy ý được gán vào `globalThis`.

Chế độ watch chạy lại mã trong cùng một tiến trình. Các hàm trợ giúp ở phạm vi module và bước dọn dẹp tường minh giúp tránh rò rỉ trạng thái, timer hoặc tài nguyên giữa các lần chạy. Chỉ chạy các script và module import mà bạn tin tưởng.

## Ngữ cảnh REPL {#repl-context}

Khởi động trình chạy tương tác bằng `xec run --repl`. Môi trường này cung cấp cùng các engine cục bộ và tiện ích toàn cục. Các lệnh REPL của Node như `.help` và `.clear` là dot-command, không phải hàm JavaScript.

```text
> await $`node --version`
> .help
> .clear
```

## Mở rộng ngữ cảnh tùy chỉnh {#custom-context-extension}

Ưu tiên dùng hàm thông thường với tham số engine tường minh. Hàm đó có thể được import, kiểm thử và sử dụng cục bộ hoặc từ xa mà không cần thay đổi biến toàn cục:

```typescript
import type { CallableExecutionEngine } from '@xec-sh/core';

async function nodeVersion(engine: CallableExecutionEngine): Promise<string> {
  const result = await engine`node --version`;
  return result.stdout.trim();
}

console.log(await nodeVersion($target));
```

## Biến môi trường {#environment-variables}

Các lệnh cục bộ kế thừa môi trường của tiến trình cục bộ. Hãy khai báo tường minh biến môi trường cho lệnh từ xa bằng `.env()`; đừng giả định đích thực thi có sẵn các biến hoặc công cụ cục bộ của bạn.

```typescript
const version = await $target`node --version`.env({ NODE_ENV: 'production' });
console.log(version.stdout.trim());
```

Xec đọc `XEC_CONFIG` để chọn tệp cấu hình, `XEC_PROFILE` để chọn profile và `XEC_DEBUG` cho đầu ra gỡ lỗi. Việc ghi đè cấu hình bằng biến môi trường chỉ giới hạn ở các đường dẫn dữ liệu được hỗ trợ như `XEC_VARS_APP_NAME`; một biến môi trường không thể thay thế câu lệnh của một task. Xem [biến môi trường](../../configuration/variables/environment.md) để nắm chính xác giao ước cấu hình. Truyền bí mật thông qua môi trường hoặc nhà cung cấp bí mật đúng quy định, và giữ giá trị của chúng tách khỏi chuỗi lệnh cũng như log.

## Thực hành tốt nhất {#best-practices}

- Kiểm tra hợp lệ đích thực thi và đối số trước khi tạo thay đổi.
- Giữ phần chuẩn bị cục bộ trên `$` và các thao tác trên đích đã chọn trên `$target`.
- Dùng nội suy tagged-template cho dữ liệu; dùng `exec` với `args` và `shell: false` khi không cần shell.
- Bảo toàn lỗi và tín hiệu hủy. `.nothrow()` cho phép kiểm tra mã thoát của một lệnh đã hoàn tất; nó không chứng minh rằng một thao tác từ xa bị mất kết nối đã không gây ra tác động.
- Quản lý các tài nguyên bạn tự tạo và `await` phần dọn dẹp chúng trong khối `finally`.

## Ví dụ hoàn chỉnh {#complete-example}

Thao tác kiểm tra chỉ đọc này yêu cầu có Node trên đích đã chọn. Lỗi từ đích thực thi sẽ kết thúc script; nó không bao giờ thử lại lệnh ở máy cục bộ.

```typescript
// inspect.ts
if (typeof $target === 'undefined' || typeof $targetInfo === 'undefined') {
  throw new Error('Run with xec run, xec on, or xec in');
}
const options = parseArgs(args);
const label = typeof options.label === 'string' ? options.label : $targetInfo.name;
const result = await $target`node --version`;
console.log(`${label}: ${result.stdout.trim()}`);
```

```bash
xec on hosts.staging inspect.ts --label=staging
```

## Tài liệu hướng dẫn liên quan {#related-guides}

- [Script khả chuyển](../../introduction/portable-scripts.md)
- [Thiết lập TypeScript](./typescript-setup.md)
- [Lệnh dự án](../../commands/custom/creating-commands.md)
- [Xử lý lỗi](../../core/execution-engine/features/error-handling.md)
