---
title: "Tham chiếu CLI"
description: "Cú pháp lệnh đã cài đặt, phạm vi tùy chọn, biến môi trường và quy ước xử lý lỗi"
slug: "/vi/docs/commands/cli-reference"
locale: "vi"
canonicalId: "commands/cli-reference"
canonicalSha256: "a5f00d64443b2d45"
---

# Tham chiếu CLI {#cli-reference}

Hãy sử dụng CLI được ghim theo dự án, ví dụ `pnpm exec xec`. Các ví dụ bên dưới giả định cách cài đặt đó. Tên và bí danh của các lệnh tích hợp sẵn được khai báo trong `apps/xec/src/utils/command-manifest.ts`; mỗi lệnh tự quản lý lược đồ tùy chọn gốc (native) của riêng mình.

## Cú pháp {#synopsis}

```bash
xec [root-options] <command> [command-options] [arguments]
xec [root-options] run <script-file> -- [script-arguments]
xec [root-options] run <task-name> [task-parameters]
xec [root-options] -- <executable> [arguments]
```

Cách gọi tắt tác vụ (`xec check`) chỉ khả dụng khi không có lệnh đã đăng ký nào giữ tên đó. `deploy`, `build` và `test` là các định nghĩa thuộc dự án, không phải quy trình tích hợp sẵn. Hãy kiểm tra phần trợ giúp hoặc định nghĩa tác vụ trong dự án trước khi sử dụng chúng.

## Tùy chọn toàn cục {#global-options}

| Tùy chọn | Ý nghĩa |
| --- | --- |
| `-h, --help` | Hiển thị trợ giúp của lệnh gốc hoặc lệnh được chọn |
| `-V, --version` | Hiển thị phiên bản CLI đã cài đặt |
| `--cwd <path>` | Đặt thư mục làm việc trước khi khám phá và thực thi |
| `-v, --verbose` | Bật thông tin chẩn đoán chi tiết |
| `-q, --quiet` | Ẩn các nội dung trình bày không thiết yếu của Xec |
| `--no-color` | Tắt hiển thị màu sắc |
| `-e, --eval <code>` | Đánh giá mã trong runtime script của Xec |
| `--repl` | Mở runtime script tương tác |

### Phạm vi tùy chọn {#output-control}

Đặt các tùy chọn gốc trước từ khóa lệnh. Cờ ngắn có thể mang ý nghĩa khác nhau bên trong từng lệnh: `-v` ở cấp gốc nghĩa là verbose; `logs -v` nghĩa là đảo ngược bộ lọc. Chế độ im lặng (`--quiet`) không thể chặn đầu ra tùy ý do mã dự án phát ra.

```bash
xec --version
xec --cwd ./project config validate
xec -e 'console.log(process.version)'
xec -- node --version
```

Đối với thực thi cục bộ tường minh, `xec -- <executable> [arguments]` bảo toàn nguyên vẹn từng tham số dưới dạng dữ liệu. Khoảng trắng, dấu ngoặc kép, ký hiệu đô la và toán tử shell không bị diễn giải lại. Hãy yêu cầu chạy shell tường minh khi đó mới là thao tác mong muốn, ví dụ `xec -- sh -c 'printf "%s\\n" hello | wc -l'` trên POSIX. Mã nguồn hiện tại bỏ qua bước khám phá lệnh/cấu hình dự án cho dạng gọi này và không bao giờ tự đoán máy chủ, container hay pod. Hãy dùng `on` hoặc `in` cho thực thi từ xa. Các hiệu chỉnh về argv và khám phá này mới hơn bản npm 0.12.0.

## Tùy chọn lệnh {#command-options}

Sử dụng `xec <command> --help` và trợ giúp lệnh con để xem lược đồ đã cài đặt. `--config`, `--profile`, `--dry-run` và `--output` không phải là các cờ gốc. Việc hỗ trợ và phạm vi tác dụng của chúng thuộc về thao tác được chọn.

```bash
xec config --config .xec/preview.yaml validate
xec config --output json validate
xec on hosts.staging node --version --timeout 30s
xec copy --recursive ./assets/ hosts.staging:/srv/example/assets/
```

### Xử lý đồng thời {#parallel-execution}

`copy` nhận đúng hai điểm đầu cuối và không có tùy chọn `--timeout`. `on` chạy tuần tự trừ khi có `--parallel`; giới hạn đồng thời mặc định của nó là 10. `copy` dùng giới hạn 4 khi được yêu cầu sao chép song song. Các giới hạn mô tả lượng công việc đồng thời, không phải cam kết tăng tốc tuyến tính.

### Script {#2-script-file-execution}

```bash
xec run .xec/scripts/report.ts -- --format json
xec run hello --message 'Hello from a task'
xec run hello -p message=Hello
```

### Tham số tác vụ {#3-task-execution}

Các ví dụ về tác vụ yêu cầu một tác vụ `hello` đã khai báo kèm tham số `message`. Các tham số script không xác định được chuyển tiếp thẳng; tham số tác vụ phải được đặt tên và được kiểm tra hợp lệ theo định nghĩa tác vụ. Tham số tác vụ tên là `profile` không phải là bộ chọn hồ sơ cấu hình. Hãy chọn cấu hình tác vụ bằng `XEC_PROFILE`.

Tệp `.ts`, `.js` hoặc `.mjs` cũng có thể được gọi trực tiếp. Script thực thi cục bộ với `args`, `argv`, `$` và các tiện ích script được tài liệu hóa. Bộ thực thi của nó quyết định nơi các lệnh shell chạy. Quá trình biên dịch TypeScript sử dụng bộ nạp của Xec; không cần khởi chạy riêng qua `tsx` hay `ts-node`.

### Lệnh động {#5-dynamic-commands}

Dự án quản lý các lệnh riêng trong `.xec/commands/`. Hàm đăng ký được xuất từ các tệp này nhận vào đối tượng chương trình Commander gốc. Hãy đặt phần kiểm tra hợp lệ và trợ giúp trong lược đồ đó, và gọi các API Core/Ops công khai trong hàm xử lý hành động. Một lệnh động là mã chương trình được tin cậy và có thể gây hiệu ứng ngay trong quá trình nạp module; `--help` hoặc cờ `--dry-run` tùy chỉnh không phải là một sandbox tổng quát.

## Thứ tự ưu tiên cấu hình {#configuration-precedence}

Các lớp cấu hình, theo thứ tự từ thấp đến cao, gồm: nền tảng tích hợp sẵn, tệp toàn cục, tệp dự án, tệp `XEC_CONFIG` bổ sung, các giá trị `XEC_*`, hồ sơ đang kích hoạt. Sau đó các tùy chọn lệnh tường minh được áp dụng bởi chính lệnh CLI sở hữu chúng. Tham số tác vụ là một không gian tên gọi lệnh tách biệt.

### Giá trị mặc định của CLI và lệnh {#1-command-line-options}

Mã nguồn hiện tại phân giải các giá trị mặc định của lệnh từ chính lược đồ thực tế của lệnh đó: giá trị CLI tường minh thắng cấu hình, cấu hình thắng giá trị mặc định của trình phân tích cú pháp. Nó giữ lại các giá trị tường minh `false`, `0` và chuỗi rỗng, đồng thời từ chối các khóa không xác định. Các hiệu chỉnh này chưa có trong npm 0.12.0; trên bản phát hành đó hãy truyền tường minh các giá trị quan trọng. Xem [các trường cấu hình](../configuration/config-file.md#commands-section).

## Biến môi trường {#environment-variables}

| Biến | Ý nghĩa |
| --- | --- |
| `XEC_HOME_DIR` | Thư mục cấu hình toàn cục thay cho `~/.xec` |
| `XEC_CONFIG` | Tệp cấu hình bổ sung, ưu tiên cao hơn tệp dự án |
| `XEC_PROFILE` | Hồ sơ cấu hình đang kích hoạt |
| `XEC_COMMANDS_PATH` | Các thư mục chứa lệnh động bổ sung |
| `XEC_DEBUG` | Thông tin chẩn đoán bổ sung trong hệ thống con tương ứng |
| `XEC_NO_INTERACTIVE` | Tắt các prompt khởi tạo; các lần chạy không qua terminal cũng không thể mở prompt |
| `NO_COLOR`, `FORCE_COLOR=0` | Các biến điều khiển màu sắc tiêu chuẩn |

Ghi đè theo đường dẫn sử dụng chữ thường và thay thế mọi dấu gạch dưới bằng dấu chấm: `XEC_VARS_APP_NAME=web` có nghĩa là `vars.app.name = 'web'`. Giá trị vẫn giữ nguyên kiểu chuỗi. Không có các biến điều khiển thực thi phổ quát nào tên là `XEC_TIMEOUT`, `XEC_PARALLEL`, `XEC_SHELL` hay `XEC_VERBOSE`. Hãy sử dụng các tùy chọn thực sự của lệnh hoặc thiết lập của đích/tác vụ.

```bash
XEC_PROFILE=staging xec run check
XEC_VARS_APP_NAME=example xec config get vars.app.name
XEC_CONFIG=.xec/override.yaml xec config validate
```

Các phép gán này dùng cú pháp shell POSIX. Trên Windows, hãy thiết lập biến môi trường của tiến trình theo cú pháp của shell đang gọi; Xec không viết lại shell của máy chủ.

## Xem trước và đầu ra cho máy {#preview-and-machine-output}

Một lần chạy thử (`--dry-run`) được hỗ trợ phải xác định rõ những gì đã biết mà không thực thi hiệu ứng. Mã nguồn hiện tại từ chối việc thay thế lệnh trong cấu hình khi chạy thử; các bản xem trước cho script/eval không đánh giá chương trình và do đó không thể liệt kê các hiệu ứng của nó. `new` từ chối tường minh các bản xem trước không được hỗ trợ thay vì ghi tệp đằng sau cờ `--dry-run`. Những cơ chế bảo vệ này mới hơn bản npm 0.12.0.

Chỉ sử dụng đầu ra có cấu trúc ở nơi lệnh có định nghĩa kết quả có cấu trúc. `xec config --output json validate` trả về `valid`, `errors` và `warnings`. Không phân tích cú pháp văn bản có màu sắc như một biên nhận triển khai hoặc giả định một cờ output chung sẽ tuần tự hóa mọi thứ mà script dự án in ra.

### Phát hành workspace {#workspace-release}

Sau khi [đăng ký lệnh](../ops/release.md#use-the-library-in-another-workspace), chạy `pnpm exec xec release --help`. Chỉ chọn một thao tác cho mỗi lần gọi lệnh.

| Thao tác | Hiệu ứng khi được xác nhận |
| --- | --- |
| `--list-packages` | In danh mục gói công khai theo thứ tự phụ thuộc. Không cần phiên bản hay xác nhận. |
| `--prepare` | Commit phiên bản, build, xác minh gói lưu trữ (archive) và tạo thẻ cục bộ. Thêm `--offline` để dùng thư viện phụ thuộc đã cache. |
| `--push` | Đẩy nhánh đã cấu hình và đúng thẻ đó một cách nguyên tử. |
| `--ship` hoặc `--resume` | Yêu cầu CI đẩy mã đã cấu hình hoàn tất, đối soát việc tải lên registry và xác minh GitHub. Chỉ thêm `--managed-registry` cho việc xuất bản lên Omnitron. |
| `--github-only` | Xác minh toàn bộ các bản tải lên hiện có và khôi phục GitHub. Chỉ thao tác này chấp nhận `--workspace <path>`. |

Cung cấp phiên bản chính xác không có chữ `v` đứng đầu. Dùng `--dry-run` để xem kế hoạch cục bộ và `--yes` để thực hiện thao tác đã chọn. Kế hoạch không truy vấn các dịch vụ từ xa. Giữ nguyên cùng một [mốc ghi chú phát hành](../ops/release.md#changelog-and-release-notes) xuyên suốt các lần xuất bản và khôi phục.

## Mã thoát {#exit-codes}

Trình xử lý lỗi dùng chung ánh xạ các lỗi đã nhận diện như sau. Lỗi phân tích cú pháp gốc, lỗi ném ra thông thường và mã thoát tường minh của dự án có thể có nguồn gốc khác; chỉ riêng mã `1` không phân loại được kết quả từ xa của một thao tác.

| Mã | Ý nghĩa |
| --- | --- |
| 0 | Lệnh hoàn tất thành công |
| 1 | Lỗi chung hoặc chưa được phân loại |
| 2 | `ValidationError` |
| 3 | `ConfigurationError` |
| 4 | `ModuleError` |
| 5 | `TaskError` |
| 6 | `RecipeError` |
| 7 | `NetworkError` |
| 8 | `FileSystemError` |
| 9 | `TimeoutError` |
| 10 | `ENOENT` |
| 11 | `EACCES` |
| 12 / 13 | `ENOTDIR` / `EISDIR` |
| 130 / 143 | Bị hủy bởi `SIGINT` / `SIGTERM` |

Một lệnh con đã hoàn tất vẫn giữ nguyên mã thoát khác 0 của nó, kể cả ở chế độ im lặng. Đối với lệnh trực tiếp thành công, stdout và stderr giữ nguyên luồng và khoảng trắng; chế độ im lặng ẩn cả hai luồng đã thu thập. Các lệnh thất bại sử dụng stderr cho thông tin chẩn đoán. Mã nguồn hiện tại bao gồm bản xem trước đã được ẩn thông tin nhạy cảm (redacted) của từng luồng thu thập được, giới hạn ở 16 KiB và đánh dấu cắt bớt tường minh. Lỗi dạng JSON/YAML giữ lại `exitCode`, `signal`, `stdout`, `stderr` và `outputTruncated` khi khả dụng; chế độ debug không chèn thêm văn bản xung quanh tài liệu đó. Các nguyên nhân từ lệnh lồng nhau dùng cùng cơ chế xem trước này. Điều này khắc phục lỗi thiếu đầu ra/trạng thái trong npm 0.12.0. Giới hạn này áp dụng cho hiển thị chẩn đoán, không phải quy ước thu thập kết quả của Core.

### Hủy bỏ {#cancellation}

Mã nguồn hiện tại hủy bỏ phạm vi thực thi đang sở hữu khi nhận tín hiệu kết thúc đầu tiên và chờ quá trình dọn dẹp hoàn tất. Thời hạn riêng của thao tác vẫn có hiệu lực. Tín hiệu thứ hai sẽ ép buộc thoát và báo cáo quá trình dọn dẹp chưa hoàn tất. Luồng hủy bỏ phối hợp này mới hơn bản phát hành 0.12.0.

Ưu tiên trả về hoặc ném lỗi từ script hơn là gọi `process.exit()`, vốn bỏ qua bước dọn dẹp được chờ sẵn. Việc hủy bỏ cục bộ hoặc mất kết nối truyền tải không chứng minh rằng một thay đổi từ xa đã được hoàn tác. Hãy đối soát trạng thái của đích thực thi trước khi thử lại thao tác đó.

## Xử lý sự cố {#debugging-and-troubleshooting}

```bash
xec --version
xec <command> --help
xec config validate
xec inspect tasks
XEC_DEBUG=true xec <command> --help
```

Thay `<command>` bằng lệnh bạn đang chẩn đoán. So sánh phiên bản đã cài đặt và trợ giúp của nó với tệp lockfile của dự án. Không xóa bộ nhớ đệm dùng chung hay khởi động lại dịch vụ chỉ để chẩn đoán việc phân tích cú pháp lệnh.

### Đo lường hiệu năng {#performance-profiling}

Đối với báo cáo độ trễ, hãy ghi lại lệnh, phiên bản đã cài đặt, runtime, nền tảng, trạng thái cache nguội/ấm và kết quả đo lặp lại nhiều lần. Không có bảo đảm chung nào về số mili-giây hay bộ nhớ cho quá trình bắt tay SSH, biên dịch module hay khám phá dự án.

## Xem thêm {#see-also}

- [Chọn giao diện lệnh](./overview.md)
- [Tệp cấu hình](../configuration/config-file.md)
- [Run](./built-in/run.md)
- [Lệnh tùy chỉnh](./custom/creating-commands.md)
- [Script khả chuyển](../introduction/portable-scripts.md)
