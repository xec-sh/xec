---
sidebar_position: 3
title: "Tự động hóa triển khai"
description: "Diễn tập triển khai canary của Xec ở môi trường cục bộ, xác minh tạo phẩm và kiểm thử khôi phục trước khi kết nối target triển khai."
slug: "/vi/docs/guides/automation/deployment"
locale: "vi"
canonicalId: "guides/automation/deployment"
canonicalSha256: "25c04a843814c157"
source_files:
  - packages/ops/src/deploy/index.ts
  - .xec/commands/verify.ts
---

# Tự động hóa triển khai {#deployment-automation}

Hãy bắt đầu bằng một [bước kiểm tra CI](./ci-cd-pipelines.md) có thể tái lập và một tạo phẩm bất biến (immutable artifact). Sử dụng lệnh dự án để quyết định target nào được phép thay đổi, cách xác minh kết quả và khi nào cần dừng lại. Diễn tập kịch bản lỗi trước khi cấp cho lệnh quyền truy cập vào môi trường dùng chung.

## Tổng quan {#overview}

Một tác vụ trong `.xec/config.yaml` có thể gọi trực tiếp một công cụ triển khai hiện có. Khi dự án cần các tùy chọn và cơ chế khôi phục theo từng target, hãy đặt phần cài đặt vào `.xec/commands/` và sử dụng [`Deployer`](../../ops/deploy.md) từ `@xec-sh/ops/deploy`. Gọi lệnh đó trực tiếp từ CI và terminal.

`Deployer` lập lịch cho các target và chạy các hook của bạn. Một target là một chuỗi được truyền vào các hook đó. Việc đặt tên một máy chủ không mở kết nối tới nó. Các hook sẽ tự chọn phương thức truyền tải, kiểm tra danh tính của target và áp dụng thay đổi.

## Các mẫu triển khai cơ bản {#basic-deployment-patterns}

### Triển khai dựa trên tệp đơn giản {#simple-file-based-deployment}

Hãy thử ví dụ này với một tệp `dist/index.html` không rỗng từ bản dựng cục bộ. Ví dụ cần `@xec-sh/cli`, `@xec-sh/ops` và `commander` trong dự án của bạn. Lưu nó thành `.xec/commands/rehearse.ts`. Cả hai target đều là các tệp trong một thư mục tạm mới. Lệnh không bao giờ làm thay đổi bản dựng của bạn hay liên hệ với máy chủ nào.

```typescript
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Command } from 'commander';
import { Deployer } from '@xec-sh/ops/deploy';

const digest = (bytes: Uint8Array) =>
  createHash('sha256').update(bytes).digest('hex');

export function command(program: Command): void {
  program
    .command('rehearse')
    .description('Verify a static build in two temporary locations')
    .option('--fail-canary', 'Write an empty first copy to exercise recovery')
    .allowExcessArguments(false)
    .action(async (options: { failCanary?: boolean }) => {
      const bytes = await readFile('dist/index.html');
      if (!bytes.length) throw new Error('Empty build');
      const root = await mkdtemp(join(tmpdir(), 'xec-preview-'));
      try {
        const preview = Deployer.create({
          name: 'preview',
          targets: ['canary', 'second'],
          strategy: 'canary',
          maxConcurrent: 1,
          abortOnFirstFailure: true,
          timeout: 10_000,
          hooks: {
            deploy: async ({ target, signal }) => {
              const corrupt = target === 'canary' && options.failCanary;
              await writeFile(join(root, target), corrupt ? Buffer.alloc(0) : bytes,
                { flag: 'wx', signal });
            },
            verify: async ({ target, version, signal }) => {
              const copy = await readFile(join(root, target), { signal });
              return digest(copy) === version;
            },
            rollback: async ({ target }) => {
              await rm(join(root, target), { force: true });
            },
          },
        });
        const result = await preview.deploy(digest(bytes));
        console.log(JSON.stringify(result));
        if (!result.success) throw new Error('Preview failed');
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    });
}
```

Chạy từng trường hợp từ thư mục gốc dự án. Lần gọi thứ hai cố tình gây lỗi.

```bash
pnpm exec xec rehearse
pnpm exec xec rehearse --fail-canary
```

| Trường hợp | Target thứ nhất | Target thứ hai | Tiến trình |
| --- | --- | --- | --- |
| Bản dựng hợp lệ | Khớp mã băm | Khớp mã băm | Thoát thành công |
| Bản sao thứ nhất bị hỏng | Xác minh thất bại, `rolledBack: true` | `skipped: true` | Thoát kèm lỗi |

Biên nhận sẽ tính các target bị bỏ qua vào `summary.failed`. Hãy kiểm tra `targets` để phân biệt một bước kiểm tra thất bại với một target chưa từng bị chạm tới. Lệnh dự án chuyển đổi kết quả thất bại thành mã thoát lỗi của tiến trình cho CI.

### Triển khai dựa trên Git {#git-based-deployment}

Ghi lại mã commit nguồn cùng với mã băm (digest) của bản dựng. Đối với môi trường production, hãy đối chiếu các byte với mã băm từ bản dựng đã được phê duyệt trước khi thực hiện bất kỳ thao tác ghi nào. Kịch bản diễn tập cục bộ tự tính mã băm của chính nó và chỉ có thể phát hiện lỗi sao chép. Đối với phát hành gói, hãy sử dụng [API phát hành](../../ops/release.md).

## Triển khai không gián đoạn {#zero-downtime-deployments}

Giữ bản phát hành hiện tại khả dụng cho đến khi ứng viên mới vượt qua một bài kiểm tra độ sẵn sàng thực sự. Kiểm tra năng lực tải, khả năng tương thích cơ sở dữ liệu và cơ chế xả kết nối (connection draining) trước khi định tuyến lưu lượng. Đồng thời đo lường lỗi và độ trễ từ bên ngoài target.

### Triển khai Blue-Green {#blue-green-deployment}

`blue-green` và `all-at-once` khởi chạy các target đồng thời. Ứng dụng vẫn cần chuẩn bị môi trường chưa kích hoạt, xác minh nó và chỉ chuyển đổi bộ định tuyến nếu bản sửa đổi đang hoạt động đúng là bản kỳ vọng. Giữ lại tuyến đường trước đó và các tài sản của nó cho đến khi kết thúc khoảng thời gian cho phép khôi phục.

### Triển khai cuốn chiếu (Rolling) {#rolling-deployment}

Sử dụng `rolling` với `maxConcurrent: 1` và `abortOnFirstFailure: true` khi chỉ được phép có một bản sao (replica) tạm ngừng phục vụ. Giới hạn cao hơn cho phép các công việc đang chạy dở tiếp tục hoàn tất sau khi một target khác thất bại.

## Triển khai container {#container-deployments}

Sử dụng mã băm image (image digest) trong bản ghi triển khai. Hãy để nền tảng tự quản lý việc lập lịch trong phạm vi một dịch vụ và dùng Xec để điều phối tuần tự giữa các môi trường độc lập.

### Triển khai Docker {#docker-deployment}

Kiểm tra danh tính image và trạng thái sức khỏe của container đang chạy. Xác minh các mount bền vững trước khi thay thế bất kỳ container nào đang nắm giữ trạng thái.

### Triển khai Docker Compose {#docker-compose-deployment}

Xem xét kỹ dự án đã phân giải và các dịch vụ bị ảnh hưởng. Giữ các volume cơ sở dữ liệu và mạng dùng chung nằm ngoài quy trình khôi phục ứng dụng thông thường.

### Triển khai Kubernetes {#kubernetes-deployment}

Chờ thế hệ workload dự định chuyển sang trạng thái sẵn sàng. Một pod khỏe mạnh từ bản sửa đổi cũ hơn không thể chứng minh rằng ứng viên mới đang phục vụ các yêu cầu.

## Triển khai trên nền tảng đám mây {#cloud-platform-deployments}

Truyền ID bản sửa đổi của nhà cung cấp từ thao tác triển khai sang bước xác minh. Nếu bị mất phản hồi, hãy tra cứu thao tác đó trước khi thử một thao tác ghi khác.

### Triển khai AWS ECS {#aws-ecs-deployment}

Xác định task definition ứng viên và xác minh các tác vụ đang phục vụ khỏe mạnh của nó tách biệt khỏi đợt triển khai trước đó.

### Triển khai Google Cloud Run {#google-cloud-run-deployment}

Kiểm tra bản sửa đổi ứng viên và ghi lại tỷ lệ phân bổ lưu lượng trước khi thay đổi chúng. Khôi phục lại tỷ lệ phân bổ đã ghi nhận nếu tuyến đường mới gặp lỗi.

### Triển khai Azure App Service {#azure-app-service-deployment}

Xác minh khe staging (staging slot) và các thiết lập dành riêng cho khe đó trước khi hoán đổi. Thăm dò điểm cuối công khai sau đó và xác nhận bản dựng mà nó đang phục vụ.

## Chiến lược triển khai {#deployment-strategies}

### Triển khai Canary {#canary-deployment}

`canary` chỉ chạy mục đầu tiên của `targets` một mình. Chỉ khi có kết quả thành công thì nó mới bắt đầu triển khai cuốn chiếu cho phần còn lại. Hãy chọn mục đầu tiên một cách có chủ đích. Nếu bạn cần tỷ lệ phần trăm lưu lượng hoặc một khoảng thời gian quan sát, hãy cài đặt chính sách đó trong các hook định tuyến và xác minh của bạn.

### Triển khai bằng cờ tính năng (Feature Flag) {#feature-flag-deployment}

Theo dõi tách biệt bản phát hành và trạng thái cờ. Kiểm thử để đảm bảo việc khôi phục giá trị cờ trước đó vẫn an toàn đối với dữ liệu đã được ghi bởi mã nguồn mới.

## Chiến lược khôi phục {#rollback-strategies}

### Khôi phục tự động {#automated-rollback}

Nếu hook của một target thất bại, Xec sẽ gọi `rollback` đã cấu hình của nó và sau đó gọi `onError` với các phạm vi khôi phục tách biệt. Khôi phục có thể chạy sau một lỗi ở `beforeDeploy`, vì vậy hãy kiểm tra xem đã có gì thay đổi hay chưa. Không bao giờ hoàn tác một đợt triển khai sau đó của người vận hành khác. Một target thất bại không tự động đảo ngược các thành công trước đó trên những target khác.

`deployer.rollback()` triển khai lại một phiên bản tốt đã biết thông qua cùng một thực thể và yêu cầu phải có hook rollback. Lịch sử phiên bản của nó nằm trong bộ nhớ. Đối với một job CI chạy sau đó, hãy lưu trữ bền vững phiên bản trước đó, danh tính các target và kết quả triển khai vào một kho lưu trữ được kiểm soát quyền truy cập. Diễn tập việc khôi phục kèm các bài kiểm tra tương thích dữ liệu thực tế trước khi bật tính năng khôi phục tự động.

## Cấu hình triển khai {#deployment-configuration}

### Cấu hình theo môi trường {#environment-based-config}

Phân giải tên môi trường đã được rà soát thành một danh sách target được phép. Giữ bí mật trong môi trường triển khai. Đặt `timeout` theo từng target tính bằng mili giây và truyền `signal` của hook cho các thao tác hỗ trợ hủy bỏ.

## Thực hành tốt nhất {#best-practices}

### 1. Kiểm tra trước khi triển khai {#1-pre-deployment-checks}

Kiểm tra danh tính dự kiến, mã băm tạo phẩm, bản sửa đổi hiện tại, năng lực tải và đường dẫn khôi phục trước thay đổi đầu tiên. Báo lỗi ngay khi gặp một target không xác định.

### 2. Thông báo triển khai {#2-deployment-notifications}

Thông báo cho người phụ trách bằng kết quả đã ghi nhận. Báo cáo riêng rẽ lỗi triển khai, lỗi khôi phục và lỗi gửi thông báo.

### 3. Ghi nhật ký triển khai {#3-deployment-logging}

Lưu giữ thông tin phiên bản, target, thời lượng và kết quả. Bản diễn tập in ra toàn bộ kết quả cục bộ. Đối với môi trường production, hãy che giấu lỗi nhạy cảm và thông tin xác thực trước khi công bố bất kỳ báo cáo nào.

## Khắc phục sự cố {#troubleshooting}

### Các vấn đề thường gặp {#common-issues}

| Hiện tượng quan sát | Kiểm tra |
| --- | --- |
| Mọi target đều vượt qua ngay lập tức | Khi không có `verify` hoặc `healthCheck`, kiểm tra trạng thái mặc định luôn thành công. |
| Đầu dò đã cấu hình không bao giờ chạy | Một `verify` tùy chỉnh sẽ thay thế kiểm tra tích hợp sẵn. Hãy gọi `await ctx.healthCheck()` trong hook đó để bao gồm nó. |
| Một đợt phát hành phân tán thất bại một phần | Kiểm tra từng target, bao gồm `skipped`, `rollbackError` và `handlerError`. Đối soát trạng thái thực tế trước khi thử lại. |
| Một yêu cầu quá thời gian chờ có thể đã làm thay đổi target | Đọc bản sửa đổi đang hoạt động và trạng thái thao tác. Tránh thử lại một cách mù quáng. |

## Bước tiếp theo {#next-steps}

Xem [lệnh tùy chỉnh](../../commands/custom/creating-commands.md) để biết cách đăng ký lệnh và [tự động hóa kiểm thử](./testing.md) để biết cách kiểm thử các kịch bản lỗi.

## Tóm tắt {#summary}

Hãy dùng cùng một lệnh để diễn tập cả thành công lẫn thất bại. Trước khi đưa lên production, hãy thay thế các thao tác tệp tạm thời bằng một cơ chế triển khai đã được xác minh và chứng minh rằng một ứng viên thất bại vẫn giữ lại được một bản phát hành đang hoạt động.
