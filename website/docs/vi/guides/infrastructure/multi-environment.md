---
sidebar_position: 3
title: "Làm việc đa môi trường"
description: "Chia sẻ các bước định kiểu chặt chẽ trên các target cục bộ, SSH, Docker và Kubernetes"
slug: "/vi/docs/guides/infrastructure/multi-environment"
locale: "vi"
canonicalId: "guides/infrastructure/multi-environment"
canonicalSha256: "21625d0d71af98a5"
---

# Làm việc đa môi trường {#working-across-environments}

Xec sử dụng chung một giao diện lệnh trên các tiến trình cục bộ, máy chủ SSH, container Docker và pod Kubernetes. Hãy chia sẻ bước lệnh đó, rồi chọn target tại nơi gọi. Các ví dụ giả định những máy chủ, container và pod được đặt tên đã tồn tại và bên gọi có quyền truy cập vào chúng.

## Một bước là một hàm nhận vào một engine {#a-step-is-a-function-that-takes-an-engine}

Một bước dùng chung chỉ cần giao diện lệnh có thể gọi được. Các ngữ cảnh target cung cấp thêm những thao tác bổ sung như truyền tệp SSH hoặc lấy nhật ký Kubernetes.

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type CommandTarget = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;

async function diskFree(target: CommandTarget): Promise<string> {
  return target`df -Pk /`.text();
}

await diskFree($);
await diskFree($.ssh('deploy@web-1'));
await diskFree($.docker('api'));
await diskFree($.k8s({ pod: 'api-pod', namespace: 'prod', context: 'production' }));
```

## Chạy một bước trên nhiều target {#running-one-step-against-many-targets}

`parallel` khởi chạy các lệnh lười (lazy command) với giới hạn đồng thời đã khai báo và chờ kết quả của chúng. Một đầu dò chỉ đọc trên toàn hệ thống máy chủ có thể kiểm tra mọi target chỉ trong một lần chạy.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2', 'web-3', 'web-4'];
const outcome = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 }
);

console.log(`${outcome.succeeded.length} active, ${outcome.failed.length} failed`);
```

Mặc định `stopOnError: false` thu thập cả các lệnh bị reject lẫn kết quả trả về có mã thoát khác 0. `.nothrow()` giữ lại kết quả của một lệnh thất bại để kiểm tra.

### Xác định tên target bị lỗi {#naming-which-target-failed}

`results` bảo toàn thứ tự đầu vào. Một lỗi có thể chứa một kết quả thực thi hoặc một ngoại lệ được ném ra trước khi lệnh kịp hoàn tất.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2'];
const outcome = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 }
);

for (const [index, result] of outcome.results.entries()) {
  if (result instanceof Error) {
    console.error(hosts[index], result.message);
  } else if (!result.ok) {
    console.error(hosts[index], result.exitCode, result.stderr);
  }
}
```

### Dừng lại ở target lỗi đầu tiên {#stopping-at-the-first-bad-target}

Dùng `stopOnError` với mức đồng thời bằng 1 cho quy trình triển khai tuần tự. Các lệnh đã bắt đầu chạy sẽ được phép hoàn tất ổn định. Hãy giữ cho các lệnh đầu vào ở dạng lười để giới hạn đó kiểm soát được thời điểm chúng khởi chạy.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2'];
const rollout = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`).cd('/srv/app')`./deploy.sh`.nothrow()),
  { maxConcurrent: 1, stopOnError: true }
);

if (rollout.failed.length > 0) {
  throw new Error(`Stopped after ${rollout.succeeded.length} successful deployments`);
}
```

## Thử lại một bước không ổn định {#retrying-a-flaky-step}

`retry` phân loại kết quả lệnh bằng `isRetryable`. Ví dụ này lặp lại một yêu cầu kiểm tra độ sẵn sàng chỉ đọc đối với một số lỗi curl nhất định. Việc mất kết nối SSH dẫn đến kết quả từ xa không xác định sẽ được truyền tiếp cho bên gọi để kiểm tra.

```typescript
import { $, retry, RetryError } from '@xec-sh/core';

const web = $.ssh('deploy@web-1');
try {
  await retry(
    () => web`curl --fail --silent --show-error --max-time 5 http://localhost:8080/health`,
    {
      maxRetries: 5,
      initialDelay: 500,
      maxDelay: 4000,
      isRetryable: result => [7, 22, 28].includes(result.exitCode),
    }
  );
} catch (error) {
  if (error instanceof RetryError) {
    console.error(`Readiness failed after ${error.attempts} attempts`);
    console.error(error.lastResult.stderr);
  }
  throw error;
}
```

Đối với các thao tác làm thay đổi trạng thái, hãy xác định kết quả của lần thử trước và hợp đồng lũy đẳng (idempotency contract) của nó trước khi quyết định có thực thi lại hay không.

## Các giai đoạn phụ thuộc lẫn nhau {#stages-that-depend-on-each-other}

Với một script ngắn, `await` giúp làm rõ thứ tự thực hiện. Các phương thức truyền tệp công khai của SSH chia sẻ chung cấu hình target và cơ chế xử lý kết nối của nó.

```typescript
import { $ } from '@xec-sh/core';

const web = $.ssh('deploy@web-1');
await $`npm ci`;
await $`npm run build`;
await web`mkdir -p /srv/app/candidate`;
await web.uploadDirectory('./dist', '/srv/app/candidate');
await web`test -f /srv/app/candidate/index.html`;
```

Đối với đồ thị dựng có thể tái sử dụng, hãy dùng các tác vụ Xec với `dependsOn`, concurrency, matrix và cấu hình bộ nhớ đệm. Đối với triển khai ứng dụng, hãy dùng các thao tác triển khai dùng chung và định nghĩa quy trình kiểm tra sức khỏe cũng như khôi phục cho ứng dụng. [Cấu hình tác vụ](../../configuration/tasks/overview.md), [Thao tác triển khai](../../ops/deploy.md)

## Chia sẻ cấu hình giữa các target {#sharing-configuration-between-targets}

Tạo một target đã cấu hình một lần rồi truyền nó vào các bước cần dùng.

```typescript
import { $ } from '@xec-sh/core';

export const web = (host: string) =>
  $.ssh(`deploy@${host}`).with({
    defaultCwd: '/srv/app',
    defaultEnv: { NODE_ENV: 'production' },
    timeout: '5m',
  });

console.log(await web('web-1')`node --version`.text());
```

`within()` giới hạn phạm vi cấu hình cho một thao tác bất đồng bộ, bao gồm cả các tác vụ chạy đồng thời của nó.

```typescript
import { $, within } from '@xec-sh/core';

await within({ defaultEnv: { DEPLOY_ID: 'candidate-42' } }, async () => {
  await Promise.all([
    $`node -e 'console.log(process.env.DEPLOY_ID)'`,
    $`node --version`,
  ]);
});
```

## Những gì cách này không mang lại {#what-this-does-not-give-you}

Khôi phục đặc thù theo ứng dụng vẫn đòi hỏi một quy trình được khai báo rõ và một bước kiểm tra sức khỏe. Một lệnh đã hoàn tất chỉ chứng minh mã thoát của chính nó. Hãy xác minh phiên bản đã triển khai và trạng thái dịch vụ trước khi ghi nhận một đợt phát hành là được chấp nhận. Các bộ điều khiển bền vững (persistent controller) có thể xây dựng dựa trên các API lệnh, tác vụ và triển khai này trong khi vẫn nắm quyền sở hữu danh bạ ứng dụng và chính sách khôi phục của riêng mình.
