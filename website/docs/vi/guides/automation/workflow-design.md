---
title: "Thiết kế luồng công việc dự án"
description: "Chọn tác vụ hoặc lệnh, kiểm tra trang web được tạo bằng Ops và tái sử dụng đồ thị build của workspace."
slug: "/vi/docs/guides/automation/workflow-design"
locale: "vi"
canonicalId: "guides/automation/workflow-design"
canonicalSha256: "3848dddc093ddd44"
source_files:
  - packages/ops/src/site.ts
  - .xec/commands/docs.ts
  - .xec/tests/first-automation.test.js
---

# Thiết kế luồng công việc dự án {#design-a-project-workflow}

Hãy bắt đầu từ kết quả mà lập trình viên cần. Đối với bài [kiểm tra danh mục](./first-automation.md), một bài kiểm thử và một tác vụ là đủ. Khi cửa hàng phát triển thành một workspace, hãy giữ `xec run check` làm điểm vào và để các công cụ của workspace quyết định những gói nào cần kiểm thử.

## Chọn một điểm vào {#choose-an-entry-point}

| Nhu cầu của dự án | Nơi đặt phù hợp |
| --- | --- |
| Một lệnh có tên kèm thời hạn thực thi | Một tác vụ trong [`.xec/config.yaml`](../../configuration/overview.md) |
| Một tiến trình con bên trong ứng dụng hoặc bài kiểm thử có sẵn | [`@xec-sh/core`](../../core/execution-engine/overview.md) |
| Mã TypeScript tính toán hành động tiếp theo từ một kết quả | Một script chạy bằng [`xec run`](../../commands/built-in/run.md) |
| Tùy chọn và phần trợ giúp riêng cho dự án | Một [lệnh tùy chỉnh](../../commands/custom/creating-commands.md) trong `.xec/commands/` |
| Nhiều thao tác có phụ thuộc tường minh | Một [pipeline](../../ops/pipeline.md) hoặc [workflow](../../ops/workflow.md) |
| Nhập liệu terminal và hiển thị tiến trình | [`@xec-sh/kit`](../../kit/index.md) |
| Phát hành và khôi phục gói | [Quy trình phát hành](../../ops/release.md) |

Hãy chọn một điểm vào duy nhất cho mỗi công việc. Nếu một tác vụ có thể gọi thẳng công cụ, thì một script trung gian chỉ để chuyển tiếp đối số sẽ tạo thêm một nơi phải bảo trì.

## Gắn một lệnh dự án cho thao tác có sẵn {#give-an-existing-operation-a-project-command}

Giả sử cửa hàng xuất bản một trang hướng dẫn sản phẩm. Biên tập viên xem trước bản build cục bộ, còn CI kiểm tra một thư mục đầu ra khác. Dự án cung cấp tên miền, các tệp bắt buộc và các mục tài liệu cần có. Trình [xác minh trang web của Ops](../../ops/index.md#modules) dùng chung đã biết cách phân tích HTML và lần theo các liên kết cục bộ.

Sau khi đã cấu hình [registry của dự án](../../introduction/installation.md#project-installation), hãy thêm `@xec-sh/ops@0.13.10` làm gói phụ thuộc phát triển với phiên bản chính xác. Giữ `@xec-sh/cli` ở cùng phiên bản đó. Khai báo `commander` cho phần import kiểu nếu bạn kiểm tra kiểu các lệnh dự án. Lưu nội dung sau thành `.xec/commands/check-site.ts`.

```typescript
import type { Command } from 'commander';
import { verifyStaticSite } from '@xec-sh/ops/site';

export function command(program: Command) {
  program
    .command('check-site')
    .description('Verify links and sections in the published guide')
    .requiredOption('--output <directory>', 'Directory containing the generated HTML')
    .allowExcessArguments(false)
    .action(({ output }: { output: string }) => {
      const { routes, anchors, links } = verifyStaticSite({
        output,
        origin: 'https://shop.example',
        baseline: [{ route: '/', anchors: ['prices'] }],
        requiredFiles: ['/guide.css'],
      });
      console.log(JSON.stringify({ pages: routes.length, anchors, links }));
    });
}
```

Để chạy thử quy mô nhỏ, hãy tạo một tệp `preview/guide.css` rỗng và lưu nội dung sau thành `preview/index.html`.

```html
<!doctype html>
<link rel="stylesheet" href="/guide.css">
<h1 id="prices">Prices</h1>
<a href="#prices">Price guide</a>
```

```bash
pnpm exec xec check-site --help
pnpm exec xec check-site --output preview
```

Kết quả mong đợi là `{"pages":1,"anchors":1,"links":2}`. Hãy thử đổi riêng liên kết đó thành `#missing`. Lệnh phải báo lỗi và chỉ rõ tham chiếu đó. Khôi phục lại liên kết, sau đó trỏ `--output` vào bản build thật. Mức nền (baseline) đếm các mục được bảo toàn. Bước kiểm tra liên kết bao phủ mọi trang được kết xuất, kể cả các trang mới. Các URL tuyệt đối trỏ sang origin khác sẽ được bỏ qua. Hãy giữ origin và các tuyến đường bắt buộc ngay trong lệnh để chính sách tương tự được áp dụng trên CI.

Việc đăng ký lệnh không nên gây ra bất kỳ tác động phụ nào ngoài khai báo giao diện của nó. Hãy đọc đầu vào và thực hiện kiểm tra bên trong phần `action`. Bằng cách đó `--help` vẫn hoạt động trên một bản checkout mới tinh. Nếu một công việc cần nhiều bước kiểm tra cố định, hãy gọi lệnh đó từ một [tác vụ](./ci-cd-pipelines.md#simple-build-pipeline) với `command: xec check-site --output build` sau bước build.

## Tách biệt nơi thực thi với đích đến {#separate-execution-from-destination}

CLI chạy script TypeScript ở máy cục bộ. Đích (target) quyết định nơi một lệnh Xec thực sự chạy. Một thao tác đọc tệp cục bộ vẫn sử dụng hệ thống tệp của máy chủ chạy CLI.

| Đích đến | Cần kiểm tra trước khi chạy |
| --- | --- |
| Local | Thư mục làm việc, quyền hạn và các tệp thực thi khả dụng |
| SSH | Danh tính máy chủ, thông tin xác thực và đường dẫn tới đầu vào từ xa |
| Docker | Quyền truy cập daemon, nội dung image và các tệp được gắn (mount) |
| Kubernetes | Context, namespace, pod, container và phân quyền |

Ví dụ, một bài kiểm thử trong container cần có bản sao hoặc điểm gắn (mount) của đúng danh mục mà bài kiểm tra cục bộ sử dụng. Hãy đối chiếu phiên bản đầu vào trước khi điều tra sự khác biệt giữa các kết quả kiểm thử.

## Giữ đồ thị build ở đúng nơi thuộc về nó {#keep-the-build-graph-where-it-belongs}

Giả sử cửa hàng đã sử dụng Turbo. Tệp `turbo.json` của nó định nghĩa `build` và `test`, bao gồm các bài kiểm thử nào cần các gói phụ thuộc đã biên dịch. Hãy thay thế tác vụ đơn lẻ trong `.xec/config.yaml` bằng tác vụ workspace sau.

```yaml
version: '1.0'
tasks:
  check:
    description: Build and test the workspace
    command: pnpm exec turbo run build test
```

Hãy cài đặt từ lockfile trước. Lập trình viên và CI sau đó chỉ cần chạy `pnpm exec xec run check`. Turbo lập lịch cho công việc của các gói và tái sử dụng đầu ra dựa trên các đầu vào đã khai báo. Hãy giữ các script của từng gói như `test` tập trung vào riêng gói đó. Việc gọi lệnh check ở gốc từ trong bài kiểm thử của một gói sẽ khiến đồ thị chạy lại từ đầu.

## Ma trận và bộ nhớ đệm có nhiệm vụ khác nhau {#matrices-and-caches-have-different-jobs}

Một ma trận (matrix) liệt kê các tổ hợp cần kiểm thử. Một hàng gắn nhãn `node: 24` cần một runner hoặc image thực sự cung cấp Node 24. Hãy để CI chọn từng runtime và ghi lại `node --version` cùng với kết quả.

Bộ nhớ đệm build (build cache) khôi phục các thành phần đầu ra. Hãy đưa vào các đầu vào làm thay đổi đầu ra, chẳng hạn như phiên bản trình biên dịch. Chỉ lưu kết quả của một tiến trình vào cache sẽ không thể khôi phục một thư mục `dist/` bị thiếu.

## Thiết kế tình huống lỗi trước khi triển khai {#design-failure-before-deployment}

1. Chủ động làm một bài kiểm thử thất bại và xác minh rằng bước triển khai không bao giờ bắt đầu.
2. Đặt giới hạn cho các công việc chạy đồng thời. Chờ các công việc đã khởi chạy hoàn tất hoặc dừng hẳn trước khi dọn dẹp thư mục dùng chung của chúng.
3. Nếu một lệnh từ xa hết thời gian chờ, hãy kiểm tra đích đến. Thao tác có thể đã hoàn thành sau khi kết nối bị đóng.
4. Đối chiếu thành phần được triển khai với phiên bản mã nguồn đã duyệt trước khi thử lại hoặc khôi phục. Nếu không thể xác định phiên bản nào đang hoạt động, hãy dừng lại và báo cáo kết quả không chắc chắn.
