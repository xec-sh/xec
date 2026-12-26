---
title: "Triển khai Container Docker"
description: "Triển khai các image container bất biến với cơ chế kiểm tra sẵn sàng và khôi phục tường minh"
slug: "/vi/docs/recipes/deployment/docker-deploy"
locale: "vi"
canonicalId: "recipes/deployment/docker-deploy"
canonicalSha256: "906d0396dcf29228"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Triển khai Container Docker {#docker-container-deployment}

## Vấn đề {#problem}

Triển khai chính xác một image container trong khi vẫn bảo toàn dữ liệu bền vững và giữ lại một image có thể sử dụng để khôi phục.

## Giải pháp {#solution}

Để Docker Compose đảm nhận phần khai báo dịch vụ và Xec đảm nhận phần thực thi lệnh cũng như nghiệm thu. Sử dụng mã băm (digest) image đã được ghi nhận, một dự án Compose được đặt tên và cơ chế kiểm tra sức khỏe (healthcheck) ứng dụng thực sự. Một container đang chạy không đồng nghĩa với việc nó đã khỏe mạnh.

## Ví dụ nhanh {#quick-example}

```typescript
const image = process.env.APP_IMAGE;
if (!image || !/@sha256:[a-f0-9]{64}$/.test(image)) throw new Error('APP_IMAGE must be a pinned image digest');
const docker = $.env({ APP_IMAGE: image });
await docker`docker compose --project-name myapp -f compose.production.yaml pull`;
await docker`docker compose --project-name myapp -f compose.production.yaml up -d --wait --wait-timeout 120`;
await docker`npm run verify:container-release -- ${image}`;
```

Dự án cung cấp `verify:container-release` để kiểm tra danh tính và hành vi của ứng dụng đang phục vụ. [Tùy chọn wait của Compose](https://docs.docker.com/reference/cli/docker/compose/up/) sử dụng hợp đồng sức khỏe đã được khai báo của dịch vụ.

## Công thức Triển khai Docker hoàn chỉnh {#complete-docker-deployment-recipes}

### Cấu hình {#configuration}

```yaml
# compose.production.yaml — the Node application exposes /health.
services:
  app:
    image: ${APP_IMAGE:?Set the accepted image digest}
    ports:
      - 127.0.0.1:3000:3000
    restart: unless-stopped
    healthcheck:
      test:
        - CMD
        - node
        - --input-type=module
        - -e
        - "const r = await fetch('http://127.0.0.1:3000/health', {signal: AbortSignal.timeout(2000)}); if (!r.ok) process.exitCode = 1"
      interval: 5s
      timeout: 3s
      retries: 12
```

Thêm các volume, giới hạn tài nguyên và bí mật ứng dụng đã được rà soát vào bản khai báo của dự án. Không đặt mật khẩu cơ sở dữ liệu hay thẻ image `latest` có thể thay đổi vào ví dụ dùng chung.

### Xây dựng và Triển khai Docker nhiều giai đoạn {#multi-stage-docker-build-and-deploy}

Xây dựng một lần bằng Dockerfile nhiều giai đoạn của ứng dụng, sau đó xuất bản tạo phẩm đó. Commit nguồn được dùng làm thẻ để tra cứu; hãy phân giải và ghi nhận lại mã băm (digest) trên registry trước khi triển khai.

```typescript
const repository = process.env.IMAGE_REPOSITORY;
const commit = (await $`git rev-parse HEAD`.text()).trim();
if (!repository || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Repository and full commit are required');
const image = `${repository}:${commit}`;
await $`docker build --tag ${image} .`;
await $`docker push ${image}`;
console.log(`Published ${image}; resolve its registry digest for APP_IMAGE`);
```

Dockerfile và lockfile chịu trách nhiệm quản lý việc cài đặt phụ thuộc và đầu vào quá trình build. Xec không tạo ra một quy trình build ứng dụng thứ hai.

### Triển khai Blue-Green {#blue-green-deployment}

Blue-green đòi hỏi hai khe dịch vụ (slot) độc lập, cơ chế chuyển hướng lưu lượng đã được rà soát và rút tải kết nối (draining). Hãy giữ các định nghĩa đó trong trình điều phối của ứng dụng. Các hook Deployer sau đây điều phối giao thức khe dịch vụ sẵn có; bản thân tên chiến lược của Xec không tự tạo ra bộ cân bằng tải.

```typescript
import { Deployer } from '@xec-sh/ops';
const image = process.env.APP_IMAGE;
if (!image || !/@sha256:[a-f0-9]{64}$/.test(image)) throw new Error('Pin APP_IMAGE');
const result = await Deployer.create({
  name: 'container-slots', targets: ['myapp'], strategy: 'blue-green', timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await ctx.exec`npm run slot:prepare -- ${ctx.version}`; },
    deploy: async ctx => { await ctx.exec`npm run slot:activate -- ${ctx.version}`; },
    verify: async ctx => (await ctx.exec`npm run slot:verify -- ${ctx.version}`).ok,
    rollback: async ctx => { await ctx.exec`npm run slot:restore-reviewed`; }
  }
}).deploy(image);
if (!result.success) throw new Error(JSON.stringify(result));
```

Các script package được chỉ định phải triển khai danh tính khe, trạng thái sẵn sàng, định tuyến, rút tải và khôi phục một cách bền vững. Giữ lại khe trước đó cho đến khi bước nghiệm thu ứng dụng thành công.

### Quản lý Docker Registry {#docker-registry-management}

Xác thực bằng cơ chế thông tin xác thực của CI runner, sau đó sử dụng tham chiếu kho lưu trữ đã ghim cố định. Không in mật khẩu ra màn hình hoặc nhúng chúng vào lệnh shell. Việc loại bỏ image cũ là một chính sách lưu giữ riêng biệt; không dọn dẹp toàn bộ image trên máy chủ hay xóa mã băm đã nghiệm thu trước đó như một phần của quá trình triển khai.

### Giám sát và Ghi nhật ký Container {#container-monitoring-and-logging}

```typescript
await $`docker compose --project-name myapp -f compose.production.yaml ps`;
await $`docker compose --project-name myapp -f compose.production.yaml logs --tail 100 app`;
```

Sử dụng [công thức kiểm tra sức khỏe](../maintenance/health-checks.md) để xác định trạng thái sẵn sàng tường minh và [công thức ghi nhật ký](../maintenance/log-aggregation.md) để truy vết nguồn gốc.

## Ví dụ sử dụng {#usage-examples}

```bash
APP_IMAGE=registry.example.com/myapp@sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef01234567 xec run scripts/deploy-container.ts
```

Lưu ví dụ nhanh theo đường dẫn đó và thay thế mã băm minh họa bằng mã băm thực tế trên registry đã được nghiệm thu.

## Thực hành tốt nhất {#best-practices}

Giữ danh tính image, tên dự án Compose và quyền sở hữu volume thật tường minh. Kiểm tra tính tương thích lược đồ (schema) trước khi thay thế ứng dụng. Bảo toàn mã băm trước đó. `up` có thể thay thế các container; về bản chất nó không phải là thao tác không gián đoạn.

## Xử lý sự cố {#troubleshooting}

### Container không khởi động {#container-wont-start}

```bash
docker compose --project-name myapp -f compose.production.yaml ps
docker compose --project-name myapp -f compose.production.yaml logs --tail 100 app
```

Kiểm tra chính xác mã băm image, lệnh chạy, biến môi trường và healthcheck đã khai báo trước khi thay đổi chính sách khởi động lại.

### Mức sử dụng bộ nhớ cao {#high-memory-usage}

Kiểm tra các chỉ số và giới hạn đã cấu hình của container đích. Không chấm dứt các container của dự án khác chỉ để ép một bài kiểm thử chạy qua.

### Sự cố mạng {#network-issues}

Kiểm tra các mạng đã khai báo, cổng loopback được công bố và trình lắng nghe đích. Một kết nối mạng Docker và một phản hồi kiểm tra sức khỏe HTTP chứng minh những điều kiện khác nhau.

## Chủ đề liên quan {#related-topics}

- [Triển khai Node.js](node-app-deploy.md)
- [Triển khai Kubernetes](k8s-deploy.md)
- [Sao lưu và Khôi phục](../maintenance/backup-restore.md)
