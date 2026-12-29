---
title: "watch"
description: "Theo dõi các thư mục trong phạm vi chỉ định và chạy lệnh, tác vụ hoặc script"
slug: "/vi/docs/commands/built-in/watch"
locale: "vi"
canonicalId: "commands/built-in/watch"
canonicalSha256: "6b3ef19a55d62c93"
---

# watch {#watch}

Theo dõi tệp trên đích thực thi cục bộ, SSH, Docker hoặc Kubernetes và chạy một hành động khi phát hiện thay đổi. Hãy chỉ định một thư mục mã nguồn nhỏ thay vì toàn bộ cây thư mục làm việc khi các tệp sinh ra và thư viện phụ thuộc không liên quan.

## Cú pháp {#synopsis}

```bash
xec watch <target> [paths...] [options]
```

## Tham số {#arguments}

- `<target>`: `local`, `hosts.name`, `containers.name` hoặc `pods.name`.
- `[paths...]`: các thư mục cần theo dõi; mặc định là thư mục hiện tại.

## Tùy chọn {#options}

| Tùy chọn | Ý nghĩa |
| --- | --- |
| `--command <command>` | Thực thi một lệnh shell trên đích đã chọn. |
| `--task <task>` | Chạy một tác vụ Xec đã cấu hình. |
| `--script <script>` | Thực thi một script JavaScript hoặc TypeScript thông qua Xec. |
| `--pattern <pattern>` | Bao gồm mẫu tên tệp cơ sở (basename); có thể lặp lại nhiều lần. |
| `--exclude <pattern>` | Loại trừ đường dẫn; ngữ nghĩa phụ thuộc vào đích thực thi bên dưới. |
| `-d, --debounce <ms>` | Trì hoãn hành động sau một loạt thay đổi liên tiếp; mặc định `300`. |
| `--initial` | Chạy một lần sau khi trình theo dõi sẵn sàng. |
| `--poll` | Sử dụng cơ chế thăm dò (polling) hệ thống tệp cho đích **cục bộ** (`local`). |
| `--interval <ms>` | Chu kỳ thăm dò cục bộ hoặc chu kỳ dự phòng từ xa; mặc định `1000`. |
| `-p, --profile <profile>` | Chọn một hồ sơ (profile) cấu hình. |
| `-i, --interactive` | Hỏi tương tác để chọn đích, đường dẫn và hành động. |
| `-c, --config <path>` | Chọn một tệp cấu hình. |
| `--dry-run` | In ra đích, đường dẫn và hành động đã chọn mà không khởi chạy chúng. |
| `--quiet`, `--verbose` | Kiểm soát đầu ra chẩn đoán. |

Chỉ cung cấp một hành động: `--command`, `--task` hoặc `--script`.

## Ví dụ {#examples}

```bash
xec watch local src --pattern '*.ts' --command 'pnpm test'
xec watch local src --script ./scripts/build.ts --initial
xec watch local src styles --pattern '*.ts' --pattern '*.css' --task build
xec watch local src --poll --interval 1000 --command 'pnpm build'
xec watch hosts.dev /app/src --command 'systemctl reload myapp'
xec watch containers.app /src --pattern '*.js' --command 'npm run build'
xec watch pods.frontend /app --exclude node_modules --task reload
xec watch local --interactive
```

## Cú pháp mẫu {#pattern-syntax}

`--pattern` khớp với **tên tệp cơ sở (basename)**, không phải toàn bộ đường dẫn tương đối. Hãy sử dụng các mẫu `*` và `?` đơn giản, ví dụ `*.ts` hoặc `config?.json`. Lặp lại tùy chọn này để khớp nhiều loại tệp. Mở rộng dấu ngoặc nhọn (brace expansion) và glob đường dẫn đệ quy không thuộc quy ước khớp mẫu được hỗ trợ.

Trong mã nguồn hiện tại, mọi dấu câu trong mẫu tên tệp ngoài `*` và `?` đều được so khớp theo nghĩa đen. Ví dụ, mẫu `*.ts` khớp với `report.ts` và bỏ qua `reports`.

Một đường dẫn vị trí cục bộ như `src/**/*.ts` sẽ chọn `src` làm thư mục gốc theo dõi và khớp đệ quy đoạn tên tệp cơ sở cuối cùng. Nên ưu tiên chỉ định thư mục gốc tường minh kèm `--pattern '*.ts'`; cách này cũng làm rõ phạm vi được quét.

## Mẫu loại trừ {#exclude-patterns}

Đối với theo dõi cục bộ, mẫu loại trừ là các đoạn chuỗi đường dẫn nguyên văn. Hãy dùng `node_modules`, `.git`, `dist` hoặc `.test.`; `**/*.test.*` không phải là glob loại trừ cục bộ.

```bash
xec watch local src --exclude .test. --exclude generated --task build
```

Trên các đích từ xa, mẫu loại trừ được truyền cho `inotifywait --exclude`, vốn dùng biểu thức chính quy để khớp. Cơ chế dự phòng từ xa dựa trên `stat` không cung cấp sự kiện loại trừ ở cấp từng tệp.

## Các loại hành động {#action-types}

Lệnh (command) chạy trên đích đã chọn. Script sử dụng bộ nạp script của Xec với đích đã chọn và bộ thực thi trong ngữ cảnh của nó. Tác vụ (task) sử dụng định nghĩa tác vụ đã cấu hình trong dự án. Khi hành động thất bại, lỗi sẽ được báo cáo và quá trình theo dõi vẫn tiếp tục.

## Chống dội (Debouncing) {#debouncing}

Các thay đổi xảy ra trong khoảng thời gian tĩnh sẽ được gộp thành một lần lên lịch hành động. Khoảng thời gian dài hơn giúp giảm tải khi lưu nhiều tệp cùng lúc:

```bash
xec watch local src --task build --debounce 1000
```

Debouncing không phải là bộ lập lịch build: một thay đổi đến sau có thể khởi chạy hành động mới trong khi hành động trước vẫn đang chạy. Các quy trình làm việc cần tuần tự hóa hoặc điều phối bản dựng nên quản lý chính sách đó thông qua [API luồng công việc Ops](../../ops/workflow.md).

## Thăm dò (Polling) so với trình theo dõi gốc {#polling-vs-native-watchers}

Theo dõi cục bộ gốc sử dụng `fs.watch` của Node và phụ thuộc vào thông báo của hệ điều hành. Chọn `--poll` đối với hệ thống tệp mà các thông báo đó không đáng tin cậy. Polling quét các thư mục gốc đã chọn theo từng chu kỳ và quan sát định danh tệp, kích thước cùng siêu dữ liệu chỉnh sửa; nó có thể phát hiện thay thế nguyên tử ngay cả khi trình ghi giữ nguyên thời gian chỉnh sửa.

Polling tiêu tốn chi phí thao tác hệ thống tệp tỷ lệ thuận với số lượng tệp được chọn. Nó không quan sát được các thay đổi được tạo ra rồi bị xóa hoàn toàn giữa hai lượt quét. Cả hai chế độ đều không phải là nhật ký sự kiện bền vững.

## Triển khai theo dõi từ xa {#remote-watching-implementation}

Các đích SSH, Docker và Kubernetes chạy `inotifywait` thông qua bộ thực thi lệnh của chính đích đó. Khi công cụ này không khả dụng, shell từ xa sẽ chuyển sang phương án dự phòng là so sánh thời gian chỉnh sửa tệp lớn nhất. `--interval` được làm tròn đến số giây nguyên, tối thiểu là một giây. Cả hai biến thể GNU và BSD `stat` đều được hỗ trợ.

Phương án dự phòng này báo cáo thay đổi ở cấp thư mục, không phải một chuỗi đầy đủ không mất dữ liệu các thao tác thêm và xóa tệp; một thay đổi không làm thay đổi thời gian chỉnh sửa lớn nhất có thể sẽ không được phát hiện. `--poll` chọn backend `FileWatcher` cục bộ và không ép dùng phương thức truyền tải từ xa khác. Không có cam kết tự động kết nối lại khi tiến trình theo dõi từ xa hoặc kết nối gặp sự cố.

## Xử lý lỗi {#error-handling}

Trình theo dõi cục bộ chỉ chuyển sang trạng thái sẵn sàng khi mọi thư mục gốc đều đã được tiếp nhận hợp lệ. Đường dẫn gốc bị thiếu hoặc không đọc được sẽ gây lỗi trước khi có thông báo sẵn sàng hoặc hành động khởi tạo. Lỗi trình theo dõi phát sinh về sau hoặc việc đóng bất ngờ sẽ làm lệnh chạy nền trước thất bại và giải phóng tài nguyên theo dõi của nó. Lỗi từ hành động được tách biệt: chúng được ghi nhật ký trong khi trình theo dõi vẫn tiếp tục quan sát.

## Xử lý tín hiệu {#signal-handling}

Tín hiệu `SIGINT` hoặc `SIGTERM` đầu tiên sẽ hủy lệnh và chờ các hành động thuộc quyền sở hữu của nó cũng như trình theo dõi hoàn tất dọn dẹp. Xec báo cáo thời gian dọn dẹp đã trôi qua. Tín hiệu kết thúc thứ hai sẽ ép buộc thoát tường minh; điều này có thể khiến việc dọn dẹp chưa hoàn tất. Không có trình xử lý nạp lại cấu hình theo `SIGUSR1`.

## Mã thoát {#exit-codes}

Mã trạng thái thoát là `130` sau `SIGINT` và `143` sau `SIGTERM`. Chạy thử (`--dry-run`) thành công trả về `0`; lỗi thiết lập hoặc lỗi lúc chạy của trình theo dõi sử dụng chung [mã thoát CLI](../cli-reference.md#exit-codes), bao gồm `10` cho đường dẫn không tồn tại và `11` cho lỗi từ chối quyền truy cập.

## Cấu hình {#configuration}

Các giá trị mặc định của lệnh được đặt dưới khóa `commands.watch` trong `.xec/config.yaml`:

```yaml
commands:
  watch:
    debounce: 300
    poll: false
    interval: 1000
    initial: false
```

## Theo dõi bằng lập trình {#programmatic-watching}

Trình theo dõi dùng chung được cung cấp từ `@xec-sh/loader/watch`. Các giá trị mặc định của nó khác với CLI: thời gian debounce là `200` ms, chỉ theo dõi phần mở rộng của script và loại trừ `node_modules`, `.git`, `dist`, `coverage` và `.turbo`. Đặt `extensions: []` để quan sát mọi loại tệp. `ignore` chứa các đoạn chuỗi đường dẫn nguyên văn.

Trong mã nguồn hiện tại, cả trình theo dõi dùng thông báo của hệ thống và trình theo dõi dùng cơ chế thăm dò đều đối chiếu các đoạn này với đường dẫn tương đối tính từ từng thư mục gốc đã chọn. Nếu bạn chỉ định rõ `dist/src`, bộ lọc mặc định sẽ bao gồm `dist/src/index.ts` và vẫn loại trừ `dist/src/dist/generated.ts`.

```typescript
import { FileWatcher } from '@xec-sh/loader/watch';

const watcher = new FileWatcher(['src', 'styles'], {
  poll: true, pollInterval: 1000, extensions: [],
});
watcher.on('change', event => console.log(event.type, event.relativePath));
watcher.on('error', error => { console.error(error); process.exitCode = 1; });
watcher.once('ready', () => console.log('All roots are watched'));
watcher.start();
// The owner later calls watcher.close().
```

Gắn các trình lắng nghe trước khi gọi `start()`. `ready` nghĩa là mọi thư mục gốc đã chọn đều đang được theo dõi; `error` đóng trình theo dõi và `close` báo hiệu ranh giới vòng đời đó. Các sự kiện chứa `path` tuyệt đối và `relativePath` tương đối so với thư mục gốc theo dõi. `persistent` mặc định là `true`; chỉ đặt `false` cho trình theo dõi nền không được giữ tiến trình tiếp tục sống. `close()` có tính lũy đẳng (idempotent). Gọi khởi chạy trên trình theo dõi đã chạy không tạo thêm đăng ký trùng lặp; trình theo dõi đã đóng không thể khởi chạy lại.

Bên gọi tự chịu trách nhiệm cho bất kỳ lần build khởi tạo nào. Trình theo dõi không tự tổng hợp sự kiện thay đổi tệp ban đầu và cũng không tuần tự hóa các trình xử lý sự kiện bất đồng bộ.

## Lệnh liên quan {#related-commands}

- [run](run.md): thực thi script và tác vụ.
- [on](on.md): thực thi lệnh trên máy chủ SSH.
- [in](in.md): thực thi lệnh bên trong container hoặc pod.
- [logs](logs.md): kiểm tra nhật ký của đích thực thi.
