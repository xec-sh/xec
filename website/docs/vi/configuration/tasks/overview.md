---
title: "Tổng quan về Tasks"
description: "Các lệnh đặt tên sẵn và pipeline giới hạn, kèm hợp đồng thực thi và xử lý lỗi tường minh"
slug: "/vi/docs/configuration/tasks/overview"
locale: "vi"
canonicalId: "configuration/tasks/overview"
canonicalSha256: "49d6f595813e39bb"
---

# Tổng quan về Tasks {#tasks-overview}

Hãy sử dụng task khi một thao tác cần có một lệnh dự án ổn định: `xec run check`,
`xec run build`, hoặc `xec run report --format json`. Một task chỉ đặt tên cho các công cụ hiện có và
điều phối việc thực thi chúng. Nó không thay thế đồ thị dựng (build graph), bộ nhớ đệm, quy tắc di trú lược đồ (schema migration)
hay vòng đời dịch vụ của các công cụ đó.

Ví dụ, Xec quản lý chính repository này thông qua các lệnh và task trong `.xec`;
Turbo vẫn giữ quyền quản lý đồ thị build/test và cache của các gói. Omnitron quản lý các
ứng dụng mà nó vận hành. Hãy duy trì sự phân tách trách nhiệm này khi tự viết quy trình tự động hóa.

## Ranh giới phiên bản {#version-boundary}

CLI bản đã phát hành **0.12.0** có hỗ trợ tasks, nhưng bộ thực thi của nó tồn tại các lỗi quan trọng:
giá trị lệnh YAML được chèn trực tiếp dưới dạng văn bản shell thô, script task bỏ qua chế độ dry-run,
`fail-fast` có thể bỏ qua `alwaysRun`, và các giá trị mặc định của pipeline có thể bị mất. Không sử dụng phiên bản đó
để tiếp nhận tham số task không tin cậy hoặc để xem trước (preview) một thao tác có tác dụng phụ. Một chương trình TypeScript với các mảng tham số Core tường minh là ranh giới phù hợp
cho dữ liệu đầu vào không tin cậy trên bản phát hành đó.

Hợp đồng mô tả dưới đây có sẵn trong **Xec 0.13.0**. Hãy nâng cấp các bản cài đặt cũ hơn
trước khi dựa vào các đảm bảo về tham số, xem trước và dọn dẹp này.

## Cấu trúc Task cơ bản {#basic-task-structure}

Đặt các task trong `.xec/config.yaml`:

```yaml
version: "1.0"
tasks:
  version: node --version
  check:
    description: Check types, then run the package tests
    steps:
      - name: Types
        command: pnpm typecheck
      - name: Tests
        command: pnpm test
```

```bash
pnpm exec xec inspect tasks
pnpm exec xec run version
pnpm exec xec run check
```

Các lệnh này giả định rằng CLI đã được ghim trong dependencies của dự án và
gói phần mềm cung cấp sẵn các script `typecheck` và `test`. Tên task trần cũng có thể gọi trực tiếp
qua bộ điều phối CLI; `xec run <name>` sẽ giúp tránh nhập nhằng khi tên task có thể
trùng với lệnh tích hợp sẵn hoặc lệnh dự án khác.

## Các loại Task {#task-types}

Một task định nghĩa chính xác một hình thức thực thi:

| Hình thức | Ý nghĩa |
| --- | --- |
| `command: string` | Chương trình shell tin cậy, với các giá trị cấu hình đi qua ranh giới thoát ký tự (escaping) của Core |
| `script: path` | Tệp JavaScript/TypeScript cục bộ được nạp qua Xec; giá trị là đường dẫn tệp, không phải mã nhúng trực tiếp |
| `steps: [...]` | Một pipeline tuần tự hoặc song song có giới hạn gồm các lệnh, task lồng nhau và tệp script |

Hãy dùng script TypeScript cho rẽ nhánh phức tạp, xử lý dữ liệu có kiểu, gọi API bên ngoài hoặc
một thao tác cần đối chiếu lại trạng thái sau khi bị gián đoạn. Hãy dùng một
[lệnh dự án](../../commands/custom/creating-commands.md) động nếu cần một CLI riêng biệt với
các tùy chọn và hướng dẫn trợ giúp riêng. Các task YAML được thiết kế gọn nhẹ hơn các API đó một cách có chủ đích.

## Tham số và dữ liệu {#parameters-and-data}

```yaml
version: "1.0"
tasks:
  greet:
    params:
      - name: name
        type: string
        default: World
    command: printf 'Hello, %s\n' ${params.name}
```

```bash
pnpm exec xec run greet --name Engineer
pnpm exec xec run greet -p name=Engineer
```

Trong bộ thực thi đã được gia cố bảo mật, các tham số, giá trị môi trường, secret, đầu ra lệnh
và đầu ra của bước đã đăng ký luôn được giữ nguyên ở dạng dữ liệu. Một giá trị chứa `${cmd:...}` sẽ không bị
thực thi lại. Chỉ các mẫu biến (variable template) được tác giả khai báo trong cấu hình mới có thể tham chiếu đệ quy
đến các biến đã khai báo khác. Điều này không làm cho một cấu hình không tin cậy trở nên an toàn:
các lệnh nguyên văn và script trong đó vốn dĩ là mã có thể thực thi.

Các giá trị ghi đè từ môi trường như `XEC_VARS_NAME` luôn là dữ liệu nguyên văn ngay cả khi đi qua
tham chiếu biến và quá trình lưu/nạp lại. Chúng không thể chèn thêm định nghĩa task, profile hoặc
extension. Một tệp YAML profile riêng biệt cũng phải tuân thủ cùng chốt kiểm soát tin cậy thay thế lệnh (command-substitution) như cấu hình chính. Các lớp bảo vệ này đã được tích hợp trong bản 0.13.0.

Mảng sẽ mở rộng thành các tham số riêng biệt và phải nằm ngoài cặp dấu nháy nguyên văn.
Các giá trị vô hướng được đặt trong dấu nháy theo chuẩn POSIX/PowerShell thông thường đều được hỗ trợ. Các biểu thức mở rộng shell phức tạp, here-document và các vị trí nội suy đã thoát ký tự sẽ báo lỗi tường minh;
hãy chuyển logic đó vào một script và dùng mảng tham số tường minh.

## Phạm vi thực thi {#execution-scope}

Một pipeline truyền các thuộc tính `target`, `workdir`, `env` và `timeout` của lệnh xuống cho
các bước và task lồng nhau của nó. Một `target` khai báo tường minh ở cấp bước sẽ ghi đè target kế thừa;
tùy chọn từ bên gọi sẽ ghi đè mặc định của task. Việc chuyển tiếp biến môi trường chỉ bao gồm
cấu hình tường minh từ target/task/step/bên gọi. Các lệnh cục bộ vẫn kế thừa
môi trường của tiến trình cục bộ trong adapter local.

Một command task có thể cung cấp `targets` riêng biệt để chạy tỏa nhánh (fan-out). Mọi target đều được phân giải
trước khi lệnh bắt đầu; giới hạn đồng thời mặc định là 8. Thiết lập `maxConcurrent`
khi cần mức độ tỏa nhánh có giới hạn nhỏ hơn hoặc lớn hơn. `target` và `targets`
loại trừ lẫn nhau. Định nghĩa nhiều target trên script hoặc pipeline sẽ bị từ chối;
hãy gọi các task riêng cho từng target thay thế.

Một script chạy cục bộ. Các mặc định lệnh được kế thừa sẽ cấu hình cho handle `$target` của nó;
chúng không làm thay đổi `process.cwd()`, không biến đổi `process.env`, không di chuyển JavaScript sang
máy từ xa và cũng không áp đặt thời hạn (deadline) lên mã JavaScript tùy ý. Các bước script chạy cùng tiến trình,
bao gồm cả các script task lồng nhau, không thể chạy bên trong một pipeline song song.

## Hoàn tất và thất bại {#completion-and-failure}

CLI trả về mã thoát khác 0 khi task thất bại. API `TaskManager` trả về một
`TaskResult`; bên gọi phải kiểm tra `success` thay vì mặc định rằng một promise được giải quyết (resolved) đồng nghĩa với thành công.

```typescript
import { ConfigurationManager, TaskManager } from '@xec-sh/ops';

const manager = new TaskManager({ configManager: new ConfigurationManager() });
const result = await manager.run('check');
if (!result.success) {
  throw result.error ?? new Error('Project checks failed');
}
```

Kết quả pipeline giữ nguyên thứ tự và chỉ số gốc, ngay cả khi tên bị lặp hoặc các bước
kết thúc đồng thời. Các bước bị bỏ qua sẽ kèm theo lý do. `alwaysRun` thực hiện việc dọn dẹp
sau khi xảy ra lỗi; trong pipeline song song, nó sẽ đợi tất cả các bước đã bắt đầu chạy xong.
Việc dọn dẹp thành công không biến một thao tác đã thất bại thành thành công.

`failFast` dừng các công việc đang nằm trong hàng đợi; nó không hủy các công việc đã bắt đầu chạy. Việc thử lại tự động
chỉ giới hạn cho một lệnh đơn lẻ có mã thoát khác 0 được xác nhận. Hết thời gian chờ (timeout)
hoặc mất phản hồi không phải là bằng chứng cho thấy tác động chưa xảy ra. Việc phục hồi cho các thao tác trọng yếu
cần có hợp đồng trạng thái/quyền sở hữu riêng cho thao tác đó; một task pipeline thông thường
không cung cấp giao dịch bền vững (durable transactions) hay khôi phục tự động (rollback).

## Xem trước {#preview}

Trong Xec 0.13.0, `xec run <task> --dry-run` kiểm chứng cấu trúc của task và hiển thị
các thao tác đã khai báo mà không nạp script, không phân giải target, không đánh giá
điều kiện hay chạy các trình cung cấp giá trị thực thi được. Những giá trị yêu cầu chạy lệnh hoặc
đánh giá secret-provider trong quá trình nạp cấu hình sẽ bị từ chối tường minh.
Chúng được coi là chưa biết (unknown), không bị thay thế bằng các giá trị giả định.

Xem trước thành công nghĩa là quá trình xem trước đã hoàn tất. Nó không phải là biên nhận thực thi hay
bằng chứng rằng target có thể kết nối được. Hãy sử dụng phiên bản 0.13.0 trở lên cho hợp đồng xem trước này.

## Các giới hạn có chủ đích {#deliberate-limits}

Bộ thực thi task không triển khai `hooks`, `emits`, đăng ký sự kiện thông qua
`on`, `cache`, `schedule`, `template`, hay `dependsOn`. Xec 0.13.0 từ chối các
khóa này thay vì âm thầm bỏ qua chúng, và kiểu công khai `TaskDefinition` cũng không
quảng bá chúng (`@xec-sh/ops/config/types`). `TaskStep.parallel` cũng bị từ chối; quyền kiểm soát song song thuộc về
task chứa nó. Các trình xử lý đã triển khai như `register`, `onSuccess` của bước và `onSuccess`/`onError` của task vẫn khả dụng. Hãy sử dụng các bước tường minh, API thao tác sở hữu tương ứng,
bộ lập lịch bên ngoài và bộ nhớ đệm của công cụ build khi phù hợp.

`private` ẩn một task khỏi danh sách hiển thị thông thường. Nó không phải là cơ chế phân quyền: người gọi
biết tên vẫn có thể thực thi task đó.

## Xem thêm {#see-also}

- [Các task lệnh và script](./simple-tasks.md)
- [Thực thi pipeline và phục hồi](./multi-step-tasks.md)
- [Lệnh `run`](../../commands/built-in/run.md)
- [Chọn giữa CLI, scripts, tasks hoặc thư viện API](../../introduction/when-to-use.md)
