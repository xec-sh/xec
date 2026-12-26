---
sidebar_position: 1
sidebar_label: "Tổng quan"
title: "@xec-sh/ops — Thư viện vận hành DevOps"
description: "Triển khai, pipeline, luồng công việc, kiểm tra sức khỏe, khám phá — tất cả dưới dạng thư viện"
slug: "/vi/docs/ops"
locale: "vi"
canonicalId: "ops/index"
canonicalSha256: "2e91a933f5aad7e8"
---

# @xec-sh/ops {#xec-shops}

Sử dụng trực tiếp Ops trong chương trình Node.js hoặc nhập cùng các hàm đó vào một [lệnh dự án Xec](../guides/automation/workflow-design.md). Đặt các đầu vào của dự án ở phía bên gọi và dùng chung phần triển khai giữa các kho lưu trữ.

## Cài đặt {#installation}

Thiết lập [registry của dự án](../introduction/installation.md#project-installation) cho pnpm 12.

```bash
pnpm add --save-exact @xec-sh/ops@0.13.10
```

## Các module {#modules}

| Module | Mục đích | Điểm đầu vào |
|--------|---------|-----------|
| [Deploy](./deploy) | Triển khai với các chiến lược & khôi phục (rollback) | `Deployer` |
| [Pipeline](./pipeline) | Pipeline CI/CD với build ma trận | `Pipeline` |
| [Workflow](./workflow) | Điều phối tác vụ dựa trên DAG | `Workflow` |
| [Health](./health) | Kiểm tra sức khỏe qua HTTP/TCP/lệnh | `HealthChecker` |
| [Discovery](./discovery) | Khám phá hạ tầng Docker/K8s/SSH | `Discovery` |
| [Release](./release) | Chuẩn bị các gói bất biến và đối soát xuất bản | `@xec-sh/ops/release` |
| [Site](../guides/automation/workflow-design.md) | Kiểm tra một trang web đã build theo hợp đồng tuyến đường | `@xec-sh/ops/site` |
| [Kiểm toán phụ thuộc](#design-principles) | Kiểm tra mọi tài liệu pnpm lockfile với OSV | `@xec-sh/ops/audit` |
| [Retry](./retry) | Chính sách thử lại với cơ chế backoff | `RetryPolicy` |
| [Config](./config) | Quản lý cấu hình | `ConfigurationManager` |
| [Secrets](./secrets) | Lưu trữ bí mật được mã hóa | `SecretManager` |

## Ví dụ nhanh {#quick-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

// Read-only checks on the current machine; each step owns its executable.
const result = await Pipeline.create('toolchain')
  .step('node', { run: 'node --version' })
  .step('git', { run: 'git --version' })
  .run();

if (!result.success) throw new Error('Toolchain check failed');
console.log(result.summary);
```

Đối với các thao tác từ xa, hãy gắn kết tường minh một bộ thực thi SSH, Docker hoặc Kubernetes. Tên đích triển khai chỉ là nhãn nhận diện; chúng không biến một bộ thực thi cục bộ thành kết nối từ xa. Xem [gắn kết đích triển khai](./deploy.md).

## Tái sử dụng thao tác dự án {#design-principles}

Dùng một [tác vụ](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline) cho một chuỗi bước cố định. Khi nhiều kho lưu trữ cần cùng một bước kiểm tra hợp lệ, hãy gọi API công khai của nó từ một lệnh dự án. Ví dụ, bước kiểm tra trực tuyến này đọc tệp pnpm lockfile đã commit từ thư mục làm việc.

```typescript
import { readFile } from 'node:fs/promises';
import { auditPnpmLock } from '@xec-sh/ops/audit';

const lock = await readFile('pnpm-lock.yaml', 'utf8');
const count = await auditPnpmLock(lock);
console.log('Checked ' + count + ' locked package versions');
```

Quá trình kiểm toán bao gồm cả trình quản lý gói và các gói theo nền tảng, ngay cả khi máy hiện tại không cài đặt chúng. Nó gửi tên gói và phiên bản tới OSV. Hãy xác nhận điều này được phép đối với tên các gói nội bộ riêng tư. Các phát hiện lỗ hổng, phản hồi không đầy đủ hoặc lỗi mạng sẽ làm thao tác bị từ chối. Trong cây mã nguồn Xec, `pnpm exec xec verify --audit` chạy bước kiểm tra này.

[Ví dụ kiểm tra site](../guides/automation/workflow-design.md) kiểm tra ngoại tuyến mã HTML đã sinh ra. Đối với việc phát hành pnpm workspace, hãy khai báo luồng công việc và chính sách lưu trữ một lần bằng [`workspaceRelease`](./release.md#use-the-library-in-another-workspace) từ `@xec-sh/cli/release`. Phần triển khai của nó sử dụng cùng các API phát hành của Ops.

## Bộ nhớ đệm build cục bộ dùng chung {#shared-local-build-caches}

`withKernelFileLock` tuần tự hóa các tiến trình sử dụng cùng một tệp khóa cục bộ. Nó hỗ trợ macOS với `lockf` và Linux với `flock`. Các nền tảng khác sẽ nhận một lỗi tường minh.

```typescript
import { mkdir } from 'node:fs/promises';
import { $ } from '@xec-sh/core';
import { withKernelFileLock } from '@xec-sh/ops/utils/file-lock';

await mkdir('.build-cache', { recursive: true, mode: 0o700 });
await withKernelFileLock('.build-cache/runtime.lock', async () => {
  await $`pnpm run build`;
}, 30);
```

Thư mục cha phải thuộc quyền sở hữu của người dùng hiện tại và có quyền truy cập riêng tư. Liên kết tượng trưng (symlink), tệp khóa liên kết cứng (hard-link) và tệp mà người dùng khác có quyền ghi đều bị từ chối. Thời gian chờ chiếm khóa được truyền theo đơn vị giây. Giá trị 0 yêu cầu thử ngay lập tức.

Bộ mô tả tệp đang mở giữ khóa cho đến khi hàm callback hoàn tất. Việc kết thúc tiến trình sẽ giải phóng khóa trong nhân hệ điều hành. Hãy giữ nguyên tệp khóa tại chỗ giữa các thao tác để mọi thành phần tham gia đều chiếm khóa trên cùng một inode. Kết quả và lỗi từ hàm callback được truyền trả nguyên vẹn về cho bên gọi.

## Tiện ích script {#script-utilities}

Các script Xec nhận được cùng những tiện ích do `@xec-sh/ops` cung cấp.

```typescript
import { which, ps, parseArgs } from '@xec-sh/ops';

const executable = await which('node');
const processes = await ps();
const args = parseArgs(['--format=json', '--verbose', '--', '-literal']);
console.log({ executable, count: processes.length, args });
```

Từ phiên bản 0.12.0, `which` là hàm bất đồng bộ. Nó sử dụng bộ thực thi dùng chung và chỉ trả về `null` khi đã xác nhận chắc chắn không tìm thấy. Các lỗi thực thi và truyền tải được truyền tiếp ra ngoài. `ps` cũng báo cáo lỗi lệnh và lỗi phân tích cú pháp về cho bên gọi.

`parseArgs` giữ nguyên các tham số vị trí trong `_`, các giá trị chứa dấu `=`, các giá trị số âm và các tham số sau `--`. Từ điển của nó không có prototype đối tượng. Tên tùy chọn `_` được dành riêng cho các tham số vị trí. Để có lược đồ tùy chọn khai báo sẵn và nhóm cờ ngắn, hãy dùng `util.parseArgs` của Node.
