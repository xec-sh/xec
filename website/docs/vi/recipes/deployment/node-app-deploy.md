---
title: "Triển khai ứng dụng Node.js"
description: "Triển khai các dịch vụ Node.js với hợp đồng phát hành và nghiệm thu rõ ràng"
slug: "/vi/docs/recipes/deployment/node-app-deploy"
locale: "vi"
canonicalId: "recipes/deployment/node-app-deploy"
canonicalSha256: "e0c36e193119b77b"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Triển khai ứng dụng Node.js {#nodejs-application-deployment}

## Vấn đề {#problem}

Cập nhật mã nguồn, cài đặt dependency, chuyển đổi tiến trình và ứng dụng khỏe mạnh là những trạng thái khác nhau. Quá trình triển khai phải giữ nguyên sự phân biệt đó và cung cấp một lộ trình khôi phục đã biết trước.

## Giải pháp {#solution}

Sử dụng `Deployer` dùng chung để điều phối các target. Ứng dụng tự quản lý việc cài đặt bản phát hành, trình quản lý tiến trình, tính tương thích cơ sở dữ liệu và bản ghi bền vững về bản phát hành trước đó. Xec điều phối các hook và báo cáo kết quả của từng target; nó không suy diễn giao thức đó từ `git pull` hay tên một tiến trình.

## Ví dụ nhanh {#quick-example}

Target đã có sẵn các package script `deploy:release` và `verify:release` được rà soát. Hãy truyền một mã định danh bản phát hành bất biến thay vì `latest`.

```typescript
const version = args[0];
if (!version || !/^[a-f0-9]{40}$/.test(version)) throw new Error('Pass a full release commit');
const server = $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app');
await server`npm run deploy:release -- ${version}`;
await server`npm run verify:release -- ${version}`;
```

Hai package script này phải thực sự thực hiện cài đặt/kích hoạt và xác minh bản phát hành đó. Xec không cung cấp các lệnh có tên đặc thù cho ứng dụng như vậy.

## Công thức triển khai hoàn chỉnh {#complete-deployment-recipe}

### Cấu hình {#configuration}

```yaml
version: '1.0'
targets:
  hosts:
    staging:
      type: ssh
      host: staging.example.com
      user: deploy
      hostKeyChecking: strict
    production:
      type: ssh
      host: production.example.com
      user: deploy
      hostKeyChecking: strict
tasks:
  deploy:
    description: Deploy and verify a prepared release
    params:
      - name: commit
        required: true
    command: xec run scripts/deploy.ts ${params.commit}
```

Hãy cấp phát trước host key và thông tin xác thực kỳ vọng trước khi chạy. Điểm vào triển khai của ứng dụng phải tuần tự hóa các cập nhật xung đột vào cùng một bản cài đặt.

### Script triển khai {#deployment-script}

```typescript
// scripts/deploy.ts
import { ConfigurationManager, TargetResolver, createTargetEngine, Deployer } from '@xec-sh/ops';
const version = args[0] ?? process.env.RELEASE_COMMIT;
const environment = process.env.DEPLOY_TARGET ?? 'staging';
if (environment !== 'staging' && environment !== 'production') throw new Error('Select staging or production');
if (!version || !/^[a-f0-9]{40}$/.test(version)) throw new Error('Pass a full release commit');
const config = new ConfigurationManager();
await config.load();
const target = await new TargetResolver(config.getConfig()).resolve(`hosts.${environment}`);
const server = (await createTargetEngine(target)).cd('/srv/app');
const result = await Deployer.create({
  name: 'node-service',
  targets: [target.id],
  strategy: 'rolling',
  maxConcurrent: 1,
  abortOnFirstFailure: true,
  timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await server`npm run deploy:prepare -- ${ctx.version}`.signal(ctx.signal); },
    deploy: async ctx => { await server`npm run deploy:activate -- ${ctx.version}`.signal(ctx.signal); },
    verify: async ctx => (await server`npm run verify:release -- ${ctx.version}`.signal(ctx.signal).nothrow()).ok,
    rollback: async ctx => { await server`npm run deploy:restore-reviewed`.signal(ctx.signal); }
  }
}).deploy(version);
console.log(result);
if (!result.success) throw new Error('Deployment failed; inspect target and rollback results');
```

`deploy:prepare` kiểm tra gói lưu trữ, tính tương thích và bản phát hành khôi phục sẵn có mà không chuyển đổi tiến trình. `deploy:activate` chuyển đổi bản cài đặt. `verify:release` kiểm tra cả danh tính lẫn hành vi. `deploy:restore-reviewed` khôi phục trạng thái đã được nghiệm thu bền vững trước đó và xác minh lại; nó phải an toàn cả khi bước chuẩn bị thất bại trước lúc kích hoạt. Hãy định nghĩa các script này trong dự án đích. Kết quả `Deployer` trong bộ nhớ không phải là sổ cái phát hành bền vững.

### Kiểm tra trước khi triển khai {#pre-deployment-checks}

Trước lần thay đổi trạng thái đầu tiên, hãy xác minh danh tính target, dung lượng đĩa trống, đúng digest của artifact, tính tương thích schema và artifact khôi phục. Chạy các bước kiểm tra đã khai báo của dự án:

```typescript
const server = $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app');
await server`node --version`;
await server`npm run deploy:preflight`;
```

Không cài đặt lại các dependency production ngay trong thư mục đang chạy như một bước thăm dò trước khi triển khai.

### Xác nhận sau khi triển khai {#post-deployment-validation}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const expected = args[0];
if (!expected) throw new Error('Pass the expected release identity');
await HealthChecker.create().http('https://staging.example.com/health', { status: 200, timeout: 3000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 1000 });
await $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app')
  `npm run verify:release -- ${expected}`;
```

Chỉ riêng mã HTTP 200 không thể phân biệt được bản phát hành mới với tiến trình cũ vẫn đang phục vụ lưu lượng.

## Triển khai không gián đoạn (Zero-Downtime) {#zero-downtime-deployment}

Tính sẵn sàng phụ thuộc vào hợp đồng sẵn sàng (readiness contract) của ứng dụng, công suất dự phòng, xả kết nối (connection draining) và các chuyển đổi trạng thái tương thích. Chiến lược cuộn (rolling) chỉ kiểm soát thứ tự target; nó không thể biến một tiến trình đơn lẻ hay một migration không tương thích thành bản cập nhật không gián đoạn. Hãy kiểm thử quá trình chuyển đổi và khôi phục thực tế trước khi đưa ra cam kết đó.

## Triển khai dựa trên Docker {#docker-based-deployment}

Sử dụng [công thức triển khai Docker](docker-deploy.md) để có image bất biến và một dự án Compose tường minh. Tránh build trên từng máy chủ production hoặc gắn lại thẻ (retag) một image không rõ nguồn gốc làm bản phát hành trước đó.

## Ví dụ sử dụng {#usage-examples}

```bash
xec run scripts/deploy.ts 0123456789abcdef0123456789abcdef01234567
```

Mã định danh ví dụ phải được thay thế bằng một bản phát hành thực tế, đã được chuẩn bị sẵn cho target.

## Thực hành tốt nhất {#best-practices}

Tách biệt các bước chuẩn bị, kích hoạt và nghiệm thu. Giữ lại artifact trước đó và chính sách khôi phục dữ liệu. Sử dụng khóa riêng cho từng bản cài đặt, các thao tác có giới hạn thời gian và kiểm tra danh tính ứng dụng tường minh. Không thử lại một thao tác thay đổi đã hoàn thành một phần cho đến khi biết rõ kết quả của nó.

## Các mẫu phổ biến {#common-patterns}

### Cấu hình theo từng môi trường {#environment-specific-configuration}

Phân giải cấu hình đã khai báo thay vì diễn giải tên môi trường như một hostname:

```typescript
import { ConfigurationManager, TargetResolver, createTargetEngine } from '@xec-sh/ops';
const environment = args[0];
if (environment !== 'staging' && environment !== 'production') throw new Error('Select staging or production');
const config = new ConfigurationManager();
await config.load();
const target = await new TargetResolver(config.getConfig()).resolve(`hosts.${environment}`);
const engine = await createTargetEngine(target);
await engine`hostname`;
```

Một target production bị thiếu sẽ báo lỗi; nó không bao giờ âm thầm chọn máy cục bộ.

### Triển khai song song {#parallel-deployment}

Đối với các bản cài đặt độc lập, hãy cấu hình `Deployer` với `strategy: 'rolling'` và giới hạn `maxConcurrent` đã được rà soát. Các hook phải phân giải `ctx.target` tới engine của bản cài đặt đó. Tránh bọc thêm một `Promise.all` không giới hạn thứ hai bên ngoài một quy trình triển khai đã được quản lý.

### Triển khai tuần tự kèm xác minh {#sequential-deployment-with-validation}

Sử dụng `maxConcurrent: 1` và `abortOnFirstFailure: true`. Target tiếp theo chỉ bắt đầu sau khi các hook và bước xác minh của target trước đó hoàn tất; một target thất bại và các target bị bỏ qua vẫn hiển thị rõ trong kết quả.

## Xử lý sự cố {#troubleshooting}

### Triển khai thất bại {#deployment-fails}

Kiểm tra kết quả và target được nêu tên trước khi thử lại:

```typescript
await $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app')`npm run deploy:status`;
```

Lệnh `deploy:status` của ứng dụng cần xác định được bản phát hành đang chọn và mọi quá trình chuyển đổi còn dang dở.

### Quy trình khôi phục (Rollback) {#rollback-procedure}

Sử dụng bản phát hành khôi phục đã được ghi nhận và artifact đã xác minh của nó, không dùng một bản sửa đổi Git phỏng đoán. Hook rollback có phạm vi khôi phục có giới hạn riêng và lỗi của nó được báo cáo tách biệt. Khôi phục mã nguồn không đảo ngược các thay đổi cơ sở dữ liệu; các migration dữ liệu không tương thích đòi hỏi kế hoạch khôi phục riêng.

## Chủ đề liên quan {#related-topics}

- [Triển khai Docker](docker-deploy.md)
- [Kiểm tra trạng thái](../maintenance/health-checks.md)
- [Sao lưu và khôi phục](../maintenance/backup-restore.md)
- [Deployment API](../../ops/deploy.md)
