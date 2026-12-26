---
title: "Tác vụ nhiều bước"
description: "Kết hợp các tác vụ với thứ tự dự đoán được, song song có giới hạn, dọn dẹp tường minh và kết quả lỗi"
slug: "/vi/docs/configuration/tasks/multi-step-tasks"
locale: "vi"
canonicalId: "configuration/tasks/multi-step-tasks"
canonicalSha256: "deaf81ff55532efd"
---

# Tác vụ nhiều bước {#multi-step-tasks}

Một pipeline điều phối các lệnh thuộc về cùng một thao tác. Nó có thể dừng các công việc đang chờ
sau khi gặp lỗi và chạy phần dọn dẹp tường minh. Nó không cung cấp giao dịch bền vững,
khôi phục dịch vụ tự động hoặc phân phối chính xác một lần.

Hợp đồng thực thi đã sửa dưới đây có trong **Xec 0.13.0**. Phiên bản đã phát hành
0.12.0 làm mất một số giá trị mặc định kế thừa và có thể bỏ qua `alwaysRun` sau khi fail-fast;
xem [ranh giới phiên bản](./overview.md#version-boundary).

## Cấu trúc nhiều bước cơ bản {#basic-multi-step-structure}

```yaml
version: "1.0"
tasks:
  check:
    description: Validate this package
    timeout: 2m
    steps:
      - name: Type-check
        command: pnpm typecheck
      - name: Test
        command: pnpm test
```

Các bước mặc định chạy tuần tự. Lệnh tiếp theo chỉ bắt đầu sau khi lệnh trước đó
kết thúc. `timeout` áp dụng cho từng lệnh, không áp dụng cho toàn bộ pipeline.

## Các loại bước {#step-types}

Một bước chọn chính xác một trong các trường `command`, `task`, hoặc `script`:

```yaml
version: "1.0"
tasks:
  types:
    command: pnpm typecheck
  check:
    steps:
      - name: Reuse the type check
        task: types
      - name: Test
        command: pnpm test
      - name: Write the report
        script: .xec/scripts/report.ts
        args: [--format, json]
```

Tệp báo cáo là một script thuộc sở hữu của dự án. Các tác vụ lồng nhau kế thừa tham số, sau đó
áp dụng giá trị mặc định của riêng chúng cho các giá trị bị thiếu. Thiếu tham số bắt buộc, chu trình
và lồng nhau quá mười tác vụ sẽ báo lỗi tường minh. Tham số script là các chuỗi được truyền
qua ngữ cảnh script của Xec; một tác vụ lồng nhau nhận tham số chứ không nhận `args`.

## Phạm vi thực thi {#execution-scope}

Target, môi trường, thư mục làm việc và thời gian chờ lệnh của tác vụ chứa nó
sẽ truyền vào các bước và tác vụ lồng nhau. `step.target` chọn một target khác cho
bước đó; `step.env` ghi đè môi trường của tác vụ, và môi trường của bên gọi có
mức ưu tiên cao nhất. Một bước không tự định nghĩa `workdir` hoặc `timeout` riêng. Các tùy chọn
kế thừa từ bên gọi cũng được ưu tiên hơn giá trị mặc định của tác vụ lồng nhau. Hãy dùng một tác vụ
cấp cao nhất riêng biệt hoặc một handle thực thi TypeScript tường minh khi cần một phạm vi tách biệt.

`step.targets` hỗ trợ phân tán lệnh song song có giới hạn. Không thể kết hợp nó với một
target đơn lẻ, một bước script/tác vụ lồng nhau, hoặc các trình xử lý khôi phục dạng đối tượng. Hãy kết hợp
các tác vụ riêng theo từng target khi việc khôi phục phụ thuộc vào máy đã gặp lỗi.

## Thực thi có điều kiện {#conditional-execution}

```yaml
version: "1.0"
tasks:
  check:
    params:
      - name: tests
        type: boolean
        default: true
    steps:
      - command: pnpm typecheck
      - command: pnpm test
        when: '${params.tests} == true'
```

Một điều kiện có thể là boolean, số, hoặc chuỗi biểu thức; giá trị số 0 là false.
Một điều kiện false ghi nhận bước đó là đã bỏ qua. Một biểu thức sai cú pháp hoặc giá trị chưa phân giải được
là một lỗi, không phải một lần bỏ qua thành công. Các điều kiện sử dụng trình đánh giá biểu thức của cấu hình;
chúng không thực thi JavaScript hoặc lệnh shell tùy ý.

## Đầu ra đã đăng ký {#registered-output}

```yaml
version: "1.0"
tasks:
  revision:
    steps:
      - command: git rev-parse --short HEAD
        register: revision
      - command: printf 'Revision: %s\n' ${vars.revision}
```

`register` lưu stdout đã cắt khoảng trắng vào `vars` cho các bước tuần tự về sau. Nó không phải là
trình phân tích JSON hay một tạo phẩm bền vững. Có thể đăng ký đầu ra rỗng. Các bước lỗi hoặc
bị bỏ qua không cung cấp giá trị mới. Văn bản được lưu vẫn là dữ liệu, ngay cả khi
nó chứa `${cmd:...}`. Các bước song song không thể đăng ký các đầu ra phụ thuộc lẫn nhau.

## Lỗi và dọn dẹp {#failure-and-cleanup}

```yaml
version: "1.0"
tasks:
  check:
    failFast: true
    steps:
      - name: Run checks
        command: pnpm test
      - name: Summarize
        command: pnpm report
      - name: Release the test fixture
        command: pnpm fixture:release
        alwaysRun: true
```

Dự án phải cung cấp `report` và `fixture:release`. Phần dọn dẹp chỉ được tác động đến
các tài nguyên thuộc sở hữu của thao tác này và phải an toàn ngay cả khi phần thiết lập chưa hoàn tất.

| Thiết lập | Tác dụng |
| --- | --- |
| `failFast: true` (mặc định) | Dừng khởi chạy các bước thông thường sau một lỗi chưa được xử lý |
| `failFast: false` | Tiếp tục các bước thông thường trong khi vẫn giữ lại lỗi |
| `onFailure: continue` hoặc `ignore` | Chấp nhận tường minh bước lỗi này để pipeline tiếp tục và coi tổng thể là thành công; bản thân bước đó vẫn là lỗi trong kết quả |
| `onFailure: abort` | Dừng các bước thông thường đang chờ ngay cả khi fail-fast bị tắt |
| `onSuccess: abort` | Kết thúc công việc thông thường sau bước thành công này |
| `alwaysRun: true` | Chạy bước này ngay cả khi công việc thông thường đã dừng |

Lỗi đánh giá điều kiện không thể được chấp nhận như một điều kiện thành công bởi trình xử lý lỗi.
Lỗi dọn dẹp cũng làm pipeline thất bại. Kết quả giữ nguyên thứ tự nguồn
với chỉ mục ổn định và lý do bỏ qua, do đó các tên hiển thị trùng lặp không làm
thay đổi phân loại lỗi.

## Thử lại và khôi phục {#retry-and-recovery}

Một đối tượng `onFailure` có thể chỉ định `retry` và `delay` cho một **lệnh đơn lẻ trên một
target**. Chỉ mã thoát lệnh khác không đã được xác nhận mới được thử lại. Thời gian chờ (timeout), truyền tải bị hủy
hoặc kết quả không xác định sẽ không bị lặp lại một cách mù quáng. Tác giả tác vụ vẫn phải
đảm bảo rằng việc lặp lại một lệnh đã hoàn tất với lỗi là an toàn.

Sau khi hết số lần thử lại, `onFailure.command` hoặc `onFailure.task` có thể chạy một
hành động khôi phục tường minh. Hãy chọn một trong hai. Kết quả của nó được ghi nhận riêng là
`recovery`; ngay cả việc dọn dẹp thành công cũng không chuyển đổi hành động lỗi ban đầu
thành thành công. Nếu phần khôi phục cũng thất bại, cả hai lỗi vẫn được giữ lại.

Đối với việc triển khai (deployment), hãy kiểm tra trạng thái thao tác thực tế trước khi quyết định thử lại.
Sử dụng [Pipeline API](../../ops/pipeline.md) hoặc chủ sở hữu triển khai gốc của hệ thống
khi cần hợp đồng trạng thái/rollback của nó; riêng việc lập lịch YAML không
cung cấp hợp đồng đó.

## Thực thi song song {#parallel-execution}

```yaml
version: "1.0"
tasks:
  independent-checks:
    parallel: true
    maxConcurrent: 2
    steps:
      - name: Package A
        command: pnpm --filter package-a test
      - name: Package B
        command: pnpm --filter package-b test
```

Chỉ sử dụng cách này cho các thao tác độc lập. Giới hạn song song mặc định là 8.
Fail-fast dừng các bước đang chờ nhưng chờ các bước đã bắt đầu hoàn tất. Các bước `alwaysRun`
tạo thành một pha dọn dẹp có thứ tự sau khi mọi công việc thông thường đã bắt đầu lắng xuống, ngăn chặn
việc dọn dẹp tranh chấp với một worker vẫn đang chạy.

Các script chạy trong tiến trình không thể chạy trong pipeline song song, kể cả thông qua một tác vụ
lồng nhau. Các hiệu ứng toàn cục/tiến trình của chúng không thể được cô lập bằng một Promise. Hãy dùng các bước lệnh
cho các tiến trình chương trình được cô lập, hoặc để một chương trình TypeScript tự quản lý tường minh
tính đồng thời của nó.

## Xem thêm {#see-also}

- [Hợp đồng tác vụ và ranh giới phát hành](./overview.md)
- [Các tác vụ lệnh và script](./simple-tasks.md)
- [Tham số và cấu hình](../variables/overview.md)
- [Pipeline API](../../ops/pipeline.md)
