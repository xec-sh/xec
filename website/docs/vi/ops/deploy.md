---
sidebar_position: 2
sidebar_label: "Triển khai"
title: "Công cụ triển khai"
description: "Các hook triển khai tường minh, tính đồng thời trên target, xác minh và khôi phục"
slug: "/vi/docs/ops/deploy"
locale: "vi"
canonicalId: "ops/deploy"
canonicalSha256: "e05bd0ee7d6358a1"
---

# Công cụ triển khai {#deployment-engine}

`Deployer` điều phối các hook cho một danh sách định danh target. Các hook thực hiện việc triển khai và bất kỳ thao tác chuyển hướng lưu lượng nào. Chỉ riêng tên target không chọn một kết nối SSH: `ctx.exec` thực thi cục bộ trừ khi `Command` của nó chỉ định tường minh một bộ điều hợp.

## Sử dụng cơ bản {#basic-usage}

```typescript
import { Deployer } from '@xec-sh/ops';

const deployer = Deployer.create({
  name: 'api', targets: ['web-1.example.com', 'web-2.example.com'],
  strategy: 'rolling', maxConcurrent: 1, abortOnFirstFailure: true,
  timeout: 120_000,
  hooks: {
    deploy: async ctx => {
      await ctx.exec({
        command: 'deployctl', args: ['activate', ctx.version],
        adapter: 'ssh',
        adapterOptions: { type: 'ssh', host: ctx.target, username: 'deploy' },
      });
    },
    rollback: async ctx => {
      if (!ctx.previousVersion) throw new Error('No previous version recorded');
      await ctx.exec({
        command: 'deployctl', args: ['activate', ctx.previousVersion],
        adapter: 'ssh',
        adapterOptions: { type: 'ssh', host: ctx.target, username: 'deploy' },
      });
    },
  },
});

const result = await deployer.deploy('v1.2.3');
console.log(result.success, result.targets);
```

`deployctl` trong ví dụ này là lệnh triển khai riêng của ứng dụng. Xec nắm giữ lớp truyền tải, việc hủy bỏ và kết quả thực thi; ứng dụng định nghĩa cách một bản phát hành trở thành trạng thái hoạt động.

## Chiến lược {#strategies}

| Chiến lược | Lập lịch |
| --- | --- |
| `rolling` | Tối đa `maxConcurrent` target; giới hạn mặc định là một. |
| `canary` | Triển khai target đầu tiên một lần, xác minh nó, rồi cuộn qua các target còn lại. |
| `all-at-once` | Bắt đầu tất cả các target đồng thời. |
| `blue-green` | Cùng cách lập lịch hook đồng thời; việc cấp phát hạ tầng và chuyển đổi lưu lượng vẫn là trách nhiệm tường minh của hook. |

`strategy` là bắt buộc. Với `abortOnFirstFailure`, cơ chế lập lịch rolling sẽ dừng tiếp nhận thêm target mới sau một lỗi, nhưng vẫn chờ tất cả các target đang chạy hoàn tất. Các target chưa được thử sẽ được ghi nhận với `skipped: true` và `success: false`.

## Kiểm tra sức khỏe {#health-checks}

Một bài kiểm tra sức khỏe đã cấu hình sẽ chạy sau hook deploy trừ khi một hook `verify` tùy chỉnh thay thế nó. Nếu cả URL và lệnh đều được cung cấp, cả hai phải đạt. `retries` đếm số lần thử; `interval` là khoảng trễ giữa các lần thử thất bại.

```typescript
import { Deployer } from '@xec-sh/ops';

const deployer = Deployer.create({
  name: 'api', targets: ['web-1.example.com'], strategy: 'rolling',
  healthCheck: { url: 'https://{{target}}/health', timeout: 5000, retries: 3, interval: 1000 },
  hooks: {
    deploy: async ctx => {
      await ctx.exec`deployment-tool --target ${ctx.target} --version ${ctx.version}`;
    },
  },
});
console.log(await deployer.deploy('v1.2.3'));
```

`healthCheck.command` là nguồn shell cục bộ đáng tin cậy. Một trình giữ chỗ `{{target}}` không đặt trong dấu ngoặc kép sẽ được thay thế bằng một tham số đã được trích dẫn shell an toàn. Không bọc trình giữ chỗ đó bằng thêm dấu ngoặc kép shell. Nên ưu tiên `verify` và một mẫu `ctx.exec` thông thường hoặc danh sách tham số nguyên văn cho các kiểm tra phức tạp hơn.

## Các hook {#hooks}

| Hook | Thời điểm |
| --- | --- |
| `beforeDeploy` | Trước khi triển khai target. |
| `deploy` | Hành động triển khai bắt buộc. |
| `verify` | Xác minh tùy chọn; trả về false sẽ đánh dấu target thất bại. |
| `afterDeploy` | Sau khi xác minh thành công. |
| `rollback` | Khôi phục tường minh sau khi một target thất bại. |
| `onError` | Xử lý lỗi sau khi việc khôi phục đã lắng xuống. |

Ngữ cảnh chứa `target`, `version`, `previousVersion`, `attempt`, `signal`, `exec`, `healthCheck()` và `log()`. Các template literal tự động thoát dữ liệu được chèn vào. Các lệnh dạng chuỗi vẫn được hỗ trợ như nguồn shell đáng tin cậy. Cả hai dạng đều trả về một promise của `ExecutionResult` lõi và từ chối (reject) khi gặp mã thoát khác không ngoài dự kiến.

Tất cả các lệnh `ctx.exec` đã bắt đầu đều được chờ hội tụ trước khi thao tác hook hoàn tất. Sử dụng một `Command` với `throwOnNonZeroExit: false` cho kết quả khác không có dự kiến. `env` và `cwd` trong cấu hình triển khai áp dụng cho các lệnh hook cục bộ.

## Khôi phục (Rollback) {#rollback}

Lỗi ở một target chỉ gọi hook rollback đã cấu hình của nó sau khi thao tác ban đầu đã lắng xuống. Quá trình khôi phục nhận một phạm vi hủy bỏ có giới hạn thời gian mới. `rolledBack: true` có nghĩa là hook đó đã hoàn tất thành công; `rollbackError` và `handlerError` phơi bày các lỗi của quá trình khôi phục hoặc trình xử lý lỗi.

Phương thức tường minh `deployer.rollback()` triển khai lại phiên bản tốt đã biết gần nhất thông qua các hook triển khai. Sau một lần triển khai thành công, đó là phiên bản thành công trước đó; sau một lần triển khai thất bại, đó là phiên bản thành công gần nhất. Lịch sử phiên bản nằm trong bộ nhớ, và một lần triển khai đầu tiên bị thất bại sẽ không có phiên bản tốt đã biết nào để khôi phục.

## Kết quả {#result}

`success` yêu cầu kết quả thành công trên mọi target. `targets` giữ nguyên thứ tự đã cấu hình và bao gồm các trường lỗi, thời lượng và khôi phục. `summary` đếm tổng số target, số target thành công, số lần thất bại và số hook rollback thành công.

## Hủy bỏ {#cancellation}

`deploy(version, { signal })` và `rollback({ signal })` chấp nhận một `AbortSignal`. Các lệnh lõi kế thừa việc hủy bỏ và hạn chót cho từng target (`timeout`, mặc định năm phút). Các hook tùy chỉnh phải truyền `ctx.signal` vào công việc bất đồng bộ. Thao tác sẽ chờ việc dọn dẹp hook và lệnh gốc hoàn tất; nó không trả về thành công trong khi chúng vẫn đang chạy.
