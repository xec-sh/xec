---
sidebar_position: 1
title: "Giới thiệu"
description: "Chọn Xec CLI, API thực thi TypeScript, tác vụ hoặc điều phối cho quy trình làm việc của bạn"
slug: "/vi/docs/introduction"
locale: "vi"
canonicalId: "introduction/index"
canonicalSha256: "64b1c64f01a4ff86"
---

# Xec {#universal-command-execution-for-the-modern-stack}

Xec biến các lệnh vận hành thành các quy trình TypeScript có thể tái sử dụng. Chạy một kiểm tra cục bộ, rà soát nhiều máy chủ SSH, thực thi bên trong container hoặc trang bị cho dự án một CLI riêng. Cùng một API thực thi mang lại đầu ra, trạng thái thoát và lỗi nhất quán qua các target đó; shell, quyền hạn và các công cụ đã cài đặt trên target vẫn đóng vai trò quyết định.

## Chọn điểm khởi đầu {#choose-an-entry-point}

| Tác vụ của bạn | Sử dụng | Lý do |
| --- | --- | --- |
| Chạy lệnh trên một máy chủ, container hoặc pod | [Các lệnh CLI tích hợp sẵn](../commands/overview.md) | Chọn target mà không cần viết chương trình. |
| Kết hợp lệnh với phân tích dữ liệu, điều kiện hoặc dọn dẹp | [Script TypeScript](./quick-start.md) | Dùng luồng điều khiển thông thường và kết quả thực thi có kiểu dữ liệu. |
| Thực thi lệnh bên trong một ứng dụng hiện có | [`@xec-sh/core`](../core/execution-engine/overview.md) | Import thư viện mà không cần dùng CLI. |
| Cung cấp cho kho mã các hành động lặp lại có đặt tên | [Tác vụ YAML](../configuration/tasks/overview.md) | Giữ các lệnh và tham số của chúng trong cấu hình dự án. |
| Cung cấp tùy chọn, trợ giúp và giao diện vận hành có chủ đích | [Lệnh dự án động](../commands/custom/creating-commands.md) | Đăng ký các lệnh trong `.xec/commands/`. |
| Điều phối đồ thị phụ thuộc, ma trận hoặc quy trình phát hành | [Ops](./ecosystem.md) | Kết hợp engine thực thi thông qua API điều phối chuyên trách. |
| Xây dựng ứng dụng dòng lệnh | [Kit](../kit/index.md) | Tái sử dụng hộp thoại nhập liệu, thanh tiến trình, định dạng và tương tác bàn phím. |

Đây là các lớp có thể kết hợp với nhau. Một lệnh dự án có thể gọi một pipeline của Ops, trong đó các bước lại dùng Core. Một tác vụ có thể gọi công cụ build gói hiện có. Bạn không cần một bản cài đặt riêng biệt cho terminal, CI và tác nhân AI.

## Bắt đầu với một thao tác có thể quan sát {#your-first-script}

Trong một dự án đã cài đặt `@xec-sh/core`, script ESM này báo cáo mã commit Git hiện tại và các thay đổi chưa commit:

```typescript
import { $ } from '@xec-sh/core';

const revision = await $`git rev-parse --short HEAD`.text();
const changes = await $`git status --short`.text();
console.log({ revision, changes });
```

Chạy tệp TypeScript thông qua `xec run inspect.ts`, hoặc import Core trong một ứng dụng TypeScript hiện có. Tài liệu [bắt đầu nhanh](./quick-start.md) cung cấp đầy đủ trình tự cài đặt, tệp và câu lệnh.

## Chọn nơi thực thi lệnh {#execution-engine}

```typescript
import { $ } from '@xec-sh/core';

const localVersion = await $`node --version`.text();
console.log(localVersion);

// Requires an existing SSH host with a configured credential and trusted key.
const host = $.ssh({ host: 'build.example.com', username: 'deploy' });
try {
  console.log(await host`node --version`.text());
} finally {
  await $.dispose();
}
```

Thực thi Docker chạy bên trong một container; thực thi Kubernetes chạy bên trong một pod. Các lệnh như `kubectl rollout` thông thường chạy trên máy của người vận hành với thông tin xác thực cụm của máy đó, không chạy bên trong một pod ứng dụng. Xem [targets](../configuration/targets/overview.md) để nắm rõ các ranh giới này.

## Phạm vi quản lý của Xec {#-architecture}

Xec chịu trách nhiệm cấu thành lệnh, các bộ điều hợp target và những cơ chế quy trình làm việc mà bạn chọn sử dụng. Nó không tự suy diễn chính sách triển khai của ứng dụng từ các lệnh shell. Bản thân một lệnh chạy thành công không tự chứng minh dịch vụ đã sẵn sàng, bản sao lưu có thể khôi phục được hay bản phát hành có thể hoàn tác.

Hãy giữ trách nhiệm ở đúng thành phần sở hữu nó:

- Turbo hoặc một công cụ build khác có thể quản lý đồ thị phụ thuộc gói và bộ nhớ đệm build.
- Omnitron hoặc một trình quản lý dịch vụ có thể quản lý vòng đời ứng dụng chạy dài hạn.
- Một hệ thống cấp phát hạ tầng có thể quản lý trạng thái hạ tầng mong muốn.
- Xec có thể điều phối các công cụ này và hiển thị kết quả của chúng thông qua một giao diện dự án thống nhất.

Đối với một thay đổi quan trọng, hãy xác định target, trạng thái trước đó dự kiến, kiểm tra nghiệm thu và hành vi khôi phục ngay trong quy trình. Đối chiếu một kết quả từ xa chưa chắc chắn trước khi lặp lại tác động đó. Kiểu dữ liệu TypeScript và các đối số được thoát ký tự an toàn rất hữu ích; chúng không thay thế cho việc cấp quyền hay xác minh trạng thái.

## Đọc tài liệu theo mục tiêu {#-next-steps}

- [Cài đặt](./installation.md) và [bắt đầu nhanh](./quick-start.md): chạy dự án đầu tiên.
- [Khái niệm cốt lõi](./core-concepts.md): hiểu về thực thi, target và kết quả.
- [Khi nào nên dùng Xec](./when-to-use.md): chọn lớp và ranh giới phù hợp.
- [Thiết kế quy trình làm việc dự án](../guides/automation/workflow-design.md): phát triển từ một script thành giao diện của dự án.
- [Hệ sinh thái gói](./ecosystem.md): chọn các API mà ứng dụng của bạn cần.
