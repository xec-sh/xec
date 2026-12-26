---
sidebar_position: 3
title: "Thực hành bảo mật tốt nhất"
description: "Sử dụng thông tin xác thực của Xec, ranh giới lệnh và các đích từ xa đã xác minh"
slug: "/vi/docs/guides/advanced/security"
locale: "vi"
canonicalId: "guides/advanced/security"
canonicalSha256: "956bb70462a56e66"
---

# Thực hành bảo mật tốt nhất {#security-best-practices}

## Vấn đề {#problem}

Quá trình tự động hóa mang theo quyền hạn của tài khoản đang chạy nó. Hãy ràng buộc từng lệnh
với một đích dự kiến, xác thực dữ liệu đầu vào của ứng dụng và giới hạn thông tin xác thực chỉ trong
phạm vi thao tác cần đến chúng.

## Điều kiện tiên quyết {#prerequisites}

- Xec CLI và các gói công khai của nó
- Một tài khoản có đầy đủ các quyền mà thao tác yêu cầu
- Định danh máy chủ SSH đã được xác minh độc lập cho các đích từ xa
- Một trình cung cấp thông tin xác thực (credential provider) được cấu hình cho môi trường

## Giải pháp {#solution}

### Thông tin chẩn đoán lệnh {#command-diagnostics}

Xec che giấu các dạng thông tin xác thực đã nhận diện trong lỗi lệnh, đầu ra thu thập được và
các sự kiện. Hãy đăng ký các bí mật tại thời điểm chạy trước khi chúng có thể xuất hiện trong một lệnh hoặc đầu ra của nó.
Sử dụng trình quản lý bí mật hiện có để truy xuất giá trị.

```typescript
import { registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
const password = await secrets.getRequired('service-password');
if (!registerSecret(password)) throw new Error('Secret is too short to register');
```

Trình cung cấp môi trường mặc định đọc `SECRET_SERVICE_PASSWORD` cho khóa này.
Việc che giấu chẩn đoán bao phủ giá trị đã đăng ký. Hãy tách biệt việc kiểm soát quyền truy cập vào bộ nhớ tiến trình,
biến môi trường và các chương trình bên ngoài.

### Bước 1: Quản lý thông tin xác thực an toàn {#step-1-secure-credential-management}

`SecretManager` cung cấp hợp đồng dùng chung cho trình cung cấp (provider). Các loại trình cung cấp
đã được triển khai là `env`, `local` và `git`. Hãy cấu hình một loại một cách tường minh và để việc thiếu
thông tin xác thực thất bại trước khi bắt đầu thao tác. Trình cung cấp môi trường lưu trữ
các giá trị cho tiến trình hiện tại. Nguồn của nó có thể là kho bí mật của CI hoặc
môi trường thông tin xác thực đã được người vận hành phê duyệt.

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
const token = await secrets.getRequired('registry-token');
if (!registerSecret(token)) throw new Error('Registry token is too short to register');

await $.exec('docker', {
  args: ['login', 'registry.example.com', '--username', 'automation', '--password-stdin'],
  shell: false,
  stdin: token,
  timeout: '30s',
});
```

Ở đây, token đi tới Docker thông qua đầu vào chuẩn (standard input). Hãy giới hạn tài khoản registry
chỉ ở các kho lưu trữ và thao tác mà nó cần. Kho lưu trữ của trình cung cấp Local và Git có
các yêu cầu riêng về khóa và quyền truy cập. [Cấu hình trình cung cấp bí mật](../../ops/secrets.md)

### Bước 2: Xác thực và làm sạch đầu vào {#step-2-input-validation-and-sanitization}

Chọn các lệnh từ những thao tác do ứng dụng sở hữu. Truyền đầu vào dưới dạng tham số và
sử dụng ký hiệu kết thúc tùy chọn của tệp thực thi ở nơi được hỗ trợ. `shell: false` bảo toàn
vector đối số cục bộ.

```typescript
import { $ } from '@xec-sh/core';

const branch = process.argv[2];
if (!branch || !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(branch)) {
  throw new Error('Provide a branch name');
}
await $.exec('git', { args: ['check-ref-format', '--branch', branch], shell: false });
await $.exec('git', { args: ['show', '--stat', '--end-of-options', branch], shell: false });
```

Đối với các lệnh shell, phép nội suy gắn thẻ (tagged interpolation) sẽ thoát ký tự các giá trị cho shell đích.
Script sở hữu cú pháp shell và tên tệp thực thi.

```typescript
import { $ } from '@xec-sh/core';

const fileName = process.argv[2];
if (!fileName) throw new Error('Provide a file name');
await $`ls -ld -- ${fileName}`;
```

Đối với quyền truy cập tệp được giới hạn trong một thư mục, hãy phân giải đường dẫn thực và xác minh
tính bao hàm. Thao tác đọc sau đây yêu cầu thư mục và các thư mục cha của nó phải được
sở hữu bởi một tài khoản đáng tin cậy để tác nhân khác không thể thay thế đường dẫn sau bước
kiểm tra.

```typescript
import { realpath, readFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';

const root = await realpath('./reports');
const requested = process.argv[2];
if (!requested) throw new Error('Provide a report path');
const file = await realpath(resolve(root, requested));
const inside = relative(root, file);
if (!inside || isAbsolute(inside) || inside === '..' || inside.startsWith(`..${sep}`)) {
  throw new Error('Report must be inside the configured directory');
}
const content = await readFile(file, 'utf8');
console.log(content);
```

Thời gian chờ của lệnh và giới hạn đầu ra kiểm soát việc sử dụng tài nguyên. Chúng hoạt động trong phạm vi
quyền hạn của tiến trình. Hãy sử dụng sandbox của hệ điều hành, chính sách container hoặc một tài khoản
chuyên biệt khi thực thi các chương trình không đáng tin cậy.

### Bước 3: Bảo mật SSH và kết nối từ xa {#step-3-secure-ssh-and-remote-connections}

Sử dụng tệp `known_hosts` được điền từ một định danh đã xác minh độc lập. Chế độ nghiêm ngặt
của Xec sẽ từ chối các khóa không xác định hoặc bị thay đổi.

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $, dispose } from '@xec-sh/core';

const server = $.ssh({
  host: 'deploy.example.com',
  username: 'deploy',
  privateKeyPath: join(homedir(), '.ssh', 'deploy_ed25519'),
  knownHostsPath: join(homedir(), '.ssh', 'known_hosts'),
  hostKeyChecking: 'strict',
});

try {
  console.log(await server`id -un`.timeout('10s').text());
} finally {
  await dispose();
}
```

Một thay đổi ở khóa máy chủ đòi hỏi phải xác minh thông qua kênh quản lý đáng tin cậy của máy chủ.
`ssh-keyscan` có thể thu thập một khóa ứng viên, nhưng việc chấp nhận đầu ra của nó
mà không xác minh độc lập sẽ vô tình tin tưởng đường truyền mạng đang được kiểm tra.
Hãy sử dụng một khóa triển khai chuyên dụng và hạn chế các đặc quyền của tài khoản từ xa.

### Bước 4: Thao tác tệp an toàn {#step-4-secure-file-operations}

Tạo thông tin xác thực tạm thời bên trong một thư mục riêng tư, sử dụng chế độ tạo độc quyền (exclusive creation)
và await quá trình dọn dẹp. Ví dụ này chỉ ghi một thông tin xác thực giả lập vào đúng thư mục
mới của chính nó.

```typescript
import { chmod, mkdtemp, open, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = await mkdtemp(join(tmpdir(), 'xec-private-'));
try {
  await chmod(directory, 0o700);
  const file = await open(join(directory, 'credential.txt'), 'wx', 0o600);
  try {
    await file.writeFile('synthetic-example-credential', 'utf8');
    await file.sync();
  } finally {
    await file.close();
  }
} finally {
  await rm(directory, { recursive: true });
}
```

Các quyền được hiển thị áp dụng cho hệ thống tệp POSIX. Hãy cấu hình các ACL tương đương trên
Windows. Việc xóa một tệp sẽ giải phóng mục nhập thư mục của nó. Mã hóa khi lưu trữ (encryption at rest) và
các chính sách vòng đời khóa giúp bảo vệ các bản sao được lưu lại bởi snapshot,
bản sao lưu và các thiết bị lưu trữ.

### Bước 5: Ghi nhật ký kiểm toán và giám sát {#step-5-audit-logging-and-monitoring}

Đăng ký lắng nghe các sự kiện của engine và ghi lại một lược đồ nhỏ tường minh. Core tự động che giấu
các sự kiện lệnh. Ngữ cảnh do ứng dụng thêm vào nên chứa các mã định danh và
kết quả thay vì thông tin xác thực hoặc toàn bộ biến môi trường.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ defaultTimeout: '10s' });
engine.on('command:start', event => {
  console.log(JSON.stringify({
    event: 'command:start',
    at: event.timestamp,
    adapter: event.adapter,
    command: event.command,
  }));
});
engine.on('command:complete', event => {
  console.log(JSON.stringify({
    event: 'command:complete',
    at: event.timestamp,
    duration: event.duration,
    exitCode: event.exitCode,
  }));
});
engine.on('command:error', event => {
  console.error(JSON.stringify({ event: 'command:error', at: event.timestamp, error: event.error }));
});

try {
  await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
} finally {
  await engine.dispose();
}
```

Chuyển tiếp các bản ghi này tới dịch vụ ghi nhật ký của môi trường và cấu hình việc
lưu giữ, kiểm soát truy cập và giám sát quá trình truyền tải của dịch vụ đó.

## Thực hành tốt nhất {#best-practices}

- Ghim cố định đích từ xa, định danh máy chủ và tạo tác triển khai.
- Giữ các giá trị bí mật trong trình cung cấp dùng chung và luồng che giấu thông tin.
- Cấp cho quá trình tự động hóa các thông tin xác thực riêng với phạm vi quyền hạn cần thiết.
- Sử dụng đầu vào chuẩn cho thông tin xác thực khi chương trình đích hỗ trợ.
- Xác thực đường dẫn và tên thao tác trước khi lệnh có thể thay đổi trạng thái.
- Chờ (await) tiến trình kết thúc và xác minh trạng thái kết quả của ứng dụng.

## Những cạm bẫy phổ biến {#common-pitfalls}

Danh sách chặn lệnh (command blocklist) vẫn để hở các cú pháp và tệp thực thi thay thế.
Hãy định nghĩa thao tác được phép và xác thực các tham số của nó. Đối với mã tùy ý,
hãy áp đặt cách ly ở ranh giới hệ điều hành hoặc container.

Quá thời gian chờ truyền tải có thể khiến kết quả của một thay đổi từ xa trở nên không xác định. Hãy kiểm tra
trạng thái bền vững của ứng dụng trước khi quyết định thử lại. [Xử lý lỗi](./error-handling.md)

## Xử lý sự cố {#troubleshooting}

### Sự cố: Lỗi từ chối quyền (Permission Denied) {#issue-permission-denied-errors}

Kiểm tra tài khoản dự kiến và quyền tệp trước khi thay đổi chúng.

```bash
id
ls -ld ~/.ssh
ls -l ~/.ssh/deploy_ed25519
```

Đối với khóa triển khai POSIX được sở hữu, quyền thông thường là `0700` trên `.ssh`
và `0600` trên khóa riêng tư. Chỉ điều chỉnh đúng các tệp dự kiến.

### Sự cố: Xác thực khóa SSH thất bại {#issue-ssh-key-authentication-failing}

Kiểm tra đường dẫn khóa, tên người dùng từ xa và mục máy chủ đã xác minh. Sử dụng cùng một
tài khoản và khóa trong chính sách truy cập của máy chủ.

```bash
ssh-keygen -F deploy.example.com -f ~/.ssh/known_hosts
ssh -o StrictHostKeyChecking=yes -i ~/.ssh/deploy_ed25519 deploy@deploy.example.com id -un
```

### Sự cố: Không tìm thấy bí mật {#issue-secret-not-found}

Kiểm tra sự tồn tại mà không in ra giá trị.

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
console.log(await secrets.has('registry-token') ? 'Credential configured' : 'Credential missing');
```

Trình cung cấp này sử dụng `SECRET_REGISTRY_TOKEN`. Hãy kiểm tra cấu hình trình cung cấp khi
thông tin xác thực được lưu dưới một tiền tố hoặc trình cung cấp khác.

### Sự cố: Nhật ký kiểm toán tăng kích thước quá lớn {#issue-audit-log-growing-too-large}

Cấu hình xoay vòng và lưu giữ trong bộ thu thập nhật ký. Xác minh quá trình truyền tải trước khi
loại bỏ các bản ghi cục bộ và giữ lại các bản ghi cần thiết cho việc khôi phục triển khai.

## Hướng dẫn liên quan {#related-guides}

- [Trình cung cấp bí mật](../../ops/secrets.md)
- [Xử lý lỗi](./error-handling.md)
- [Quản lý máy chủ](../infrastructure/server-management.md)
