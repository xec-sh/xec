---
sidebar_position: 2
title: "Xây dựng quy trình CI/CD"
description: "Chạy cùng một tác vụ Xec ở máy cục bộ và trong CI, kiểm thử nhánh lỗi và chuyển artifact đã đạt chuẩn sang bước triển khai."
slug: "/vi/docs/guides/automation/ci-cd-pipelines"
locale: "vi"
canonicalId: "guides/automation/ci-cd-pipelines"
canonicalSha256: "1805ec7df5212c34"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
  - .xec/commands/verify.ts
  - .xec/tests/first-automation.test.js
---

# Xây dựng quy trình CI/CD {#building-cicd-pipelines}

Hãy cung cấp cho người đóng góp và CI runner cùng một lệnh: `pnpm exec xec run ci`.
Bắt đầu bằng một tác vụ có thứ tự. Thêm lệnh dự án khi bạn cần giao diện có kiểu dữ liệu,
đồ thị phụ thuộc hoặc báo cáo đọc được bằng máy.

## Tại sao chọn Xec cho CI/CD? {#why-xec-for-cicd}

Người đánh giá phải tái lập được một job bị lỗi từ cùng một commit và
lockfile. Kho lưu trữ định nghĩa những gì cần kiểm tra. Nhà cung cấp CI cung cấp
runner, sự kiện, quyền hạn và nơi lưu trữ artifact. Hệ thống build gói như
Turbo vẫn có thể đảm nhiệm thứ tự workspace và bộ nhớ đệm (cache).

## Cấu trúc pipeline cơ bản {#basic-pipeline-structure}

### Pipeline build đơn giản {#simple-build-pipeline}

Sử dụng một dự án Node có `src/index.mjs` và `test/unit.test.mjs`. Nếu bạn
vừa hoàn thành [kiểm tra danh mục](./first-automation.md), bạn có thể giữ tác vụ
`check` của nó và dùng `task: check` thay cho bước unit test bên dưới.
Với ví dụ như đã viết, cả hai tệp đều bắt buộc. Làm theo
[cài đặt theo dự án](../../introduction/installation.md#project-installation)
để ghim phiên bản CLI đã phát hành và commit lockfile. Gộp các tác vụ sau
vào `.xec/config.yaml`.

```yaml
version: '1.0'
tasks:
  ci:syntax:
    command: node --check src/index.mjs
  ci:unit:
    command: node --test test/unit.test.mjs
  ci:
    description: Check syntax before starting unit tests
    timeout: 2m
    steps:
      - name: Check source
        task: ci:syntax
      - name: Run unit tests
        task: ci:unit
```

Chạy từ thư mục gốc của kho lưu trữ. Trên bản checkout mới, hãy cài đặt các phụ thuộc đã khóa trước.

```bash
pnpm install --frozen-lockfile
pnpm exec xec run ci --dry-run
pnpm exec xec run ci
```

Chế độ xem trước mô tả các bước đã cấu hình mà không chạy kiểm thử. Để kiểm tra
xử lý lỗi trên một bản sao dùng một lần, hãy tạo một lỗi cú pháp trong `src/index.mjs`.
Lệnh phải thất bại trước khi test runner khởi động. Sửa lỗi và chạy lại.
Để cô lập một bộ test đang lỗi, hãy dùng `pnpm exec xec run ci:unit`.

### Pipeline theo nhiều giai đoạn {#pipeline-with-stages}

Các bước chạy theo thứ tự và mặc định dừng lại khi gặp lỗi chưa được xử lý. Hãy đặt timeout cho từng tác vụ con nếu tệp thực thi của nó cần thời hạn riêng.
Đặt ngân sách thời gian tách biệt cho toàn bộ job CI.
Nếu dự án của bạn đã có lệnh build, hãy gọi nó một lần trong tác vụ sau các bước
kiểm tra. Với workspace có đồ thị build, hãy để công cụ build tự phân giải các điều kiện tiên quyết.

Sử dụng [tác vụ nhiều bước](../../configuration/tasks/multi-step-tasks.md) cho
các bước kiểm tra theo thứ tự hoặc các nhóm độc lập. Đối với phụ thuộc giữa từng bước
cụ thể, hãy dùng `Pipeline` từ `@xec-sh/ops/pipeline` bên trong một lệnh dự án.
[Ví dụ kiểm thử](./testing.md#test-suite-manager) minh họa cách
kiểm thử lỗi phụ thuộc mà không cần CI runner.

## Tích hợp GitHub Actions {#github-actions-integration}

### GitHub Action vận hành bằng Xec {#xec-powered-github-action}

[Công thức GitHub Actions](../../recipes/integration/github-actions.md#complete-cicd-workflow)
checkout mã nguồn, thiết lập toolchain, cài đặt từ lockfile đóng băng
và chạy `ci`. Mọi thay đổi với bộ kiểm thử đều nằm trong tác vụ.

### Script pipeline CI {#ci-pipeline-script}

Để xem ví dụ có các tùy chọn, kho lưu trữ Xec đăng ký `verify` trong
`.xec/commands/verify.ts`. Trong một bản checkout Xec đã cài đầy đủ phụ thuộc,
hãy kiểm tra cả hai kế hoạch.

```bash
pnpm exec xec verify --dry-run
pnpm exec xec verify --ci --dry-run
```

Kế hoạch cục bộ kiểm tra kiểu của dự án và chạy thử lệnh xác minh cùng
các ví dụ giới thiệu. Kế hoạch CI bổ sung build gói và các fixture phát hành.
Chạy bất kỳ kế hoạch nào bằng cách bỏ `--dry-run`. Cả hai lệnh đều dừng khi
gặp lỗi. `pnpm exec xec verify --audit` là một kiểm tra trực tuyến riêng đối chiếu với
OSV. Hãy xem trước với `--audit --dry-run` trước khi dùng trong job bị hạn chế mạng.
Các tùy chọn này
thuộc về lệnh riêng của kho lưu trữ này. Hãy định nghĩa lệnh của riêng bạn trong
[`.xec/commands`](../../commands/custom/creating-commands.md).

## Triển khai đa môi trường {#multi-environment-deployments}

### Pipeline triển khai lũy tiến {#progressive-deployment-pipeline}

1. Build ứng viên đúng một lần. Ghi lại source commit, toolchain và digest của artifact.
2. Kiểm thử chính artifact thực tế đó. Lưu kết quả kèm theo digest của nó.
3. Yêu cầu phê duyệt cho đích dự kiến và bản sửa đổi (revision) trước đó. Xác minh
   digest sau khi truyền tải và trước khi kích hoạt.
4. Kiểm tra bản sửa đổi đang phục vụ và tình trạng hoạt động trên đích đầu tiên trước khi cho phép
   các đích còn lại. [Diễn tập một lần canary thất bại ở cục bộ](./deployment.md#simple-file-based-deployment).

## CI/CD dựa trên Docker {#docker-based-cicd}

### Build và kiểm thử trong container {#building-and-testing-in-containers}

Sử dụng build image đã được rà soát và workspace cô lập theo từng job. Chạy cùng một
tác vụ bên trong image. Giữ tách biệt các phụ thuộc native giữa các hệ điều hành, kiến trúc
và phiên bản runtime. Một smoke test trên image cuối cùng cần khởi chạy đúng
entry point thực tế của nó và xác minh trạng thái sẵn sàng trước khi job ghi nhận image digest.

### Pipeline triển khai Kubernetes {#kubernetes-deployment-pipeline}

Cấp cho job triển khai được bảo vệ digest của image đã chấp nhận cùng chính xác cluster,
namespace và workload. Để controller của cluster thực hiện rollout. Quan sát
requested generation và ready replicas trước khi đánh dấu job thành công.
Giữ thông tin xác thực triển khai tách khỏi các job của pull request.

## Tính năng pipeline nâng cao {#advanced-pipeline-features}

### Thực thi có điều kiện {#conditional-execution}

Trong `Pipeline`, một `condition` trả về false sẽ tạo ra một bước bị bỏ qua có trạng thái thành công. Các bước
phía sau vẫn có thể chạy. Một bước tiên quyết thất bại thường bỏ qua các bước phụ thuộc vào nó với
`success: false`. Khi phê duyệt là bắt buộc, hãy yêu cầu bằng chứng tích cực
trước hành động triển khai. Một bước kiểm tra bị bỏ qua không thể cung cấp bằng chứng đó.

### Kiểm thử ma trận {#matrix-testing}

Dùng ma trận của nhà cung cấp CI để cấp phát các phiên bản Node hoặc hệ điều hành khác nhau.
Dùng `matrix` của Pipeline cho các tổ hợp đầu vào có thể dùng chung một runner.
Các biến thể chạy tuần tự bên trong nhóm bước của chúng. Tùy chọn `concurrency`
giới hạn số nhóm chạy đồng thời.

### Giám sát pipeline {#pipeline-monitoring}

`Pipeline.run` nhận một observer `onEvent` cho `step-start`, `step-output`
và `step-complete`. Giữ đầu ra nhạy cảm khỏi nhật ký (log). Một observer lỗi
có thể làm reject cả lượt chạy. Với kết quả trả về, hãy kiểm tra `success`, `status` và từng
bước riêng lẻ trước khi chấp nhận một artifact.

## Tích hợp với các nền tảng CI/CD {#integration-with-cicd-platforms}

### Tích hợp GitLab CI {#gitlab-ci-integration}

Trong một job có sẵn Node và pnpm đã ghim phiên bản, hãy dùng cài đặt đóng băng và
`pnpm exec xec run ci` làm hai lệnh của job. Lưu các báo cáo dùng một lần trong
thư mục artifact của job và giới hạn phạm vi mọi biến được bảo vệ cho bước triển khai.

### Jenkins Pipeline {#jenkins-pipeline}

Dùng các lệnh tương tự trong một workspace sạch của agent. Để bước shell truyền nguyên vẹn
mã thoát ra ngoài. Nếu job bắt lại mã trạng thái dạng số, hãy đánh trượt stage một cách tường minh
khi gặp giá trị khác 0. Thu thập báo cáo ở pha hoàn tất của job.

## Thực hành tốt nhất {#best-practices}

### 1. Pipeline dưới dạng mã {#1-pipeline-as-code}

Rà soát tác vụ, các lệnh dự án và lockfile cùng nhau. Đưa lệnh tái lập lỗi
ngắn nhất vào phần đầu ra của job bị lỗi.

### 2. Cấu hình môi trường {#2-environment-configuration}

Khai báo phiên bản runtime và yêu cầu dịch vụ. Dành riêng cổng,
thư mục tạm và tên cơ sở dữ liệu cho các lượt chạy đồng thời.

### 3. Quản lý bí mật (Secrets) {#3-secrets-management}

Dùng quyền đọc ẩn danh cho các phụ thuộc công khai. Chỉ cấp danh tính publisher
cho thao tác tải lên được bảo vệ. Coi mã nguồn từ pull request là không đáng tin cậy.

### 4. Quản lý artifact {#4-artifact-management}

Giữ lại các byte đã được chấp nhận cùng hồ sơ xác minh qua các lần thử lại. Đối với phát hành
gói, hãy dùng [API phát hành của Ops](../../ops/release.md) để chuẩn bị, xuất bản
và đối soát cùng một lô. Chỉ một lần cache hit không thể chứng minh artifact đã đạt chuẩn.

## Xử lý sự cố {#troubleshooting}

### Sự cố thường gặp {#common-issues}

| Triệu chứng | Bước kiểm tra đầu tiên |
| --- | --- |
| Thiếu tác vụ | Xác nhận thư mục gốc checkout và tên tác vụ trong `.xec/config.yaml`. |
| Xem trước thành công nhưng thực thi thất bại | Kiểm tra lệnh thực tế đầu tiên, công cụ đã cài và các fixture kiểm thử. |
| Một kiểm tra bắt buộc bị bỏ qua | Kiểm tra kết quả của bước phụ thuộc, điều kiện và trạng thái hủy. |
| Kích hoạt quá thời gian chờ | Đọc thao tác gốc và bản sửa đổi đang phục vụ trước khi cân nhắc thử lại. |

## Bước tiếp theo {#next-steps}

- [Thiết kế luồng công việc dự án](./workflow-design.md)
- [Tự động hóa kiểm thử](./testing.md)
- [API Pipeline](../../ops/pipeline.md)

## Tóm tắt {#summary}

Cùng một lệnh trong kho lưu trữ phải tái lập được lỗi CI ở máy cục bộ. Bước triển khai
lấy đầu ra đã xác minh của lệnh đó và ghi nhận những gì đã tới từng đích.
