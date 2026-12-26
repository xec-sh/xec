---
title: "Hộp thoại nhập liệu (Prompts)"
description: "Hộp thoại nhập văn bản, lựa chọn, xác nhận và ngày tháng kèm xác thực và hủy bỏ"
slug: "/vi/docs/kit/prompts"
locale: "vi"
canonicalId: "kit/prompts"
canonicalSha256: "45e4702b9c5b8fdf"
---

# Hộp thoại nhập liệu (Prompts) {#prompts}

Mỗi prompt đều trả về một promise. Ctrl-C, Escape và một `signal` bị hủy sẽ resolve với giá trị `CANCEL_SYMBOL`. Kiểm tra bằng `isCancel` trước khi sử dụng giá trị. Các lỗi từ quá trình render, callback hoặc stream sẽ reject promise sau khi dọn dẹp terminal.

```typescript
import { text, isCancel } from '@xec-sh/kit';

const name = await text({ message: 'What is your name?' });
if (isCancel(name)) process.exit(0);
```

## text {#text}

Nhập liệu một dòng.

```typescript
import { text } from '@xec-sh/kit';

const name = await text({
  message: 'Project name?',
  placeholder: 'my-app',        // shown dimmed while empty
  initialValue: 'demo',         // pre-filled, editable
  defaultValue: 'fallback',     // used when submitted empty
});
```

Tùy chọn: `message` (bắt buộc), `placeholder`, `initialValue`, `defaultValue`, `validate`.

## multiline {#multiline}

Nhập liệu nhiều dòng. `Enter` chèn ký tự xuống dòng; nhấn `Enter` hai lần ở cuối nội dung để gửi.

```typescript
import { multiline } from '@xec-sh/kit';

const description = await multiline({
  message: 'Describe the change',
  placeholder: 'What, and why',
});
```

Với `showSubmit: true`, một nút `[ submit ]` sẽ hiển thị bên dưới trình soạn thảo: `Tab` chuyển tiêu điểm vào nút đó, nhấn `Enter` trên nút sẽ gửi, và `Enter` bên trong trình soạn thảo luôn chèn dòng mới.

Tùy chọn: toàn bộ tùy chọn của `text`, cộng thêm `showSubmit` (mặc định `false`).

## confirm {#confirm}

Công tắc có/không, dùng phím mũi tên hoặc `y`/`n`.

```typescript
import { confirm } from '@xec-sh/kit';

const ok = await confirm({ message: 'Continue?' });          // boolean
const del = await confirm({
  message: 'Delete everything?',
  active: 'Delete',      // label for true (default "Yes")
  inactive: 'Keep',      // label for false (default "No")
  initialValue: false,
});
```

## password {#password}

Nhập liệu được che ký tự.

```typescript
import { password } from '@xec-sh/kit';

const secret = await password({ message: 'Enter token:', mask: '*' });
```

## select {#select}

Chọn một mục từ danh sách.

```typescript
import { select } from '@xec-sh/kit';

const color = await select({
  message: 'Pick a color',
  options: [
    { value: 'red', label: 'Red' },
    { value: 'blue', label: 'Blue', hint: 'recommended' },
    { value: 'green', label: 'Green', disabled: true },
  ],
});
```

Tùy chọn chấp nhận mảng readonly và bảo toàn kiểu giá trị literal. Một chuỗi, số hoặc boolean có thể dùng chính giá trị của nó làm nhãn. Đối tượng yêu cầu trường `label` tường minh. Các hàm helper generic luôn có thể truyền `{ value, label }`. Các lựa chọn bị vô hiệu hóa được loại khỏi việc gửi và di chuyển con trỏ. `maxItems` giới hạn cửa sổ hiển thị. `initialValue` chọn sẵn một tùy chọn đang bật. `showInstructions: false` ẩn dòng gợi ý phím tắt ở chân trang.

## multiselect {#multiselect}

Chọn nhiều mục; `Space` bật/tắt chọn, `Enter` gửi.

```typescript
import { multiselect } from '@xec-sh/kit';

const tools = await multiselect({
  message: 'Select tools',
  options: [{ value: 'git' }, { value: 'docker' }, { value: 'k8s' }],
  required: false,        // allow empty selection
  initialValues: ['git'],
});
```

## groupMultiselect {#groupmultiselect}

Chọn nhiều mục với các tùy chọn nằm dưới tiêu đề nhóm; chọn tiêu đề sẽ chọn cả nhóm.

```typescript
import { groupMultiselect } from '@xec-sh/kit';

const features = await groupMultiselect({
  message: 'Enable features',
  options: {
    Frontend: [{ value: 'react' }, { value: 'vue' }],
    Backend: [{ value: 'express' }, { value: 'fastify' }],
  },
});
```

## autocomplete {#autocomplete}

Lựa chọn có gõ để lọc trên một danh sách tùy chọn cố định.

```typescript
import { autocomplete } from '@xec-sh/kit';

const pkg = await autocomplete({
  message: 'Search packages',
  options: [{ value: 'react' }, { value: 'vue' }, { value: 'svelte' }],
  filter: (search, option) => option.value.includes(search),  // optional; label/hint/value by default
});
```

`autocompleteMultiselect` cung cấp chức năng tìm kiếm tương tự kèm chọn nhiều mục. `autocomplete({ completeOnTab: true, ... })` sao chép lựa chọn đang được trỏ vào ô tìm kiếm khi nhấn Tab. Prompt `path` công khai bật tính năng hoàn tất theo mặc định. Giá trị `0`, `false` và chuỗi rỗng vẫn là các giá trị tùy chọn hợp lệ.

## path {#path}

```typescript
import { path, isCancel } from '@xec-sh/kit';

const directory = await path({
  message: 'Select a directory',
  root: process.cwd(),
  directory: true,
});
if (!isCancel(directory)) console.log(directory);
```

Gõ đường dẫn để thu hẹp các lựa chọn, nhấn Tab để hoàn tất mục đang được trỏ, và nhấn Enter để gửi.

## selectKey {#selectkey}

Trả lời bằng một lần nhấn phím — `value` của tùy chọn chính là phím bấm.

```typescript
import { selectKey } from '@xec-sh/kit';

const action = await selectKey({
  message: 'Action?',
  options: [
    { value: 'd', label: 'Deploy' },
    { value: 'r', label: 'Rollback' },
  ],
});
```

## date {#date}

Bộ chọn ngày; các phím mũi tên di chuyển giữa ngày, tháng và năm.

```typescript
import { date } from '@xec-sh/kit';

const when = await date({
  message: 'Pick a date',
  minDate: new Date(),
});
```

Tùy chọn: `format`, `initialValue`, `defaultValue`, `minDate`, `maxDate`, `validate`. Tên tháng và thông báo khoảng ngày có thể bản địa hóa thông qua `updateSettings({ date: { ... } })`.

## group {#group}

Chạy tuần tự nhiều prompt và gom các câu trả lời vào một đối tượng duy nhất. Mỗi mục nhận được `results` từ các bước trước đó.

```typescript
import { group, text, select, cancel, isCancel } from '@xec-sh/kit';

const answers = await group(
  {
    name: () => text({ message: 'Name?' }),
    kind: () => select({ message: 'Kind?', options: [{ value: 'lib' }, { value: 'app' }] }),
    entry: ({ results }) => text({ message: `Entry point for ${results.name}?` }),
  },
  {
    onCancel: ({ results }) => {
      cancel(`Cancelled after ${Object.keys(results).length} answers`);
    },
  }
);
if (!isCancel(answers)) console.log(answers.name, answers.kind, answers.entry);
```

Việc hủy sẽ dừng nhóm trước khi chạy các prompt tiếp theo. `onCancel` nhận kết quả `results` đã hoàn thành một phần và đúng ký hiệu hủy bỏ làm `reason`. Nhóm sẽ `await` callback bất đồng bộ rồi trả về `CANCEL_SYMBOL`. Bên gọi tự chịu trách nhiệm kết thúc tiến trình nếu cần.

## Xác thực dữ liệu {#validation}

`text`, `multiline`, `password` và `date` nhận tùy chọn `validate`: có thể là một hàm trả về lỗi dạng `string`/`Error` (hoặc `undefined` nếu hợp lệ), hoặc một trình xác thực theo chuẩn [Standard Schema](https://standardschema.dev) như Zod, Valibot hoặc ArkType.

```typescript
import { text } from '@xec-sh/kit';
import { z } from 'zod';

// A function
const age = await text({
  message: 'Enter your age:',
  validate(value) {
    if (!value) return 'Please enter a value';
    if (Number.isNaN(Number.parseInt(value, 10))) return 'Please enter a number';
    return undefined;
  },
});

// A schema — the first issue's message is shown
const name = await text({
  message: 'Enter your name (letters only)',
  validate: z.string().regex(/^[a-z]+$/i, 'Name can only contain letters'),
});
```

Quá trình xác thực chạy khi gửi và chấp nhận cả callback lẫn schema bất đồng bộ. Prompt hiển thị `settings.messages.validating` trong khi chờ kết quả. Việc hủy vẫn khả dụng và một kết quả đến muộn không thể mở lại prompt đã hoàn tất.

```typescript
import { text } from '@xec-sh/kit';
import { stat } from 'node:fs/promises';

const file = await text({
  message: 'Existing file',
  async validate(value) {
    if (!value) return 'Enter a file path';
    try {
      return (await stat(value)).isFile() ? undefined : 'Select a file';
    } catch {
      return 'File is unavailable';
    }
  },
});
```

## Hủy bỏ {#cancellation}

Mỗi prompt sẽ resolve với `CANCEL_SYMBOL` được export khi người dùng hủy. `isCancel` là hàm kiểm tra kiểu (type guard):

```typescript
import { text, isCancel } from '@xec-sh/kit';

const value = await text({ message: 'Name?' });
if (isCancel(value)) {
  // value has the exact type typeof CANCEL_SYMBOL
  process.exit(0);
}
// value is string here
```

Các prompt chấp nhận `AbortSignal` qua `signal` và luồng `input`/`output` tùy chỉnh. Chế độ terminal, khả năng hiển thị con trỏ và các listener thuộc quyền sở hữu đều được khôi phục trên mọi nhánh kết thúc. Một signal đã bị hủy trước khi gọi sẽ trả về trạng thái hủy ngay mà không chiếm quyền điều khiển terminal.

## Đầu ra hỗ trợ truy cập {#accessible-output}

`accessible: true` hiển thị cập nhật prompt theo kiểu chỉ nối thêm (append-only). Nó loại bỏ các chuỗi điều khiển terminal và giữ lại văn bản thuần cho trình đọc terminal và bản ghi phiên làm việc. Bộ phân giải này được dùng chung cho các prompt, chỉ báo, nhật ký và luồng xuất.

```typescript
import { text, isAccessible, updateSettings } from '@xec-sh/kit';

updateSettings({ accessible: true });
const name = await text({ message: 'Name?', accessible: isAccessible() });
```

Tùy chọn truyền trực tiếp theo từng lần gọi được ưu tiên hơn cài đặt toàn cục, tiếp theo là biến môi trường `ACCESSIBLE`. Giá trị `false` tường minh sẽ tắt tùy chọn này. Các giá trị biến môi trường rỗng, `0` và `false` được coi là tắt. Prompt tương tác vẫn cần đầu vào. Các ứng dụng dòng lệnh nên chọn luồng không tương tác một cách tường minh cho CI và pipe.

## Bàn phím {#keyboard}

Các phím mũi tên để điều hướng; `h`/`j`/`k`/`l` hoạt động ở mọi nơi như phím tắt vim, `Escape` để hủy. Các phím tắt bổ sung được đăng ký qua `updateSettings({ aliases: { w: 'up' } })` — xem [Màu sắc & Giao diện](./theming.md#global-settings).

## Xem thêm {#see-also}

- [Thành phần UI](./components.md) - Spinner, thanh tiến trình, ghi chú
- [Bảng](./table.md) - Bảng tĩnh và bảng tương tác
- [Màu sắc & Giao diện](./theming.md) - Đổi giao diện toàn bộ prompt cùng lúc
