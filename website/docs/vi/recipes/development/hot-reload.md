---
title: "Quy trình phát triển Hot Reload"
description: "Triển khai hot reload và quy trình phát triển trực tiếp bằng Xec"
slug: "/vi/docs/recipes/development/hot-reload"
locale: "vi"
canonicalId: "recipes/development/hot-reload"
canonicalSha256: "5e1217d7ccc785ae"
source_files:
  - apps/xec/src/commands/watch.ts
  - packages/loader/src/watch/file-watcher.ts
---

# Quy trình phát triển Hot Reload {#hot-reload-development-workflows}

## Vấn đề {#problem}

Thiết lập quy trình phát triển hiệu quả với khả năng tự động build lại, thay thế mô-đun nóng (HMR) và tải lại trình duyệt đồng bộ trên nhiều dịch vụ và môi trường.

## Giải pháp {#solution}

Xec cung cấp khả năng theo dõi tệp và thực thi lệnh tích hợp sẵn, trong khi máy chủ phát triển được chọn sẽ đảm nhận HMR và khởi động lại backend. Hãy dùng trình theo dõi dùng chung của Xec cho các bước build bổ sung thay vì đưa thêm một trình theo dõi hoặc giao thức tải lại thứ hai vào dự án.

## Ví dụ nhanh {#quick-example}

```typescript
// The package scripts own their framework's HMR/restart behavior.
// Xec awaits both programs and propagates failure and cancellation.
await $.parallel.all([
  $`npm run dev:frontend`,
  $`npm run dev:backend`
], { maxConcurrency: 2 });
```

## Các công thức Hot Reload hoàn chỉnh {#complete-hot-reload-recipes}

### Cấu hình {#configuration}

```yaml
version: '1.0'
tasks:
  dev:
    description: Start the project development servers
    command: xec run scripts/dev-server.ts
  watch-assets:
    description: Rebuild additional assets through Xec's shared watcher
    command: xec watch local "src/assets/**/*" --command "npm run build:assets"
```

### Máy chủ phát triển Full-Stack {#full-stack-development-server}

```typescript
// scripts/dev-server.ts
import { $ } from '@xec-sh/core';

// Vite/React/your backend runtime own HMR and process replacement. Xec does not
// create another WebSocket protocol or rewrite the application's configuration.
// Define these scripts in package.json before starting this orchestrator.
await $.parallel.all([
  $`npm run dev:frontend`,
  $`npm run dev:backend`,
  $`xec watch local "src/assets/**/*" --command "npm run build:assets"`
], { maxConcurrency: 3 });
```

### Hot Reload phát triển di động {#mobile-development-hot-reload}

```typescript
// Let the project's installed mobile toolchain own hot reload and device selection.
// Start the desired emulator separately; do not start every device implicitly.
const platform = args[0];
if (platform === 'react-native') {
  await $`npm run dev:mobile`;
} else if (platform === 'flutter') {
  await $`flutter run --hot`;
} else {
  throw new Error('Select react-native or flutter');
}
```

## Ví dụ sử dụng {#usage-examples}

```bash
# Start full development environment
xec dev

# Watch specific files
xec watch local "src/**/*.ts" --command "npm run build"

# Run the full-stack script directly
xec run scripts/dev-server.ts

# Mobile development
xec run scripts/mobile-dev.ts react-native
```

## Thực hành tốt nhất {#best-practices}

1. **Sử dụng theo dõi tệp hiệu quả** với các mẫu loại trừ phù hợp
2. **Giảm tần suất kích hoạt (debounce) cho thay đổi liên tiếp** để tránh build lại quá mức
3. **Triển khai tắt tiến trình êm dịu** cho toàn bộ tiến trình
4. **Sử dụng thay thế mô-đun nóng (HMR)** bất cứ khi nào có thể
5. **Tách riêng tiến trình build và tiến trình phục vụ**
6. **Theo dõi mức sử dụng bộ nhớ** trong các phiên phát triển kéo dài
7. **Lưu đệm các gói phụ thuộc** để tăng tốc độ build lại

## Khắc phục sự cố {#troubleshooting}

### Cổng đã được sử dụng {#port-already-in-use}

Kiểm tra tiến trình đang lắng nghe và cổng máy chủ đã cấu hình. Chỉ dừng tiến trình phát triển mà bạn sở hữu, hoặc chọn một cổng khác thông qua cấu hình của máy chủ đó.

```bash
lsof -i :3000
```

### Hot Reload không hoạt động {#hot-reload-not-working}

Hãy kiểm tra đầu ra của máy chủ phát triển trước tiên. Xác nhận đường dẫn đang được theo dõi, các thư mục bị bỏ qua và liệu công cụ đó có yêu cầu khởi động lại hoàn toàn hay hỗ trợ HMR. Dùng trình theo dõi của Xec cho các tệp nằm ngoài đồ thị theo dõi của framework đó; tránh để hai công cụ cùng build lại vào một thư mục đầu ra.

## Chủ đề liên quan {#related-topics}

- [Thiết lập cơ sở dữ liệu](database-setup.md)
- [Giả lập API](api-mocking.md)
- [Tạo dữ liệu kiểm thử](test-data.md)
- [Phát triển với Docker](../deployment/docker-deploy.md)
