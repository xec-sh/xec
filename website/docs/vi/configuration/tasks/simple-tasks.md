---
sidebar_label: "Tác vụ đơn giản"
title: "Tác vụ lệnh và script"
description: "Cấu hình một lệnh hoặc script với tham số, target và giá trị mặc định thực thi rõ ràng"
slug: "/vi/docs/configuration/tasks/simple-tasks"
locale: "vi"
canonicalId: "configuration/tasks/simple-tasks"
canonicalSha256: "158e017b0ada8b91"
---

# Tác vụ đơn giản {#simple-tasks}

Một tác vụ đơn giản chỉ định một lệnh shell hoặc một tệp script. Hãy bắt đầu với một lệnh khi công cụ đã có sẵn hành vi bạn cần; dùng script khi thao tác cần dữ liệu có kiểu, rẽ nhánh logic hoặc cơ chế khôi phục tường minh.

Các bản sửa lỗi về an toàn và kế thừa được mô tả ở đây có trong **Xec 0.13.0**.
Hãy đọc [ranh giới phiên bản 0.12.0 đã phát hành](./overview.md#version-boundary) trước khi sử dụng tham số hoặc chạy thử (dry-run) trên bản phát hành đã cài đặt.

## Tác vụ lệnh {#command-tasks}

```yaml
version: "1.0"
tasks:
  version: node --version
  types:
    description: Type-check the current project
    command: pnpm typecheck
```

```bash
pnpm exec xec run types
```

`command` là mã nguồn shell đáng tin cậy. Các toán tử như pipe và chuyển hướng thuộc về mã nguồn đó; một tham số chứa `|`, `;` hoặc `$()` không có được quyền hạn tương tự trong bộ thực thi đã được gia cố bảo mật. Đối với các đối số chương trình tùy ý, script có thể sử dụng API `shell: false` của Core.

## Thuộc tính tác vụ {#task-properties}

| Thuộc tính | Quy ước |
| --- | --- |
| `description` | Văn bản trợ giúp hiển thị khi kiểm tra tác vụ |
| `command` hoặc `script` | Chỉ đúng một hình thức thực thi |
| `target` | Một tham chiếu target đã cấu hình hoặc có thể phân giải |
| `targets` | Các tham chiếu target phân biệt, chỉ dành cho tác vụ lệnh |
| `maxConcurrent` | Số nguyên dương giới hạn số lệnh chạy song song; mặc định là 8 |
| `workdir` | Thư mục làm việc của các lệnh trên target thực thi tương ứng |
| `env` | Biến môi trường tường minh được chuyển tiếp tới target đó |
| `timeout` | Thời gian chờ mỗi lệnh theo mili-giây hoặc chuỗi `ms`/`s`/`m`/`h`; giá trị 0 tắt giới hạn thời gian |
| `params` | Định nghĩa và xác thực tham số có tên |
| `private` | Ẩn khỏi danh sách hiển thị thông thường; không hạn chế quyền thực thi |

Thời gian chờ dự phòng của lệnh là 60 giây trừ khi bên gọi, tác vụ, target hoặc mặc định của bộ thực thi cung cấp giá trị khác. Một chuỗi số không kèm đơn vị được hiểu là mili-giây trong định nghĩa tác vụ; việc ghi rõ đơn vị giúp cấu hình dễ rà soát hơn.

## Chỉ định target {#target-specification}

```yaml
version: "1.0"
targets:
  hosts:
    staging:
      host: staging.example.net
      user: deploy
tasks:
  status:
    target: hosts.staging
    workdir: /srv/project
    timeout: 10s
    command: git status --short
```

Tham chiếu chọn nơi lệnh sẽ chạy. Nó không sao chép mã nguồn cục bộ lên máy đó, không cài đặt dependency hay cấp quyền truy cập. SSH sử dụng chính sách xác thực và khóa máy chủ đã khai báo.

Đối với nhiều máy, `targets` là danh sách các tham chiếu tường minh, không phải chuỗi ký tự đại diện (wildcard):

```yaml
version: "1.0"
tasks:
  versions:
    targets: [hosts.staging, hosts.test]
    maxConcurrent: 2
    command: node --version
```

Cả hai máy chủ được tham chiếu đều phải tồn tại trong cấu hình dự án. Tất cả target được phân giải trước khi quá trình thực thi bắt đầu. Các thao tác đã khởi chạy vẫn được chờ hoàn tất ngay cả khi một thao tác thất bại; việc chạy đồng thời chỉ thành công một phần sẽ được báo cáo là thất bại. Hãy dùng các tác vụ riêng biệt nếu cần cơ chế khôi phục theo từng target.

## Biến môi trường {#environment-variables}

```yaml
version: "1.0"
tasks:
  check:
    command: node --version
    env:
      NODE_ENV: test
    workdir: .
    timeout: 30s
```

Thứ tự ưu tiên lần lượt là target, tác vụ, bước (step), sau đó là môi trường tường minh của bên gọi. `process.env` cục bộ có sẵn để phân giải `${env.NAME}`, nhưng không tự động được sao chép sang máy chủ SSH, container hoặc pod. Chỉ cung cấp những giá trị mà thao tác từ xa cần. Thông tin xác thực (credentials) không được xuất hiện trong đối số lệnh hoặc ví dụ.

## Tham số {#parameters}

```yaml
version: "1.0"
tasks:
  report:
    params:
      - name: format
        type: enum
        values: [text, json]
        default: text
      - name: limit
        type: number
        min: 1
        max: 100
        default: 20
    command: node tools/report.js --format ${params.format} --limit ${params.limit}
```

`tools/report.js` là chương trình báo cáo của riêng dự án; Xec không cung cấp tệp này.

```bash
pnpm exec xec run report --format json --limit 10
pnpm exec xec run report -p format=json -p limit=10
```

Cơ chế xác thực hỗ trợ `string`, `number`, `boolean`, `array` và `enum`, cùng với mẫu chuỗi (pattern), giới hạn số, giới hạn phần tử/số lượng mảng, tham số bắt buộc và giá trị mặc định. Tham số của tác vụ được đặt tên rõ ràng. Tên CLI có dấu chấm là khóa nguyên văn (literal key), không phải trình tạo đối tượng; hãy truyền giá trị JSON khi chương trình cần đầu vào có cấu trúc.

## Tác vụ script {#script-tasks}

Giá trị `script` trỏ tới một tệp. Nó không chứa mã JavaScript nội tuyến:

```yaml
version: "1.0"
tasks:
  report:
    description: Collect a project report
    script: .xec/scripts/report.ts
```

Tệp chạy trong tiến trình Xec cục bộ thông qua bộ nạp script. Trong một script của tác vụ, `$target` cung cấp target đã chọn và các thiết lập lệnh mặc định. Biến `$` thông thường vẫn là Core engine chuẩn. Các lời gọi hệ thống tệp JavaScript và yêu cầu HTTP vẫn chạy tại máy cục bộ.

`workdir`, `env` và `timeout` cấu hình các lệnh chạy qua `$target`; chúng không phải là thay đổi toàn tiến trình hay giới hạn thời gian cho CPU, bộ đếm giờ hoặc lời gọi mạng của chính script đó. Hãy đặt một chương trình cần giới hạn thời gian tiến trình cứng (hard process deadline) phía sau một tác vụ lệnh.

## Xử lý lỗi {#error-handling}

Mã thoát khác 0 của lệnh làm tác vụ thất bại và giữ nguyên mã thoát đó. `onError.command` ở cấp tác vụ có thể chạy một lệnh dọn dẹp tường minh; `onError.emit` phát ra một sự kiện cục bộ của bộ thực thi cho các đối tượng đăng ký API. Nó không phải là một hệ thống truyền thông điệp (event broker) bên ngoài. Các trường tương tự dưới `onSuccess` chạy sau khi thành công trên nhánh `main` đã gia cố bảo mật.

Lỗi gốc vẫn được giữ hiển thị. Nếu trình xử lý lỗi của nó cũng thất bại, cả hai nguyên nhân đều được giữ lại. Lỗi cấu hình không kích hoạt trình xử lý lỗi. Không được dùng một lệnh dọn dẹp chung chung làm bằng chứng rằng một quá trình triển khai hoàn tất một phần đã được hoàn tác (rollback).

## Xem thêm {#see-also}

- [Hợp đồng tác vụ và ranh giới phát hành](./overview.md)
- [Tác vụ nhiều bước](./multi-step-tasks.md)
- [Nội suy cấu hình](../variables/overview.md)
- [Template literal của Core](../../core/execution-engine/template-literals.md)
