---
sidebar_position: 2
sidebar_label: "Bắt đầu nhanh"
title: "Bắt đầu nhanh"
description: "Chạy script, định nghĩa tác vụ, kiểm tra cấu hình và chọn mục tiêu"
slug: "/vi/docs/introduction/quick-start"
locale: "vi"
canonicalId: "introduction/quick-start"
canonicalSha256: "1afbd2f5f3c82993"
---

# Bắt đầu nhanh {#quick-start}

Sử dụng Node.js 22.18.0 trở lên. Nếu chỉ chạy một lệnh đơn có sẵn, hãy cài đặt Xec và chuyển thẳng đến [ví dụ về tác vụ](#project-configuration). Script dưới đây minh họa cách đọc một đối số và xử lý đầu ra của một lệnh.

## Cài đặt trong dự án của bạn {#installation}

Thiết lập [registry của dự án](./installation.md#project-installation) cho npm hoặc pnpm 12. Các gói công khai không cần token để cài đặt. Chạy các lệnh npm trong thư mục chứa `package.json`.

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npx xec --version
```

Hãy commit các thiết lập registry của dự án, tệp kê khai và lockfile. Các ví dụ bên dưới sử dụng `npx xec` để chạy CLI cục bộ. Với pnpm, hãy dùng `pnpm exec xec`.

## Chạy một script {#execute-a-script}

Tạo `inspect.ts`:

```typescript
/// <reference types="@xec-sh/cli/globals" />

const label = args[0] ?? 'local';
const version = await $`node --version`.text();
console.log({ label, version });
```

```bash
npx xec run inspect.ts workstation
```

Xec cung cấp sẵn `$`, `args` và các biến toàn cục khác đã được ghi trong tài liệu cho script. Tham chiếu kiểu giúp trình soạn thảo hiểu chúng; nó không tự khởi chạy Xec. Nếu bạn chạy mã bên trong một ứng dụng có sẵn, hãy import tường minh `$` từ `@xec-sh/core`.

Hãy dùng TypeScript khi luồng công việc cần phân tích dữ liệu, đầu vào có kiểu, rẽ nhánh hoặc `try`/`finally`. Một tệp được Xec nạp vào sẽ chạy với quyền hạn của tiến trình CLI; nó không chạy trong sandbox.

## Đặt tên cho các công việc lặp lại {#project-configuration}

Tạo `.xec/config.yaml`:

```yaml
version: "1.0"
name: first-xec-project

tasks:
  check-node:
    description: Report the local Node.js version
    command: node --version

  greet:
    description: Greet a named operator
    params:
      - name: name
        type: string
        default: engineer
    env:
      GREETING: "Hello, ${params.name}"
    command: node -e "console.log(process.env.GREETING)"

  check:
    description: Run the project checks in order
    steps:
      - name: Node version
        task: check-node
      - name: Greeting
        task: greet
```

```bash
npx xec inspect tasks
npx xec inspect tasks check --explain
npx xec run check
npx xec run greet -p name=Ada
```

`check-node`, `greet` và `check` thuộc về dự án này. `xec run` là lệnh tích hợp dùng để chạy chúng. Lời chào được truyền qua biến môi trường thay vì trở thành một phần của chuỗi lệnh shell. Xec 0.13.10 cũng truyền các phép thế lệnh YAML được hỗ trợ qua cơ chế thoát ký tự đối số của Core. Hãy giữ cho cấu hình được soạn thảo luôn đáng tin cậy: các lệnh và script nguyên văn trong đó đều là mã thực thi.

## Chọn một mục tiêu {#working-with-different-environments}

Đối với một máy chủ SSH có sẵn, hãy mở rộng cùng cấu hình đó với:

```yaml
targets:
  hosts:
    build:
      host: build.example.com
      user: deploy
      privateKey: ~/.ssh/deploy_key
      hostKeyChecking: strict
```

Hãy xác minh và ghi nhận khóa máy chủ (host key) thông qua quy trình tin cậy SSH của bạn trước khi bật chế độ nghiêm ngặt. Sau đó chạy:

```bash
npx xec inspect targets
npx xec on hosts.build "node --version"
```

Đối với một container Docker hoặc pod Kubernetes có sẵn, các lệnh tích hợp tương ứng là:

```bash
npx xec in containers.app "node --version"
npx xec in pods.api "node --version"
```

Hai lệnh cuối này đòi hỏi định nghĩa mục tiêu tương ứng và tài nguyên đang chạy. Xec không tạo ứng dụng hay cài đặt Node vào mục tiêu chỉ vì tên của nó xuất hiện trên dòng lệnh.

## Xử lý kết quả một cách tường minh {#error-handling}

Trong một script Xec:

```typescript
/// <reference types="@xec-sh/cli/globals" />

const result = await $`node -e "process.exit(3)"`.nothrow();
if (!result.ok) {
  console.error(`The check exited with ${result.exitCode}`);
}
```

Các lệnh mặc định sẽ từ chối (reject) khi có mã thoát khác không. `.nothrow()` cho phép bạn kiểm tra kết quả của một lệnh đã hoàn tất; lỗi truyền tải và tình trạng hoàn tất từ xa không chắc chắn vẫn cần cơ chế xử lý riêng. Đừng lặp lại một lệnh làm thay đổi trạng thái chỉ vì bên gọi bị mất phản hồi.

## Mở rộng giao diện của dự án {#creating-custom-commands}

Hãy chọn [lệnh tùy chỉnh động](../commands/custom/creating-commands.md) khi người vận hành cần các tùy chọn có cấu trúc, phần trợ giúp theo ngữ cảnh hoặc bước xác nhận. Giữ phần triển khai trong các hàm có thể tái sử dụng, và dùng [Ops pipelines](../ops/pipeline.md) khi các bước cần một đồ thị phụ thuộc tường minh. Cả hai đều không yêu cầu một trình chạy shell thay thế.

`--dry-run` gắn riêng với lệnh được chọn. Ở phiên bản 0.13.10, chế độ xem trước của script và tác vụ không thực thi chương trình. Cấu hình đòi hỏi các giá trị thực thi sẽ bị từ chối trong khi xem trước. Bản xem trước không thể chứng minh khả năng kết nối, trạng thái khỏe mạnh của dịch vụ hay kết quả cuối cùng; hãy xem [quy ước của `run`](../commands/built-in/run.md).

## Xem thêm {#see-also}

- [Tự động hóa đầu tiên của bạn](../guides/automation/first-automation.md) chạy một bài kiểm thử danh mục không cần giám sát.
- [Thiết kế luồng công việc dự án](../guides/automation/workflow-design.md) bổ sung một bước kiểm tra Ops với tùy chọn định kiểu.
- [Khái niệm cốt lõi](./core-concepts.md): thực thi, mục tiêu và quyền sở hữu.
- [Cấu hình](../configuration/overview.md): tệp, hồ sơ và biến.
- [Tác vụ](../configuration/tasks/overview.md): hành vi được hỗ trợ và giới hạn của tác vụ.
- [Tham chiếu `run`](../commands/built-in/run.md): các đối số và chế độ thực thi.
