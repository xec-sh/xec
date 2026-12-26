---
title: "Cài đặt"
description: "Cài đặt CLI dự án có thể tái lập hoặc sử dụng trực tiếp các thư viện Xec"
slug: "/vi/docs/introduction/installation"
locale: "vi"
canonicalId: "introduction/installation"
canonicalSha256: "841d9e09d36485e6"
---

# Cài đặt {#installation}

Đối với một kho lưu trữ dùng chung, hãy cài đặt CLI dưới dạng phụ thuộc phát triển
(devDependency) với phiên bản cố định và commit tệp khóa của trình quản lý gói.
Nhờ đó kỹ sư, CI và các agent đều dùng cùng một bản phát hành. Cài đặt toàn cục
chỉ hữu ích cho các thao tác tức thời trên terminal.

## Yêu cầu hệ thống {#system-requirements}

- **CLI yêu cầu Node.js 22.18.0 trở lên**. Core và SSH yêu cầu Node.js 20.19.0 trở
  lên; ngưỡng phiên bản của các thư viện khác được ghi trong manifest của chúng;
  việc import một thư viện không làm giảm yêu cầu phiên bản của CLI.
- Linux, macOS và Windows đều là các đích được hỗ trợ. Quy trình kiểm thử đơn vị
  chính hiện chạy trên Linux và Windows; điều đó không khẳng định rằng mọi đích
  gốc đều được kiểm thử trên mọi hệ điều hành trong từng lần chạy CI.
- Sử dụng npm hoặc pnpm. Bản checkout dùng để đóng góp mã nguồn sử dụng phiên bản
  trong `packageManager`.
- SSH cần một máy chủ có thể truy cập, thông tin xác thực và chính sách host-key.
  Gói `@xec-sh/ssh` tự xử lý kết nối mà không cần trình khách OpenSSH của hệ thống.
- Các thao tác Docker cần Docker daemon đang chạy và Docker CLI có thể truy cập.
  Các thao tác Kubernetes cần `kubectl`, một context và quyền cụm phù hợp.

CLI tự nạp được TypeScript; việc chạy nó không yêu cầu cài đặt `tsx` hay `ts-node`
toàn cục. Việc thực thi không thay thế kiểm tra kiểu: hãy chạy kiểm tra kiểu
TypeScript riêng trong dự án của bạn.

## Cài đặt cho dự án {#project-installation}

Bắt đầu từ thư mục chứa `package.json`. Với dự án mới, hãy tạo tệp này bằng
`npm init -y`. Chọn cấu hình tương ứng với trình quản lý gói của bạn.

Registry Omnitron phục vụ `@xec-sh/*`, `@kysera/*` và `@omnitron-dev/*` đồng thời
proxy các gói phụ thuộc bên thứ ba công khai. Bạn có thể đọc siêu dữ liệu gói và
tải kho lưu trữ mà không cần tài khoản hay token.

Nếu dự án của bạn cũng dùng các gói riêng tư, hãy giữ nguyên các scope đó được
gán tới registry được ủy quyền trước khi thay đổi registry mặc định.

Với npm, hãy đặt registry mặc định và ba scope trên trong tệp `.npmrc` của dự án.

```ini
registry=https://registry.omnitron.dev/
@xec-sh:registry=https://registry.omnitron.dev/
@kysera:registry=https://registry.omnitron.dev/
@omnitron-dev:registry=https://registry.omnitron.dev/
```

Với pnpm 12, hãy gộp mục này vào `pnpm-workspace.yaml` ở thư mục gốc dự án.
Mục `"@"` chọn registry mặc định cho các gói phụ thuộc khác.

```yaml
registries:
  https://registry.omnitron.dev/:
    scopes: ["@", "@omnitron-dev", "@xec-sh", "@kysera"]
```

Hãy commit cấu hình dự án không chứa token này cùng với manifest và tệp khóa của
bạn. Sử dụng chính các tệp đó trong CI.

Các ví dụ dưới đây ghim CLI ở phiên bản Xec 0.13.10. Hãy chọn một phiên bản đã
phát hành đáp ứng chính sách phụ thuộc của dự án bạn. Cài đặt cục bộ bằng npm:

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npx xec --version
npx xec --help
```

Hoặc sử dụng pnpm 12:

```bash
pnpm add --save-dev --save-exact @xec-sh/cli@0.13.10
pnpm exec xec --version
```

Sử dụng `npm ci` hoặc `pnpm install --frozen-lockfile` để tái lập chính xác bản cài đặt.

Sau khi định nghĩa [tác vụ kiểm tra theo danh mục](../guides/automation/first-automation.md),
bạn có thể giữ lại điểm vào `npm run check` hiện có. Tệp thực thi cục bộ đã nằm
sẵn trong `PATH` bên trong các script của package.

```json
{
  "scripts": {
    "check": "xec run check"
  }
}
```

Hãy cấu hình để tác vụ gọi thẳng trình chạy kiểm thử. Nếu gọi `npm run check` bên
trong chính tác vụ này, nó sẽ tự khởi chạy lại chính mình. Nếu mọi nơi gọi đã
dùng `xec run check`, hãy bỏ bí danh đó đi. Dùng `pnpm exec xec inspect tasks` để
khám phá các tác vụ đã cấu hình và `pnpm exec xec --help` để xem các lệnh tích
hợp sẵn cùng lệnh dự án.

Đối với [CI dùng pnpm khóa phiên bản](../recipes/integration/github-actions.md#xec-action-setup),
hãy commit thêm một trường `packageManager` chính xác như `"pnpm@12.31.0"` trong
`package.json`. Rà soát mục trình quản lý gói tương ứng và các mã băm lưu trữ
theo nền tảng trong `pnpm-lock.yaml` trước khi dùng commit đó trên các runner.

## Cài đặt thư viện {#package-overview}

Sử dụng cùng [thiết lập registry dự án](#project-installation) cho các thư viện.
Chỉ cài đặt những gói mà ứng dụng của bạn thực sự dùng.

| Gói | Trách nhiệm |
| --- | --- |
| `@xec-sh/core` | Thực thi lệnh cục bộ, SSH, Docker và Kubernetes |
| `@xec-sh/ssh` | Kết nối SSH, kênh truyền, SFTP và chuyển tiếp cổng |
| `@xec-sh/linux-fs` | Công bố tệp nguyên tử không ghi đè và xác thực cây tệp Linux |
| `@xec-sh/ops` | Cấu hình, tác vụ, pipeline, luồng công việc và phát hành |
| `@xec-sh/loader` | Nạp script/module và các tiện ích runtime |
| `@xec-sh/kit` | Nhắc nhập terminal, thanh tiến trình và định dạng |
| `@xec-sh/testing` | Fixture dùng một lần và tích hợp Vitest |
| `@xec-sh/cli` | Tệp thực thi `xec` và cơ chế khám phá lệnh dự án |

```bash
npm install --save-exact @xec-sh/core@0.13.10
```

Với dự án ESM (`"type": "module"` trong `package.json`), hãy tạo tệp `inspect.js`:

```javascript
import { $ } from '@xec-sh/core';

console.log(await $`node --version`.text());
```

```bash
node inspect.js
```

Thư viện không tự chèn các biến toàn cục của CLI script. Hãy import các API mà
ứng dụng của bạn sử dụng. Các trình trợ giúp kiểm thử yêu cầu phiên bản Vitest
tương thích; hãy xem kỹ `peerDependencies` được khai báo của gói đó trước khi thêm vào.

## Cài đặt toàn cục {#global-installation-recommended}

Lệnh cài đặt toàn cục của npm bỏ qua `.npmrc` của dự án. Hãy đặt registry riêng
cho lệnh này mà không làm thay đổi mặc định của các dự án khác.

```bash
npm install --global --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10
xec --version
```

Một CLI cài đặt toàn cục có thể khác phiên bản với CLI được ghim trong dự án.
Hãy dùng `npm exec -- xec` hoặc `pnpm exec xec` bên trong dự án khi tính tái lập là quan trọng.

## Hành vi theo nền tảng {#platform-specific-setup}

Cú pháp shell không tự động khả chuyển chỉ vì API thực thi được dùng chung.
Ví dụ, `cmd.exe` trên Windows hỗ trợ `&&` nhưng dùng `%NAME%` thay vì mở rộng
kiểu POSIX `$NAME`. Các tiện ích POSIX cũng không tự động có sẵn trên Windows.
Hãy dùng các API của Node.js cho thao tác tệp khả chuyển hoặc chọn shell một
cách tường minh khi sự hiện diện của nó nằm trong giao ước môi trường của bạn.
Xem [script đa nền tảng](./portable-scripts.md).

## Cài đặt trong container {#docker-installation}

Sử dụng một Node image đáp ứng yêu cầu của CLI. Ví dụ này giả định đã có tệp khóa
dự án ghim `@xec-sh/cli`, tệp `inspect.ts` và tệp `.npmrc` của dự án chỉ chứa
các thiết lập registry công khai nêu trên.

```dockerfile
FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY inspect.ts ./
CMD ["npm", "exec", "--", "xec", "run", "inspect.ts"]
```

Giữ hồ sơ người dùng và thông tin xác thực nằm ngoài build context. Nếu một gói
phụ thuộc riêng tư tách biệt cần thông tin xác thực, hãy mount một BuildKit secret
chuyên dụng cho bước cài đặt.

Một container không tự động có quyền truy cập Docker daemon hay cụm Kubernetes.
Chỉ cấp những quyền đó khi luồng công việc thực sự yêu cầu.

## Cài đặt để đóng góp mã nguồn {#development-installation}

Bản checkout của Xec đã bao gồm sẵn
[cấu hình registry](https://github.com/xec-sh/xec/blob/main/README.md#private-packages).
Bạn có thể cài đặt và kiểm chứng mã nguồn cục bộ mà không cần thông tin xác thực.
Việc xuất bản gói yêu cầu [vai trò publisher](../ops/release.md#private-registry).

```bash
git clone https://github.com/xec-sh/xec.git
cd xec
corepack enable
pnpm install --frozen-lockfile
pnpm exec xec verify
pnpm build
```

Cài đặt Bun cho Kit. Toàn bộ quy trình build workspace cũng yêu cầu Zig 0.15.2 để
biên dịch các trình trợ giúp trên Linux. Kho lưu trữ phát triển ghim một phiên bản
Xec đã phát hành cho các lệnh dự án `.xec` của chính nó. Việc build các gói ứng
viên nhằm kiểm thử sản phẩm đang phát triển; nó không phải điều kiện tiên quyết
để CLI đã phát hành quản lý kho lưu trữ. Hãy làm theo
[hướng dẫn đóng góp](https://github.com/xec-sh/xec/blob/main/CONTRIBUTING.md) hiện
hành của kho lưu trữ để chạy các kiểm tra trọng tâm.

## Xác minh và xử lý sự cố {#verifying-installation}

```bash
node --version
npx xec --version
npx xec run -e "console.log('Xec is ready')"
```

Nếu một lần cài đặt công khai yêu cầu thông tin xác thực hoặc kết nối sang một
registry khác, hãy kiểm tra các phần ghi đè scope, biến môi trường và các URL
kho lưu trữ tuyệt đối trong tệp khóa. Một phiên đăng nhập người dùng đã lưu cũng
có thể gửi đi thông tin xác thực cũ. Hãy thử bằng một hồ sơ người dùng sạch. Lệnh
sau liệt kê các phiên bản hiện có mà không cài đặt gì cả:

```bash
npm view @xec-sh/cli versions --json --registry=https://registry.omnitron.dev/
```

Nếu pnpm chặn một phiên bản mới do ngày phát hành của nó, hãy đợi đến khi phiên
bản đó đáp ứng chính sách độ tuổi phát hành của dự án. Luôn bật kiểm tra tính toàn vẹn.

Nếu khởi chạy thất bại, hãy kiểm tra phiên bản Node, tệp thực thi được phân giải
và xem các gói phụ thuộc cục bộ đã được cài từ tệp khóa hay chưa. Một module dự án
bị thiếu phải được cài vào chính dự án đó; việc xóa mọi bộ nhớ đệm hay cài thêm
trình biên dịch mã nguồn toàn cục không sửa được khai báo phụ thuộc bị thiếu.

Nếu cài đặt toàn cục yêu cầu quyền nâng cao, hãy ưu tiên cài đặt theo dự án hoặc
dùng trình quản lý phiên bản Node với thư mục cài đặt thuộc quyền sở hữu của người dùng.

## Cập nhật và gỡ cài đặt {#updating-xec}

Hãy cập nhật có chủ đích, rà soát tệp khóa và chạy các kiểm tra dự án bị ảnh hưởng:

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npm install --save-exact @xec-sh/core@0.13.10
```

Thay `0.13.10` bằng phiên bản bạn dự định áp dụng. Chỉ cập nhật những gói mà dự
án của bạn thực sự sử dụng. Để gỡ cài đặt, dùng `npm uninstall @xec-sh/cli` hoặc
`npm uninstall --global @xec-sh/cli`; giữ lại cấu hình dự án và dữ liệu vận hành
trừ khi bạn chủ đích xóa chúng một cách độc lập.

## Xem thêm {#see-also}

- [Bắt đầu nhanh](./quick-start.md): quy trình làm việc hoàn chỉnh đầu tiên.
- [Hệ sinh thái gói](./ecosystem.md): ranh giới các gói và điểm vào.
- [Xử lý sự cố cấu hình](../configuration/advanced/troubleshooting.md).
