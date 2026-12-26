---
title: "Mở rộng Xec"
description: "Kết hợp và mở rộng engine thực thi mà không cần hệ thống plugin"
slug: "/vi/docs/core/execution-engine/api/extensions"
locale: "vi"
canonicalId: "core/execution-engine/api/extensions"
canonicalSha256: "c6816b4bd65e1f94"
---

# Mở rộng Xec {#extending-xec}

Xec không có hệ thống plugin, và đó là chủ đích thiết kế. `$` là một hàm và
`$.with()` trả về một `$` khác, nên những cách bạn vốn dùng để kết hợp hàm và đối
tượng trong TypeScript chính là cách bạn mở rộng Xec. Không có gì cần phải đăng
ký, và không có phần mở rộng nào của bạn bị hỏng bởi một thay đổi trong giao ước plugin.

Trang này trình bày bốn điểm mở rộng hiện có: engine đã cấu hình, hàm bọc
(wrapper), sự kiện và cấu hình toàn tiến trình.

## Engine đã cấu hình {#configured-engines}

`$.with(config)` trả về một engine mới mang theo các thiết lập của bạn. Bản gốc
vẫn giữ nguyên, vì vậy một cấu hình mẫu (preset) đơn giản chỉ là một giá trị bạn
có thể export và chia sẻ.

```typescript
import { $ } from '@xec-sh/core';

export const production = $.with({
  cwd: '/srv/app',
  env: { NODE_ENV: 'production' },
  timeout: 60_000,
});

await production`pnpm build`;
```

Các preset có thể kết hợp với nhau, vì kết quả của `.with()` cũng có phương thức `.with()`:

```typescript
import { $ } from '@xec-sh/core';

const production = $.cd('/srv/app').env({ NODE_ENV: 'production' });
const patient = production.with({ timeout: 300_000 });
await patient`pnpm build`;
```

Chính lời gọi đó cũng chọn đích thực thi, đó là cách một preset trở nên gắn với
một môi trường cụ thể:

```typescript
export const web1 = $.ssh('deploy@web-1').with({ defaultCwd: '/srv/app' });
```

## Hàm bọc (Wrappers) {#wrappers}

Để bổ sung hành vi thay vì chỉ cấu hình, hãy bọc `$`. Nó là một hàm thông thường,
nên hàm bọc cũng là một hàm thông thường.

```typescript
import { $ } from '@xec-sh/core';

/** Run a command, and log how long it took. */
export async function timed(strings: TemplateStringsArray, ...values: unknown[]) {
  const started = performance.now();
  const result = await $(strings, ...values);
  console.log(`${result.command} took ${Math.round(performance.now() - started)}ms`);
  return result;
}

await timed`npm run build`;
```

Với bất kỳ thứ gì không phải ở mức từng lệnh — một bước triển khai, một kiểm tra
sức khỏe, một lần phát hành — hãy viết một hàm bất đồng bộ thuần túy nhận vào một
engine. Khi đó nó hoạt động trên mọi môi trường mà không cần biết mình nhận được
môi trường nào:

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type CommandTarget = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;

export async function restart(target: CommandTarget, service: string) {
  await target`systemctl restart ${service}`;
  return target`systemctl is-active ${service}`.text();
}

await restart($.ssh({ host: 'web-1', username: 'deploy' }), 'api');
```

Chữ ký đó — nhận vào một engine, trả về một kết quả — chính là toàn bộ mô hình mở
rộng. Đó là lý do một bước được viết cho một môi trường có thể chạy nguyên vẹn trên
môi trường khác.

## Sự kiện {#events}

Engine phát ra các sự kiện cho lệnh, kết nối, truyền tệp và bộ nhớ đệm. Hãy sử
dụng chúng cho việc ghi nhật ký, thu thập chỉ số và dấu vết kiểm toán.

```typescript
import { $ } from '@xec-sh/core';

$.on('command:start', event => {
  console.log(`→ ${event.command}`);
});

$.on('command:complete', event => {
  console.log(`✓ ${event.command} (${event.duration}ms)`);
});

$.on('command:error', event => {
  console.error(`✗ ${event.command}: ${event.error}`);
});
```

Các giá trị nhạy cảm được che đi trước khi sự kiện được phát ra, nhờ đó một trình
lắng nghe ghi ra nhật ký không thể làm rò rỉ mật khẩu xuất hiện trong lệnh.

### Tên sự kiện {#event-names}

| Nhóm | Sự kiện |
|---|---|
| Lệnh | `command:start`, `command:complete`, `command:error`, `command:retry` |
| SSH | `ssh:connect`, `ssh:disconnect`, `ssh:execute`, `ssh:reconnect`, `ssh:key-validated`, `ssh:pool-metrics`, `ssh:pool-cleanup`, `ssh:tunnel-created`, `ssh:tunnel-closed` |
| Docker | `docker:run`, `docker:exec` |
| Tệp | `file:read`, `file:write`, `file:delete`, `transfer:start`, `transfer:complete`, `transfer:error` |
| Kết nối | `connection:open`, `connection:close` |
| Bộ nhớ đệm | `cache:hit`, `cache:miss`, `cache:set`, `cache:evict` |
| Thử lại | `retry:attempt`, `retry:success`, `retry:failed` |
| Tệp tạm | `temp:create`, `temp:cleanup` |

### Mẫu lọc và bộ lọc {#patterns-and-filters}

`onFiltered` chấp nhận ký tự đại diện `*` và một hàm điều kiện tùy chọn để quyết
định xem trình lắng nghe có chạy hay không.

```typescript
import { $ } from '@xec-sh/core';

$.onFiltered('ssh:*', event => console.log(event.adapter, event.timestamp));
$.onFiltered('command:complete', event => console.log(event.command, event.duration), event => event.duration > 1000);
```

Các trình lắng nghe được định kiểu chặt chẽ theo từng sự kiện, nên `event.duration`
trên `command:complete` và `event.host` trên `ssh:connect` đều được kiểm tra tại
thời điểm biên dịch.

## Cấu hình toàn tiến trình {#process-wide-configuration}

`configure()` đặt giá trị mặc định cho `$` mặc định. Chỉ gọi nó một lần, khi khởi động.

```typescript
import { configure } from '@xec-sh/core';

configure({
  defaultTimeout: 30_000,
  throwOnNonZeroExit: true,
});
```

Hãy ưu tiên `$.with()` bất cứ khi nào có thể. `configure()` thay đổi một trạng thái
toàn cục, nên nó phù hợp với điểm vào của một chương trình nhưng không phù hợp với
một thư viện.

Để thay đổi cấu hình cho một phần của chương trình thay vì toàn bộ, hãy dùng
`within()`, giúp giới hạn thay đổi trong phạm vi riêng của nó ngay cả qua các tác
vụ đồng thời:

```typescript
import { within, $ } from '@xec-sh/core';

await within(async () => {
  $.defaults({ env: { DEBUG: '1' } });
  await $`npm test`;      // sees DEBUG
});

await $`npm test`;        // does not
```

## Adapter tùy chỉnh {#custom-adapters}

`$.registerAdapter(name, adapter)` có tồn tại, nhưng `BaseAdapter` không thuộc
API công khai, nên hiện tại không thể viết adapter bên ngoài gói này. Nếu bạn
cần Xec tiếp cận một môi trường chưa được hỗ trợ, hãy mở một issue thay vì tìm
cách lách — một môi trường mới là một thay đổi đối với giao ước lõi, và cần được
xem xét như một thay đổi như vậy.

Để chạy một công cụ mà Xec hiện chưa có adapter, hãy bọc chính CLI của công cụ đó
trong một hàm nhận vào một engine, như minh họa ở mục [Hàm bọc (Wrappers)](#wrappers).
Cách đó giữ cho điểm gọi đồng nhất mà không giả vờ rằng môi trường đó được hỗ trợ gốc.
