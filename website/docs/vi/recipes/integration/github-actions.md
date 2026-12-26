---
title: "Tích hợp GitHub Actions"
description: "Khởi tạo dự án Xec đã khóa phiên bản trên GitHub runner và gọi cùng tác vụ xác minh được dùng ở cục bộ."
slug: "/vi/docs/recipes/integration/github-actions"
locale: "vi"
canonicalId: "recipes/integration/github-actions"
canonicalSha256: "e07200996bef6dec"
source_files:
  - .github/actions/setup-pnpm/action.yml
  - .github/actions/setup-pnpm/setup.mjs
  - .github/workflows/test.yml
  - .xec/commands/verify.ts
  - apps/xec/src/commands/run.ts
---

# Tích hợp GitHub Actions {#github-actions-integration}

## Vấn đề {#problem}

Một bài kiểm thử được thêm vào lệnh cục bộ của nhà phát triển có thể bị thiếu mất khỏi CI nếu workflow duy trì một danh sách kiểm tra thứ hai. Hãy cung cấp cho job một điểm vào dự án duy nhất và giữ phần thiết lập runner trong GitHub Actions.

## Giải pháp {#solution}

Sử dụng tệp `.xec/config.yaml` đã commit cho các bước kiểm tra và dependency phát triển `@xec-sh/cli` đã được khóa phiên bản. Khi đó, một pull request có thể thực thi cùng đoạn mã đó với quyền truy cập kho lưu trữ chỉ đọc và không cần thông tin xác thực xuất bản.

## Ví dụ nhanh {#quick-example}

Bắt đầu với [tác vụ `ci`](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline). Sau bước checkout và cài đặt đóng băng (frozen installation), gọi tác vụ đó chỉ trong một bước.

```yaml
- name: Verify the checkout
  run: pnpm exec xec run ci
```

`ci` là tên tác vụ của dự án. Trong kho lưu trữ có lệnh xác minh định kiểu, hãy sử dụng giao diện được khai báo của nó thay thế. Ví dụ, kho lưu trữ Xec sử dụng `pnpm exec xec verify --ci` cho các bước kiểm tra tự động hóa của mình.

## Công thức GitHub Actions hoàn chỉnh {#complete-github-actions-recipes}

### Thiết lập Xec Action {#xec-action-setup}

Action [setup-pnpm](https://github.com/xec-sh/xec/tree/main/.github/actions/setup-pnpm) chạy với các mô-đun tích hợp sẵn của Node trước khi Xec được cài đặt. Nó đọc chính xác phiên bản `packageManager` từ `package.json` của dự án đã checkout và yêu cầu một mục khớp trong tài liệu đầu tiên của `pnpm-lock.yaml`. Nền tảng và kiến trúc của runner sẽ chọn gói lưu trữ `@pnpm/exe.*` tương ứng. Action tải gói này ẩn danh từ `https://registry.omnitron.dev/`, xác minh SHA-512 trước khi giải nén và kiểm tra phiên bản của tệp thực thi.

Chạy `actions/setup-node` trước. Bỏ qua thông tin xác thực registry và chạy bước cài đặt đóng băng ở bước **tiếp theo** để bước này nhìn thấy `PATH` mới và cấu hình npm cô lập. Đối với các dependency native trên Linux, đặt `node-gyp: 'true'` dưới `with` để sử dụng shim và các header đi kèm với runtime Node đã chọn. Các nền tảng khác bỏ qua tùy chọn này.

Ví dụ sử dụng action từ một commit Xec đã được rà soát. Bạn có thể tái sử dụng nó mà không cần sao chép bất kỳ script nào vào kho lưu trữ của mình. Trong chính Xec, các workflow dùng `./.github/actions/setup-pnpm` để kiểm thử bản sửa đổi đã checkout. Hãy cấu hình [quyền truy cập registry](../../introduction/installation.md#project-installation) và commit tệp lockfile trước khi bật workflow.

### Workflow CI/CD hoàn chỉnh {#complete-cicd-workflow}

Lưu thành `.github/workflows/ci.yml` trong dự án chứa tác vụ `ci`. Job này đảm nhận phần xác thực. Giữ phần triển khai trong một job được bảo vệ chuyên tiêu thụ artifact đã chấp nhận từ commit đã được rà soát.

```yaml
name: Verify project
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

permissions:
  contents: read

jobs:
  verify:
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    strategy:
      fail-fast: false
      matrix:
        node: ['22.23.4', '24.13.0']
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          persist-credentials: false
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce
        with:
          node-version: ${{ matrix.node }}
          package-manager-cache: false
      - uses: xec-sh/xec/.github/actions/setup-pnpm@e35983cf7c5ac9a5758e99f61207b5c2121bbdf6
      - name: Install dependencies
        run: pnpm install --frozen-lockfile
      - name: Verify the checkout
        run: pnpm exec xec run ci
```

Ví dụ ghim rõ các bản sửa đổi của action. Hãy rà soát các bản ghim đó cùng ma trận Node song song với những thay đổi đối với các runtime được dự án hỗ trợ.

### Script Xec cho CI/CD {#xec-scripts-for-cicd}

Khi một tác vụ cần các tùy chọn định kiểu hoặc đầu ra có cấu trúc, hãy đăng ký một lệnh trong `.xec/commands/`. Hãy để lệnh đó phụ trách xác thực đối số, thứ tự bước, thời hạn và lan truyền lỗi. Kiểm tra phần trợ giúp được sinh ra của nó trước khi dùng trong một job. Một lệnh tự động hóa có thể báo cáo kế hoạch mà không chạy thật nếu dự án triển khai tùy chọn đó.

### Kiểm thử ma trận {#matrix-testing}

Mỗi job trong ma trận cài đặt đồ thị dependency đã khóa trên runtime riêng của nó. Với `fail-fast: false`, một lỗi ở Node cũ hơn vẫn cho phép job trên Node mới hơn chạy xong. Hãy đưa runtime và nền tảng vào tên artifact. Giữ một producer được chỉ định duy nhất cho lô phát hành để các lần chạy riêng biệt không thể xuất bản các byte cạnh tranh nhau.

### Workflow tái sử dụng được {#reusable-workflows}

Chia sẻ phần thiết lập runner thông qua `workflow_call` khi nhiều dự án dùng chung hợp đồng. Giữ lệnh cố định và truyền các đầu vào bị ràng buộc như các phiên bản runtime được hỗ trợ. Tránh chấp nhận văn bản shell tùy ý hay chuyển tiếp mọi secret từ phía gọi.

## Ví dụ sử dụng {#usage-examples}

Khi đã có sẵn phiên bản pnpm được ghim, hãy tái hiện lại job ma trận bị lỗi từ một bản checkout sạch trên cùng phiên bản Node.

```bash
pnpm install --frozen-lockfile
pnpm exec xec run ci --dry-run
pnpm exec xec run ci
```

Bản xem trước giúp kiểm tra trình tự thực hiện. Chỉ lần gọi cuối cùng mới chạy các bước kiểm tra. Đối với ví dụ này, `pnpm exec xec run ci:unit` cô lập các bài kiểm thử đơn vị.

## Thực hành tốt nhất {#best-practices}

Giữ phần xuất bản có đặc quyền tách biệt khỏi các pull request. Nếu việc xuất bản yêu cầu một sự kiện `push` thành công trên `main`, hãy xác minh workflow, sự kiện, nhánh, commit và kết luận trước lần tải lên đầu tiên. [API phát hành](../../ops/release.md) của Ops cung cấp một đường dẫn xuất bản dùng chung cho các lệnh dự án. Một bài kiểm thử thành công trên PR merge ref chỉ bao phủ một danh tính mã nguồn khác.

## Xử lý sự cố {#troubleshooting}

### Gỡ lỗi workflow {#workflow-debugging}

| Triệu chứng | Kiểm tra |
| --- | --- |
| Lệch khóa trình quản lý gói | Chính xác trường `packageManager` và tài liệu YAML đầu tiên trong tệp lockfile. |
| Thiếu `pnpm` | Bước khởi tạo, mã thoát của nó và liệu việc cài đặt có bắt đầu ở một bước sau hay không. |
| `Task 'ci' not found` | Thư mục checkout, `.xec/config.yaml` và tên tác vụ. |
| Job báo thành công sau khi kiểm thử thất bại | Phần xử lý lỗi của bước, các điều kiện bỏ qua và liệu lệnh có lan truyền kết quả thất bại hay không. |

### Vấn đề về quyền {#permission-issues}

Lỗi đọc trong quá trình cài đặt dependency đòi hỏi kiểm tra URL registry, cấu hình scope và phiên bản được yêu cầu. Các gói Xec công khai khả dụng mà không cần token nhà xuất bản. Đối với lỗi quyền artifact hoặc triển khai, hãy kiểm tra riêng job bị ảnh hưởng và môi trường được bảo vệ.

## Chủ đề liên quan {#related-topics}

- [Pipeline CI/CD](../../guides/automation/ci-cd-pipelines.md)
- [Lệnh dự án](../../commands/custom/creating-commands.md)
- [Tự động hóa triển khai](../../guides/automation/deployment.md)
