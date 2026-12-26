---
title: "Thiết lập TypeScript"
description: "Cấu hình TypeScript, các kiểu công khai và kiểm tra hợp lệ cho script Xec"
slug: "/vi/docs/scripting/basics/typescript-setup"
locale: "vi"
canonicalId: "scripting/basics/typescript-setup"
canonicalSha256: "a52807b6e2a2a272"
---

# Cấu hình TypeScript cho Script Xec {#typescript-configuration-for-xec-scripts}

Xec nạp trực tiếp các script TypeScript. Quá trình biên dịch chuyển đổi (transpilation) giúp script có thể thực thi được; còn `tsc --noEmit` kiểm tra hợp lệ kiểu dữ liệu một cách độc lập trước khi chạy.

## TypeScript không cần cấu hình {#zero-configuration-typescript}

```bash
xec run script.js
xec run script.ts
```

Trình nạp script hỗ trợ các phần mở rộng `.ts`, `.mts` và JavaScript. Script không phải là môi trường render JSX.

## Định nghĩa kiểu tích hợp sẵn {#built-in-type-definitions}

Hãy sử dụng các kiểu công khai của gói thay vì tự định nghĩa lại các interface cục bộ:

```typescript
import { $, type ProcessPromise, type ExecutionResult } from '@xec-sh/core';

const pending: ProcessPromise = $`node --version`;
const result: ExecutionResult = await pending;
console.log(result.stdout);
```

## Tạo một dự án TypeScript {#creating-a-typescript-project}

### Thiết lập cơ bản {#basic-setup}

Khai báo trực tiếp các gói được import trong dự án script. Một CLI cài đặt toàn cục sẽ không tự động cung cấp các khai báo TypeScript của nó cho một dự án không liên quan.

```bash
npm init -y
npm pkg set type=module
npm config set registry=https://registry.omnitron.dev/ --location=project
npm install --save-exact @xec-sh/core@0.13.10 @xec-sh/ops@0.13.10
npm install --save-exact --save-dev @xec-sh/cli@0.13.10 typescript @types/node
```

Sử dụng cơ chế phân giải mô-đun nhận biết ESM trong `tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "types": ["node"]
  },
  "include": ["scripts/**/*.ts", "xec-env.d.ts"],
  "exclude": ["node_modules", "dist"]
}
```

Tạo tệp `xec-env.d.ts` với câu lệnh import ở phần tiếp theo, sau đó kiểm tra hợp lệ và chạy:

```bash
npx tsc --noEmit
npx xec run scripts/inspect.ts
```

## Định nghĩa kiểu cho ngữ cảnh toàn cục {#type-definitions-for-global-context}

```typescript
import '@xec-sh/cli/globals';
```

Điều này nạp chính xác các khai báo được kiểm thử đối chiếu với CLI thực tế trong bộ test của Xec:

- `$`: engine Core có thể gọi trực tiếp trên máy cục bộ.
- `$target`: engine được chọn cho `xec run`, `xec on` hoặc `xec in`.
- `$targetInfo`: siêu dữ liệu `TargetInfo` của Loader; `name` và `type` là bắt buộc.
- `args` và `argv`: các tham số script và ngữ cảnh lời gọi.
- `use` và `x`: các hàm trợ giúp nạp mô-đun động.
- Các tiện ích Ops bao gồm `fs`, `path`, `glob`, `which`, `sleep`, `retry`, `within`, `parseArgs`, `log`, `prism` và `kit`.
- Namespace kiểu `Xec` cùng các kiểu Core/cấu hình công khai của nó.

`__filename` và `__dirname` được tiêm tại thời điểm chạy và được khai báo bởi các kiểu của Node. `fetch` do runtime cung cấp. `$config`, `chalk`, `_` và `dayjs` không phải là biến toàn cục của Xec. Hãy import các dependency của ứng dụng một cách tường minh. Không duy trì một danh sách `declare global` thứ hai song song với các khai báo của gói.

```typescript
import '@xec-sh/cli/globals';
import type { TargetInfo } from '@xec-sh/loader';

const target: TargetInfo = $targetInfo;
console.log(target.type, target.name);
await $target`node --version`;
```

Các khai báo này mô tả những script được thực thi bởi Xec. Việc import một tệp khai báo không tự động tiêm biến toàn cục vào quá trình thực thi `node` thông thường.

## Các mẫu kiểu nâng cao {#advanced-type-patterns}

### Trình xây dựng lệnh tùy chỉnh {#custom-command-builders}

Hãy sử dụng engine đã cấu hình sẵn có thay vì tạo thêm một lớp command-builder khác. Mỗi lời gọi cấu hình trả về một ngữ cảnh thực thi:

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

const build: CallableExecutionEngine = $.cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30_000);
await build`npm run build`;
```

### Bộ bảo vệ kiểu kết quả (Type Guards) {#result-type-guards}

Kết quả thực tế đã mang sẵn trạng thái của nó. `ok` yêu cầu cả mã thoát thành công lẫn không có tín hiệu ngắt tiến trình:

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

function report(result: ExecutionResult): void {
  if (result.ok) console.log(result.stdout);
  else console.error(result.exitCode, result.signal, result.cause, result.stderr);
}
report(await $`npm test`.nothrow());
```

### Hàm bọc lệnh tổng quát {#generic-command-wrappers}

Hàm `retry` dùng chung nhận vào một factory và giữ nguyên kiểu kết quả suy luận của nó. Việc `await` lặp lại một `ProcessPromise` đã tồn tại sẽ không chạy lại lệnh.

```typescript
import { $ } from '@xec-sh/core';
import { retry } from '@xec-sh/ops';

const result = await retry(
  () => $`curl --fail https://api.example.com/health`,
  { maxAttempts: 3, initialDelay: 1000 },
);
console.log(result.stdout);
```

Chỉ thử lại những thao tác mà việc lặp lại tác động của nó là chấp nhận được. Trạng thái hoàn thành không xác định của một thay đổi từ xa đòi hỏi phải đối soát lại trạng thái, chứ không phải tự động chạy lại.

## Nhập mô-đun và gói NPM {#module-imports-and-npm-packages}

### Dynamic Import có kiểu dữ liệu {#dynamic-imports-with-types}

Một lời gọi `import()` động thông thường vẫn giữ nguyên các kiểu được xuất của gói:

```typescript
const { join } = await import('node:path');
const output = join(process.cwd(), 'dist');
console.log(output);
```

`use()` có thể phân giải mô-đun cục bộ hoặc từ xa tại thời điểm chạy. Nó không thể tự tạo ra các khai báo kiểu ở thời điểm biên dịch cho một gói từ xa chưa được khai báo. Hãy cài đặt và ghim phiên bản gói khi script cần kiểm tra kiểu tĩnh; tránh tự bịa ra các ambient interface chỉ dựa trên phỏng đoán về API từ xa.

Trong mã nguồn 0.13.0 đã phát hành, một lệnh import trần (bare import) bị thiếu sẽ thất bại cục bộ. Trình nạp không tiết lộ tên gói nội bộ ra CDN hay tải xuống một gói công khai cùng tên. Việc phân giải từ xa đòi hỏi một URL tường minh hoặc một tiền tố từ xa như `npm:`. Các mô-đun đó do ứng dụng tự lựa chọn và không phải là runtime dependency của chính Xec.

### Tính toàn vẹn của mô-đun từ xa {#remote-module-integrity}

Các mô-đun được tải về sẽ thực thi với đầy đủ quyền hạn của tiến trình hiện tại. Trình nạp xác minh các byte từ xa trước khi thực thi và ghi lại mã băm (digest) của chúng vào tệp khóa mô-đun (`module-lock.json`). Kiểm tra toàn vẹn này không đóng hộp cát (sandbox) hành vi của mô-đun.

| Chế độ | Hành vi |
| --- | --- |
| `lockfile` | Ghi lại mã băm trong lần tải đầu tiên và yêu cầu các byte tải về sau đó phải khớp. |
| `strict` | Yêu cầu URL/mã băm đã được ghi nhận từ trước. |
| `off` | Chỉ tắt kiểm tra mã băm; chính sách giao thức và host vẫn được áp dụng. Không phù hợp cho các đầu vào build hoặc triển khai đáng tin cậy. |

```typescript
import { ModuleLoader } from '@xec-sh/loader';

const options: ConstructorParameters<typeof ModuleLoader>[0] = {
  cacheDir: '.xec/module-cache',
  integrity: {
    mode: 'strict',
    allowedHosts: ['esm.sh'],
    lockfilePath: './module-lock.json',
  },
};
const loader = new ModuleLoader(options);
```

Hãy giữ cả `module-lock.json` lẫn thư mục anh em `module-lock.json.pins/` cùng với các đầu vào phát hành đã được rà soát. Trong bản 0.13.0 đã phát hành, tệp JSON là bộ mô tả kho lưu trữ v2; mỗi tệp trong thư mục sẽ ghim một URL chuẩn hóa tới đúng từng byte UTF-8, bao gồm cả byte BOM ở đầu nếu có. Các tiến trình ghi đồng thời có thể thêm các pin khác nhau, nhưng không thể ghi đè một mã băm đã tồn tại. Định danh URL bao gồm cả phần query; các URL lưu trong thông báo chẩn đoán sẽ lược bỏ thông tin xác thực và giá trị query.

Sau khi xảy ra sai lệch mã băm, hãy rà soát nguồn gốc thượng nguồn dự kiến trước khi thay đổi đầu vào tin cậy. Việc xóa bỏ một pin để làm im lặng lỗi đồng nghĩa với việc chấp nhận mã mới trong lần chạy kế tiếp. Các tệp khóa transform-source cũ hơn và các snapshot v2 có thể thay đổi đều bị từ chối nguyên trạng; hãy kiểm tra nguồn của chúng trước khi tạo một kho lưu trữ bất biến một cách tường minh.

Quá trình truy xuất HTTP có một thời hạn chung xuyên suốt các lần thử lại, chuyển hướng và nội dung phản hồi. Mọi chặng chuyển hướng đều phải thỏa mãn chính sách host; các header tùy chỉnh chỉ ở lại trên origin ban đầu và bỏ qua bộ nhớ đệm phản hồi dùng chung. Mỗi tệp nguồn bị giới hạn tối đa 8 MiB, kể cả các phản hồi không có `Content-Length`. Việc chuẩn bị đồ thị mô-đun gốc mặc định giới hạn 30 giây, 128 URL, tổng cộng 32 MiB mã nguồn và 4 lượt tải đồng thời. Cấu hình các tùy chọn `graph` của trình nạp nếu cần thiết lập giới hạn khác.

### Đồ thị mô-đun gốc (Native Module Graphs) {#native-module-graphs}

Trình nạp bản 0.13.0 đã phát hành chuẩn bị sẵn mọi dependency từ xa dạng chuỗi hằng trước khi thực thi tệp đầu vào. ESM gốc bảo toàn vòng lặp phụ thuộc, live bindings, default exports và top-level await. Một dependency lỗi sẽ thất bại trước khi phát sinh bất kỳ hiệu ứng phụ (side effect) nào của mô-đun. JavaScript thuần không bị đóng gói hay viết lại; TypeScript/JSX sử dụng trình chuyển đổi dùng chung.

Đồ thị từ xa yêu cầu các dependency ESM qua HTTP(S) hoặc các mô-đun tích hợp sẵn `node:` tường minh. Các gói trần, CommonJS, import attributes và asset đều bị từ chối. Tiền tố nhà cung cấp (provider prefix) chỉ giúp chọn URL; chúng không chuyển đổi các gói tùy ý thành ESM được hỗ trợ. Hãy sử dụng một endpoint ESM đã được rà soát. Cơ chế phân giải metadata/export-map của gói JSR chưa được triển khai.

Sử dụng `ModuleLoader.prepare(specifier, { signal })` để xác minh một đích từ xa mà không thực thi nó. Đối với một dynamic import được tính toán lúc chạy, hãy chuẩn bị trước các đích có thể xảy ra trước khi gọi hàm được xuất. Một đích chưa chuẩn bị trước sẽ thất bại với mã `MODULE_NOT_PREPARED` mà không gửi yêu cầu mạng. Việc bọc lỗi ở runtime có thể giữ lại thông báo lỗi mà không giữ mã lỗi tùy chỉnh.

`ModuleGraph` cũng quản lý các đồ thị lệnh cục bộ. Nó đòi hỏi `module.registerHooks` đồng bộ gốc (Node 22.15 trở lên có năng lực đó). Các bài kiểm thử gốc bao phủ Node 22/24 và Deno 2.9.8. Node 20 và Bun từ chối tạo đồ thị trước khi tải dữ liệu; các API script hiện hành vẫn giữ nguyên phạm vi hỗ trợ runtime đã công bố.

Hãy giữ trình nạp hoặc đồ thị còn sống cho đến khi các callback được xuất của nó hoàn tất, sau đó gọi `dispose()`. Việc giải phóng (`dispose`) sẽ từ chối nếu vẫn còn tác vụ chuẩn bị/thực thi đang hoạt động. Một `AbortSignal` sẽ hủy quá trình chuẩn bị và rút cạn các yêu cầu đang chờ; nó không thể ngắt mã JavaScript hoặc `top-level await` đang thực thi dở. Hãy dùng cơ chế cô lập tiến trình khi bản thân quá trình thực thi cần một thời hạn cứng.

Các lần import lặp lại trên cùng một đối tượng sở hữu sẽ dùng chung namespace và các hiệu ứng phụ. `clearCache()` xóa các phản hồi HTTP trong khi vẫn giữ nguyên các pin, tệp gọi và định danh mô-đun đang sống; hàm này từ chối khi đang có thao tác mô-đun hoạt động. `cache: false` tắt việc lưu phản hồi nhưng vẫn giữ nguyên định danh gốc đó. Việc giải phóng không gỡ bỏ registry ESM của runtime; hãy dùng một tiến trình mới nếu cần nạp lại không giới hạn.

`ModuleExecutor` tách biệt mặc định dùng ESM và yêu cầu chọn tường minh CommonJS/UMD. Lỗi thực thi không bao giờ được thử lại dưới định dạng khác. Việc thực thi mã nội tuyến (inline evaluation) cần một thư mục làm việc có thể ghi để các câu lệnh import giữ nguyên ý nghĩa tương đối theo dự án.

### Kiểu dữ liệu gói NPM {#npm-package-types}

Hãy sử dụng `fetch` của nền tảng và kiểm tra hợp lệ dữ liệu bên ngoài tại thời điểm chạy. Chỉ riêng một phép ép kiểu (type assertion) không kiểm tra tính hợp lệ của JSON:

```typescript
interface ApiResponse { id: number; name: string }

function isApiResponse(value: unknown): value is ApiResponse {
  if (typeof value !== 'object' || value === null) return false;
  return 'id' in value && typeof value.id === 'number'
    && 'name' in value && typeof value.name === 'string';
}

async function fetchData(): Promise<ApiResponse> {
  const response = await fetch('https://api.example.com/data');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const value: unknown = await response.json();
  if (!isApiResponse(value)) throw new Error('Invalid API response');
  return value;
}
```

## Kiểu cấu hình {#configuration-types}

### Truy cập cấu hình có kiểu dữ liệu {#typed-configuration-access}

Nạp API cấu hình công khai một cách tường minh và sử dụng đúng kiểu cấu hình thực tế của nó:

```typescript
import { config, type Configuration } from '@xec-sh/ops';

await config.load();
const targets = config.get<Configuration['targets']>('targets');
const production = targets?.hosts?.production;
if (production) console.log(production.host);
```

Các đích có tên được gom nhóm dưới `hosts`, `containers` và `pods`. Chúng không phải một map phẳng, và `$targetInfo.config` chỉ chứa cấu hình của đích đang được chọn.

## Xử lý lỗi với kiểu dữ liệu {#error-handling-with-types}

### Các loại lỗi tùy chỉnh {#custom-error-types}

Giữ nguyên nguyên nhân gốc (`cause`) khi bổ sung ngữ cảnh ứng dụng:

```typescript
import { $, CommandError } from '@xec-sh/core';

class DeploymentError extends Error {
  constructor(readonly stage: string, cause: unknown) {
    super(`Deployment failed during ${stage}`, { cause });
    this.name = 'DeploymentError';
  }
}

async function build(): Promise<void> {
  try { await $`npm run build`; }
  catch (error) { throw new DeploymentError('build', error); }
}

try { await build(); }
catch (error) {
  if (error instanceof DeploymentError && error.cause instanceof CommandError) {
    console.error(error.stage, error.cause.exitCode);
  }
  throw error;
}
```

## Tích hợp IDE {#ide-integration}

### Thiết lập VS Code {#vs-code-setup}

Hãy sử dụng phiên bản TypeScript đã cài trong dự án và cùng tệp `tsconfig.json` với CI. Đối với gói TypeScript tiêu chuẩn, SDK của workspace là `node_modules/typescript/lib`. Nếu dùng alias trình biên dịch hoặc trình biên dịch gốc (native compiler), hãy cấu hình SDK được trình soạn thảo hỗ trợ thay vì mặc định rằng đường dẫn đó tồn tại.

Một bản cài đặt CLI cục bộ có thể được gỡ lỗi trực tiếp mà không qua lớp vỏ bọc trung gian:

```json
{
  "version": "0.2.0",
  "configurations": [{
    "type": "node",
    "request": "launch",
    "name": "Debug Xec Script",
    "program": "${workspaceFolder}/node_modules/@xec-sh/cli/bin/xec",
    "args": ["run", "${file}"],
    "skipFiles": ["<node_internals>/**"],
    "console": "integratedTerminal"
  }]
}
```

## Kiểm thử script TypeScript {#testing-typescript-scripts}

### Kiểm thử đơn vị {#unit-testing-with-jest}

Các hàm ứng dụng tương tự có thể được kiểm thử trong trình chạy test bạn chọn. Các trình trợ giúp fixture đã phát hành của Xec yêu cầu **Vitest**, vì vậy các ví dụ ở đây sử dụng trình chạy đó:

```typescript
import { expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

it('rejects unsafe fixture names', () => {
  expect(() => validateShellName('fixture; exit 0', 'container')).toThrow();
});
```

### Kiểm thử tích hợp {#integration-testing}

Kiểm thử API thực thi thực tế mà không giả lập một `ProcessPromise`:

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('reports a real child exit code', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
  expect(result.ok).toBe(false);
});
```

Xem [Kiểm thử lệnh](../../commands/custom/command-testing.md) để biết cách kiểm thử tại ranh giới CLI và các bài test SSH cô lập. Luôn hiển thị rõ lý do bỏ qua đối với các bài kiểm thử tích hợp bị skip.

## Thực hành tốt nhất {#best-practices}

1. Kiểm tra hợp lệ kiểu dữ liệu trước khi chạy các script có tác động thay đổi trạng thái (side effects).
2. Import các kiểu công khai thay vì duy trì bản sao hoặc các khai báo `any` diện rộng.
3. Kiểm tra hợp lệ đầu vào người dùng và JSON bên ngoài trước khi thu hẹp kiểu dữ liệu của chúng.
4. `await` đầy đủ các thao tác và việc dọn dẹp tài nguyên; bảo toàn tín hiệu hủy và nguyên nhân lỗi.
5. Giữ logic triển khai, phát hành và thử lại trong các API dùng chung sẵn có.

## Ví dụ TypeScript hoàn chỉnh {#complete-typescript-example}

Sử dụng `pnpm exec xec release VERSION --prepare --dry-run` cùng [lệnh phát hành workspace](../../ops/release.md#use-the-library-in-another-workspace) để kiểm tra một bản phát hành. Một phần mở rộng TypeScript hữu ích là kiểm tra đặc thù theo dự án trên chính gói lưu trữ thực tế. Giả sử gói catalog bắt buộc phải phân phối kèm tệp schema dù nó không nằm trong `exports`.

Lưu đoạn mã sau thành `.xec/lib/verify-catalog.ts`. Ví dụ này sử dụng danh sách tệp tương đối với gói đã được xác thực có sẵn trong Xec 0.13.10. Hãy ghim `@xec-sh/ops` cùng với CLI dưới dạng devDependency với phiên bản chính xác trong workspace.

```typescript
import type { PrepareReleaseOptions } from '@xec-sh/ops/release';

export const verifyCatalog: NonNullable<PrepareReleaseOptions['verifyArtifact']> =
  async ({ artifact, files }) => {
    if (artifact.name === '@example/catalog' && !files.has('schema.json')) {
      throw new Error('Missing schema.json in ' + artifact.name);
    }
  };
```

Import `verifyCatalog` từ `../lib/verify-catalog.ts` trong lệnh và gán `verifyArtifact: verifyCatalog` trong `workspaceRelease`. Xec đã kiểm tra trước manifest và liệt kê nội dung gói lưu trữ. Các đường dẫn sẽ bỏ qua tiền tố `package/`.

Kiểm thử bằng cách loại `schema.json` khỏi danh sách `files` của gói trong một workspace dùng một lần. Giai đoạn chuẩn bị phải từ chối gói lưu trữ đó ngay cả khi tệp nguồn vẫn tồn tại trên đĩa.
