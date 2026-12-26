---
sidebar_position: 4
sidebar_label: "Quy trình làm việc (Workflow)"
title: "Bộ máy Workflow DAG"
description: "Các tác vụ bất đồng bộ với kiểm chứng phụ thuộc, truyền dữ liệu và cơ chế hủy bỏ"
slug: "/vi/docs/ops/workflow"
locale: "vi"
canonicalId: "ops/workflow"
canonicalSha256: "af01201b244c79c0"
---

# Bộ máy Workflow {#workflow-engine}

`Workflow` chạy các tác vụ bất đồng bộ, truyền giá trị trả về của chúng cho các tác vụ phụ thuộc, và báo cáo kết quả của từng tác vụ. Nó kiểm chứng tên trùng lặp, các phụ thuộc không xác định, vòng lặp phụ thuộc (cycle), thời gian chờ (timeout) và chính sách thử lại trước khi gọi bất kỳ tác vụ nào.

## Workflow cơ bản {#basic-workflow}

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('release')
  .task('build', async ctx => {
    await ctx.exec`pnpm build`;
    return { artifact: 'dist/' };
  })
  .task('test', async ctx => {
    await ctx.exec('pnpm test');
  }, { dependsOn: ['build'] })
  .task('deliver', async ctx => {
    const { artifact } = ctx.taskOutput('build') as { artifact: string };
    await ctx.exec`rsync -az -- ${artifact} deploy@example.com:/srv/app/`;
  }, { dependsOn: ['test'] })
  .run({ env: { NODE_ENV: 'production' } });

console.log(result.success, result.tasks);
```

`ctx.exec` sử dụng bộ máy thực thi cốt lõi (core execution engine). Một template sẽ tự động thoát ký tự cho các giá trị thay thế; một chuỗi (string) là mã nguồn shell tin cậy. Cả hai đều bất đồng bộ. Mã thoát khác 0 sẽ làm tác vụ thất bại. Ở phiên bản 0.12.0, hãy thay các thao tác đọc đồng bộ như `ctx.exec(command).stdout` bằng `(await ctx.exec(command)).stdout`.

Để kiểm tra một mã thoát khác 0 có chủ đích, hãy truyền một `Command` cốt lõi thông thường với `throwOnNonZeroExit: false`:

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('check')
  .task('revision', async ctx => {
    const answer = await ctx.exec({
      command: 'git', args: ['rev-parse', '--verify', 'HEAD'], shell: false,
      throwOnNonZeroExit: false,
    });
    return { initialized: answer.exitCode === 0 };
  }).run();
console.log(result.tasks);
```

Mọi lệnh được khởi chạy bằng `ctx.exec` đều thuộc về lượt chạy (attempt) của tác vụ đó. Quá trình hoàn tất sẽ chờ tất cả chúng, kể cả một lệnh mà promise của nó vô tình không được `await`. Một lỗi lệnh bất ngờ sẽ làm lượt chạy đó thất bại; hãy dùng lệnh không ném lỗi (nonthrowing command) tường minh khi thất bại là kết quả dự kiến.

## Truyền dữ liệu {#data-passing}

`ctx.taskOutput(name)` trả về giá trị của một tác vụ thành công dưới kiểu `unknown`. Hãy thu hẹp kiểu (narrow) nó về đúng hợp đồng dữ liệu dùng chung giữa các tác vụ đó. `ctx.vars` là trạng thái ứng dụng dùng chung của lượt chạy; `ctx.env` cung cấp biến môi trường và các giá trị ghi đè đã khai báo. Những cơ chế này không thay thế cho việc khai báo phụ thuộc.

Một tác vụ thất bại sẽ chặn các tác vụ con cháu của nó. Một nhánh độc lập vẫn có thể chạy đến khi hoàn tất. Điều kiện `when` trả về `false` sẽ khiến tác vụ bị bỏ qua (skipped) mà không coi đó là lỗi.

## Thực thi song song {#parallel-execution}

Các tác vụ đã sẵn sàng có `parallel: true` sẽ thực thi đồng thời; các tác vụ đã sẵn sàng khác thực thi tuần tự. Việc khai báo phụ thuộc ngăn một tác vụ bắt đầu chạy trước khi các đầu vào của nó đã ổn định.

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('checks')
  .task('install', async ctx => { await ctx.exec`pnpm install --frozen-lockfile`; })
  .task('tests', async ctx => { await ctx.exec`pnpm test`; }, { dependsOn: ['install'], parallel: true })
  .task('types', async ctx => { await ctx.exec`pnpm typecheck`; }, { dependsOn: ['install'], parallel: true })
  .task('build', async ctx => { await ctx.exec`pnpm build`; }, { dependsOn: ['tests', 'types'] })
  .run();
console.log(result.summary);
```

## Thực thi có điều kiện {#conditional-execution}

```typescript
import { Workflow } from '@xec-sh/ops';

await Workflow.create('preview')
  .task('inspect', async ctx => { await ctx.exec`git status --short`; }, {
    when: ctx => ctx.env['INSPECT'] === 'true',
  }).run({ env: { INSPECT: 'true' } });
```

## Xử lý lỗi {#error-handling}

### Trình xử lý lỗi toàn cục {#global-failure-handler}

Trình xử lý `onFailure` được cấu hình sẽ chạy một lần sau khi các tác vụ ổn định (settled). Nó có một phạm vi dọn dẹp có giới hạn mới, vì vậy việc hủy bỏ lượt chạy gốc sẽ không ngăn cản quá trình dọn dẹp được yêu cầu. Lỗi phát sinh trong trình xử lý này được ghi nhận vào `failureHandlerError`; nó không thay thế lỗi gốc của tác vụ.

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('release')
  .task('build', async ctx => { await ctx.exec`pnpm build`; })
  .onFailure(async (ctx, error) => {
    ctx.log(`Build failed: ${error.message}`);
  }).run();
console.log(result.failureHandlerError);
```

### Tiếp tục khi gặp lỗi {#continue-on-error}

`continueOnError: true` cho phép các tác vụ phụ thuộc tiếp tục chạy sau khi một tác vụ thất bại. Kết quả của nó vẫn giữ `status: 'failed'` cùng với `continued: true`; bản tóm tắt vẫn tính đó là một thất bại. Một lượt chạy có thể thành công cùng với những lỗi được chấp nhận tường minh này. Việc hủy bỏ (cancellation) không bao giờ được coi là một lỗi được chấp nhận.

### Thử lại {#retry}

`retry` là số lần thử tối đa, tính cả lần đầu tiên. Một lần thử lại chỉ bắt đầu sau khi callback trước đó và các lệnh của nó đã kết thúc hoàn toàn. Chỉ thiết lập tùy chọn này cho những thao tác an toàn khi lặp lại.

```typescript
import { Workflow } from '@xec-sh/ops';

await Workflow.create('network-check')
  .task('probe', async ctx => {
    const response = await fetch('https://example.com/health', { signal: ctx.signal });
    await response.body?.cancel();
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  }, { timeout: 5000, retry: 3 })
  .run();
```

## Hủy bỏ {#cancellation}

Truyền `signal` vào `run`. Các lệnh cốt lõi kế thừa nó cùng với thời hạn của lượt chạy. Các hàm tác vụ phải truyền `ctx.signal` vào công việc bất đồng bộ của chính chúng và hoàn tất việc dọn dẹp trước khi trả về. Việc hết thời gian chờ (timeout) không làm đoạn mã JavaScript chưa chạy xong biến mất: bộ chạy vẫn phải chờ callback kết thúc và không bắt đầu lần thử lại nào khi callback đó vẫn đang chạy.
