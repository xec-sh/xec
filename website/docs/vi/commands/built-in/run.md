---
title: "run"
description: "Thực thi một tác vụ dự án, một chương trình JavaScript hoặc TypeScript cục bộ, hoặc trình đánh giá tương tác"
slug: "/vi/docs/commands/built-in/run"
locale: "vi"
canonicalId: "commands/built-in/run"
canonicalSha256: "de555a7a4f405345"
source_files:
  - apps/xec/src/commands/run.ts
  - apps/xec/src/utils/task-params.ts
  - packages/ops/src/config/task-manager.ts
  - packages/ops/src/config/task-executor.ts
  - packages/ops/src/adapters/loader-adapter.ts
---

# run {#run}

`xec run` chọn một tác vụ được đặt tên hoặc nạp một tệp JavaScript/TypeScript cục bộ. Hãy sử dụng một [lệnh dự án](../custom/creating-commands.md) khi một thao tác cần có các tùy chọn, phần trợ giúp và giao diện CLI tái sử dụng riêng.

## Cú pháp {#synopsis}

```bash
xec run [fileOrTask] [args...] [options]
xec r [fileOrTask] [args...] [options]
xec run -e 'console.log("hello")'
xec run --repl
```

Sử dụng `pnpm exec xec` cho một CLI được ghim vào dự án hiện tại. `run` thực thi dưới runtime đã khởi động Xec; lệnh này không chọn Node, Bun hay Deno thông qua cờ runtime riêng cho từng lệnh.

## Chọn tệp hoặc tác vụ {#choosing-a-file-or-task}

Một tên chứa `.`, `/` hoặc `\` được coi là đường dẫn tệp. Nếu không, Xec sẽ tìm kiếm một tác vụ đã cấu hình, sau đó mới tới một tệp không có phần mở rộng đang tồn tại. Dùng `./script` để chọn tệp một cách tường minh. Các tệp JavaScript và TypeScript đi qua trình nạp script; đây không phải là trình thực thi shebang đa năng hay trình chạy tệp nhị phân tùy ý.

```bash
pnpm exec xec run .xec/scripts/report.ts
pnpm exec xec run check
```

Trường `script:` trong cấu hình tác vụ cũng là một đường dẫn tệp, không phải mã nguồn nội tuyến.

## Tùy chọn {#options}

| Tùy chọn | Hành vi |
| --- | --- |
| `-e, --eval <code>` | Đánh giá mã JavaScript cục bộ với ngữ cảnh script của Xec |
| `--typescript` | Bật chuyển đổi TypeScript cho đánh giá nội tuyến/REPL; tệp `.ts` được xử lý bởi trình nạp |
| `--repl` | Khởi động trình đánh giá tương tác |
| `--watch` | Theo dõi tệp script và chạy lại trong một tiến trình mới khi có thay đổi |
| `-p, --param <key=value>` | Tham số tác vụ được đặt tên; lặp lại để truyền nhiều tham số |
| `-c, --config <path>` | Chọn tệp cấu hình tác vụ tường minh thay cho cơ chế tự tìm kiếm tệp dự án |
| `--dry-run` | Phiên bản tăng cường trên `main`: xem trước mà không nạp/đánh giá chương trình hoặc giá trị cấu hình có thể thực thi |
| `--verbose`, `--quiet` | Kiểm soát thông tin chẩn đoán của lệnh |

Chế độ theo dõi (`--watch`) áp dụng cho việc thực thi tệp, không áp dụng cho tác vụ được đặt tên hoặc `--eval`. Nó chạy lại chương trình; nó không cung cấp quyền sở hữu ứng dụng, kiểm tra trạng thái hay khôi phục (rollback). Hãy sử dụng trình quản lý runtime của ứng dụng khi các đảm bảo đó quan trọng.

Các cờ định dạng đầu ra chung không chuyển đổi đầu ra `console.log` tùy ý của script thành JSON có cấu trúc. Một chương trình dành cho tự động hóa nên tự xuất kết quả ổn định, đọc được bằng máy và sử dụng mã thoát khác 0 hoặc ném lỗi khi thất bại.

## Đối số của script {#script-arguments}

```bash
pnpm exec xec run .xec/scripts/report.ts -- --format json --limit 20
```

Dấu phân tách `--` ngăn không cho các cờ riêng của script bị Xec tiêu thụ. Script nhận các chuỗi còn lại thông qua `args` và ngữ cảnh script của nó; Xec không suy diễn lược đồ đối số của ứng dụng.

```typescript
// .xec/scripts/report.ts — run through xec, which supplies args.
console.log(JSON.stringify({ arguments: args }));
```

Các script chạy cục bộ ngay cả khi chúng chọn một target lệnh là SSH/container/pod. Chỉ những lệnh được gọi thông qua target đó mới chạy ở môi trường đích. Các thao tác hệ thống tệp và HTTP tùy ý vẫn diễn ra trong tiến trình JavaScript cục bộ.

## Tham số tác vụ {#task-parameters}

```bash
pnpm exec xec run report --format json --limit 20
pnpm exec xec run report -p format=json -p limit=20
pnpm exec xec run report -p 'tags=["api","worker"]'
```

Các giá trị nhận dạng boolean, số và JSON hợp lệ. Quy tắc trích dẫn (quoting) của shell vẫn được áp dụng; chuỗi JSON cần dấu ngoặc kép bên trong đối số đã được shell bọc nháy. Tên có dấu chấm giữ nguyên dưới dạng khóa nguyên văn thay vì tạo đối tượng lồng nhau. Các cặp `-p` tường minh được ưu tiên hơn tham số phân tích từ các token theo sau tác vụ. Các đối số tác vụ không tên sẽ bị từ chối.

Định nghĩa tham số của tác vụ kiểm soát giá trị bắt buộc, giá trị mặc định, kiểu dữ liệu và giới hạn. Một tham số được truyền vào không đồng nghĩa với việc cho phép coi nội dung của nó như mã nguồn shell. Xem [tham số tác vụ](../../configuration/tasks/simple-tasks.md#parameters).

## Ranh giới xem trước và phát hành {#preview-and-release-boundary}

Bản phát hành **0.12.0** không tuân thủ dry-run đối với việc thực thi script/eval và có cơ chế nội suy lệnh YAML thô không an toàn. Không sử dụng dry-run của bản phát hành đó như một đảm bảo không gây tác dụng phụ hoặc truyền dữ liệu đầu vào không đáng tin cậy vào các lệnh YAML của nó.

Trong **Xec 0.13.0**, `--dry-run` không nạp script, không đánh giá mã nội tuyến, không khởi động REPL, không phân giải target tác vụ, không chạy điều kiện và không khởi tạo nhà cung cấp bí mật (secret provider). Nếu cấu hình cần `${cmd:...}` hoặc giá trị từ nhà cung cấp bí mật, bản xem trước sẽ thất bại với lý do giá trị không xác định tường minh, ngay cả khi cấu hình đó từng được tin cậy trước đây. Bản xem trước tác vụ hiển thị các thao tác đã viết với giá trị chưa được đánh giá. Chúng không phải là biên nhận thực thi, kiểm tra độ sẵn sàng của target hay bản mô phỏng khôi phục.

```bash
pnpm exec xec run check --dry-run
pnpm exec xec run .xec/scripts/report.ts --dry-run
```

Hãy xác nhận rằng bản phát hành chứa các bản sửa lỗi đó đã được cài đặt trước khi dựa vào hành vi mới.

## Lỗi và kết quả {#errors-and-results}

Một tác vụ thất bại sẽ làm CLI thất bại. Mã thoát khác 0 của một lệnh đã hoàn tất được bảo toàn. Việc hủy bỏ hoặc mất xác nhận (acknowledgement) có thể để lại kết quả không xác định; hãy kiểm tra thao tác bên dưới trước khi thử lại một tác dụng phụ.

Phía gọi thư viện sử dụng `TaskManager.run()` và kiểm tra `TaskResult.success`. Lỗi tác vụ có thể được trả về dưới dạng kết quả thay vì bị reject như một Promise. Một script tự bắt lỗi và thoát bình thường tức là đã báo thành công cho bên gọi nó.

`run` được cài đặt bởi `RunCommand`, `TaskManager`, `TaskExecutor` và adapter dùng chung `ScriptLoader`. Cấu hình và tác vụ nằm trong `@xec-sh/ops`; không có `ScriptRunner` riêng biệt hay công cụ cấu hình trùng lặp riêng cho CLI.

## Xem thêm {#see-also}

- [Tác vụ](../../configuration/tasks/overview.md)
- [CLI, script và API thư viện](../../introduction/when-to-use.md)
- [Lệnh dự án](../custom/creating-commands.md)
- [Tham chiếu lệnh](../cli-reference.md)
