---
title: "Kiểm thử lệnh"
description: "Xác minh các lệnh động thông qua Vitest, các API công khai của Xec và CLI thực tế"
slug: "/vi/docs/commands/custom/command-testing"
locale: "vi"
canonicalId: "commands/custom/command-testing"
canonicalSha256: "2109ad49e2d9b2d1"
source_files:
  - apps/xec/test/globals-parity.test.ts
  - packages/testing/src/index.ts
  - packages/testing/src/helpers/ssh-test-helpers.ts
---

# Kiểm thử lệnh {#command-testing}

Kiểm thử logic ứng dụng bằng Vitest, sau đó gọi CLI đã cài đặt để xác minh việc phát hiện lệnh,
phân tích cú pháp tham số, đầu ra và mã trạng thái thoát. `@xec-sh/testing` cung cấp các fixture SSH
và Kubernetes dùng một lần cùng khả năng phát hiện tệp thực thi. Gói này không export các mock lệnh,
`createTestConfig`, `captureOutput`, hay một trình chạy kiểm thử thay thế.

## Tham chiếu triển khai {#implementation-reference}

Các export công khai nằm trong `packages/testing/src/index.ts`. Tệp kiểm thử riêng của CLI là
`apps/xec/test/globals-parity.test.ts` minh họa cách kiểm thử điểm đầu vào đã biên dịch.
Các ứng dụng nên kiểm thử hợp đồng `.xec/commands` công khai của mình mà không import
các lớp lệnh CLI nội bộ.

## Kiến trúc kiểm thử {#testing-architecture}

### Cấu trúc bài kiểm thử {#test-structure}

Cấu hình [sổ đăng ký dự án](../../introduction/installation.md#project-installation)
và cài đặt gói trợ giúp cùng trình chạy Vitest bắt buộc đi kèm.

```bash
npm install --save-exact --save-dev @xec-sh/testing@0.13.10 vitest@^5.1.0
npx vitest run
```

Trình chạy yêu cầu Node `^22.12.0 || ^24.0.0 || >=26.0.0`; việc chạy Xec CLI cũng
yêu cầu Node 22.18 trở lên. Đặt các ví dụ vào các tệp `*.test.ts` thông thường.

```typescript
import { describe, expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

describe('fixture names', () => {
  it('rejects shell syntax in a container name', () => {
    expect(() => validateShellName('fixture; exit 0', 'container')).toThrow();
  });
});
```

## Kiểm thử đơn vị {#unit-testing}

### Kiểm thử logic lệnh {#testing-command-logic}

Giữ phần phân tích cú pháp và quy tắc nghiệp vụ trong các hàm của ứng dụng. Kiểm thử kết quả
hoặc lỗi có thể quan sát được của chúng; tránh sao chép nguyên phần triển khai vào câu lệnh khẳng định.

### Mock các phần phụ thuộc {#mocking-dependencies}

Tiêm một phần phụ thuộc ứng dụng khi cần cô lập. Mock đúng hợp đồng có thể gọi thực tế
thay vì tự chế ra các phương thức trên `$` hoặc một target Xec giả.

```typescript
import { expect, it, vi } from 'vitest';

async function readiness(read: () => Promise<string>) {
  return (await read()).trim() === 'ready';
}

it('reports an unavailable service', async () => {
  const read = vi.fn(async () => 'starting');
  expect(await readiness(read)).toBe(false);
  expect(read).toHaveBeenCalledOnce();
});
```

## Kiểm thử tích hợp {#integration-testing}

### Kiểm thử với thực thi thực tế {#testing-with-real-execution}

`describeSSH` chọn fixture được đặt tên, khởi động nó khi cần thiết và đăng ký
các hook vòng đời của Vitest. Ví dụ dưới đây là một bài kiểm thử tích hợp: nó yêu cầu
Docker và sử dụng fixture `alpine-apk` của gói trợ giúp.

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH command', () => {
  it('preserves the remote command result', async () => {
    const target = $.ssh(getSSHConfig('alpine-apk'));
    const result = await target`printf fixture-ready`;
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe('fixture-ready');
  });
}, { containers: ['alpine-apk'], skipIfNoDocker: true });
```

### Kiểm thử với Docker {#testing-with-docker}

`dockerManager` quản lý các fixture container SSH được đặt tên của gói; đây không phải là một
hàm khởi tạo `DockerTestContainer` tổng quát. Đối với các container ứng dụng, hãy gọi
Docker API thông thường của Xec và tự quản lý chính xác các tài nguyên do bài kiểm thử tạo ra.

Một bộ kiểm thử bị vô hiệu hóa hoặc Docker không khả dụng có thể bị `describeSSH` bỏ qua. Hãy kiểm tra
số lượng bài bị bỏ qua của trình chạy: một bài kiểm thử tích hợp bị bỏ qua không phải là bằng chứng cho thấy
lớp truyền tải hoạt động. `SKIP_SSH_DOCKER_TESTS=true` vô hiệu hóa tường minh các fixture này.
Mặc định chúng được giữ lại để tái sử dụng; `STOP_CONTAINERS_AFTER_TESTS=true` yêu cầu
dọn dẹp các fixture do trình quản lý này khởi động.

## Tiện ích kiểm thử {#test-utilities}

### Trình trợ giúp cấu hình {#configuration-helpers}

Sử dụng kiểu `Configuration` công khai cho các fixture ứng dụng. Ghi một tệp
`.xec/config.yaml` riêng khi chạy thử CLI thực tế, và đặt thư mục làm việc của nó vào
dự án riêng đó. Không trỏ phần dọn dẹp fixture vào dự án đang hoạt động của lập trình viên.

```typescript
import type { Configuration } from '@xec-sh/ops';

const fixture: Configuration = {
  version: '1.0',
  tasks: { inspect: { command: 'printf fixture-ready' } },
};
```

### Target giả lập {#mock-targets}

Ưu tiên sử dụng bộ điều hợp mock công khai của Core cho các bài kiểm thử chính sách thực thi và các target
cô lập thực tế cho hành vi truyền tải. Một mock không thể xác minh khóa máy chủ SSH,
hủy bỏ từ xa hoặc bảo toàn tệp thực tế.

### Thu giữ đầu ra {#output-capture}

Thu giữ stdout/stderr của tiến trình con tại ranh giới CLI. Ví dụ này phân giải
CLI được cài đặt trong dự án kiểm thử và chỉ chạy một biểu thức cục bộ:

```typescript
import { expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { dirname, join } from 'node:path';

it('exposes the default local target through the real CLI', async () => {
  const require = createRequire(import.meta.url);
  const cli = join(dirname(require.resolve('@xec-sh/cli/package.json')), 'bin/xec');
  const result = await promisify(execFile)(process.execPath, [
    cli, 'run', '-e', 'console.log($targetInfo.type)',
  ]);
  expect(result.stdout.trim()).toBe('local');
  expect(result.stderr).toBe('');
});
```

## Kiểm thử lỗi {#error-testing}

### Kiểm thử các điều kiện lỗi {#testing-error-conditions}

Khẳng định cả việc từ chối (rejection) lẫn lý do của nó. Đối với các lỗi cố ý trả về
một `ExecutionResult`, hãy kiểm tra `exitCode`, `stderr` và `cause`. `.nothrow()` không có nghĩa là
lệnh đã thành công.

### Xác minh mã thoát {#exit-code-verification}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('retains a failed command status', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
  expect(result.ok).toBe(false);
});
```

## Kiểm thử cờ lệnh {#flag-testing}

### Kiểm thử các cờ lệnh {#testing-command-flags}

Chạy thử lệnh công khai với các tham số hợp lệ, bị thiếu và không hợp lệ. Kiểm tra
xem `--help` có mô tả các tùy chọn đã đăng ký hay không. Đối với `--dry-run`, hãy khẳng định rằng
tác dụng phụ dự kiến của ứng dụng đã không xảy ra; chỉ in ra một kế hoạch không phải là
bằng chứng của một lần chạy thử.

## Kiểm thử hiệu năng {#performance-testing}

### Kiểm thử hiệu năng lệnh {#testing-command-performance}

Đo các lần thực thi lặp lại bằng `performance.now()` trên một bài benchmark cô lập.
Tránh các ngưỡng thời gian thực nghiêm ngặt trong một bộ kiểm thử đơn vị đang chạy đồng thời.

### Kiểm thử mức sử dụng bộ nhớ {#memory-usage-testing}

Theo dõi bộ nhớ qua một khối lượng công việc duy trì và chờ dọn dẹp xong trước khi so sánh
các tài nguyên được giữ lại. Một sự khác biệt đơn lẻ của `process.memoryUsage()` không chứng minh được rò rỉ bộ nhớ.

## Độ bao phủ kiểm thử {#test-coverage}

### Yêu cầu về độ bao phủ {#coverage-requirements}

Bao phủ các trường hợp thành công, đầu vào bị từ chối, lỗi lệnh và hủy bỏ. Các bài kiểm thử truyền tải
cũng cần chọn đúng target, hoàn tất luồng và dọn dẹp các tài nguyên thuộc quyền sở hữu.

### Báo cáo độ bao phủ {#coverage-reports}

```bash
npm install --save-dev @vitest/coverage-v8
npx vitest run --coverage
```

### Cấu hình độ bao phủ {#coverage-configuration}

Sử dụng phiên bản nhà cung cấp độ bao phủ tương thích với Vitest đã cài đặt của bạn. Tách biệt
độ bao phủ đơn vị khỏi bằng chứng cho hành vi SSH, Docker hoặc Kubernetes thực tế.

## Thực hành tốt nhất {#best-practices}

### Tổ chức bài kiểm thử {#test-organization}

Giữ các fixture riêng tư cho mỗi lần chạy kiểm thử và bảo đảm mọi chủ sở hữu tiến trình đều chờ kết thúc.
Kiểm thử đường dẫn công khai tiêu chuẩn ít nhất một lần thay vì chỉ gọi mã nội bộ.

### Dữ liệu kiểm thử {#test-data}

Sử dụng thông tin xác thực giả lập và các fixture nhỏ. Không bao giờ tái sử dụng cơ sở dữ liệu sản xuất,
bí mật hoặc tên container trong một bài kiểm thử dọn dẹp.

### Kiểm thử bất đồng bộ {#async-testing}

Chờ (`await`) mọi thao tác và promise dọn dẹp. Gắn bộ xử lý từ chối (rejection) vào các luồng
và tiến trình chạy dài ngay lập tức, không đợi sau khi một thao tác không liên quan hoàn tất.

## Các mẫu kiểm thử phổ biến {#common-testing-patterns}

### Kiểm thử tham số hóa {#parameterized-tests}

```typescript
import { expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

it.each(['fixture-one', 'fixture_two'])('accepts fixture %s', name => {
  expect(() => validateShellName(name, 'container')).not.toThrow();
});
```

### Kiểm thử snapshot {#snapshot-testing}

Chụp snapshot các kế hoạch hiển thị cho người dùng hoặc văn bản trợ giúp ổn định. Loại trừ các ID ngẫu nhiên, dấu thời gian và
bí mật; khẳng định trực tiếp các trường trạng thái và target quan trọng.

### Mẫu Spy và Mock {#spy-and-mock-patterns}

Khôi phục các spy của Vitest sau mỗi bài kiểm thử. Sử dụng mock để xác minh ranh giới tích hợp của bạn,
sau đó giữ lại một bài kiểm thử CLI hoặc truyền tải thực tế cho hành vi đằng sau nó.

## Xử lý sự cố {#troubleshooting}

### Các vấn đề thường gặp {#common-issues}

- `describe` hoặc `it` chưa được định nghĩa: import chúng từ `vitest` trong tệp kiểm thử.
- Thiếu fixture: kiểm tra tính khả dụng của Docker và lý do bỏ qua của trình chạy.
- Bộ kiểm thử bị treo: kiểm tra các luồng, tiến trình con và promise dọn dẹp chưa được `await`.
- `@xec-sh/testing` được import bên ngoài trình chạy: thực thi tệp bằng Vitest.

### Chiến lược gỡ lỗi {#debug-strategies}

```bash
npx vitest run test/command.test.ts --reporter=verbose
```

## Chủ đề liên quan {#related-topics}

- [Tạo lệnh](./creating-commands.md)
- [Cấu trúc lệnh](./command-structure.md)
- [Tham chiếu CLI](../cli-reference.md)
