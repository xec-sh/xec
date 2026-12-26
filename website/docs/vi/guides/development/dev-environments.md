---
sidebar_position: 2
title: "Môi trường phát triển cục bộ"
description: "Thiết lập và quản lý môi trường phát triển cục bộ với Xec"
slug: "/vi/docs/guides/development/dev-environments"
locale: "vi"
canonicalId: "guides/development/dev-environments"
canonicalSha256: "90db1e9e3f825d20"
---

# Môi trường phát triển cục bộ {#local-development-environments}

## Vấn đề {#problem}

Các nhóm phát triển cần những môi trường cục bộ nhất quán, có thể tái lập và khớp với môi trường production. Việc thiết lập thủ công dẫn đến tình trạng "chạy được trên máy tôi", sai lệch cấu hình và tốn thời gian hướng dẫn thành viên mới.

## Điều kiện tiên quyết {#prerequisites}

- Đã cài đặt Xec CLI (`npm install -g --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10`)
- Đã cài đặt Docker (cho các môi trường dựa trên container)
- Hiểu biết cơ bản về cấu hình Xec

## Giải pháp {#solution}

### Bước 1: Khởi tạo môi trường phát triển {#step-1-initialize-your-development-environment}

Tạo tệp `.xec/config.yaml` để định nghĩa môi trường phát triển của bạn:

```yaml
name: my-app-dev
description: Local development environment

targets:
  local:
    type: local
    env:
      NODE_ENV: development
      DEBUG: "app:*"
  
  containers:
    database:
      type: docker
      image: postgres:15
      ports:
        - "5432:5432"
      env:
        POSTGRES_USER: dev
        POSTGRES_PASSWORD: dev
        POSTGRES_DB: myapp
      volumes:
        - ./data/postgres:/var/lib/postgresql/data
    
    redis:
      type: docker
      image: redis:7-alpine
      ports:
        - "6379:6379"

tasks:
  setup:
    description: Setup development environment
    steps:
      - name: Install dependencies
        command: npm install
      
      - name: Start services
        task: start-services
      
      - name: Run migrations
        command: npm run migrate
      
      - name: Seed database
        command: npm run seed
  
  start-services:
    description: Start all development services
    steps:
      - name: Start database
        command: docker start myapp-postgres || docker run -d --name myapp-postgres -p 5432:5432 -e POSTGRES_USER=dev -e POSTGRES_PASSWORD=dev -e POSTGRES_DB=myapp postgres:15
      
      - name: Start Redis
        command: docker start myapp-redis || docker run -d --name myapp-redis -p 6379:6379 redis:7-alpine
      
      - name: Wait for services
        command: |
          echo "Waiting for services to be ready..."
          while ! nc -z localhost 5432; do sleep 1; done
          while ! nc -z localhost 6379; do sleep 1; done
          echo "All services ready!"
  
  dev:
    description: Start development server
    steps:
      - name: Ensure services running
        task: start-services
      
      - name: Start dev server
        command: npm run dev
        interactive: true
```

### Bước 2: Tạo các script theo từng môi trường {#step-2-create-environment-specific-scripts}

Tạo các script phát triển trong `.xec/scripts/dev-setup.js`:

```javascript
#!/usr/bin/env xec

import { $ } from '@xec-sh/core';
import { existsSync } from 'node:fs';

// Check required tools
async function checkRequirements() {
  const checks = [
    { cmd: 'node --version', name: 'Node.js', min: '18.0.0' },
    { cmd: 'npm --version', name: 'npm', min: '8.0.0' },
    { cmd: 'docker --version', name: 'Docker' }
  ];

  for (const check of checks) {
    try {
      const version = await $.exec(check.cmd).text();
      console.log(`✓ ${check.name}: ${version}`);
    } catch (error) {
      console.error(`✗ ${check.name} not found`);
      process.exit(1);
    }
  }
}

// Setup environment variables
async function setupEnv() {
  const envFile = '.env.local';
  
  if (!existsSync(envFile)) {
    console.log('Creating .env.local from template...');
    await $`cp .env.example ${envFile}`;
    
    // Generate secrets
    const secret = await $`openssl rand -hex 32`.text();
    await $`sed -i '' 's/JWT_SECRET=.*/JWT_SECRET=${secret}/' ${envFile}`;
  }
}

// Main setup
async function main() {
  console.log('🚀 Setting up development environment...\n');
  
  await checkRequirements();
  await setupEnv();
  
  // Run setup task
  await $`xec run setup`;
  
  console.log('\n✅ Development environment ready!');
  console.log('Run "xec run dev" to start the development server');
}

main().catch(console.error);
```

### Bước 3: Quản lý nhiều môi trường {#step-3-manage-multiple-environments}

Tạo các profile cho những kịch bản phát triển khác nhau:

```yaml
# .xec/config.yaml
profiles:
  default:
    env:
      NODE_ENV: development
      API_URL: http://localhost:3000
  
  testing:
    env:
      NODE_ENV: test
      DATABASE_URL: postgres://test:test@localhost:5432/test
  
  staging:
    env:
      NODE_ENV: staging
      API_URL: https://staging.example.com

commands:
  env:
    switch:
      description: Switch environment profile
      options:
        - name: profile
          type: string
          required: true
          choices: [default, testing, staging]
      action: |
        echo "Switching to ${profile} environment..."
        xec config set profile ${profile}
        xec run setup
```

### Bước 4: Phát triển dựa trên container {#step-4-container-based-development}

Để phát triển hoàn toàn trong container:

```yaml
# docker-compose.xec.yaml
version: '3.8'

services:
  app:
    build: .
    volumes:
      - .:/app
      - /app/node_modules
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=development
    command: npm run dev
    depends_on:
      - postgres
      - redis
  
  postgres:
    image: postgres:15
    environment:
      POSTGRES_USER: dev
      POSTGRES_PASSWORD: dev
      POSTGRES_DB: myapp
    volumes:
      - postgres_data:/var/lib/postgresql/data
  
  redis:
    image: redis:7-alpine

volumes:
  postgres_data:
```

Sử dụng cùng Xec:

```javascript
#!/usr/bin/env xec
// .xec/scripts/docker-dev.js

import { $ } from '@xec-sh/core';

const compose = $.docker().compose('docker-compose.xec.yaml').withProject('myapp-dev');

// Start development environment
await compose.up();

// Follow logs
await compose.logs('app', true);
```

### Bước 5: Tải lại nóng (Hot Reload) và theo dõi tệp {#step-5-hot-reload-and-file-watching}

Sử dụng trình theo dõi (watcher) của CLI để chạy lệnh, task hoặc script khi mã nguồn thay đổi.
Trình theo dõi cục bộ hỗ trợ giảm nhiễu (debouncing) và một chế độ thăm dò định kỳ (polling) tường minh.

```bash
xec watch local src tests --pattern '*.ts' --command 'npm run check' --debounce 1000 --initial
```

Trên hệ thống tệp nơi các thông báo thay đổi gốc hoạt động không ổn định, hãy chọn chế độ polling.

```bash
xec watch local src tests --pattern '*.ts' --command 'npm run check' --poll --interval 1000
```

Giữ cho lệnh kiểm tra tự chịu trách nhiệm về các dependency build và kiểm thử của chính nó. Với một task có tên, hãy dùng `--task check` cùng với khai báo task Xec của dự án.

## Thực hành tốt nhất {#best-practices}

1. **Quản lý phiên bản cho môi trường**
   - Luôn commit `.xec/config.yaml`
   - Sử dụng các mẫu `.env.example`
   - Ghi tài liệu các yêu cầu đặc thù của môi trường

2. **Cô lập các dependency**
   - Dùng container cho các dịch vụ
   - Tránh cài đặt toàn cục
   - Ghim phiên bản một cách tường minh

3. **Tự động hóa mọi thứ**
   - Thiết lập chỉ với một lệnh
   - Kiểm tra tình trạng dịch vụ tự động
   - Script có khả năng tự diễn giải

4. **Tương đồng giữa các môi trường**
   - Khớp phiên bản với môi trường production
   - Dùng cùng cấu trúc cấu hình
   - Kiểm thử với dữ liệu giống production

5. **Vòng phản hồi nhanh**
   - Hot reload khi mã thay đổi
   - Tự động chạy bài kiểm thử
   - Thông báo lỗi tức thì

## Những cạm bẫy thường gặp {#common-pitfalls}

1. **Đường dẫn mã hóa cứng (Hardcoded Paths)**
   - ❌ `/Users/john/projects/myapp`
   - ✅ Dùng đường dẫn tương đối hoặc `${XEC_PROJECT_ROOT}`

2. **Thiếu kiểm tra tình trạng (Health Checks)**
   - ❌ Mặc định rằng dịch vụ sẵn sàng ngay lập tức
   - ✅ Luôn chờ cho đến khi dịch vụ ở trạng thái khỏe mạnh

3. **Tệp môi trường chưa được commit**
   - ❌ Quên cập nhật `.env.example`
   - ✅ Dùng git hook để kiểm tra các bản cập nhật

4. **Xung đột tài nguyên**
   - ❌ Cố định cổng mà không kiểm tra tính khả dụng
   - ✅ Dùng cổng động hoặc kiểm tra trước khi gắn kết (bind)

## Khắc phục sự cố {#troubleshooting}

### Sự cố: Cổng đã được sử dụng {#issue-port-already-in-use}
```bash
# Find process using port
lsof -i :3000

# Kill process or use different port
xec config set ports.app 3001
```

### Sự cố: Quyền trong container {#issue-container-permissions}
```yaml
# Fix volume permissions
services:
  app:
    user: "${UID}:${GID}"
    volumes:
      - .:/app:delegated
```

### Sự cố: Đồng bộ tệp chậm {#issue-slow-file-syncing}
```yaml
# Optimize Docker volume performance
volumes:
  - .:/app:cached  # For read-heavy workloads
  - ./src:/app/src:delegated  # For write-heavy workloads
```

### Sự cố: Biến môi trường không được nạp {#issue-environment-variables-not-loading}
```javascript
// Check environment loading
await $`xec run env:check`;

// Debug specific variable
console.log(process.env.MY_VAR);
```

## Hướng dẫn liên quan {#related-guides}

- [Gỡ lỗi](./debugging.md) - Gỡ lỗi các script Xec
- [Điều phối container](../infrastructure/container-orchestration.md) - Các quy trình Docker nâng cao
