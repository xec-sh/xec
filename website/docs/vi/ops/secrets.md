---
sidebar_position: 9
sidebar_label: "Bí mật"
title: "Quản lý bí mật"
description: "Lưu trữ bí mật được mã hóa và API SecretManager"
slug: "/vi/docs/ops/secrets"
locale: "vi"
canonicalId: "ops/secrets"
canonicalSha256: "f8bbb6b5d9a98f8c"
---

# Quản lý bí mật {#secret-management}

Lưu trữ bí mật được mã hóa với nhiều nhà cung cấp (provider) phía sau.

## Cách dùng {#usage}

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({
  type: 'local',
  config: { dir: '/path/to/secrets' },
});

// Store a secret
await secrets.set('db_password', 'my-secret-value');

// Retrieve a secret
const password = await secrets.get('db_password');

// Delete a secret
await secrets.delete('db_password');
```

## Nhà cung cấp {#providers}

| Nhà cung cấp | Mô tả |
|----------|-------------|
| `local` | Lưu trữ tệp được mã hóa (AES-256-GCM) |
| `env` | Biến môi trường |
| `dotenv` | Tệp .env |
| `vault` | HashiCorp Vault |
| `aws-secrets` | AWS Secrets Manager |
| `1password` | 1Password |

## Cấu hình {#configuration}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const config = new ConfigurationManager({
  secretProvider: {
    type: 'local',
    config: { dir: '/var/secrets/myapp' },
  },
  secretsDir: '/var/secrets/myapp',
});
```

## Trong tệp cấu hình {#in-config-files}

Tham chiếu bí mật trong cấu hình YAML:

```yaml
targets:
  production:
    type: ssh
    host: prod.example.com
    password: "${secret:ssh_password}"
```

Cú pháp `${secret:name}` được `VariableInterpolator` phân giải trong quá trình nạp cấu hình.

## Mã hóa {#encryption}

Nhà cung cấp `local` mã hóa bằng **AES-256-GCM**, dẫn xuất khóa bằng **scrypt** từ một muối (salt) ngẫu nhiên riêng cho từng bí mật. Các tệp được ghi với quyền chỉ chủ sở hữu truy cập (`0600`) vào một thư mục chỉ chủ sở hữu truy cập (`0700`).

### Khóa được tạo từ đâu và bảo vệ được những gì {#what-the-key-is-made-of-and-what-that-protects}

Mặc định, vật liệu tạo khóa là mã định danh máy — hardware UUID trên macOS, `/etc/machine-id` trên Linux. Điều đó đủ để làm cho tệp đã lưu trở nên vô dụng ở nơi khác: một bản sao lưu, một thư mục đồng bộ, một repository lẽ ra không bao giờ được chứa nó, hay một ổ đĩa bị đánh cắp.

Nó **không** bảo vệ trước một người vốn đã có thể đọc được tệp trên chính máy đó. Mã định danh máy không phải là bí mật — `/etc/machine-id` có quyền đọc cho mọi người dùng — nên bất kỳ ai có cả bản mã *và* quyền truy cập cục bộ đều nắm trong tay cả hai nửa. Quyền truy cập tệp là lớp ngăn chặn họ, và mã hóa là lớp bảo vệ thứ hai đứng phía sau.

Hãy thêm mật khẩu bảo vệ (passphrase) khi bạn cần khóa phụ thuộc vào một thứ mà bản thân máy không nắm giữ:

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({
  type: 'local',
  config: { dir: '/var/secrets/myapp', passphrase: process.env.XEC_SECRETS_PASSPHRASE },
});
```

Passphrase được kết hợp với mã định danh máy, vì vậy cần có cả hai để giải mã. `changePassphrase()` mã hóa lại toàn bộ bí mật; nó ghi tất cả hoặc không ghi gì cả, nhờ vậy việc nhập sai passphrase giữa chừng không thể làm kho lưu trữ bị chia nửa dùng hai khóa khác nhau.

Đối với các bí mật phải tồn tại ngay cả khi mất máy, hoặc cần chia sẻ cho nhiều hơn một người, hãy dùng nhà cung cấp được thiết kế cho mục đích đó — `vault`, `aws-secrets` hoặc `1password`.
