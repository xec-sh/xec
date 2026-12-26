---
title: "Triển khai trang web tĩnh"
description: "Xuất bản một trang web tĩnh đã chuẩn bị sẵn và xác minh nguồn phục vụ thực tế của nó"
slug: "/vi/docs/recipes/deployment/static-site-deploy"
locale: "vi"
canonicalId: "recipes/deployment/static-site-deploy"
canonicalSha256: "cec61910572a5768"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Triển khai trang web tĩnh {#static-site-deployment}

## Vấn đề {#problem}

Xuất bản một artifact tĩnh đã xác định mà không làm mất bản phát hành trước đó hoặc nhầm lẫn giữa việc tải lên thành công với việc nội dung mới thực sự đang được phục vụ.

## Giải pháp {#solution}

Biên dịch một lần, giữ lại đầu ra và danh tính bản phát hành, sau đó sử dụng luồng triển khai của nhà cung cấp lưu trữ. Xec điều phối luồng đó và kiểm tra kết quả. Việc xóa bộ nhớ đệm (cache invalidation) và kích hoạt nguồn phục vụ (origin activation) là hai thao tác tách biệt.

## Ví dụ nhanh {#quick-example}

Đoạn mã này đưa bản dựng đã chuẩn bị sẵn lên một tiền tố S3 bất biến. Nó cố ý không xóa trang hiện tại hoặc thay đổi nguồn phục vụ của trang:

```typescript
const bucket = process.env.SITE_BUCKET;
const commit = args[0];
if (!bucket || !/^[a-z0-9][a-z0-9.-]+$/.test(bucket)) throw new Error('Select SITE_BUCKET');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Pass the prepared source commit');
await $`npm run verify:site-artifact -- ${commit}`;
const destination = `s3://${bucket}/releases/${commit}/`;
await $`aws s3 cp dist/ ${destination} --recursive`;
console.log(`Staged ${destination}; origin activation and acceptance are still required`);
```

`verify:site-artifact` là bước kiểm tra của dự án để đảm bảo `dist/` thuộc về commit đó. Hãy cấu hình thông tin xác thực AWS bên ngoài script.

## Công thức triển khai hoàn chỉnh {#complete-deployment-recipes}

### Cấu hình {#configuration}

```yaml
version: '1.0'
tasks:
  site:build:
    command: npm run build
  site:stage:
    params:
      - name: commit
        required: true
    command: xec run scripts/stage-site.ts ${params.commit}
  site:deploy:
    params:
      - name: commit
        required: true
    command: xec run scripts/deploy-site.ts ${params.commit}
```

Giữ tách biệt bước biên dịch và tải lên để các lần thử lại không âm thầm biên dịch ra một artifact khác.

### Script triển khai đa nền tảng {#multi-platform-deployment-script}

Sử dụng một điểm vào của nhà cung cấp đã được rà soát thay vì tự phát minh một cơ chế chuyển đổi nguồn phục vụ dùng chung. Các script dự án này triển khai hợp đồng triển khai và khôi phục của máy chủ được chỉ định:

```typescript
// scripts/deploy-site.ts
import { Deployer } from '@xec-sh/ops';
const provider = process.env.SITE_PROVIDER;
const commit = args[0];
if (provider !== 's3' && provider !== 'nginx') throw new Error('Select s3 or nginx');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Pass a full commit');
const result = await Deployer.create({
  name: 'static-site', targets: [provider], strategy: 'all-at-once', timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await ctx.exec`npm run site:prepare -- ${ctx.target} ${ctx.version}`; },
    deploy: async ctx => { await ctx.exec`npm run site:activate -- ${ctx.target} ${ctx.version}`; },
    verify: async ctx => (await ctx.exec`npm run site:verify -- ${ctx.target} ${ctx.version}`).ok,
    rollback: async ctx => { await ctx.exec`npm run site:restore-reviewed -- ${ctx.target}`; }
  }
}).deploy(commit);
console.log(result);
if (!result.success) throw new Error('Site activation or acceptance failed');
```

Đối với S3, dự án kiểm soát tiền tố bucket và nguồn CDN. Đối với Nginx, dự án kiểm soát thư mục bất biến và bộ chọn phục vụ. `site:verify` phải tải từ nguồn công khai và so sánh dấu hiệu bản phát hành kỳ vọng. Giữ lại bộ chọn và artifact trước đó; việc hoàn nguyên mã không làm hoàn nguyên dữ liệu bên ngoài.

### Triển khai CDN với tối ưu hóa {#cdn-deployment-with-optimization}

Sau khi nguồn phục vụ đã chuyển đổi thành công, chỉ xóa bộ nhớ đệm cho các đường dẫn bắt buộc theo chính sách cache đã chọn và chờ thao tác xóa đó hoàn tất:

```typescript
const distribution = process.env.CLOUDFRONT_DISTRIBUTION;
if (!distribution) throw new Error('CLOUDFRONT_DISTRIBUTION is required');
const id = (await $`aws cloudfront create-invalidation --distribution-id ${distribution} --paths ${'/*'} --query Invalidation.Id --output text`.text()).trim();
if (!id || id === 'None') throw new Error('CloudFront did not return an invalidation ID');
await $`aws cloudfront wait invalidation-completed --distribution-id ${distribution} --id ${id}`.timeout(660_000);
```

Trình chờ [AWS invalidation waiter](https://docs.aws.amazon.com/cli/latest/reference/cloudfront/wait/invalidation-completed.html) xác nhận việc xóa cache đã hoàn tất, không xác nhận tính đúng đắn của ứng dụng. Hãy tải và xác minh bản phát hành công khai sau đó.

## Quản lý chứng chỉ SSL {#ssl-certificate-management}

Sử dụng vòng đời chứng chỉ của nhà cung cấp lưu trữ, hoặc [công thức gia hạn chứng chỉ](../maintenance/certificate-renewal.md) cho máy chủ được quản lý tường minh. Không tạo cấu hình Nginx âm thầm tắt xác thực chứng chỉ hoặc thay thế listener của một trang web khác.

## Tối ưu hóa hiệu năng {#performance-optimization}

Hãy để công cụ đóng gói (bundler) của trang web đảm nhận việc nén, băm nội dung (content hash) và source map. Tải lên các tài nguyên bất biến kèm chính sách cache đã rà soát và giữ cho HTML/siêu dữ liệu phát hành có thể tái xác thực. Không đổi tên hoặc nén gzip tệp sau khi đã sinh tham chiếu trừ khi công cụ build cũng cập nhật các tham chiếu đó.

## Ví dụ sử dụng {#usage-examples}

```bash
xec run scripts/stage-site.ts 0123456789abcdef0123456789abcdef01234567
SITE_PROVIDER=s3 xec run scripts/deploy-site.ts 0123456789abcdef0123456789abcdef01234567
```

Sử dụng một commit thực tế đã chuẩn bị sẵn và triển khai các hook nhà cung cấp được đặt tên trước khi kích hoạt.

## Thực hành tốt nhất {#best-practices}

Kiểm tra các đường dẫn tài nguyên tương đối, chuyển hướng, neo phân đoạn (fragment anchor) và URL cơ sở production. Giữ lại một artifact đã được chấp nhận trước đó. Xác minh cả HTML lẫn các tài nguyên đại diện thông qua nguồn công khai thực tế, bao gồm cả các header bộ nhớ đệm.

## Xử lý sự cố {#troubleshooting}

### Sự cố bộ nhớ đệm {#cache-issues}

```typescript
const origin = process.env.SITE_URL;
if (!origin || new URL(origin).protocol !== 'https:') throw new Error('Select an HTTPS SITE_URL');
const response = await fetch(origin, { signal: AbortSignal.timeout(5000) });
console.log({ status: response.status, cacheControl: response.headers.get('cache-control'), age: response.headers.get('age') });
if (!response.ok) throw new Error('Published site is not reachable');
```

Kiểm tra lựa chọn nguồn phục vụ trước khi thực hiện xóa bộ nhớ đệm lại.

### Lỗi CORS {#cors-errors}

Chỉ cấu hình các origin, phương thức và header mà ứng dụng cần. CORS là chính sách của trình duyệt; nó không xác thực quyền truy cập vào bucket riêng tư hay thay thế bước kiểm tra phân quyền tệp.

## Chủ đề liên quan {#related-topics}

- [Triển khai Docker](docker-deploy.md)
- [GitHub Actions](../integration/github-actions.md)
- [Gia hạn chứng chỉ](../maintenance/certificate-renewal.md)
