---
sidebar_position: 8
sidebar_label: "Cấu hình"
title: "Quản lý Cấu hình"
description: "Nạp, kiểm tra hợp lệ và nội suy cấu hình .xec"
slug: "/vi/docs/ops/config"
locale: "vi"
canonicalId: "ops/config"
canonicalSha256: "66eab373b9a2425d"
---

# Quản lý Cấu hình {#configuration-management}

Cấu hình đa nguồn có thể tùy biến hoàn toàn với hồ sơ môi trường, nội suy biến và phân giải bí mật (secret).

## Cách dùng cơ bản {#basic-usage}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  projectRoot: process.cwd(),
});

const config = await manager.load();
console.log(config.targets);
console.log(config.tasks);
```

## Tùy biến toàn diện {#full-customization}

Mọi khía cạnh của việc nạp cấu hình đều có thể tùy biến:

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  // Where to look
  projectRoot: '/my/project',
  globalHomeDir: '/etc/myapp',

  // Config directory and file names
  configDirName: '.myapp',                         // Default: '.xec'
  configFileNames: ['config.yaml', 'config.yml'], // Default: ['config.yaml', 'config.yml']
  rootConfigFileNames: ['myapp.yaml'],              // Default: ['xec.yaml', 'xec.yml']

  // Profiles
  profile: 'staging',
  profilesDirName: 'environments',                  // Default: 'profiles'

  // Storage paths
  secretsDir: '/var/secrets/myapp',
  moduleCacheDir: '/tmp/myapp-cache',

  // Additional config search paths
  extraConfigPaths: ['/etc/myapp/global.yaml'],

  // Custom defaults
  defaults: {
    version: '1.0',
    commands: { run: { defaultTimeout: '60s' } },
  },

  // Environment variable prefix
  envPrefix: 'MYAPP_',                              // Default: 'XEC_'

  // Secrets
  secretProvider: {
    type: 'env',
  },
});
```

## Nguồn cấu hình (Thứ tự ưu tiên) {#config-sources-priority-order}

1. **Hồ sơ đang kích hoạt** (ví dụ: `.myapp/environments/staging.yaml`)
2. **Ghi đè từ môi trường** (`MYAPP_*` hoặc `XEC_*`)
3. **Tệp được chọn bởi biến môi trường `CONFIG` có tiền tố**
4. **Cấu hình dự án** (ví dụ: `.myapp/config.yaml`)
5. **Cấu hình toàn cục** (ví dụ: `/etc/myapp/config.yaml`)
6. **Giá trị mặc định tích hợp sẵn và do nơi gọi cung cấp**

Các nguồn có độ ưu tiên cao hơn sẽ ghi đè các nguồn thấp hơn. Các đối tượng lồng nhau được hợp nhất sâu (deep-merge). Quá trình tìm kiếm dự án nạp tệp cấu hình khớp đầu tiên, bao gồm cả tên tệp ở thư mục gốc khi không tồn tại ứng viên nào trước đó.

## Nội suy biến {#variable-interpolation}

```yaml
# config.yaml
vars:
  app_name: myapp
  version: "1.0.0"

targets:
  hosts:
    production:
      host: "${env.PROD_HOST}"
      user: "${env.PROD_USER}"

tasks:
  deploy:
    command: "docker image inspect ${vars.app_name}:${vars.version}"
```

## Phân giải bí mật {#secret-resolution}

```yaml
# config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      password: "${secrets.ssh_password}"   # Resolved from the configured provider
```

Các nhà cung cấp bí mật đã được triển khai gồm `local`, `env` và `git`. Một tên nhà cung cấp xuất hiện trong union kiểu không đồng nghĩa với việc đã được triển khai: Vault, AWS Secrets Manager và 1Password hiện không khả dụng thông qua trình quản lý này. Không thay thế một bí mật bị thiếu bằng giá trị rỗng. Xem [lưu trữ bí mật](./secrets.md).

Hãy sử dụng `strict: true` cùng một `configFilePath` tường minh cho các bước kiểm tra tiếp nhận. Trình nạp không nghiêm ngặt ở bản 0.13.0 có thể bỏ qua YAML sai định dạng và tiếp tục với các giá trị mặc định; xem [kiểm tra hợp lệ](../configuration/advanced/validation.md).

## Lưu cấu hình {#saving-configuration}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({ projectRoot: process.cwd() });
await manager.load();
manager.set('vars.app_name', 'myapp');
await manager.save();
await manager.save('/custom/path/config.yaml');
```
