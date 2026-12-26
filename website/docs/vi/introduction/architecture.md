---
title: "Kiến trúc"
description: "Kiến trúc kỹ thuật và thiết kế của Xec"
slug: "/vi/docs/introduction/architecture"
locale: "vi"
canonicalId: "introduction/architecture"
canonicalSha256: "e4c6bee7c15e42bc"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/adapters/base-adapter.ts
  - apps/xec/src/main.ts
---

# Kiến trúc {#architecture}

## Tổng quan hệ thống {#system-overview}

Xec có ba điểm vào cho cùng một mô hình thực thi: CLI cho các thao tác trực tiếp, script TypeScript và lời gọi thư viện để điều khiển bằng mã nguồn, và tác vụ dự án cho các quy trình làm việc lặp lại. Core chịu trách nhiệm thực thi lệnh; Ops chịu trách nhiệm kết hợp thao tác. CLI bổ sung phần phân tích cú pháp, cấu hình và tương tác mà không tạo ra một engine thực thi tách biệt.

Trang này mô tả kiến trúc của kho mã nguồn (repository). Các phiên bản đã cài đặt chỉ cung cấp API đã phát hành của chúng; một thay đổi trong mã nguồn chưa phát hành không tự động khả dụng chỉ vì tài liệu của nó đã thay đổi. [Khi nào nên dùng Xec](./when-to-use.md) giải thích lựa chọn giữa các điểm vào và ranh giới của chúng.

## Cấu trúc Monorepo {#monorepo-structure}

Các lệnh Xec đã phát hành quản lý quy trình làm việc của repository; Turborepo quản lý đồ thị build của workspace và bộ nhớ đệm:

:::filetree{title="xec/"}
- `apps/`
  - `xec/` — Ứng dụng CLI (@xec-sh/cli) — lớp bọc mỏng
- `packages/`
  - `core/` — Engine thực thi shell (@xec-sh/core)
  - `ssh/` — Giao thức SSH, cơ chế tin cậy và quyền sở hữu kết nối (@xec-sh/ssh)
  - `ops/` — Thư viện thao tác DevOps (@xec-sh/ops)
  - `kit/` — Các thành phần TUI/CLI (@xec-sh/kit)
  - `loader/` — Nạp script & các module (@xec-sh/loader)
  - `testing/` — Tiện ích kiểm thử dùng chung (@xec-sh/testing)
- `.xec/`
  - `commands/` — Các lệnh dự án gốc và schema tham số của chúng
  - `lib/` — Phần triển khai lệnh dùng chung của repository
  - `config.yaml` — Các quy trình làm việc của dự án
- `website/` — Trang tài liệu Lumen + Prism
- `turbo.json` — Đồ thị tác vụ và bộ nhớ đệm của workspace
:::
### Phụ thuộc giữa các gói {#package-dependencies}

Mũi tên trỏ từ mỗi gói tới các gói mà nó import tại runtime. `@xec-sh/testing` không được hiển thị — nó không phụ thuộc vào các gói Xec khác và được các bộ kiểm thử Vitest sử dụng thông qua peer dependency là runner được khai báo.

```mermaid
flowchart TD
    CLI["@xec-sh/cli"] --> OPS["@xec-sh/ops"]
    CLI --> CORE["@xec-sh/core"]
    CLI --> KIT["@xec-sh/kit"]
    CLI --> LOADER["@xec-sh/loader"]
    CORE --> SSH["@xec-sh/ssh"]
    OPS --> CORE
    OPS --> KIT
    OPS --> LOADER
    LOADER --> KIT
```

## Các thành phần cốt lõi {#core-components}

### 1. Execution Engine {#1-execution-engine}

Execution engine (`packages/core/src/core/execution-engine.ts`) là thành phần trung tâm thực hiện:

- Phân tích cú pháp các mẫu lệnh
- Chọn adapter phù hợp
- Quản lý vòng đời thực thi
- Xử lý truyền luồng (streaming) và bộ đệm (buffering)
- Cung cấp cơ chế xử lý lỗi

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  const result = await engine.execute({ command: 'printf ready' });
  console.log(result.stdout);
} finally {
  await engine.dispose();
}
```

### 2. Hệ thống Adapter {#2-adapter-system}

Các adapter (`packages/core/src/adapters/`) cung cấp phần triển khai đặc thù theo từng môi trường:

#### Giao diện Base Adapter {#base-adapter-interface}

```typescript
import type { LocalAdapter } from '@xec-sh/core';

// Inspect the real adapter contract rather than copying a second interface.
type ExecuteCommand = Parameters<LocalAdapter['execute']>[0];
type ExecuteResult = Awaited<ReturnType<LocalAdapter['execute']>>;
```

#### Các triển khai Adapter {#adapter-implementations}

- **LocalAdapter**: Thực thi tiến trình cục bộ gốc
- **SSHAdapter**: Thực thi từ xa qua SSH
- **DockerAdapter**: Thực thi trong container qua Docker API
- **KubernetesAdapter**: Thực thi trong pod qua `kubectl`

### 3. Trình xây dựng lệnh {#3-command-builder}

Engine phân tích các tagged template, escape các giá trị nội suy của chúng và truyền một `Command` tới adapter được chọn. Cú pháp shell dạng chuỗi được giữ tường minh; các giá trị không phải là chương trình shell:

```typescript
import { $ } from '@xec-sh/core';

const filename = 'report with spaces.txt';
await $`printf '%s\n' ${filename}`;
```

### 4. Quản lý kết nối {#4-connection-management}

#### Pool kết nối {#connection-pool}

```typescript
import { $ } from '@xec-sh/core';

const target = $.ssh('deploy@server.example.com');
try {
  await target`uptime`;
  await target`df -h`;
} finally {
  await $.dispose();
}
```

#### Pool kết nối SSH {#ssh-connection-pool}

Trong kiến trúc 0.13.0 đã phát hành, `@xec-sh/ssh` sở hữu pool này. Core chịu trách nhiệm về chính sách lệnh và ánh xạ kết quả, không có registry kết nối thứ hai. Xem [kết nối và lỗi](../ssh/connections.md).

- Duy trì các kết nối SSH bền vững
- Kích thước pool và thời gian chờ nhàn rỗi có thể cấu hình
- Các kết nối chết bị loại bỏ; các kết quả từ xa chưa chắc chắn không được âm thầm chạy lại
- Kiểm tra sức khỏe kết nối

### 5. Lớp CLI {#5-cli-layer}

Lớp CLI (`apps/xec/src/`) cung cấp:

- Phân tích cú pháp và định tuyến lệnh
- Nạp cấu hình
- Thực thi script
- Quản lý tác vụ
- Các tính năng tương tác

```bash
xec run scripts/inspect.ts
xec on deploy@server.example.com 'uptime'
xec in app 'node --version'
```

## Luồng dữ liệu {#data-flow}

### Luồng thực thi lệnh {#command-execution-flow}

Một lệnh đi từ CLI qua engine tới adapter được chọn, và kết quả chảy ngược lại theo cùng con đường:

```mermaid
sequenceDiagram
    participant User
    participant CLI
    participant Engine
    participant Adapter
    participant Target
    
    User->>CLI: xec command
    CLI->>Engine: execute(command)
    Engine->>Adapter: select & prepare
    Adapter->>Target: execute
    Target-->>Adapter: output/result
    Adapter-->>Engine: process result
    Engine-->>CLI: return result
    CLI-->>User: display output
```

### Nạp cấu hình {#configuration-loading}

Cấu hình được hợp nhất từ ba nguồn trước khi quá trình thực thi bắt đầu:

```mermaid
flowchart LR
    A["CLI args"] --> D["Config resolver"]
    B["Config file"] --> D
    C["Env vars"] --> D
    D --> E["Merged config"]
    E --> F["Execution context"]
```

## Xử lý Template Literal {#template-literal-processing}

### Pha phân tích cú pháp {#parse-phase}

```typescript
import { $ } from '@xec-sh/core';

const value = 'one argument; not another command';
await $`printf '%s\n' ${value}`;
```

### Pha biên dịch {#compilation-phase}

```typescript
import { ExecutionEngine, type Command } from '@xec-sh/core';

const command: Command = {
  command: process.execPath,
  args: ['-e', 'console.log("ready")'],
  shell: false,
};
const engine = new ExecutionEngine();
try { console.log((await engine.execute(command)).stdout); }
finally { await engine.dispose(); }
```

## Kiến trúc lỗi {#error-architecture}

### Phân cấp lỗi {#error-hierarchy}

Các lỗi thực thi sử dụng các lớp lỗi được xuất trong `packages/core/src/core/error.ts`. Các lỗi đầu vào và lỗi ứng dụng cũng có thể là các lỗi JavaScript thông thường. Hãy sử dụng đúng các lớp thực tế và các trường `code`/`kind` ổn định:

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try { await $`exit 7`; }
catch (error) {
  if (error instanceof CommandError) console.error(error.exitCode);
  else if (error instanceof ExecutionError) console.error(error.code, error.kind);
  else throw error;
}
```

### Luồng lỗi {#error-flow}

Một lần thực thi thất bại sẽ nổi lên dưới dạng lớp con tương ứng với sự cố đã xảy ra:

```mermaid
flowchart TD
    A["Command execution"] --> B{"Succeeded?"}
    B -->|"exit code 0"| C["ExecutionResult"]
    B -->|"non-zero exit"| D["CommandError"]
    B -->|"timeout"| E["TimeoutError"]
    B -->|"connection failure"| F["ConnectionError"]
```

## Tối ưu hóa hiệu năng {#performance-optimizations}

### 1. Tái sử dụng kết nối (Connection Pooling) {#1-connection-pooling}

- **SSH**: Tái sử dụng các kết nối SSH giữa nhiều lệnh
- **Docker**: Duy trì các kết nối client Docker
- **Kubernetes**: Giữ nguyên context và kubeconfig đã chọn tường minh cho mọi thao tác

### 2. Nạp lười (Lazy Loading) {#2-lazy-loading}

```typescript
// A project can load a library only when the operation needs it.
const { Pipeline } = await import('@xec-sh/ops/pipeline');
const plan = Pipeline.create('inspect').step('version', { run: 'node --version' });
const result = await plan.run();
if (!result.success) throw new Error('Inspection failed');
```

### 3. Xử lý luồng (Stream Processing) {#3-stream-processing}

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`printf 'one\ntwo\n'`) {
  console.log(line);
}
```

### 4. Thực thi song song {#4-parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const results = await $.parallel.all([
  $`node --version`,
  $`git --version`,
], { maxConcurrency: 2 });
console.log(results.map(result => result.exitCode));
```

## Kiến trúc bảo mật {#security-architecture}

### 1. Làm sạch đầu vào {#1-input-sanitization}

```typescript
import { $ } from '@xec-sh/core';

const untrustedFilename = 'file; echo not-a-command';
await $`printf '%s\n' ${untrustedFilename}`;
// $.raw deliberately disables interpolation escaping. Use it only with trusted shell text.
```

### 2. Quản lý bí mật (Secret Management) {#2-secret-management}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const project = new ConfigurationManager();
await project.load();
const secrets = project.getSecretManager();

const apiToken = await secrets.get('API_TOKEN');
if (!apiToken) throw new Error('API_TOKEN is not configured');
// Pass it to the intended authenticated operation; do not print it.
```

### 3. Mô hình quyền hạn {#3-permission-model}

Xec chạy với quyền của tiến trình cục bộ và danh tính từ xa được cấu hình. Nó không phải là một sandbox cấp hệ điều hành. Hãy sử dụng các danh tính dịch vụ và thông tin xác thực target bị giới hạn quyền, đồng thời chỉ bật các adapter và thao tác mà ứng dụng của bạn yêu cầu. Việc escape lệnh và che giấu thông tin nhạy cảm trong log không thay thế cho phân quyền.

## Điểm mở rộng {#extension-points}

### 1. Adapter tùy chỉnh {#1-custom-adapters}

Các triển khai adapter tuân theo hợp đồng `BaseAdapter` nội bộ và registry của engine. Đây là một đóng góp vào Core, không phải một plugin API công khai tách biệt. [Hướng dẫn phát triển adapter](../core/execution-engine/adapters/concept.md) mô tả việc kiểm tra hợp lệ, streaming, lỗi và giải phóng tài nguyên. Không sao chép một giao diện rút gọn từ tài liệu sang thành một cơ chế thực thi riêng biệt.

### 2. Hook lệnh {#2-command-hooks}

Sử dụng các hook và kiểu sự kiện đã khai báo của engine để quan sát. Giữ dữ liệu đo đạc tách biệt khỏi đầu vào thực thi và bảo toàn việc lan truyền lỗi cũng như hủy bỏ. [Tài liệu tham khảo execution-engine](../api/execution-engine.md) mô tả giao diện công khai.

### 3. Hệ thống Plugin {#3-plugin-system}

CLI tự động phát hiện các lệnh dự án từ `.xec/commands`; các thư viện kết hợp thông qua import và hàm thông thường. Không có hợp đồng `Plugin.install(xec)` công khai riêng biệt. Xem [tạo lệnh](../commands/custom/creating-commands.md).

## Kiến trúc kiểm thử {#testing-architecture}

### Kiểm thử đơn vị {#unit-testing}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('retains the command exit code', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
});
```

### Kiểm thử tích hợp {#integration-testing}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH output', () => {
  it('preserves output from the fixture', async () => {
    const target = $.ssh(getSSHConfig('alpine-apk'));
    expect(await target`printf ready`.text()).toBe('ready');
  });
}, { containers: ['alpine-apk'], skipIfNoDocker: true });
```

### Tiện ích kiểm thử {#test-utilities}

`@xec-sh/testing` cung cấp các fixture SSH/Docker có tên, trình quản lý cụm Kind, phát hiện tệp thực thi và kiểm tra hợp lệ tên shell. Nó yêu cầu runner Vitest đã khai báo; các trường hợp bỏ qua fixture phải luôn hiển thị rõ trong kết quả kiểm thử.

## Hệ thống Build {#build-system}

### Đường ống Turborepo {#turborepo-pipeline}

Repository sử dụng Xec CLI đã được ghim phiên bản và phát hành để chạy các tác vụ dự án từ `.xec/config.yaml`. Xec sở hữu quy trình làm việc và chính sách phát hành; Turbo sở hữu đồ thị phụ thuộc của workspace, thứ tự build và bộ nhớ đệm tác vụ. `pnpm build` gọi `xec run build`, từ đó chạy `turbo run build --filter=@xec-sh/cli`. Lệnh này chọn CLI và các bản build tiên quyết của nó. `pnpm build:full` build toàn bộ các workspace.

Các bản build phụ thuộc vào bản build của các phụ thuộc workspace của chúng. Kiểm tra kiểu dữ liệu (type check) chờ các file khai báo công khai đã được build đó, rồi tái sử dụng bộ nhớ đệm tác vụ của Turbo. Cấu hình TypeScript dùng chung và các trình khởi chạy trình biên dịch là đầu vào bộ nhớ đệm toàn cục tường minh: thay đổi cách một gói biên dịch sẽ làm vô hiệu các kết quả đã lưu đệm bị ảnh hưởng. Các lệnh của repository có phần kiểm tra kiểu riêng trong `.xec/tsconfig.json` và được lint cùng với mã nguồn của các gói.

Mỗi script của gói gọi trình điều phối đã phát hành từ thư mục gốc repository: ví dụ `pnpm --dir ../.. run package:build packages/core`. Script gốc dùng Node để chạy trực tiếp Xec CLI đã ghim, kể cả trong một snapshot phát hành cô lập với các phụ thuộc mới cài đặt. Đường ống Ops dùng chung kiểm tra cấu hình trình biên dịch, xuất kết quả vào một thư mục anh em riêng tư của `dist`, tùy chọn đóng gói Kit bằng Bun, và kiểm tra đầu ra trước khi thay thế `dist`. Nó bảo toàn đường dẫn source-map và loại trừ các tệp bộ nhớ đệm của trình biên dịch khỏi artifact. `xec package clean` chỉ xóa thư mục `dist` được tạo ra của riêng gói đó. Cả hai thao tác đều giữ cùng một khóa theo từng gói như bước chuẩn bị phát hành.

Lỗi biên dịch giữ nguyên artifact trước đó. Quá trình cài đặt thất bại sẽ khôi phục lại artifact cũ khi hệ thống tệp xác nhận được việc khôi phục đó; nếu khôi phục thất bại, cả thư mục cũ và mới cùng khóa sở hữu được giữ lại để kiểm tra. Cơ chế xuất bản hai lần đổi tên này không phải là một giao dịch hệ thống tệp chống sập tiến trình (crash-atomic): nếu tiến trình chết giữa hai lần đổi tên, cần đối soát đúng các đường dẫn đó. Lỗi dọn dẹp giữ nguyên lỗi gốc thay vì che khuất nó.

Một lần trúng bộ nhớ đệm Turbo là kết quả tác vụ có thể tái sử dụng, không phải sự chấp thuận phát hành. API phát hành kiểm tra riêng danh tính mã nguồn, byte của gói lưu trữ và hợp đồng người tiêu dùng trước khi xuất bản. Các kiểm tra tích hợp gốc vẫn yêu cầu runtime thực tế và các fixture bên ngoài tương ứng. Chúng không thể bị thay thế bằng một kết quả unit test đã lưu đệm từ trước.

### Cấu hình TypeScript {#typescript-configuration}

Quá trình build và kiểm tra kiểu sử dụng **TypeScript 7** thông qua bí danh `@typescript/native` đã khai báo. Tệp thực thi `tsc` của nó được chọn bởi các script của gói và trình khởi chạy trình biên dịch dùng chung. Phần import `typescript` được gắn riêng vào API Trình biên dịch JavaScript TypeScript 6 dành cho các công cụ phân tích AST mã nguồn; nó không chọn trình biên dịch để build.

Tệp `tsconfig.json` gốc cung cấp kiểm tra nghiêm ngặt và ngữ nghĩa module `NodeNext`. Cấu hình của từng gói khai báo ranh giới mã nguồn/đầu ra riêng. Xuất JavaScript và tạo file khai báo là một phần của quá trình build gói; `typecheck` sử dụng `--noEmit`. Phiên bản cài đặt chính xác đến từ lockfile đóng băng.

Việc đổi trình điều phối không làm trình biên dịch nhanh hơn. Hãy đánh giá tốc độ build đầu-cuối với cùng mã nguồn, trình biên dịch, máy và trạng thái bộ nhớ đệm, bao gồm cả trường hợp build không có thay đổi và thay đổi một gói duy nhất. Giữ chủ sở hữu đồ thị/bộ nhớ đệm rõ ràng thay vì thêm một bộ lập lịch build thứ hai bên trong một lệnh dự án.

## Kiến trúc triển khai {#deployment-architecture}

### Xuất bản gói {#package-publishing}

Repository đăng ký `workspaceRelease` từ `@xec-sh/cli/release`. Chính sách của nó chỉ định phạm vi gói, kho GitHub, registry, các kiểm tra CI và gói lưu trữ bắt buộc cho Core, SSH và các trình trợ giúp Linux.

```mermaid
flowchart LR
    A["--prepare"] --> B["Checked archives, SHA-512 inventory and local tag"]
    B --> C["--push"]
    C --> D["main and tag on origin"]
    D --> E["Required push CI passes on that commit"]
    E --> F["--ship --managed-registry"]
    F --> G["Registry archives verified"]
    G --> H["GitHub release verified"]
```

Một lần thử lại sử dụng các byte đã niêm phong và phạm vi ghi chú gốc. Nếu chỉ còn phần khôi phục GitHub, `--github-only` xác minh toàn bộ danh mục registry trước khi ghi bản phát hành. Xem [Phát hành gói đã xác minh](../ops/release.md) để biết các điều kiện tiên quyết, xác thực và khôi phục.

### Kênh phân phối {#distribution-channels}

Registry Omnitron phục vụ các gói npm công khai, bao gồm cả SSH client. GitHub Releases ghi lại thẻ (tag) đã xác minh, ghi chú phát hành và danh mục gói. Công thức workspace không phát hành tệp thực thi độc lập, Docker image hay Homebrew formulae.

## Kiến trúc tài liệu {#future-architecture}

### Lumen và Prism {#planned-enhancements}

Trang web được xây dựng bằng các gói Lumen và Prism đã phát hành được ghim trong `website/package.json`. Lumen chịu trách nhiệm biên dịch Markdown, tô sáng mã nguồn, kiểm tra liên kết toàn bộ kho tài liệu, lập chỉ mục tìm kiếm và hydration React có chọn lọc. Prism cung cấp theme dùng chung, các nút điều khiển và thành phần tương tác hỗ trợ khả năng truy cập.

Xec chạy bản build trang web và xác minh hợp đồng đường dẫn/neo công khai. Các ví dụ trên trang chủ xuất phát từ một nguồn duy nhất, dùng chung cho kết xuất phía máy chủ, các tab tương tác, thao tác sao chép và kiểm tra trình biên dịch tài liệu. Lệnh gốc `xec docs check` biên dịch các ví dụ dựa trên các export công khai đã build của workspace; nó không thực thi chúng hay thay thế bằng API giả. Kiểm thử trình duyệt xác minh các trang đã được tạo. [Đóng góp](https://github.com/xec-sh/xec/blob/main/CONTRIBUTING.md) mô tả các kiểm tra theo phạm vi và sự khác biệt giữa trình điều phối đã phát hành với các khai báo workspace ứng viên.

Phụ thuộc tác vụ, đường ống (pipeline) và điều phối quy trình làm việc là các khả năng sẵn có của [Ops](../ops/index.md); trang web không triển khai một engine tác vụ riêng.

## Trách nhiệm kiến trúc {#summary}

Giữ từng đảm bảo ở đúng chủ sở hữu của nó. Core bảo toàn danh tính thực thi, kết quả, luồng và ngữ nghĩa vòng đời. Ops kết hợp các khả năng đó thành các thao tác với chính sách lỗi và khôi phục tường minh. CLI đưa các thao tác đó tới người dùng và agent với cơ chế kiểm tra tham số gốc. Tài liệu và kiểm thử phải đi qua cùng một đường dẫn công khai; một kết quả báo thành công phải mô tả một kết quả đã được quan sát thực tế, không phải một thao tác bị bỏ qua hay chưa được triển khai.


## Xem thêm {#related-documentation}

- [Các khái niệm cốt lõi](./core-concepts.md).
- [Execution engine](../core/execution-engine/overview.md).
- [Phát triển adapter](../core/execution-engine/adapters/concept.md).
- [Hiệu năng và tối ưu hóa](../core/execution-engine/performance/optimization.md).
